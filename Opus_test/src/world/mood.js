// 場所ごとの見え方: 暗がりに目が慣れる露出、洞窟のほこり
import * as THREE from 'three';

const h2f = h => { const e = h >> 10 & 31, m = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : 0); };
export function buildMood(world, pipe, cave) {
  const { dim: D, min, max } = cave.meta, v = cave.a.vol, f = new THREE.Vector3();
  // その場の明るさ(外 = 1)
  const at = (x, y, z) => { const p = [x, y, z]; if (p.some((c, i) => c < min[i] + 1 || c > max[i] - 1)) return 1; const [i, j, k] = p.map((c, a) => Math.floor((c - min[a]) * 2)), o = ((k * D[1] + j) * D[0] + i) * 4; if (h2f(v[o + 3]) < 0.05) return -1; return Math.min(1, (h2f(v[o]) * 0.55 + h2f(v[o + 2]) * 1.3 + h2f(v[o + 1]) * 0.25) / 0.5); };
  const mood = world.mood = { base: 0.92, exposure: 0, light: 1, at };
  world.updates.push((dt, cam) => {
    const p = cam.position; cam.getWorldDirection(f); let s = 0, w = 0; for (const [d, k] of [[0, 1.0], [2.5, 0.8], [6, 0.5]]) { const l = at(p.x + f.x * d, p.y + f.y * d, p.z + f.z * d); if (l < 0) break; s += Math.log(l + 0.0015) * k; w += k; }
    const l = mood.light = w ? Math.exp(s / w) : mood.light, want = mood.base * (1 + 1.45 * (world.dim || 0)) * Math.min(12, Math.pow(Math.max(l, 0.002), -0.58));
    // 明るい所へは速く、暗い所へはゆっくり慣れる
    const r = pipe.reset ? 1 : 1 - Math.exp(-(want < mood.exposure ? 1.15 : 0.6) * dt); mood.exposure = Math.exp(Math.log(mood.exposure || want) * (1 - r) + Math.log(want) * r); pipe.exposure = mood.exposure;
  });
}
