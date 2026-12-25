// スマホ版の読み込み: 進み具合を数えながら受け取り、gzip をほどき、軽くしたデータを PC 版と同じ形に戻す
import * as THREE from 'three';
import { decodeLayers } from './astc.js';

const DIR = 'assets/mobile/', TYPES = { Float32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Int8Array };
const plain = m => Object.assign(new Error(m), { plain: true }); // 文面だけを画面に出す(プログラムの行番号は付けない)
export const breathe = () => new Promise(r => setTimeout(r)); // 画面の更新に順番を譲る

export class Loader {
  constructor(onProgress) { this.got = 0; this.total = 0; this.on = onProgress; }
  async open() { const r = await fetch(DIR + 'index.json', { cache: 'no-cache' }).catch(e => { throw plain('データを読み込めませんでした。電波の状態を確かめて、もう一度読み込んでください。\n(' + e.message + ')'); }); if (!r.ok) throw plain(`データの一覧を読めません (${r.status})`); this.list = await r.json(); this.total = Object.values(this.list.files).reduce((a, b) => a + b, 0); this.on(0, this.total); return this; }
  // 電波が途切れたときは、少し待って 3 回までやり直す
  async bytes(name) {
    const want = this.list.files[name]; if (!want) throw new Error(`一覧にないデータ ${name}`);
    for (let n = 0; ; n++) { let mine = 0; try {
      const r = await fetch(DIR + name + '?v=' + this.list.stamp); if (!r.ok) throw new Error(`${name} (${r.status})`); const out = new Uint8Array(want), rd = r.body.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; if (mine + value.length > want) throw new Error(`${name} の大きさが合いません`); out.set(value, mine); mine += value.length; this.got += value.length; this.on(this.got, this.total); }
      if (mine !== want) throw new Error(`${name} が途中で切れました`); return out;
    } catch (e) { this.got -= mine; this.on(this.got, this.total); if (n >= 2) throw plain('データを読み込めませんでした。電波の状態を確かめて、もう一度読み込んでください。\n(' + e.message + ')'); await new Promise(r => setTimeout(r, 800 * (n + 1))); } }
  }
  async pack(name) {
    if (typeof DecompressionStream === 'undefined') throw plain('このブラウザは古いため動きません(iPhone は iOS 16.4 以降、Android は新しい Chrome が必要です)');
    const gz = await this.bytes(name), buf = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), head = (4 + n + 7) & ~7, a = {}; await breathe();
    for (const [k, [o, len, t]] of Object.entries(meta.bufs)) { const f = meta.filter?.[k]; a[k] = f ? unfilter(new Uint8Array(buf, head + o, len), f[0], TYPES[f[1]]) : new TYPES[t](buf, head + o, len / TYPES[t].BYTES_PER_ELEMENT); }
    return { meta, a };
  }
}
// tools/mobile_pack.js の filter の逆
function unfilter(src, stride, T) {
  const B = T.BYTES_PER_ELEMENT, n = src.length / B, m = n / stride, out = new T(n); let o = 0;
  for (let c = 0; c < stride; c++) { let p = 0; if (B === 2) for (let i = 0, k = c; i < m; i++, k += stride) { const z = src[o + i] | src[o + m + i] << 8; p += z & 1 ? -(z + 1 >> 1) : z >> 1; out[k] = p; } else for (let i = 0, k = c; i < m; i++, k += stride) { const z = src[o + i]; p += z & 1 ? -(z + 1 >> 1) : z >> 1; out[k] = p; } o += m * B; }
  return out;
}
// tools/mobile_mesh.js の encodeTris の逆。out[o..] に count 個の番号を書く
export class Tris {
  constructor(code, more) { this.c = code; this.m = more; this.ci = this.mi = 0; }
  start() { this.next = 0; this.E = new Int32Array(30).fill(-1); this.V = new Int32Array(14).fill(-1); this.ep = this.vp = 0; }
  vint() { let v = 0, s = 0, b; do { b = this.m[this.mi++]; v |= (b & 127) << s; s += 7; } while (b & 128); return v; }
  read(out, o, count, base = 0) {
    const { E, V, c } = this; let { ep, vp, next, ci } = this;
    for (const end = o + count; o < end; o += 3) { const k = c[ci++], f = k >> 4; let x, y, z;
      if (f < 15) { const s = (ep - 1 - f + 30) % 15 * 2, l = k & 15; x = E[s]; y = E[s + 1]; if (l === 0) { z = next++; V[vp] = z; vp = (vp + 1) % 14; } else if (l < 15) z = V[(vp - l + 28) % 14]; else { z = next - this.vint(); V[vp] = z; vp = (vp + 1) % 14; } E[ep * 2] = z; E[ep * 2 + 1] = y; ep = (ep + 1) % 15; E[ep * 2] = x; E[ep * 2 + 1] = z; ep = (ep + 1) % 15; }
      else { const g = () => { const d = this.vint(), v = d ? next - d : next++; V[vp] = v; vp = (vp + 1) % 14; return v; }; x = g(); y = g(); z = g(); for (const [a, b] of [[y, x], [z, y], [x, z]]) { E[ep * 2] = a; E[ep * 2 + 1] = b; ep = (ep + 1) % 15; } }
      out[o] = x + base; out[o + 1] = y + base; out[o + 2] = z + base; }
    this.ep = ep; this.vp = vp; this.next = next; this.ci = ci;
  }
}
const unoct = (u, v, out, o) => { let x = u / 127.5 - 1, y = v / 127.5 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } const l = 1 / Math.sqrt(x * x + y * y + z * z); out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; };

