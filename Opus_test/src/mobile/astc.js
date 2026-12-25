// ASTC(スマホの GPU がそのまま読める圧縮形式)のうち、このフォルダで使う範囲(1 分割・直接指定の色)の復号。
// ASTC に対応していない機器(ほとんどの PC)でスマホ版を開いたときに使う。圧縮する側は tools/astc_enc.js

// 量子化の段数 → [3 進の桁, 5 進の桁, 2 進の桁数]
export const LEVELS = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 192, 256];
export const kind = n => { for (let b = 0; b < 9; b++) { if (n === 1 << b) return [0, 0, b]; if (n === 3 << b) return [1, 0, b]; if (n === 5 << b) return [0, 1, b]; } throw new Error('段数 ' + n); };
export const iseBits = (count, n) => { const [t, q, b] = kind(n); return count * b + (t ? Math.ceil(8 * count / 5) : 0) + (q ? Math.ceil(7 * count / 3) : 0); };

export function trits(T) {
  const b = i => T >> i & 1; let C, t0, t1, t2, t3, t4;
  if ((T >> 2 & 7) === 7) { C = (T >> 5 & 7) << 2 | T & 3; t4 = t3 = 2; } else { C = T & 31; if ((T >> 5 & 3) === 3) { t4 = 2; t3 = b(7); } else { t4 = b(7); t3 = T >> 5 & 3; } }
  const c = i => C >> i & 1;
  if ((C & 3) === 3) { t2 = 2; t1 = c(4); t0 = c(3) << 1 | (c(2) & (c(3) ^ 1)); } else if ((C >> 2 & 3) === 3) { t2 = 2; t1 = 2; t0 = C & 3; } else { t2 = c(4); t1 = C >> 2 & 3; t0 = c(1) << 1 | (c(0) & (c(1) ^ 1)); }
  return [t0, t1, t2, t3, t4];
}
export function quints(Q) {
  const b = i => Q >> i & 1; let C, q0, q1, q2;
  if ((Q >> 1 & 3) === 3 && (Q >> 5 & 3) === 0) { const n = b(0) ^ 1; return [4, 4, b(0) << 2 | (b(4) & n) << 1 | (b(3) & n)]; }
  if ((Q >> 1 & 3) === 3) { q2 = 4; C = (Q >> 3 & 3) << 3 | (~(Q >> 5) & 3) << 1 | b(0); } else { q2 = Q >> 5 & 3; C = Q & 31; }
  if ((C & 7) === 5) { q1 = 4; q0 = C >> 3 & 3; } else { q1 = C >> 3 & 3; q0 = C & 7; }
  return [q0, q1, q2];
}
export const TPOS = [[0, 2], [2, 2], [4, 1], [5, 2], [7, 1]], QPOS = [[0, 3], [3, 2], [5, 2]]; // 値ごとに挟まる桁の位置と数
const TT = Array.from({ length: 256 }, (_, i) => trits(i)), QT = Array.from({ length: 128 }, (_, i) => quints(i));

