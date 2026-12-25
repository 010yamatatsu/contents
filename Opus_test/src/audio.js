// 音。すべて Web Audio で波形から合成する(録音素材は使わない)。場所に応じて混ぜ方・響き・方向を変える
import { pathX, FALLS, FALLS_FOOT, BRIDGE, onBridge, streamX, streamY } from './world/layout.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 乱数。書き出しのときは種を決め、何度書き出しても同じ音にする(0 で元に戻す)
let rand = Math.random; export const seedAudio = n => { let s = n; rand = n ? () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } : Math.random; };
export class Sound {
  constructor(ctx) {
    this.c = ctx || new AudioContext(); const c = this.c, now = c.currentTime; this.t = 0; this.nextBird = 3; this.nextDrip = 1; this.nextCreak = 1; this.nextStone = 9; this.rec = {}; this.old = [];
    const master = this.master = this.gain(0); const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.25; master.connect(lim); lim.connect(c.destination);
    this.dry = this.gain(1, master); this.wetCave = this.gain(0, master); this.wetOpen = this.gain(0, master);
    this.send = this.gain(1); const rc = c.createConvolver(); rc.buffer = this.impulse(3.4, 1.9, 2600); this.send.connect(rc); rc.connect(this.wetCave); const ro = c.createConvolver(); ro.buffer = this.impulse(2.6, 1.5, 1700, [0.19, 0.31, 0.52, 0.83]); this.send.connect(ro); ro.connect(this.wetOpen);
    this.noise = { white: this.noiseBuf(6, 0), pink: this.noiseBuf(9, 1), brown: this.noiseBuf(11, 2) };

    // --- 風: 低いうなり、中域のざわめき、岩角を切る細い音。強さは同じ突風に連動させる
    this.wind = this.gain(0, this.dry); this.windLo = this.band('brown', 'lowpass', 260, 0.4, this.gain(0.55, this.wind)); this.windMid = this.band('pink', 'bandpass', 520, 0.7, this.gain(0.46, this.wind)); this.whistle = [[690, 9], [1030, 12]].map(([f, q]) => this.band('pink', 'bandpass', f, q, this.gain(0.0, this.wind)));
    // --- 草のそよぎ(左右で別の音)
    this.leaf = this.gain(0, this.dry); this.leafs = [-0.7, 0.7].map((p, i) => this.band('white', 'bandpass', 3600 + i * 700, 0.55, this.pan(p, this.gain(0.10, this.leaf)), i * 1.7));
    // --- 大瀑布: 腹に響く低音と、しぶきの高音。遠いほど高音が落ちる
    this.fallPan = this.panner(FALLS_FOOT[0], FALLS.y - 30, FALLS_FOOT[1]); this.fall = this.gain(0, this.fallPan); this.fallLo = this.band('brown', 'lowpass', 170, 0.5, this.gain(0.80, this.fall)); this.fallHi = this.band('pink', 'lowpass', 1600, 0.3, this.gain(1.05, this.fall), 2.2); this.fallHi2 = this.band('white', 'highpass', 2600, 0.3, this.gain(0.10, this.fall), 1.1);
    // --- 洞窟の流れ: さらさらした音に、泡のはじける音を重ねる
    this.brookPan = this.panner(0, 0, 60); this.brook = this.gain(0, this.brookPan); this.band('pink', 'bandpass', 950, 0.6, this.gain(0.35, this.brook)); this.band('white', 'bandpass', 2900, 0.8, this.gain(0.07, this.brook), 0.8); this.brook.connect(this.send);
    // --- 洞窟の空気の低い共鳴
    this.hum = this.gain(0, this.dry); for (const f of [47, 71, 94.5]) this.band('brown', 'bandpass', f, 14, this.gain(1.6, this.hum), f * 0.05);
    this.master.gain.setTargetAtTime(0.85, now, 0.8);
  }
  gain(v, to) { const g = this.c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  pan(p, to) { const n = this.c.createStereoPanner(); n.pan.value = p; n.connect(to); return n; }
  panner(x, y, z) { const p = this.c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 1e5; p.rolloffFactor = 0; p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; p.connect(this.dry); return p; }
  noiseBuf(sec, kind) { // 0 白 1 ピンク 2 ブラウン。つなぎ目を重ねて繰り返しを目立たせない
    const c = this.c, n = sec * c.sampleRate | 0, x = c.sampleRate * 0.4 | 0, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = new Float32Array(n + x); let a = 0, p = [0, 0, 0, 0, 0, 0], e = 0; for (let i = 0; i < n + x; i++) { const w = rand() * 2 - 1; if (kind === 0) d[i] = w * 0.5; else if (kind === 1) { p[0] = 0.99886 * p[0] + w * 0.0555179; p[1] = 0.99332 * p[1] + w * 0.0750759; p[2] = 0.969 * p[2] + w * 0.153852; p[3] = 0.8665 * p[3] + w * 0.3104856; p[4] = 0.55 * p[4] + w * 0.5329522; p[5] = -0.7616 * p[5] - w * 0.016898; d[i] = (p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + w * 0.5362) * 0.11; } else { a = (a + 0.02 * w) / 1.02; d[i] = a * 3.5; } e += d[i] * d[i]; }
      const o = b.getChannelData(ch); for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; o[i] = d[i] * Math.sqrt(k) + (i < x ? d[n + i] * Math.sqrt(1 - k) : 0); } }
    return b;
  }
  band(kind, type, f, q, to, off = 0) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = this.noise[kind]; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(0, off % s.buffer.duration); return { s, b, g: to }; }
  impulse(sec, decay, cut, echoes = null) { // 響き。洞窟は密な残響、峡谷はまばらなこだま
    const c = this.c, n = sec * c.sampleRate | 0, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; let e = Math.exp(-t / decay * 3); if (echoes) { let s = 0.10 * Math.exp(-t * 1.6); for (const q of echoes) { const u = t - q - ch * 0.013; if (u > 0) s += Math.exp(-u * 24) * Math.exp(-q * 1.6); } e = s; } const k = Math.exp(-2 * Math.PI * cut * Math.exp(-t * 0.7) / c.sampleRate); y = y * k + (rand() * 2 - 1) * (1 - k); d[i] = y * e; } let m = 0; for (let i = 0; i < n; i++) m += d[i] * d[i]; m = 1 / Math.sqrt(m); for (let i = 0; i < n; i++) d[i] *= m; } return b;
  }
  set(p, v, k = 0.25) { p.setTargetAtTime(v, this.c.currentTime, k); }

  // 1 回だけ鳴る音の出口(方向つき。wet = 響きへ送る量)
  out(x, y, z, vol, wet) { const p = this.panner(x, y, z), g = this.gain(vol, p), s = this.gain(vol * wet, this.send); const i = this.gain(1); i.connect(g); i.connect(s); this.old.push([this.c.currentTime + 6, p, s]); return i; }
  burst(to, t, kind, type, f, q, a, d, v, f2) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = this.gain(0, to); s.buffer = this.noise[kind]; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d); b.Q.value = q; s.connect(b); b.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(1e-4, t + a + d); s.start(t, rand() * 4); s.stop(t + a + d + 0.05); }
  tone(to, t, f0, f1, a, d, v, type = 'sine') { const c = this.c, o = c.createOscillator(), g = this.gain(0, to); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); o.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(1e-4, t + a + d); o.start(t); o.stop(t + a + d + 0.05); return o; }

  // --- 足音: 地面ごとに、かかと → 小石 → つま先 と粒を重ねる
  surface(p) { const z = p.z; if (onBridge(z)) return 'wood'; const dx = Math.abs(p.x - pathX(z)); if (z > 38 && Math.abs(p.x - streamX(z)) < 0.75 && z < 80) return 'water'; if (z > 44) return 'stone'; if (z < -124 && z > -203) return 'stone'; return dx < 1.05 ? 'gravel' : 'grass'; }
  step(p, speed, land = 0) {
    const t = this.c.currentTime + 0.005, k = this.surface(p), v = (0.58 + 0.13 * Math.min(speed, 5.5)) * (1 + land) * (0.85 + rand() * 0.3), wet = this.caveK * 0.9 + 0.05, o = this.out(p.x, p.y, p.z, v, wet), r = (a, b) => a + (b - a) * rand(); this.rec.step = k;
    if (k === 'gravel') { this.burst(o, t, 'brown', 'lowpass', 190, 0.8, 0.004, 0.075, 0.9); for (let i = 0; i < 9 + land * 8; i++) this.burst(o, t + r(0, 0.13), 'white', 'bandpass', r(1500, 5200), r(2, 7), 0.001, r(0.012, 0.04), r(0.10, 0.34)); this.burst(o, t + 0.01, 'pink', 'bandpass', 900, 0.7, 0.008, 0.11, 0.42); }
    else if (k === 'stone') { this.burst(o, t, 'brown', 'lowpass', 240, 1.0, 0.002, 0.06, 1.0); this.burst(o, t, 'pink', 'bandpass', r(1300, 1900), 1.6, 0.001, 0.035, 0.55); this.burst(o, t + 0.05, 'white', 'bandpass', r(2400, 3600), 1.4, 0.012, 0.05, 0.12); }
    else if (k === 'wood') { this.tone(o, t, r(150, 185), 95, 0.002, 0.13, 0.42); this.tone(o, t, r(330, 420), 260, 0.001, 0.055, 0.16, 'triangle'); this.burst(o, t, 'pink', 'bandpass', r(700, 1000), 2.2, 0.001, 0.05, 0.55); if (rand() < 0.35) this.creak(p, 0.5); }
    else if (k === 'water') { this.burst(o, t, 'pink', 'bandpass', 700, 0.8, 0.01, 0.20, 0.7, 1700); for (let i = 0; i < 6; i++) this.tone(o, t + r(0.02, 0.2), r(500, 1100), r(1200, 2100), 0.004, r(0.03, 0.07), r(0.03, 0.08)); }
    else { this.burst(o, t, 'brown', 'lowpass', 150, 0.7, 0.006, 0.09, 0.8); this.burst(o, t + 0.01, 'white', 'bandpass', r(2500, 3400), 0.7, 0.03, 0.12, 0.20); this.burst(o, t + 0.09, 'white', 'bandpass', r(3500, 4600), 0.8, 0.02, 0.07, 0.09); }
  }
  land(p, vy) { this.step(p, 3, Math.min(1.4, Math.abs(vy) * 0.22)); }
  creak(p, k = 1) { const t = this.c.currentTime + 0.02, o = this.out(p.x + (rand() - 0.5) * 8, p.y + 0.5, p.z + (rand() - 0.5) * 12, 0.10 * k, 0.05), b = this.c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 480 + rand() * 500; b.Q.value = 5; b.connect(o); let u = t; const n = 10 + rand() * 16 | 0, f = 0.013 + rand() * 0.016; for (let i = 0; i < n; i++) { this.burst(b, u, 'white', 'bandpass', 620 + i * 14, 3, 0.0006, 0.010, 2.0); u += f * (0.75 + rand() * 0.5) * (1 + 0.6 * Math.abs(i / n - 0.5)); } }
  drip(p) { const a = rand() * 6.28, d = 2 + rand() * 8, t = this.c.currentTime + 0.02, f = 900 + rand() * 1500, o = this.out(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d, 0.16 / (1 + d * 0.12), 1.6); this.tone(o, t, f, f * 1.55, 0.002, 0.045, 0.5); this.tone(o, t + 0.035 + rand() * 0.03, f * 1.25, f * 2.1, 0.002, 0.03, 0.22); }
  // --- 鳥: 小鳥のさえずり(谷側の木)と、猛禽の長い声(上空)
  bird(p, high) {
    const t0 = this.c.currentTime + 0.05, R = rand, a = R() * 6.28, c = this.c;
    if (high && R() < 0.42) { const o = this.out(p.x + Math.cos(a) * 70, p.y + 45, p.z + Math.sin(a) * 70, 0.12, 1.1); let t = t0; for (let k = 0, n = 1 + (R() * 2 | 0); k < n; k++) { const f = 2300 + R() * 500, q = c.createOscillator(), m = c.createOscillator(), mg = this.gain(55), g = this.gain(0, o); q.type = 'triangle'; q.frequency.setValueAtTime(f * 0.86, t); q.frequency.linearRampToValueAtTime(f, t + 0.10); q.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.95); m.frequency.value = 31; m.connect(mg); mg.connect(q.frequency); q.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.06); g.gain.setValueAtTime(0.45, t + 0.45); g.gain.exponentialRampToValueAtTime(1e-4, t + 1.0); q.start(t); m.start(t); q.stop(t + 1.1); m.stop(t + 1.1); t += 1.3 + R() * 0.5; } this.rec.bird = 'raptor'; return; }
    const o = this.out(p.x + Math.cos(a) * 24, p.y + 6 + R() * 8, p.z + Math.sin(a) * 24, 0.09 + R() * 0.07, 0.8), base = 2900 + R() * 1700, kind = R() * 3 | 0; let t = t0; this.rec.bird = 'song' + kind;
    for (let phrase = 0, m = 1 + (R() * 3 | 0); phrase < m; phrase++) { const n = 3 + (R() * 6 | 0); for (let i = 0; i < n; i++) { const f = base * (kind === 0 ? 1 + 0.16 * Math.sin(i * 2.1) : kind === 1 ? 1.25 - i * 0.05 : (i % 2 ? 1.22 : 0.94)), d = kind === 1 ? 0.045 : 0.07 + R() * 0.05; this.tone(o, t, f * (kind === 2 ? 1 : 0.88), f * (kind === 1 ? 0.78 : 1.12), 0.008, d, 0.5); this.tone(o, t, f * 2 * 0.88, f * 2.2, 0.008, d * 0.7, 0.05); t += d + (kind === 1 ? 0.02 : 0.035 + R() * 0.05); } t += 0.28 + R() * 0.5; }
  }

  // 毎フレーム。p: 耳の位置 f: 向き
  update(dt, p, f, up) {
    const c = this.c, z = p.z, L = c.listener, now = c.currentTime; this.t += dt; if (c.state !== 'running' && !this.offline) return;
    while (this.old.length && this.old[0][0] < now) { const [, a, b] = this.old.shift(); a.disconnect(); b.disconnect(); } // 鳴り終えた音を片付ける(音の時刻で数えるので、書き出しの速さに左右されない)
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = up.x; L.upY.value = up.y; L.upZ.value = up.z; } else if (L.setPosition) { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, up.x, up.y, up.z); } // Firefox は古い書き方だけ
    const cave = this.caveK = ss(37, 50, z), br = ss(BRIDGE.z0 + 5, BRIDGE.z0 - 8, z) * ss(BRIDGE.z1 - 5, BRIDGE.z1 + 8, z), climb = ss(-124, -138, z) * ss(-204, -188, z), top = ss(-186, -208, z), T = this.t;
    const gust = clamp(0.5 + 0.32 * Math.sin(T * 0.31) + 0.22 * Math.sin(T * 0.53 + 1.7) + 0.16 * Math.sin(T * 1.13 + 0.4)), expo = 0.30 + 0.30 * br + 0.20 * top + 0.05 * climb;
    this.set(this.wind.gain, (1 - cave * 0.93) * expo * (0.45 + 0.75 * gust)); this.set(this.windLo.b.frequency, 170 + 200 * gust + 160 * br); this.set(this.windMid.b.frequency, 360 + 420 * gust + 120 * top); this.whistle.forEach((w, i) => { this.set(w.g.gain, 0.42 * Math.max(0, gust - 0.52) * (br * 0.9 + top + 0.15)); this.set(w.b.frequency, [690, 1030][i] * (0.92 + 0.22 * gust)); });
    this.set(this.leaf.gain, (1 - cave) * (1 - br) * (0.25 + gust) * (1 - 0.6 * climb)); this.leafs.forEach((l, i) => this.set(l.b.frequency, 3000 + 1500 * gust + i * 700));
    const fd = Math.hypot(p.x - FALLS_FOOT[0], (p.y - FALLS.y + 30) * 0.7, p.z - FALLS_FOOT[1]), fv = Math.pow(58 / (58 + fd), 1.35) * 1.05 * (1 - 0.90 * cave) * (1 - 0.35 * top) * (z < -124 ? 0.80 : 1); this.set(this.fall.gain, fv); this.set(this.fallHi.b.frequency, clamp(260000 / (fd + 25), 700, 4200) * (1 - 0.75 * cave)); this.set(this.fallHi2.g.gain, 0.16 * clamp(1 - fd / 190) * (1 - cave));
    const bz = clamp(z, 40, 82), bx = streamX(bz), bd = Math.hypot(p.x - bx, p.y - streamY(bz), z - bz); this.set(this.brook.gain, 1.7 / (1 + bd * 0.42) * ss(24, 40, z)); this.set(this.brookPan.positionX, bx); this.set(this.brookPan.positionY, streamY(bz)); this.set(this.brookPan.positionZ, bz);
    this.set(this.hum.gain, cave * 0.42); this.set(this.wetCave.gain, cave * 0.85); this.set(this.wetOpen.gain, (1 - cave) * 0.55);
    // --- ときどき鳴る音
    if (cave > 0.5 && (this.nextDrip -= dt) < 0) { this.drip(p); this.nextDrip = 0.35 + rand() * 1.9; }
    if (cave < 0.3 && (this.nextBird -= dt) < 0) { this.bird(p, z < -60 || rand() < 0.2); this.nextBird = (top > 0.5 ? 3.2 : 2.6) + rand() * (br > 0.5 ? 9 : 5.5); }
    if (br > 0.4 && (this.nextCreak -= dt) < 0) { this.creak(p, 0.6 + gust * 0.8); this.nextCreak = 0.9 + rand() * 3.0; }
    this.rec.mix = { cave, br, top, wind: (1 - cave * 0.93) * expo * (0.45 + 0.75 * gust), fall: fv, brook: 1.7 / (1 + bd * 0.42) * ss(24, 40, z) };
  }
  ending(a, b) { const g = this.master.gain; g.setValueAtTime(0.85, a); g.linearRampToValueAtTime(0, b); } // 映像の最後の暗転に合わせて消す
  mute(on) { this.set(this.master.gain, on ? 0 : 0.85, 0.15); }
}