// 地形: buildTerrain が受け取る形(1 つの束)へ
export function terrainPack({ meta, a }) {
  const chunks = []; let vo = 0, io = 0; for (const c of meta.chunks) { const [x0, y0, z0, x1, y1, z1, h, step, ox, oy, oz, m, n0, n1, n2, nc, nm, e1, e2] = c; chunks.push({ lo: [x0, y0, z0], hi: [x1, y1, z1], h, step, org: [ox, oy, oz], vo, vc: m, io, ic: n0, lod: [[io, n0, 0], [io + n0, n1, e1], [io + n0 + n1, n2, e2]] }); vo += m; io += n0 + n1 + n2; }
  const pos = new Float32Array(vo * 3), nor = new Uint8Array(vo * 4), msk = new Uint8Array(vo * 4), idx = new Uint32Array(io), T = new Tris(a.code, a.more), v = [0, 0, 0];
  for (const c of chunks) { const s = c.step, [ox, oy, oz] = c.org; for (let i = c.vo, e = i + c.vc; i < e; i++) { pos[i * 3] = a.pos[i * 3] * s + ox; pos[i * 3 + 1] = a.pos[i * 3 + 1] * s + oy; pos[i * 3 + 2] = a.pos[i * 3 + 2] * s + oz; } T.start(); T.read(idx, c.io, c.lod[0][1] + c.lod[1][1] + c.lod[2][1], c.vo); }
  for (let i = 0; i < vo; i++) { unoct(a.nor[i * 2], a.nor[i * 2 + 1], v, 0); const o = i * 4; nor[o] = v[0] * 127.5 + 128; nor[o + 1] = v[1] * 127.5 + 128; nor[o + 2] = v[2] * 127.5 + 128; nor[o + 3] = a.ao[i] * 4.0476 + 0.5; for (let k = 0; k < 4; k++) msk[o + k] = a.msk[o + k] * 8.2258 + 0.5; }
  return { chunks, pos, nor, msk, idx };
}
export function modelsPack({ meta, a }) {
  const out = {}; for (const e of Object.values(meta.meshes)) for (const l of e.lods) { const f = (k, st, [lo, sc]) => { const s = a[`${l.key}_${k}`], o = new Float32Array(s.length); for (let i = 0; i < o.length; i++) o[i] = lo[i % st] + s[i] * sc[i % st]; out[`${l.key}_${k}`] = o; }; f('pos', 3, l.p); f('uv', 2, l.u); out[l.key + '_nor'] = a[l.key + '_nor']; const T = new Tris(a[l.key + '_code'], a[l.key + '_more']), ix = new Uint32Array(l.n); T.start(); T.read(ix, 0, l.n); out[l.key + '_idx'] = ix; }
  return { meta, a: out };
}
export function placePack({ meta, a }) {
  const grass = [], v = [0, 0, 0]; let k = 0; for (let g = 0; g < meta.grass; g++) { const b = a.gbox.subarray(g * 8, g * 8 + 8), n = b[7], P = new Float32Array(n * 4), Q = new Float32Array(n * 4), N = new Float32Array(n * 4); for (let i = 0; i < n; i++, k++) { const o = i * 4, q = k * 6; P[o] = b[0] + a.gp[k * 3] / 512; P[o + 1] = b[1] + a.gp[k * 3 + 1] / 512; P[o + 2] = b[2] + a.gp[k * 3 + 2] / 512; P[o + 3] = a.gq[q] / 95; Q[o] = a.gq[q + 1] / 255 * 6.283; Q[o + 1] = a.gq[q + 2] / 255; Q[o + 2] = a.gq[q + 3] / 255; Q[o + 3] = a.gq[q + 4] / 255 * 1.6 - 0.3; unoct(a.gn[k * 2], a.gn[k * 2 + 1], N, o); N[o + 3] = a.gq[q + 5] / 150; } grass.push({ P, Q, N, n: b[6], have: n, box: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])) }); }
  const inst = {}; let o = 0; for (const [id, n] of meta.inst) { const M = inst[id] = new Float32Array(n * 12); for (let i = 0; i < n; i++, o++) for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) M[i * 12 + r * 4 + c] = a.im[o * 9 + r * 3 + c] / 8192; M[i * 12 + r * 4 + 3] = a.io[o * 3 + r] / 128 + meta.org[r]; } }
  return { grass, inst, trees: { P: a.tp, Q: a.tq }, solids: meta.solids.map(s => ({ inv: s.slice(0, 16), r: s[16] })) };
}
// 空: 対数で持っている明るさを、GPU が読める形(RGB9E5)に直す
export function skyData({ meta, a }) {
  const [lo, hi] = meta.log, tab = Float32Array.from({ length: 2048 }, (_, i) => i ? 2 ** (lo + i / 2047 * (hi - lo)) : 0), s = a.sky, n = s.length / 3, o = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const r = tab[s[i * 3]], g = tab[s[i * 3 + 1]], b = tab[s[i * 3 + 2]], m = Math.max(r, g, b); let e = Math.max(-16, 31 - Math.clz32(m * 65536 | 0) - 16) + 1, k = 2 ** (e - 9); if (Math.round(m / k) > 511) { e++; k *= 2; } o[i] = (e + 15) << 27 | Math.round(b / k) << 18 | Math.round(g / k) << 9 | Math.round(r / k); }
  return o;
}
// 圧縮テクスチャ。対応していない機器では、復号して 1 段小さく送る(GPU のメモリを守るため)
export async function texture({ meta, a }, renderer, aniso) {
  const flat = meta.w !== undefined, L = flat ? 1 : meta.layers.length, [bw, bh] = meta.block, astc = renderer.extensions.has('WEBGL_compressed_texture_astc'), mips = [], F = { 4: THREE.RGBA_ASTC_4x4_Format, 5: THREE.RGBA_ASTC_5x5_Format, 6: THREE.RGBA_ASTC_6x6_Format }[bw];
  for (let i = astc ? 0 : 1; a['m' + i]; i++) { const w = Math.max(1, (flat ? meta.w : meta.size) >> i), h = Math.max(1, (flat ? meta.h : meta.size) >> i); mips.push({ data: astc ? a['m' + i] : decodeLayers(a['m' + i], w, L, bw, bh, meta.srgb, h), width: w, height: h }); if (!astc) await breathe(); }
  let t; const { width: w, height: h } = mips[0];
  if (astc) t = flat ? new THREE.CompressedTexture(mips, w, h, F) : new THREE.CompressedArrayTexture(mips, w, h, L, F, THREE.UnsignedByteType);
  else t = flat ? new THREE.CompressedTexture(mips, w, h, THREE.RGBAFormat, THREE.UnsignedByteType) : new THREE.CompressedArrayTexture(mips, w, h, L, THREE.RGBAFormat, THREE.UnsignedByteType); // DataArrayTexture は縮小画像を送らないため、同じ入れ物を圧縮なしの形式で使う
  t.generateMipmaps = false; t.colorSpace = meta.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = flat ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.flipY = false; t.needsUpdate = true; t.userData = meta; return t;
}
