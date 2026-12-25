// 岩・草・花・木・滝の配置。すべて乱数の種を固定し、毎回同じ景色にする
// スマホ版は、ここで決めた配置を焼いておいたもの(world.pre)と、軽くした素材(world.src)を使う。world.rec があれば配置を記録する
import * as THREE from 'three';
import { U, COMMON, SHADOW, LIGHT, litMaterial, depthMaterial, loadPack, loadTexArray } from '../engine/common.js';
import { ROCKTEX } from './terrain.js';
import { pathX, pathY, FALLS, FALLS_N, TARN, CLOUD_TOP } from './layout.js';
import { buildBridge } from './bridge.js';
import { buildWater } from './water.js';
import { buildBirds } from './birds.js';

let seed = 1; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, rr = (a, b) => a + (b - a) * rnd();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// 地形の三角形から、面積に比例して点をまく。visit(p, n, 草, 道, 遮蔽) が true を返した点だけ残す
function scatter(T, density, chunkOk, visit) {
  const { pos, nor, msk, idx, chunks } = T, p = V3(), n = V3(), gn = V3(); let acc = 0;
  for (const c of chunks) {
    if (!chunkOk(c)) continue;
    for (let i = c.lod[0][0], e = i + c.ic; i < e; i += 3) {
      const a = idx[i], b = idx[i + 1], d = idx[i + 2], ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, vx = pos[d * 3] - ax, vy = pos[d * 3 + 1] - ay, vz = pos[d * 3 + 2] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = Math.hypot(nx, ny, nz) * 0.5;
      acc += A * density; while (acc > 1) { acc -= 1; }
      let k = Math.floor(A * density + rnd());
      while (k-- > 0) {
        let s = rnd(), t = rnd(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
        p.set(ax + ux * s + vx * t, ay + uy * s + vy * t, az + uz * s + vz * t); const w = 1 - s - t, m = (arr, st, k) => (arr[a * st + k] * w + arr[b * st + k] * s + arr[d * st + k] * t) / 255;
        n.set(m(nor, 4, 0) * 2 - 1, m(nor, 4, 1) * 2 - 1, m(nor, 4, 2) * 2 - 1).normalize(); gn.set(nx, ny, nz).normalize(); if (gn.dot(n) < 0) gn.negate(); visit(p, n, m(msk, 4, 0), m(msk, 4, 1), m(nor, 4, 3), gn);
      }
    }
  }
}
// 真上から見て (x, z) にある、いちばん高い地形の面。描いている三角形そのものを調べる
export function groundAt(T, x, z, top, bottom) {
  const { pos, idx, chunks } = T; let best = null;
  for (const c of chunks) { if (c.h > 0.21 || x < c.lo[0] || x > c.hi[0] || z < c.lo[2] || z > c.hi[2] || c.lo[1] > top || c.hi[1] < bottom) continue;
    for (let i = c.lod[0][0], e = i + c.ic; i < e; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, d = idx[i + 2] * 3, ux = pos[b] - pos[a], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[a], vz = pos[d + 2] - pos[a + 2], q = ux * vz - uz * vx; if (Math.abs(q) < 1e-9) continue;
      const wx = x - pos[a], wz = z - pos[a + 2], s = (wx * vz - wz * vx) / q, t = (ux * wz - uz * wx) / q; if (s < 0 || t < 0 || s + t > 1) continue; const y = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * s + (pos[d + 1] - pos[a + 1]) * t; if (y > top || y < bottom || (best !== null && y <= best)) continue; best = y; } }
  return best;
}
const inTarn = p => p.z < -200 && Math.hypot((p.x - TARN.x) / TARN.rx, (p.z - TARN.z) / TARN.rz) < 1.12;
const near = (h, zmin = -234, zmax = 45) => c => c.h <= h && c.hi[2] > zmin && c.lo[2] < zmax;
const patch = (x, z, f, o = 0) => Math.sin(x * f + o) * Math.sin(z * f * 1.3 + o * 2.1) + 0.5 * Math.sin(x * f * 2.7 + z * f * 1.9 + o);

// ---------------------------------------------------------------- 草(刃ごとのジオメトリ。光は頂点で計算)
function bladeTuft(blades, seg, wide) {
  const pos = [], dat = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.17, h = rr(0.55, 1.0) * (rnd() < 0.12 ? 1.35 : 1), f = rnd() * 6.283, bend = rr(0.15, 0.85), hue = rnd(), base = pos.length / 3;
    for (let s = 0; s <= seg; s++) { const t = s / seg; for (const e of s === seg ? [0] : [-1, 1]) { pos.push(Math.cos(a) * r, t, Math.sin(a) * r); dat.push(e * wide * (1 - t * t * 0.85), h, f, bend + hue * 0.0); } }
    for (let s = 0; s < seg - 1; s++) { const q = base + s * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } const q = base + (seg - 1) * 2; idx.push(q, q + 1, q + 2);
  }
  return { pos: new Float32Array(pos), dat: new Float32Array(dat), idx: new Uint16Array(idx) };
}
const GRASS_VS = /* glsl */`precision highp float; precision highp int;
in vec4 aD; in vec4 iP; in vec4 iQ; in vec4 iS; out vec3 vA; out vec3 vD; out vec4 vP;
${COMMON}${LIGHT}
uniform float uPix;
void main(){
  vec3 root = iP.xyz, iN = iS.xyz; float t = position.y, sc = iP.w, H = aD.y*sc*0.36; float dist = distance(root, cameraPosition);
  float ca = cos(iQ.x), sa = sin(iQ.x); mat2 R = mat2(ca,sa,-sa,ca);
  vec2 off = R*position.xz*iS.w, dir = R*vec2(cos(aD.z),sin(aD.z)), side = vec2(-dir.y,dir.x);
  // 風: 大きな突風の波と、刃ごとの細かな震え
  float g = textureLod(uNoise2, root.xz*0.021 - uWind.xz*uTime*0.055, 0.0).r, g2 = textureLod(uNoise2, root.xz*0.09 - uWind.xz*uTime*0.16, 0.0).g;
  float sw = (g*g*1.5 + g2*0.35)*0.62 + 0.05*sin(uTime*5.0 + aD.z*7.0 + root.x*3.0);
  vec2 lean = dir*aD.w*0.75 + normalize(uWind.xz)*sw + iN.xz*0.5;
  vec3 p = root; p.xz += off + lean*t*t*H; p.y += t*H*(1.0 - 0.32*dot(lean,lean)*t) - 0.03 - dot(off,iN.xz)/max(iN.y,0.5) - (t<0.01?0.10*(1.0-iN.y)+0.02:0.0); // 根元を斜面に沿わせる
  float w = max(0.0040*sc, dist*uPix*0.62); p.xz += side*aD.x*w;
  vec3 V = normalize(cameraPosition - p), gn = normalize(iN*vec3(1.0,1.0,1.0)+vec3(0,0.4,0));
  vec3 bn = normalize(vec3(dir.x*(0.35+aD.x*0.5), 0.8, dir.y*(0.35+aD.x*0.5)));
  vec4 vol = lightVol(root + iN*2.2 + vec3(0,1.0,0));
  float hue = fract(iQ.y*7.31 + aD.z*0.7), dry = smoothstep(0.62,1.0, iQ.w + (hue-0.5)*0.55);
  vec3 tip = mix(mix(vec3(0.040,0.072,0.018), vec3(0.092,0.118,0.030), hue), vec3(0.265,0.200,0.098), dry);
  vec3 alb = mix(tip*vec3(0.42,0.48,0.5), tip, smoothstep(0.0,0.75,t));
  Surf s = Surf(alb, normalize(mix(gn,bn,0.45)), 0.55, mix(0.30,1.0,smoothstep(0.0,0.65,t))*mix(0.55,1.0,iQ.z), 0.85*smoothstep(0.1,0.6,t), 0.55);
  vA = shade(s, p, V, gn, vol, 0.0); vD = shade(s, p, V, gn, vol, 1.0) - vA; vP = vec4(p, vol.g);
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0);
}`;
// 影マップを頂点側で読むと D3D11 のシェーダーコンパイラーが落ちるため、影だけは画素側で読む
const GRASS_FS = `precision highp float; precision highp int; in vec3 vA; in vec3 vD; in vec4 vP; layout(location=0) out vec4 o;
${COMMON}${SHADOW}
void main(){ vec3 c0=(uShadowM0*vec4(vP.xyz+uSunDir*0.05,1.0)).xyz; float sh=smoothstep(0.25,0.75,vP.w), r=ign(gl_FragCoord.xy)*6.2831853;
  if(max(abs(c0.x-0.5),abs(c0.y-0.5))<0.485) sh=pcf(uShadow0,c0,uShadowP.y,r,3); else { vec3 c1=(uShadowM1*vec4(vP.xyz+uSunDir*0.4,1.0)).xyz; if(max(abs(c1.x-0.5),abs(c1.y-0.5))<0.48) sh=pcf(uShadow1,c1,uShadowP.z,r,2); }
  o=vec4(vA+vD*sh,1.0); }`;
