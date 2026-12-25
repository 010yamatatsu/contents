// スマホ版の描画の設定と、滑らかさを保つための自動調整
import * as THREE from 'three';
import { Pipeline } from '../engine/pipeline.js';

// H: 画面に出す縦の画素数の上限 out: 仕上げ前の解像度(H 比) scale: 本描画の解像度(out 比) tol: 地形の許容誤差 grass: PC の配置に対する草の割合(焼き込みは 0.34 まで) inst: 岩と草花を描く距離
export const MOBILE = {
  high: { H: 810, out: 0.80, scale: 0.75, vol: 0.36, fog: 9, cloud: 16, ao: 1, shadow: 1024, pcf: 4, dof: 0, grass: 0.34, inst: 0.80, aniso: 2, tol: 8, ssr: 16 },
  medium: { H: 720, out: 0.80, scale: 0.70, vol: 0.36, fog: 8, cloud: 13, ao: 1, shadow: 1024, pcf: 3, dof: 0, grass: 0.30, inst: 0.70, aniso: 2, tol: 9, ssr: 12 },
  low: { H: 600, out: 0.80, scale: 0.68, vol: 0.34, fog: 7, cloud: 10, ao: 1, shadow: 1024, pcf: 3, dof: 0, grass: 0.20, inst: 0.58, aniso: 1, tol: 12, ssr: 8 },
};
export const STEPS = [0.72, 0.85, 1, 1.15]; // 自動調整で変える、本描画の解像度の段

export class MobilePipeline extends Pipeline {
  constructor(renderer, tex) {
    super(renderer, tex); const gl = this.gl; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('この端末の GPU は、明るさの幅が広い描画(浮動小数の描き先)に対応していないため動きません');
    // 軽い形式(R11F)に描けない機器では、少し重いが同じ絵になる形式(RGBA16F)を使う
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    this.r11 = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); while (gl.getError()); renderer.resetState();
  }
  rt(w, h, o) { return super.rt(w, h, o.type === THREE.UnsignedInt101111Type && !this.r11 ? { ...o, type: THREE.HalfFloatType, format: THREE.RGBAFormat } : o); }
  // シェーダーを 1 種類ずつ数えながら準備する
  async warmCount(scene, cam, on) {
    const r = this.r, jobs = []; let n = 0; const add = p => { jobs.push(p.then(() => on(++n, jobs.length))); }, seen = new Set(), sw = [];
    r.setRenderTarget(this.main); scene.traverse(o => { if (o.isMesh && !seen.has(o.material)) { seen.add(o.material); add(r.compileAsync(o, cam, scene)); } });
    for (const k in this.m) { if (k === 'dof' && !this.q.dof) continue; this.quad.material = this.m[k]; r.setRenderTarget(k === 'fin' ? null : this.main); add(r.compileAsync(this.fs, this.cam2)); }
    r.setRenderTarget(this.shadows[0].rt); scene.traverse(o => { const d = o.userData.depth; if (o.isMesh && d && !seen.has(d)) { seen.add(d); sw.push([o, o.material]); o.material = d; add(r.compileAsync(o, this.shadows[0].cam, scene)); } }); for (const [o, m] of sw) o.material = m;
    r.setRenderTarget(null); await Promise.all(jobs); return jobs.length;
  }
}

// 実際のコマ数を見て、本描画の解像度を上げ下げする。目標は毎秒 30 コマ以上。余裕があれば細かくする
export class Governor {
  constructor(act) { this.act = act; this.step = 2; this.on = true; this.lockUp = 0; this.penalty = 20; this.clear(); }
  clear(skip = 0.8) { this.sum = 0; this.n = 0; this.good = 0; this.bad = 0; this.skip = skip; }
  // raw: 前のコマからの秒数
  tick(raw, now) {
    if (!this.on || raw > 0.4) return; if (this.skip > 0) { this.skip -= raw; return; } this.sum += raw; this.n++; if (this.sum < 1.2) return;
    const fps = this.fps = this.n / this.sum; this.sum = this.n = 0;
    if (fps < 34) { this.good = 0; if (++this.bad < 2 && fps > 24) return; if (now < this.trial) { this.lockUp = now + this.penalty; this.penalty = Math.min(600, this.penalty * 3); } this.move(-1, fps); }
    else { this.bad = 0; if (fps > 52) { if (++this.good >= 3 && now > this.lockUp) { this.trial = now + 8; this.move(1, fps); } } else this.good = 0; }
  }
  move(d, fps) { const s = this.step + d; if (s < 0 || s >= STEPS.length) { if (this.act.tier(d, fps)) { this.step = d > 0 ? 1 : 2; this.act.scale(STEPS[this.step]); this.clear(2.5); } else this.clear(); return; } this.step = s; this.act.scale(STEPS[s]); this.clear(); }
}