const bits = (d, p, n) => { let v = 0; for (let i = 0; i < n; i++, p++) v |= (d[p >> 3] >> (p & 7) & 1) << i; return v; };
function readISE(d, p, count, n, out) {
  const [t, q, b] = kind(n);
  if (!t && !q) { for (let i = 0; i < count; i++, p += b) out[i] = bits(d, p, b); return; }
  const G = t ? 5 : 3, P = t ? TPOS : QPOS; for (let s = 0; s < count; s += G) { let X = 0; const k = Math.min(G, count - s); for (let i = 0; i < k; i++) { out[s + i] = bits(d, p, b); p += b; X |= bits(d, p, P[i][1]) << P[i][0]; p += P[i][1]; } const v = t ? TT[X] : QT[X]; for (let i = 0; i < k; i++) out[s + i] |= v[i] << b; }
}
// 段数ごとの、符号 → 実際の値の表。色は 0〜255、重みは 0〜64
const rep = (v, from, to) => { let r = 0, n = to; while (n > 0) { n -= from; r |= n >= 0 ? v << n : v >> -n; } return r; };
export function colorTable(n) {
  const [t, q, b] = kind(n), o = new Uint8Array(n); if (!t && !q) { for (let i = 0; i < n; i++) o[i] = rep(i, b, 8); return o; }
  const C = t ? { 1: 204, 2: 93, 3: 44, 4: 22, 5: 11, 6: 5 }[b] : { 1: 113, 2: 54, 3: 26, 4: 13, 5: 6 }[b];
  for (let v = 0; v < n; v++) { const m = v & (1 << b) - 1, D = v >> b, A = m & 1 ? 511 : 0, x = m >> 1; let B = 0;
    if (t) B = [0, 0, x << 8 | x << 4 | x << 2 | x << 1, x << 7 | x << 2 | x, x << 6 | x, x << 5 | x >> 2, x << 4 | x >> 4][b]; else B = [0, 0, x << 8 | x << 3 | x << 2, x << 7 | x << 1 | x >> 1, x << 6 | x >> 1, x << 5 | x >> 3][b];
    let T = (D * C + B) ^ A; o[v] = A & 0x80 | T >> 2; }
  return o;
}
export function weightTable(n) {
  const [t, q, b] = kind(n), o = new Uint8Array(n);
  for (let v = 0; v < n; v++) { let T; if (!t && !q) T = rep(v, b, 6); else if (!b) T = t ? [0, 32, 63][v] : [0, 16, 32, 47, 63][v]; else { const m = v & (1 << b) - 1, D = v >> b, A = m & 1 ? 127 : 0, x = m >> 1, C = t ? [0, 50, 23, 11][b] : [0, 28, 13][b], B = t ? [0, 0, x << 6 | x << 2 | x, x << 5 | x][b] : [0, 0, x << 6 | x << 1][b]; T = (D * C + B) ^ A; T = A & 0x20 | T >> 2; } o[v] = T > 32 ? T + 1 : T; }
  return o;
}
// 重みの格子の形式(11 桁)
export function blockMode(m) {
  const A = m >> 5 & 3, B = m >> 7 & 3; let R, W, H, dual = m >> 10 & 1, hp = m >> 9 & 1;
  if (m & 3) { R = (m & 3) << 1 | m >> 4 & 1; const k = m >> 2 & 3; if (k === 0) { W = B + 4; H = A + 2; } else if (k === 1) { W = B + 8; H = A + 2; } else if (k === 2) { W = A + 2; H = B + 8; } else if (B & 2) { W = (B & 1) + 2; H = A + 2; } else { W = A + 2; H = (B & 1) + 6; } }
  else { R = (m >> 2 & 3) << 1 | m >> 4 & 1; if (B === 0) { W = 12; H = A + 2; } else if (B === 1) { W = A + 2; H = 12; } else if (B === 2) { W = A + 6; H = (m >> 9 & 3) + 6; dual = hp = 0; } else if (A === 0) { W = 6; H = 10; } else if (A === 1) { W = 10; H = 6; } else return null; }
  if (R < 2) return null; return { W, H, dual, n: (hp ? [10, 12, 16, 20, 24, 32] : [2, 3, 4, 5, 6, 8])[R - 2] };
}
// 格子の重みを画素へ広げる係数。画素ごとに [格子の番号, 係数/16] を 4 組
export function infill(bw, bh, W, H) {
  const o = new Uint8Array(bw * bh * 8), Ds = Math.floor((1024 + (bw >> 1)) / (bw - 1)), Dt = Math.floor((1024 + (bh >> 1)) / (bh - 1));
  for (let t = 0; t < bh; t++) for (let s = 0; s < bw; s++) { const gs = (Ds * s * (W - 1) + 32) >> 6, gt = (Dt * t * (H - 1) + 32) >> 6, js = gs >> 4, fs = gs & 15, jt = gt >> 4, ft = gt & 15, v = js + jt * W, d = (fs * ft + 8) >> 4, c = ft - d, b = fs - d, a = 16 - fs - ft + d; o.set([v, a, b ? v + 1 : v, b, c ? v + W : v, c, d ? v + W + 1 : v, d], (t * bw + s) * 8); }
  return o;
}
const cache = new Map(), memo = (k, f) => { let v = cache.get(k); if (!v) cache.set(k, v = f()); return v; };
const colorLevel = (count, room) => memo(`l${count},${room}`, () => { let n = 0; for (const l of LEVELS) if (l >= 6 && iseBits(count, l) <= room) n = l; return n; });

