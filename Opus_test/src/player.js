// 一人称の移動。地形と同じ 3D 関数の距離格子に対し、球 3 つで当たり判定をする
import * as THREE from 'three';
import { pathX, pathY, WALK_Z, BRIDGE } from './world/layout.js';

const COS_B = 1 / Math.hypot(1, BRIDGE.slope); // 橋は斜めに渡るので、横幅は橋に直角に測る

export class Collider {
  constructor({ meta, a }) { this.d = meta.dim; this.o = meta.org; this.c = meta.cell; this.unit = meta.unit; this.v = a.col; this.solids = []; }
  dist(x, y, z) {
    const { d, o, c, v } = this; const px = pathX(z); let fx = (x - px - o[0]) / c, fy = (y - pathY(z) - o[1]) / c, fz = (z - o[2]) / c;
    fx = Math.min(d[0] - 1.001, Math.max(0, fx)); fy = Math.min(d[1] - 1.001, Math.max(0, fy)); fz = Math.min(d[2] - 1.001, Math.max(0, fz));
    const i = fx | 0, j = fy | 0, k = fz | 0, tx = fx - i, ty = fy - j, tz = fz - k, A = d[0], B = A * d[1], b = k * B + j * A + i;
    const l = (p, q, t) => p + (q - p) * t, X = n => l(v[n], v[n + 1], tx), Y = n => l(X(n), X(n + A), ty);
    if (x - px > o[0] + (d[0] - 1) * c || x - px < o[0]) return 3; // 格子の外は空中(山頂の崖の先など)
    let r = l(Y(b), Y(b + B), tz) / this.unit; // m に直す(map() の 0.8 倍も戻す)
    // 崖の割れ目は奥行き 4m で行き止まりにする(登り道では岩が反対側にある)
    if (z > -72 && z < 34) r = Math.min(r, x - px + 4.2); else if (z < -119 && z > -199) r = Math.min(r, px + 4.2 - x);
    if (z < BRIDGE.z0 + 0.4 && z > BRIDGE.z1 - 0.4) { // 吊り橋: 踏み板と、両脇の綱
      const w = Math.abs(x - px) * COS_B, h = y - pathY(z), box = (u, v) => Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
      r = Math.min(r, box(w - BRIDGE.half, Math.abs(h + 0.06) - 0.06), box(Math.abs(w - BRIDGE.half - 0.05) - 0.04, Math.abs(h - 0.55) - 0.60));
    }
    for (const s of this.solids) { // 置いた岩は楕円体で近似
      const q = s.inv, lx = q[0] * x + q[4] * y + q[8] * z + q[12], ly = q[1] * x + q[5] * y + q[9] * z + q[13], lz = q[2] * x + q[6] * y + q[10] * z + q[14];
      const m = Math.hypot(lx, ly, lz); if (m < 3) r = Math.min(r, (m - 1) * s.r);
    }
    return r;
  }
  normal(x, y, z, out) { const e = 0.12; out.set(this.dist(x + e, y, z) - this.dist(x - e, y, z), this.dist(x, y + e, z) - this.dist(x, y - e, z), this.dist(x, y, z + e) - this.dist(x, y, z - e)); return out.lengthSq() < 1e-9 ? out.set(0, 1, 0) : out.normalize(); }
}