function buildGrass(world, group) {
  const list = [];
  const visit = (p, n, grass, path, ao, gn) => {
    const bank = p.z < -203.5 && p.z > -226 && p.x - pathX(p.z) > 0.9 && p.x < 60.6 && p.y > TARN.y + 0.12; if (bank) grass = Math.max(grass, 0.95); // 山頂の道から池へ下りる土手
    if (n.y < (bank ? 0.42 : 0.60) || gn.y < (bank ? 0.40 : 0.58) || path > 0.35 || inTarn(p)) return; const edge = Math.abs(p.x - pathX(p.z)); if (edge < 0.62 && Math.abs(p.y - pathY(p.z)) < 1) return;
    const k = grass * 1.15 - path * 0.8 + 0.28 * patch(p.x, p.z, 0.55) - 0.06; if (rnd() > k) return;
    const rim = p.z < -203 && p.x > 65.5; if (rim && rnd() < 0.85) return; // 山頂の東の縁は、雲海が見えるように草を短く
    list.push({ p: p.clone(), n: n.clone().add(gn).normalize(), s: rr(0.55, 1.15) * (0.72 + 0.35 * Math.min(1, edge / 2.2)) * (rnd() < 0.08 ? 1.5 : 1) * (rim ? 0.5 : 1), ao, dry: 0.42 + 0.30 * patch(p.x, p.z, 0.23, 2) + 0.12 * rnd(), k: rnd() });
  };
  if (!world.pre) scatter(world.terrain, 38, near(0.21), visit);
  // 株の広がり。岩の角からはみ出す株は、宙に浮かないように細くまとめる
  const col = world.collider, spread = g => { const s = Math.min(g.s, 1.6), r = 0.17 * s; if (Math.abs(g.p.x - pathX(g.p.z)) > 13 || Math.abs(g.p.y - pathY(g.p.z)) > 7) return s * 0.7; for (const k of [1, 0.55]) { let ok = true; for (let i = 0; i < 6 && ok; i++) { const x = Math.cos(i * 1.047) * r * k, z = Math.sin(i * 1.047) * r * k; ok = Math.abs(col.dist(g.p.x + x, g.p.y - (x * g.n.x + z * g.n.z) / Math.max(g.n.y, 0.5), g.p.z + z)) < 0.06; } if (ok) return s * k; } return s * 0.22; };
  const S = 3.2, cells = new Map(); for (const g of list) { const k = Math.floor(g.p.z / S) + ',' + Math.floor(g.p.x / 4.5); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(g); }
  const lods = [bladeTuft(17, 5, 1), bladeTuft(9, 3, 1.5), bladeTuft(4, 1, 2.4)];
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, uPix: { value: 0.001 } }, vertexShader: GRASS_VS, fragmentShader: GRASS_FS });
  const sets = [];
  const made = world.pre?.grass || [...cells.values()].map(a => {
    a.sort((x, y) => x.k - y.k); const P = new Float32Array(a.length * 4), Q = P.slice(), N = new Float32Array(a.length * 4), box = new THREE.Box3();
    a.forEach((g, i) => { P.set([g.p.x, g.p.y, g.p.z, g.s], i * 4); Q.set([rnd() * 6.283, rnd(), g.ao, g.dry], i * 4); N.set([g.n.x, g.n.y, g.n.z, spread(g)], i * 4); box.expandByPoint(g.p); }); box.expandByScalar(0.6); return { P, Q, N, box, n: a.length };
  }); if (world.rec) world.rec.grass = made;
  for (const { P, Q, N, box, n } of made) {
    const at = { iP: new THREE.InstancedBufferAttribute(P, 4), iQ: new THREE.InstancedBufferAttribute(Q, 4), iS: new THREE.InstancedBufferAttribute(N, 4) };
    const ms = lods.map(l => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(l.pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(l.dat, 4)); g.setIndex(new THREE.BufferAttribute(l.idx, 1)); for (const k in at) g.setAttribute(k, at[k]); g.instanceCount = n; g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.visible = false; group.add(m); return m; });
    sets.push({ box, ms, n });
  }
  world.updates.push((dt, cam) => { mat.uniforms.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / (1080 * world.quality().scale * world.quality().out); const q = world.quality().grass, k = 0.55 + 0.45 * q; for (const s of sets) { const d = s.box.distanceToPoint(cam.position), l = d < 2.6 * k ? 0 : d < 10 * k ? 1 : 2; s.ms.forEach((m, i) => { m.visible = i === l && d < 62 * k; if (m.visible) m.geometry.instanceCount = Math.ceil(s.n * q * (d > 26 * k ? 0.55 : 1)); }); } });
  return made.reduce((s, c) => s + c.n, 0);
}