const REV = Uint8Array.from({ length: 256 }, (_, i) => { let r = 0; for (let k = 0; k < 8; k++) r |= (i >> k & 1) << 7 - k; return r; });
const cv = new Uint8Array(8), wv = new Uint8Array(72), rv = new Uint8Array(16), W0 = new Uint8Array(144), W1 = new Uint8Array(144);
// 1 ブロックを out[o..] へ(RGBA、1 行の長さ stride バイト)
export function decodeBlock(d, bw, bh, srgb, out, o, stride, wMax = bw, hMax = bh) {
  const m = d[0] | (d[1] & 7) << 8, M = memo('m' + m, () => blockMode(m)); if (!M || (d[1] >> 3 & 3)) throw new Error('使っていない形式のブロック');
  const cem = d[1] >> 5 | (d[2] & 1) << 3, nc = cem === 12 ? 8 : 6, nw = M.W * M.H * (M.dual + 1), wb = iseBits(nw, M.n); if (cem !== 12 && cem !== 8) throw new Error('使っていない色の形式');
  const lv = colorLevel(nc, 111 - wb - (M.dual ? 2 : 0)), ct = memo('c' + lv, () => colorTable(lv)), wt = memo('w' + M.n, () => weightTable(M.n)), F = memo(`f${bw},${bh},${M.W},${M.H}`, () => infill(bw, bh, M.W, M.H));
  readISE(d, 17, nc, lv, cv); for (let i = 0; i < 16; i++) rv[i] = REV[d[15 - i]]; readISE(rv, 0, nw, M.n, wv);
  for (let i = 0; i < nc; i++) cv[i] = ct[cv[i]]; if (nc === 6) cv[6] = cv[7] = 255; for (let i = 0; i < nw; i++) wv[i] = wt[wv[i]];
  let sw = cv[1] + cv[3] + cv[5] < cv[0] + cv[2] + cv[4]; if (sw) throw new Error('使っていない色の並び');
  const ccs = M.dual ? bits(d, 126 - wb, 2) : 4, st = M.dual + 1;
  for (let i = 0, k = 0; i < bw * bh; i++, k += 8) { W0[i] = (wv[F[k] * st] * F[k + 1] + wv[F[k + 2] * st] * F[k + 3] + wv[F[k + 4] * st] * F[k + 5] + wv[F[k + 6] * st] * F[k + 7] + 8) >> 4; if (M.dual) W1[i] = (wv[F[k] * 2 + 1] * F[k + 1] + wv[F[k + 2] * 2 + 1] * F[k + 3] + wv[F[k + 4] * 2 + 1] * F[k + 5] + wv[F[k + 6] * 2 + 1] * F[k + 7] + 8) >> 4; }
  for (let c = 0; c < 4; c++) { const W = c === ccs ? W1 : W0, a = cv[c * 2] << 8 | (srgb ? 128 : cv[c * 2]), b = cv[c * 2 + 1] << 8 | (srgb ? 128 : cv[c * 2 + 1]); for (let y = 0; y < hMax; y++) for (let x = 0; x < wMax; x++) { const w = W[y * bw + x]; out[o + y * stride + x * 4 + c] = (a * (64 - w) + b * w + 32) >> 14; } }
}
// 1 段分(複数枚)を RGBA8 に戻す
export function decodeLayers(data, size, layers, bw, bh, srgb, high = size) { // high: 縦の画素数
  const nx = Math.ceil(size / bw), ny = Math.ceil(high / bh), out = new Uint8Array(size * high * 4 * layers); let p = 0;
  for (let l = 0; l < layers; l++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, p += 16) decodeBlock(data.subarray(p, p + 16), bw, bh, srgb, out, ((l * high + y * bh) * size + x * bw) * 4, size * 4, Math.min(bw, size - x * bw), Math.min(bh, high - y * bh));
  return out;
}
