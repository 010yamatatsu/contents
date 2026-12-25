// 時の移り。谷は朝、日陰の登り道で光が青く沈んで夜明け前になり、山頂に着くと稜線から日が昇る
import * as THREE from 'three';
import { U } from '../engine/common.js';
import { SUN_EL, SUN_EL2, sunDirAt } from './layout.js';

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const RISE = { sec: 30, from: SUN_EL2 - 0.085, to: SUN_EL2 + 0.016 }; // 日の出にかける秒数と、太陽の高さ(rad)
const DAY = V3(9.0, 6.66, 4.5), EMBER = V3(7.2, 2.35, 0.62), GOLD = V3(9.4, 5.1, 2.35), T_DAY = V3(1, 1, 1), T_PRE = V3(0.500, 0.450, 0.420), T_RISE = V3(0.62, 0.60, 0.74);
export function buildDaylight(world, pipe, volDay, volDawn) {
  const s = world.day = { dawn: false, t: 0, k: 0, I: 1, el: SUN_EL, hold: null };
  const col = V3(), tint = V3();
  world.updates.push((dt, cam) => {
    const z = cam.position.z, climb = ss(-128, -174, z), up = ss(-172, -196, z);
    if (!s.dawn && z < -177) { s.dawn = true; s.t = 0; pipe.sunMoved = true; } else if (s.dawn && z > -172) { s.dawn = false; pipe.sunMoved = true; }
    if (s.dawn) { if (z < -201 && Math.abs(cam.position.y - 43) < 14) s.t = Math.min(RISE.sec, s.t + dt); if (s.hold !== null) s.t = s.hold; }
    const k = s.k = s.dawn ? s.t / RISE.sec : 0, e = k * (2 - k) * 0.35 + k * 0.65;
    s.el = s.dawn ? RISE.from + (RISE.to - RISE.from) * e : SUN_EL;
    // 太陽が稜線を越えるまでは、空だけが先に染まる
    const over = ss(SUN_EL2 - 0.052, SUN_EL2 - 0.010, s.el), glow = ss(RISE.from, SUN_EL2, s.el); s.I = s.dawn ? over * up : 1 - climb;
    U.uSunDir.value.set(...sunDirAt(s.el));
    if (s.dawn) { col.copy(EMBER).lerp(GOLD, ss(0.4, 1, over)).multiplyScalar(s.I); tint.copy(T_PRE).lerp(T_RISE, glow * 0.45 + over * 0.55).lerp(T_PRE, 1 - up); }
    else { col.copy(DAY).multiplyScalar(s.I); tint.copy(T_DAY).lerp(T_PRE, climb); }
    U.uSunCol.value.copy(col); U.uSkyTint.value.copy(tint); U.uDawn.value.set(s.dawn ? 1 : 0, glow * up, over * up, s.dawn ? SUN_EL - s.el : 0); U.uVol.value = s.dawn ? volDawn : volDay;
    world.dim = s.dawn ? 1 - 0.75 * over * up : climb; // 露出を少し持ち上げる量(mood.js が使う)
  });
}