// ---------------------------------------------------------------- スキャン素材の複製(段階別メッシュ + 行列)
const INST = /* glsl */`in vec4 iA; in vec4 iB; in vec4 iC; vec3 xf(vec3 p){ vec4 q=vec4(p,1.0); return vec3(dot(iA,q),dot(iB,q),dot(iC,q)); } vec3 xn(vec3 n){ return normalize(vec3(dot(iA.xyz,n),dot(iB.xyz,n),dot(iC.xyz,n))); }`;
const SWAY = /* glsl */`uniform float uSway; vec3 sway(vec3 p, vec3 root, float h){ float g=textureLod(uNoise2,root.xz*0.021-uWind.xz*uTime*0.055,0.0).r; float k=h*h*uSway; p.xz+=normalize(uWind.xz)*k*(g*g*1.4+0.12*sin(uTime*3.1+root.x*4.0+h*3.0)); p.x+=k*0.10*sin(uTime*5.3+p.z*9.0); return p; }`;
class Instances {
  constructor(world, group, pack, name, mats, dist, far = 90) {
    const e = pack.meta.meshes[name]; this.id = world.instN = (world.instN ?? -1) + 1; this.items = []; this.dist = dist; this.far = far; this.world = world; this.e = e; this.pack = pack;
    this.ms = e.lods.map(l => { const g = new THREE.InstancedBufferGeometry(), k = s => pack.a[`${l.key}_${s}`]; g.setAttribute('position', new THREE.BufferAttribute(k('pos'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(k('nor'), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(k('uv'), 2)); g.setIndex(new THREE.BufferAttribute(k('idx'), 1)); const m = new THREE.Mesh(g, mats.lit); m.userData.depth = mats.depth; m.userData.nearOnly = mats.nearOnly; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); return m; });
  }
  add(p, q, s) { const m = new THREE.Matrix4().compose(p, q, s.isVector3 ? s : V3(s, s, s)), e = this.e, sm = s.isVector3 ? Math.max(s.x, s.y, s.z) : s, c = V3((e.lo[0] + e.hi[0]) / 2, (e.lo[1] + e.hi[1]) / 2, (e.lo[2] + e.hi[2]) / 2).applyMatrix4(m); this.items.push([m, c, Math.hypot(e.hi[0] - e.lo[0], e.hi[1] - e.lo[1], e.hi[2] - e.lo[2]) / 2 * sm]); return m; }
  finish() {
    const pre = this.world.pre?.inst[this.id], n = this.n = pre ? pre.length / 12 : this.items.length; if (!n) return this; const S = this.sph = new Float32Array(n * 4), M = this.mat = pre || new Float32Array(n * 12), e = this.e;
    if (pre) for (let i = 0; i < n; i++) { const m = pre.subarray(i * 12, i * 12 + 12), c = [0, 1, 2].map(k => (e.lo[k] + e.hi[k]) / 2), l = k => Math.hypot(m[k], m[k + 4], m[k + 8]); for (let k = 0; k < 3; k++) S[i * 4 + k] = m[k * 4] * c[0] + m[k * 4 + 1] * c[1] + m[k * 4 + 2] * c[2] + m[k * 4 + 3]; S[i * 4 + 3] = Math.hypot(e.hi[0] - e.lo[0], e.hi[1] - e.lo[1], e.hi[2] - e.lo[2]) / 2 * Math.max(l(0), l(1), l(2)); }
    else this.items.sort((a, b) => a[1].z - b[1].z).forEach(([m, c, r], i) => { S.set([c.x, c.y, c.z, r], i * 4); const e = m.elements; M.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], i * 12); }); this.items = null;
    this.buf = this.ms.map(() => { const b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 12), 12); b.setUsage(THREE.DynamicDrawUsage); return b; });
    this.ms.forEach((m, i) => ['iA', 'iB', 'iC'].forEach((k, j) => m.geometry.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf[i], 4, j * 4))));
    this.world.insts.push(this); if (this.world.rec) (this.world.rec.inst ??= {})[this.id] = M; return this;
  }
  // F: 視錐の側面 4 枚(法線と距離)。null なら影用で、近くだけを 1 段粗い形で描く
  fill(px, py, pz, F, k) {
    const { sph: S, mat: M, n } = this, L = this.ms.length, c = [0, 0, 0, 0], far = (F ? this.far : Math.min(this.far, 15)) * k, D = this.dist, up = F ? 0 : 1, far2 = far * far;
    // z で並べてあるので、範囲の外は二分探索で飛ばす
    let a = 0, b = n; while (a < b) { const m = a + b >> 1; if (S[m * 4 + 2] < pz - far) a = m + 1; else b = m; }
    for (let i = a; i < n; i++) {
      const s = i * 4, x = S[s], y = S[s + 1], z = S[s + 2], r = S[s + 3]; if (z > pz + far) break; const dx = x - px, dy = y - py, dz = z - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > far2) continue; const d = Math.sqrt(d2);
      if (F) { const m = -(r + 0.6 + d * 0.07); if (F[0] * x + F[1] * y + F[2] * z + F[3] < m || F[4] * x + F[5] * y + F[6] * z + F[7] < m || F[8] * x + F[9] * y + F[10] * z + F[11] < m || F[12] * x + F[13] * y + F[14] * z + F[15] < m) continue; }
      const q = d / (r * k); let l = 0; while (l < D.length && q >= D[l]) l++; if (l === D.length) continue; l = Math.min(l + up, L - 1);
      const A = this.buf[l].array; let o = c[l]++ * 12, j = i * 12; for (const e = j + 12; j < e;) A[o++] = M[j++];
    }
    for (let i = 0; i < L; i++) { const m = this.ms[i], b = this.buf[i]; m.geometry.instanceCount = c[i]; m.visible = c[i] > 0; if (c[i]) { b.clearUpdateRanges(); b.addUpdateRange(0, c[i] * 12); b.needsUpdate = true; } }
  }
}
// 全インスタンスの選び直し。カメラが少し動いたときだけ行う
function instanceUpdater(world) {
  const at = V3(1e9, 0, 0), dir = V3(), f = V3(), fr = new THREE.Frustum(), M = new THREE.Matrix4(), F = new Float32Array(16); let lastQ = null;
  const fill = (cam, all) => { const k = world.quality().inst ?? 0.65 + 0.35 * world.quality().grass, p = cam.position; fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (let i = 0; i < 4; i++) { const q = fr.planes[i]; F[i * 4] = q.normal.x; F[i * 4 + 1] = q.normal.y; F[i * 4 + 2] = q.normal.z; F[i * 4 + 3] = q.constant; } for (const i of world.insts) i.fill(p.x, p.y, p.z, all ? null : F, k); };
  world.shadowHook = fill;
  world.updates.push((dt, cam) => { cam.updateMatrixWorld(); cam.getWorldDirection(f); if (at.distanceTo(cam.position) < 0.3 && dir.dot(f) > 0.9994 && lastQ === world.quality()) return; at.copy(cam.position); dir.copy(f); lastQ = world.quality(); fill(cam, false); });
}
function rockMats(layer, tA, tN, terrA, uMean, mean, opt = {}) {
  const u = { rA: { value: tA }, rN: { value: tN }, tA: { value: terrA[0] }, tN: { value: terrA[1] }, uMean: { value: uMean }, uM: { value: V3(...mean) }, uLay: { value: layer }, uMoss: { value: opt.moss ?? 1 }, uKeep: { value: opt.keep ?? 0.45 } };
  const vs = `in vec2 uvv; ${INST} out vec3 vP; out vec3 vN; out vec2 vU; void main(){ vP=xf(position); vN=xn(normal.xyz); vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`.replace('in vec2 uvv; ', '');
  const fs = `in vec3 vP; in vec3 vN; in vec2 vU; uniform sampler2DArray rA,rN; uniform vec3 uMean[9], uM; uniform float uLay,uMoss,uKeep;\n${ROCKTEX}
  void main(){
    vec3 N=normalize(gl_FrontFacing?vN:-vN), V=cameraPosition-vP; float dist=length(V); V/=dist; float bias=exp2(uLodBias); vec2 gx=dFdx(vU)*bias, gy=dFdy(vU)*bias; vec3 dx=dFdx(vP),dy=dFdy(vP);
    vec4 a=textureGrad(rA,vec3(vU,uLay),gx,gy), n=textureGrad(rN,vec3(vU,uLay),gx,gy);
    // 接線を微分から求め、法線マップを当てる
    vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 p2=cross(dy,N),p1=cross(N,dx); vec3 T=p2*d1.x+p1*d2.x, B=p2*d1.y+p1*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec2 t=n.xy*2.0-1.0; vec3 nn=normalize(N+(T*t.x-B*t.y)*iv*1.1);
    vec3 rel=a.rgb/uM; float rl=lum(rel); vec4 mc=textureLod(uNoise2,vP.xz*0.031,0.0);
    vec3 alb=rockTint(vP,0.45)*mix(vec3(rl),rel,uKeep);
    float nk=smoothstep(5.0,1.5,dist); if(nk>0.01){ vec3 w=triW(N); vec3 d=triAlb(vP*1.0,dx,dy,w,0.0,0.9)/uMean[0]; alb*=mix(1.0,lum(d),nk*0.55); }
    float mk=smoothstep(0.50,0.80,N.y*0.75+(0.55-rl*0.3)*0.45+(mc.g-0.5)*0.6)*uMoss;
    alb*=mix(vec3(0.60,0.50,0.40),vec3(0.80,0.78,0.75),smoothstep(-0.35,0.55,N.y));
    alb=mix(alb, mix(vec3(0.055,0.075,0.018),vec3(0.135,0.140,0.035),mc.b)*(0.45+0.34*rl), mk*0.85);
    vec4 vol=lightVol(vP+N*2.4); float sh=dot(N,uSunDir)>-0.25?sunShadow(vP,N,vol.g,gl_FragCoord.xy):0.0;
    Surf s=Surf(alb,nn,clamp(n.z,0.66,1.0),n.w,0.0,1.0); outColor=vec4(shade(s,vP,V,N,vol,sh),1.0); }`;
  return { nearOnly: true, lit: litMaterial({ vs, fs, uniforms: u, side: opt.double ? THREE.DoubleSide : THREE.FrontSide }), depth: depthMaterial({ vs: `${INST} void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(xf(position),1.0); }`, side: THREE.DoubleSide }) };
}
function plantMats(layer, tA, tN, opt = {}) {
  const u = { rA: { value: tA }, rN: { value: tN }, uLay: { value: layer }, uSway: { value: opt.sway ?? 0.25 }, uTint: { value: V3(...(opt.tint || [1, 1, 1])) }, uTr: { value: opt.trans ?? 0.8 } };
  const pos = `vec3 r=vec3(iA.w,iB.w,iC.w); vec3 P=xf(position); P=sway(P,r,max(P.y-r.y,0.0));`;
  const vs = `${INST}${SWAY} out vec3 vP; out vec3 vN; out vec2 vU; out float vH; flat out float vR; void main(){ ${pos} vP=P; vN=xn(normal.xyz); vU=uv; vH=P.y-r.y; vR=fract(r.x*7.3+r.z*3.1); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.0); }`;
  const fs = `in vec3 vP; in vec3 vN; in vec2 vU; in float vH; flat in float vR; uniform sampler2DArray rA,rN; uniform float uLay,uTr; uniform vec3 uTint;
  void main(){ float bias=exp2(uLodBias); vec2 gx=dFdx(vU)*bias, gy=dFdy(vU)*bias; vec4 a=textureGrad(rA,vec3(vU,uLay),gx,gy); if(a.a<0.35+0.3*(ign(gl_FragCoord.xy)-0.5)) discard; vec4 n=textureGrad(rN,vec3(vU,uLay),gx,gy);
    vec3 N=normalize(gl_FrontFacing?vN:-vN), V=normalize(cameraPosition-vP); N=normalize(mix(N,vec3(0,1,0),0.35));
    vec4 vol=lightVol(vP+vec3(0.8,1.8,0)); float sh=sunShadow(vP,vec3(0,1,0),vol.g,gl_FragCoord.xy);
    vec3 alb=a.rgb*uTint*(0.8+0.4*vR); Surf s=Surf(alb,N,clamp(n.z,0.45,1.0),mix(0.35,1.0,smoothstep(0.0,0.22,vH))*mix(0.6,1.0,n.w),uTr,0.6);
    outColor=vec4(shade(s,vP,V,N,vol,sh),1.0); }`;
  return { nearOnly: true, lit: litMaterial({ vs, fs, uniforms: u, side: THREE.DoubleSide }), depth: depthMaterial({ vs: `${INST}${SWAY} out vec2 vU; void main(){ ${pos} vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.0); }`, fs: 'in vec2 vU; uniform sampler2DArray rA; uniform float uLay; void main(){ if(texture(rA,vec3(vU,uLay)).a<0.4) discard; }', uniforms: u, side: THREE.DoubleSide }) };
}
const yawQ = (y, tilt = V3(0, 1, 0)) => new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), tilt.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), y));