const EYE = 1.66, R = 0.32, BODY = [R, 0.92, 1.52], N = new THREE.Vector3();
export class Player {
  constructor(col, dom) {
    this.col = col; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.keys = new Set(); this.ground = false; this.safe = new THREE.Vector3(); this.safeYaw = 0;
    this.bob = 0; this.bobK = 0; this.dip = 0; this.dipV = 0; this.eyeY = 0; this.lean = 0; this.active = false; this.jumpQ = 0; this.fade = 1; this.onStep = null; this.onLand = null; this.stick = { x: 0, y: 0, run: false }; // stick: 画面の仮想スティック(右と前が正。倒した量で速さが変わる)
    addEventListener('keydown', e => { if (!this.active) return; if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) e.preventDefault(); if (e.code === 'Space' && !e.repeat) this.jumpQ = 0.14; this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', e => { if (document.pointerLockElement !== dom) return; const s = 0.0021; const mx = Math.max(-180, Math.min(180, e.movementX)), my = Math.max(-180, Math.min(180, e.movementY)); this.yaw -= mx * s; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - my * s)); });
  }
  spawn(z, yaw = 0) { this.pos.set(pathX(z), pathY(z) + 1.2, z); for (let i = 0; i < 60 && this.col.dist(this.pos.x, this.pos.y, this.pos.z) > R; i++) this.pos.y -= 0.04; this.pos.y -= R; this.vel.set(0, 0, 0); this.yaw = yaw; this.eyeY = this.pos.y; this.safe.copy(this.pos); this.safeYaw = yaw; }
  gap(x, y, z) { let m = 9; for (const h of BODY) m = Math.min(m, this.col.dist(x, y + h, z)); return m; }
  update(dt) {
    const k = c => this.keys.has(c) ? 1 : 0, f = k('KeyW') - k('KeyS') + this.stick.y, s = k('KeyD') - k('KeyA') + this.stick.x, run = k('ShiftLeft') || k('ShiftRight') || this.stick.run;
    const sp = (run ? 5.2 : 2.6) * (this.active ? 1 : 0), l = Math.max(1, Math.hypot(f, s)), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = (-sy * f + cy * s) / l * sp, wz = (-cy * f - sy * s) / l * sp;
    // 加速と減速で時定数を変え、足が地に着いた重さを出す
    const moving = f || s, a = this.ground ? (moving ? 9 : 12) : 1.6, m = 1 - Math.exp(-a * dt); this.vel.x += (wx - this.vel.x) * m; this.vel.z += (wz - this.vel.z) * m;
    this.jumpQ -= dt; this.air = this.ground ? 0 : (this.air || 0) + dt;
    if (this.jumpQ > 0 && this.air < 0.1 && this.vel.y < 1) { this.vel.y = 4.3; this.jumpQ = 0; this.ground = false; this.air = 1; }
    this.vel.y = Math.max(-30, this.vel.y - 11.5 * dt);
    const was = this.ground, vy = this.vel.y, n = Math.max(1, Math.ceil(this.vel.length() * dt / 0.09)), h = dt / n; this.ground = false;
    for (let i = 0; i < n; i++) {
      const px = this.pos.x, py = this.pos.y, pz = this.pos.z; this.pos.addScaledVector(this.vel, h);
      this.pos.z = Math.min(WALK_Z[0] - 2, Math.max(WALK_Z[1] + 2, this.pos.z));
      for (let it = 0; it < 3; it++) for (const y of BODY) {
        const p = this.pos, d = this.col.dist(p.x, p.y + y, p.z); if (d >= R) continue; this.col.normal(p.x, p.y + y, p.z, N);
        if (y === R && N.y > 0.55) { p.y += (R - d) / N.y; this.ground = true; if (this.vel.y < 0) this.vel.y = 0; } // 坂で滑らない
        else { p.addScaledVector(N, R - d); const v = this.vel.dot(N); if (v < 0) this.vel.addScaledVector(N, -v); }
      }
      // 狭いすき間や張り出しの下で押し返しきれないときは、直前の位置に戻す(岩の中に入らない)
      const c = this.gap(this.pos.x, this.pos.y, this.pos.z);
      if (c < 0.20) { const c0 = this.gap(px, py, pz); if (c0 >= c) { this.pos.set(px, py, pz); this.vel.multiplyScalar(0.3); if (this.vel.y < 0) { this.vel.y = 0; this.ground = true; } } }
    }
    if (was && !this.ground && vy <= 0) { const p = this.pos, d = this.col.dist(p.x, p.y + R - 0.22, p.z); if (d < R) { const q = p.y; p.y -= Math.max(0, Math.min(0.22, this.col.dist(p.x, p.y + R, p.z) - R + 0.01)); this.ground = true; this.vel.y = 0; if (this.gap(p.x, p.y, p.z) < 0.20) p.y = q; } } // 下り坂で浮かない
    if (this.ground && !was && vy < -2) { this.dipV -= Math.min(1.5, -vy * 0.20); this.onLand?.(vy); }
    if (this.ground && Math.abs(this.pos.x - pathX(this.pos.z)) < 1.2) { this.safe.copy(this.pos); this.safeYaw = this.yaw; }
    if (this.pos.y < pathY(this.pos.z) - 5.5) { this.pos.copy(this.safe); this.vel.set(0, 0, 0); this.yaw = this.safeYaw; this.eyeY = this.pos.y; this.fade = 0; }
    this.fade = Math.min(1, this.fade + dt * 1.6);
    // 歩行の揺れ・着地の沈み込み・段差のならし
    const v = Math.hypot(this.vel.x, this.vel.z), go = this.ground ? Math.min(1, v / 2.6) : 0; this.bobK += (go - this.bobK) * (1 - Math.exp(-7 * dt)); const pb = this.bob; this.bob += v * dt * (run ? 1.9 : 2.35);
    if (go > 0.3 && Math.floor(pb / Math.PI) !== Math.floor(this.bob / Math.PI)) this.onStep?.(v);
    this.dipV += (-this.dip * 130 - this.dipV * 17) * dt; this.dip += this.dipV * dt; this.eyeY += (this.pos.y - this.eyeY) * (1 - Math.exp(-(this.ground ? 16 : 60) * dt)); this.lean += (-s * 0.006 * go - this.lean) * (1 - Math.exp(-5 * dt));
  }
  apply(cam) {
    const A = 0.021 * this.bobK, y = -Math.abs(Math.sin(this.bob)) * A * 1.6 + A, x = Math.cos(this.bob) * A * 0.8;
    cam.position.set(this.pos.x + Math.cos(this.yaw) * x, this.eyeY + EYE + y + this.dip, this.pos.z - Math.sin(this.yaw) * x);
    cam.rotation.set(this.pitch + this.dip * 0.12, this.yaw, this.lean + Math.cos(this.bob) * 0.0016 * this.bobK, 'YXZ');
  }
}