// ---------------------------------------------------------------- 木(8方向の板絵)
async function buildTrees(world, group) {
  const L = new THREE.TextureLoader(), tl = async (f, s) => { const t = await L.loadAsync('assets/baked/' + f); t.flipY = false; if (s) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  const [ta, tn, meta] = world.src?.fir || await Promise.all([tl('fir_a.png', 1), tl('fir_n.png'), fetch('assets/baked/fir.json').then(r => r.json())]);
  const P = [], Q = [], list = [];
  const add = (p, s, k) => { const t = meta.trees[k]; P.push(p.x, p.y, p.z, s); Q.push(k, rnd() * 6.283, t.w * s, t.th * s); };
  if (world.pre) { P.push(...world.pre.trees.P); Q.push(...world.pre.trees.Q); } else scatter(world.terrain, 0.030, c => c.h >= 0.35 && c.h <= 6.5 && c.lo[1] > -30, (p, n, grass, path, ao) => { const d = Math.hypot(p.x - pathX(p.z), p.z + 14); if (n.y < 0.70 || p.y < CLOUD_TOP - 4 || d < 26) return; const pdx = p.x - pathX(p.z); if (p.z > -232 && p.z < 60 && Math.abs(pdx) < 7 && Math.abs(p.y - pathY(p.z)) < 16) return; if (p.z < -192 && p.z > -240 && pdx > 0 && p.x < 80) return; /* 日の出を隠さない */ if (p.x > 84 && p.x < 119 && p.z < -224 && p.z > -262) return; if (p.y < 8 && p.x < 20 && p.x > pathX(p.z) + 1 && d < 60) return; if (rnd() > 0.55 + 0.6 * patch(p.x, p.z, 0.09, 1)) return; list.push([p.x, p.y - 0.4, p.z]); }); list.sort((a, b) => Math.hypot(a[0], a[2] + 14) - Math.hypot(b[0], b[2] + 14)).forEach(a => add(V3(...a), rr(0.75, 1.6), rnd() * 3 | 0));
  const n = P.length / 4; if (!n) return 0; if (world.rec) world.rec.trees = { P, Q };
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 4)); g.instanceCount = n;
  const uniforms = { fA: { value: ta }, fN: { value: tn } };
  const vs = `in vec4 iP; in vec4 iQ; out vec3 vP; out vec2 vU; flat out vec4 vI; flat out vec3 vX; out vec4 vL; void main(){
    #ifdef SHADOW_PASS
      vec3 f=normalize(vec3(uSunDir.x,0.0,uSunDir.z));
    #else
      vec3 f=normalize(vec3(cameraPosition.x-iP.x,0.0,cameraPosition.z-iP.z));
    #endif
    vec3 X=vec3(f.z,0.0,-f.x); vec3 p=iP.xyz+X*position.x*iQ.z+vec3(0,1,0)*(position.y*iQ.w-0.1*iP.w); float g=textureLod(uNoise2,iP.xz*0.02-uWind.xz*uTime*0.05,0.0).r; p+=vec3(uWind.x,0,uWind.z)*position.y*position.y*(g-0.4)*0.5;
    float a=atan(f.x,f.z)-iQ.y; float v=a/6.2831853*8.0; float i=floor(v), fr=v-i; vI=vec4(mod(i,8.0),mod(i+1.0,8.0),fr,iQ.x); vX=X; vP=p; vL=lightVol(p+vec3(0,2.5,0)); vU=vec2(position.x+0.5,1.0-position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`;
  const cell = `vec2 cu(float v){ return vec2((v+clamp(vU.x,0.004,0.996))/8.0,(vI.w+clamp(vU.y,0.002,0.998))/3.0); }`;
  const mat = litMaterial({ vs, uniforms, side: THREE.DoubleSide, fs: `in vec3 vP; in vec2 vU; flat in vec4 vI; flat in vec3 vX; in vec4 vL; uniform sampler2D fA,fN; ${cell}
    void main(){ vec2 u=cu(smoothstep(0.3,0.7,vI.z)>ign(gl_FragCoord.xy+19.0)?vI.y:vI.x); vec2 gx=dFdx(vU)*vec2(0.125,0.3333)*exp2(uLodBias), gy=dFdy(vU)*vec2(0.125,0.3333)*exp2(uLodBias); vec4 n=textureGrad(fN,u,gx,gy); if(n.b<0.30) discard; vec3 alb=textureGrad(fA,u,gx,gy).rgb; alb=mix(vec3(lum(alb)),alb,0.68)*vec3(0.82,0.80,0.78);
      vec3 f=vec3(-vX.z,0.0,vX.x), V=normalize(cameraPosition-vP); vec2 t=n.xy*2.0-1.0; vec3 N=normalize(vX*t.x+vec3(0,1,0)*(t.y+0.25)+f*sqrt(max(0.0,1.0-dot(t,t)))); N=normalize(N+vX*(vU.x-0.5)*1.2);
      vec4 vol=vL; float sh=smoothstep(0.25,0.75,vol.g); vec3 c1=(uShadowM1*vec4(vP+uSunDir*1.5,1.0)).xyz; if(max(abs(c1.x-0.5),abs(c1.y-0.5))<0.48) sh=pcf(uShadow1,c1,uShadowP.z,ign(gl_FragCoord.xy)*6.28,3);
      Surf s=Surf(alb,N,0.8,mix(0.5,1.0,1.0-vU.y*0.6),0.30,0.3); outColor=vec4(shade(s,vP,V,N,vol,sh),1.0); }` });
  const dep = depthMaterial({ vs, uniforms, side: THREE.DoubleSide, fs: `in vec2 vU; flat in vec4 vI; uniform sampler2D fN; ${cell} void main(){ if(texture(fN,cu(vI.x)).b<0.35) discard; }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.userData.depth = dep; m.matrixAutoUpdate = false; group.add(m); return n;
}

// ---------------------------------------------------------------- 大瀑布
function buildFalls(group) {
  const NX = 90, NY = 72, n = V3(FALLS_N[0], 0, FALLS_N[1]), s = V3(FALLS_N[1], 0, -FALLS_N[0]);
  const make = (k, off, sd) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const a = (i / NX * 2 - 1), T = j / NY; let h, out; // 落ち口の手前は水平に流れ、縁から放物線で落ちる
      if (j < 6) { h = -0.35 * (1 - j / 6); out = -14 + j / 6 * 7; } else { const q = (j - 6) / (NY - 6); h = q * q * 104; out = -7 + 1.75 * Math.sqrt(h) * k + (1.7 * Math.sin(a * 5.3 + sd) + 1.0 * Math.sin(a * 13.7 + sd * 2.1) + 0.5 * Math.sin(a * 31 + sd * 3.3)) * Math.min(1, h / 14) + 2.2 * Math.min(1, h / 22); }
      const w = FALLS.w * (0.80 + 0.10 * T) * a + Math.sin(a * 9 + sd) * 0.7, y = FALLS.y + 0.6 - h, p = V3(FALLS.x, y, FALLS.z).addScaledVector(n, out + off).addScaledVector(s, w); pos.push(p.x, p.y, p.z); uv.push(a, Math.max(0, h));
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const q = j * (NX + 1) + i; idx.push(q, q + 1, q + NX + 1, q + 1, q + NX + 2, q + NX + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // 1 枚目は奥行きだけを書く。後ろの岩の陰(AO)や霧が、水の濃い所に透けないようにするため
  [[0.62, -0.5, 1.0, 0.0], [0.62, -0.5, 1.0, 0.0], [1.0, 0.0, 0.85, 3.7], [1.32, 0.6, 0.55, 8.1]].forEach(([k, off, dens, sd], i) => {
    const mat = litMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: !i, colorWrite: !!i, defines: i ? {} : { DEPTH_ONLY: 1 }, uniforms: { uD: { value: dens }, uS: { value: sd } }, vs: 'out vec3 vP; out vec3 vN; out vec2 vU; void main(){ vP=position; vN=normal; vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fs: `in vec3 vP; in vec3 vN; in vec2 vU; uniform float uD,uS;
      void main(){ float h=max(vU.y,0.0), tf=sqrt(h*0.204); // 落下にかかった時間。模様を時間の座標で流すと自然に加速して伸びる
        float u=tf*0.36-uTime*0.36, low=sat(h/80.0);
        // 落ちるほど左右に乱れ、まっすぐな縞にならないようにする
        float x=vU.x + (textureLod(uNoise2,vec2(vU.x*0.55+uS,u*0.22),0.0).r-0.5)*(0.02+0.16*low) + (textureLod(uNoise2,vec2(vU.x*2.1+uS,u*0.6),0.0).g-0.5)*(0.006+0.05*low);
        // 落ち口の岩で分かれた、太い流れと薄い流れ(場所ごとに決まっている)
        float s1=textureLod(uNoise2,vec2(x*0.31+uS*0.11,0.37),0.0).r, s2=textureLod(uNoise2,vec2(x*1.07+uS*0.17,0.71),0.0).g, s3=textureLod(uNoise2,vec2(x*3.3+uS*0.23,0.13),0.0).b;
        float th=s1*0.95+s2*0.62+s3*0.26-0.915; th=mix(max(th,0.40),th,smoothstep(3.0,18.0,h)); // 落ち口では水が途切れない
        // 塊になって落ちる水。大きな塊ほどはっきり、細かな筋は薄く
        float a=textureLod(uNoise2,vec2(x*0.95+uS,u*0.62),0.0).r, b=textureLod(uNoise2,vec2(x*2.7+a*0.22,u*1.45),0.0).g, c=textureLod(uNoise2,vec2(x*7.0+b*0.18,u*3.1),0.0).b, e=textureLod(uNoise2,vec2(x*17.0+c*0.1,u*5.5),0.0).r;
        float cl=(a-0.5)*1.05+(b-0.5)*0.80+(c-0.5)*0.50+(e-0.5)*0.26;
        float edge=1.0-smoothstep(0.62,1.0,abs(vU.x)+(b-0.5)*0.30+(s2-0.5)*0.35);
        float q=0.52+th*1.15+cl*mix(0.75,1.15,low)-(1.0-edge)*0.9+0.10*low;
        float al=smoothstep(0.18,mix(0.62,0.95,low),q); al*=smoothstep(102.0,66.0,h)*smoothstep(0.0,0.7,h);
        #ifdef DEPTH_ONLY
        if(al<0.24) discard; outColor=vec4(0.0); return;
        #endif
        vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(dot(N,V)<0.0) N=-N; vec4 vol=lightVol(vP+vec3(4.0,2.0,3.0)); float sh=smoothstep(0.15,0.7,vol.g);
        float rel=sat(0.50+cl*0.95+th*0.35), nl=dot(N,uSunDir)*0.5+0.5, ph=hg(dot(-V,uSunDir),0.55);
        vec3 col=vec3(0.86,0.91,0.94)*(uSunCol*sh*(nl*0.24+ph*0.55)*mix(0.22,1.35,rel)+irradiance(vec3(0,1,0))*uAmb*vol.r*mix(0.13,0.66,rel));
        outColor=vec4(col,sat(al*uD)); }` });
    const m = new THREE.Mesh(make(k, off, sd), mat); m.renderOrder = 20 + i; m.frustumCulled = false; group.add(m);
  });
}

export async function populate(world, step, no = new Set()) { // no: 開発時に外す要素
  const g = new THREE.Group(); world.scene.add(g); const T = world.terrain, terrA = [T.uniforms.tA.value, T.uniforms.tN.value], uMean = T.uniforms.uMean.value;
  const pre = world.pre, [pack, rA, rN, pA, pN, prA, prN] = world.src?.sets || await Promise.all([step(loadPack('models.bin')), step(loadTexArray('rocks_a.bin', 4)), step(loadTexArray('rocks_n.bin', 4)), loadTexArray('plants_a.bin', 2), loadTexArray('plants_n.bin', 1), loadTexArray('props_a.bin', 4), loadTexArray('props_n.bin', 4)]);
  const info = {}, col = world.collider, means = rA.userData.means, names = rA.userData.layers;
  seed = 11; world.insts = [];
  // --- 転石
  const mossSets = [[0, 'rock_moss_set_01', 6], [1, 'rock_moss_set_02', 7]].map(([l, n, c]) => { const mats = rockMats(l, rA, rN, terrA, uMean, means[n], { moss: 1, keep: 0.5 }); return Array.from({ length: c }, (_, i) => new Instances(world, g, pack, `${n}.${i}`, mats, [4, 12, 38, 190], 75)); }).flat();
  seed = 21; let nr = 0; const rk = !pre && !no.has('rocks');
  const putRock = (p, n, s, sink = 0.25) => { const r = mossSets[rnd() * mossSets.length | 0], q = yawQ(rnd() * 6.283, n.clone().lerp(V3(0, 1, 0), 0.5)), sc = V3(s * rr(0.8, 1.2), s * rr(0.75, 1.1), s * rr(0.8, 1.2)), hh = (r.e.hi[1] - r.e.lo[1]) / 2 * sc.y; if (s > 0.2) sink = Math.max(sink, 0.36); const c = p.clone().addScaledVector(n, hh * (1 - 2 * sink)); const m = r.add(c, q, sc); nr++; if (s > 0.28) { const e = r.e, k = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeScale((e.hi[0] - e.lo[0]) * 0.46, (e.hi[1] - e.lo[1]) * 0.46, (e.hi[2] - e.lo[2]) * 0.46)).invert(); col.solids.push({ inv: k.elements, r: Math.min(e.hi[0] - e.lo[0], e.hi[1] - e.lo[1]) * 0.46 * s }); } };
  if (rk) scatter(T, 2.6, near(0.21, -234, 106), (p, n, grass, path, ao) => {
    if (n.y < 0.66) return; const dx = (p.x - pathX(p.z)) * (p.z < -95 ? -1 : 1), e = Math.abs(dx), on = Math.abs(p.y - pathY(p.z)) < 1.2; if (on && e < 0.75) { if (rnd() < 0.10) putRock(p, n, rr(0.025, 0.06), 0.35); return; }
    const foot = dx < -0.9 && ao < 0.86; if (rnd() < (foot ? 0.34 : 0.10)) { let s = Math.pow(rnd(), 2.6) * (foot && on ? 0.42 : 0.16) + 0.04; if (s > 0.09 && Math.abs(dx) < 13 && [0, 1, 2, 3].some(i => col.dist(p.x + Math.cos(i * 1.571) * s, p.y - 0.12, p.z + Math.sin(i * 1.571) * s) > 0.04)) s = 0.07; putRock(p, n, s); } // 端からはみ出す所には小石だけ
  });
  // 道の外縁の大きめの岩(構図の手前に置く)
  if (pre) col.solids.push(...pre.solids); else for (const [z, dx, s, a] of [[19.2, 2.35, 0.55, 0.2], [18.4, 2.7, 0.34, 0.1], [11.0, 2.5, 0.42, 0.3], [2.5, 2.3, 0.62, 0.2], [1.4, 2.2, 0.30, 0.1], [-9.0, 2.4, 0.50, 0.2], [-22.0, 2.5, 0.66, 0.2], [-23.6, 2.3, 0.30, 0.2], [-37.0, 2.3, 0.52, 0.2]]) { const x = pathX(z) + dx; const y = groundAt(T, x, z, pathY(z) + 1.2, pathY(z) - 1.0); if (y !== null) putRock(V3(x, y, z), V3(a, 1, 0).normalize(), s, 0.3); }
  mossSets.forEach(m => m.finish()); info.rocks = nr;

  // --- 草と植物
  seed = 31; if (!no.has('grass')) info.grass = buildGrass(world, g);
  const plantSet = (pre, layer, dist, opt) => { const mats = plantMats(layer, pA, pN, opt); return Object.keys(pack.meta.meshes).filter(k => k.startsWith(pre)).map(k => new Instances(world, g, pack, k, mats, [6, 20, 120], dist)); };
  const fern = plantSet('fern_02', 0, 40, { sway: 0.22, tint: [0.74, 0.72, 0.68] }), shrub = plantSet('shrub_03', 1, 34, { sway: 0.4, tint: [0.62, 0.75, 0.9] }), gm1 = plantSet('grass_medium_01.', 2, 18, { sway: 0.6, tint: [0.80, 0.90, 0.80] }), gm2 = plantSet('grass_medium_02', 3, 18, { sway: 0.6, tint: [0.75, 0.72, 0.62] }), cel = plantSet('celandine_01', 4, 16, { sway: 0.2, tint: [0.75, 0.85, 0.7] }), per = plantSet('periwinkle_plant', 5, 22, { sway: 0.35, tint: [1.0, 0.95, 1.0] });
  const pick = a => a[rnd() * a.length | 0], put = (a, p, n, s, k = 0.4) => pick(a).add(V3(p.x, p.y - 0.02 - 0.22 * (1 - n.y) * s, p.z), yawQ(rnd() * 6.283, V3(0, 1, 0).lerp(n, k)), s);
  let np = 0; const plant = (p, n, grass, path, ao, gn) => {
    if (n.y < 0.55 || gn.y < 0.55 || path > 0.30) return; if (inTarn(p)) return; const dx = (p.x - pathX(p.z)) * (p.z < -95 ? -1 : 1), e = Math.abs(dx); if (e > 14 || (e < 0.8 && Math.abs(p.y - pathY(p.z)) < 1)) return; const r = rnd(), k = grass, pt = patch(p.x, p.z, 0.8, 4); np++;
    if (r < 0.10 * (dx < 0 ? 1.8 : 0.5) * (ao < 0.92 ? 1.4 : 0.6)) put(fern, p, n, rr(0.55, 1.15), 0.3);
    else if (r < 0.22 && k > 0.3) put(shrub, p, n, rr(1.0, 1.9));
    else if (r < 0.50 && k > 0.25) put(gm1, p, n, rr(1.1, 1.8));
    else if (r < 0.66 && k > 0.2) put(gm2, p, n, rr(0.9, 1.5));
    else if (r < 0.90 && pt > 0.5 && gn.y > 0.82) put(cel, p, n, rr(0.8, 1.3));
    else if (r < 0.80 && pt < -0.7 && gn.y > 0.82) put(per, p, n, rr(0.8, 1.2)); else np--;
  };
  if (!pre && !no.has('plants')) { scatter(T, 5, near(0.21), plant); }  [fern, shrub, gm1, gm2, cel, per].flat().forEach(m => m.finish()); info.plants = np; instanceUpdater(world);
  seed = 41; if (!no.has('trees')) info.trees = await buildTrees(world, g);
  if (!no.has('falls')) buildFalls(g);
  if (!no.has('birds')) info.birds = buildBirds(g);
  if (!no.has('bridge')) info.bridge = buildBridge(world, g, prA, prN).tris;
  if (!no.has('water')) buildWater(world, g, world.pipe); world.info = info;
}
