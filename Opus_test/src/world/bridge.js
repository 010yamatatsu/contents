// 吊り橋: 風化した踏み板、撚った綱、樹皮のついた杭。風と足の重みで揺れる
import * as THREE from 'three';
import { litMaterial, depthMaterial } from '../engine/common.js';
import { BRIDGE, pathX, pathY, bridgeT } from './layout.js';

let seed = 77; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, rr = (a, b) => a + (b - a) * rnd();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), LEN = (BRIDGE.z0 - BRIDGE.z1) * Math.hypot(1, BRIDGE.slope);
const SIDE = V3(1, 0, BRIDGE.slope).normalize(), FWD = V3(BRIDGE.slope, 0, -1).normalize(); // 橋に直角の向きと、進む向き

// 揺れ。描画(GLSL)と、上を歩く人(JS)で同じ式を使う
const SWAY = /* glsl */`uniform vec3 uFoot; // x: 足の位置(0..1) y: 重み
vec2 bridgeSway(float t){ float e = 4.0*t*(1.0-t); if(t<=0.0||t>=1.0) return vec2(0.0); float d=(t-uFoot.x)*${(LEN / 2.6).toFixed(3)};
  return vec2(e*(0.050*sin(uTime*0.9+t*3.0)+0.018*sin(uTime*1.7+t*7.0)), e*(0.028*sin(uTime*1.3+t*5.0)) - uFoot.y*0.055*exp(-d*d)*min(e*4.0,1.0)); }`;
export const foot = { value: V3(0.5, 0, 0) };
export function bridgeSway(z, time) {
  const t = bridgeT(z); if (t <= 0 || t >= 1) return [0, 0]; const e = 4 * t * (1 - t), f = foot.value, d = (t - f.x) * LEN / 2.6;
  return [e * (0.050 * Math.sin(time * 0.9 + t * 3) + 0.018 * Math.sin(time * 1.7 + t * 7)), e * 0.028 * Math.sin(time * 1.3 + t * 5) - f.y * 0.055 * Math.exp(-d * d) * Math.min(e * 4, 1)];
}

// 板材の写真(raw_plank_wall)の段の境目。1 段を 1 枚の踏み板に使う
const ROWS = [45, 150, 243, 349, 459, 569, 675, 772, 877, 973, 1071, 1170, 1275, 1375, 1469, 1570, 1673, 1775, 1872].map(v => v / 1932);

export function buildBridge(world, group, tA, tN) {
  const pos = [], nor = [], uv = [], dat = [], idx = []; // dat: 種類(0 板 1 樹皮 2 綱), 揺れの位置 t, 綱の太さ, 個体差
  const vert = (p, n, u, v, kind, t, r, h) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); dat.push(kind, t, r, h); return pos.length / 3 - 1; };
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  const at = z => V3(pathX(z), pathY(z), z);

  // --- 踏み板。1 枚ずつ幅・傾き・反りを変え、角を落とす
  const plank = (c, t, tilt) => {
    const w = tilt.w / 2, L = tilt.l / 2, h = 0.045, up = V3(0, 1, 0).addScaledVector(FWD, -tilt.slope).addScaledVector(SIDE, tilt.roll).normalize(), f = FWD.clone().addScaledVector(up, -FWD.dot(up)).normalize().applyAxisAngle(up, tilt.yaw), s = V3().crossVectors(f, up).normalize();
    const row = rnd() * (ROWS.length - 1) | 0, u0 = rnd(), v0 = ROWS[row] + 0.004, v1 = ROWS[row + 1] - 0.004, k = tilt.l / 2.0, flip = rnd() < 0.5 ? 1 : -1, id = rnd(), b = 0.006; // 写真は約 2m 四方
    const P = (x, y, z) => c.clone().addScaledVector(s, x).addScaledVector(up, y - tilt.warp * (x / L) ** 2).addScaledVector(f, z);
    const NX = 6; for (let i = 0; i < NX; i++) { const x0 = -L + 2 * L * i / NX, x1 = -L + 2 * L * (i + 1) / NX, U = x => u0 + flip * (x / L * 0.5 + 0.5) * k;
      const strip = (za, ya, zb, yb, n, va, vb) => { const q = [[x0, ya, za, va], [x1, ya, za, va], [x1, yb, zb, vb], [x0, yb, zb, vb]].map(([x, y, z, v]) => vert(P(x, y, z), n, U(x), v, 0, t, 0, id)); quad(q[0], q[1], q[2], q[3]); };
      const nf = f.clone(), nb = f.clone().negate(), dn = up.clone().negate();
      strip(-w + b, 0, w - b, 0, up, v0, v1); strip(w - b, 0, w, -b, up.clone().add(nf).normalize(), v1, v1 + 0.002); strip(w, -b, w, -h, nf, v1 - 0.012, v1); strip(w, -h, -w, -h, dn, v1, v0); strip(-w, -h, -w, -b, nb, v0, v0 + 0.012); strip(-w, -b, -w + b, 0, up.clone().add(nb).normalize(), v0 - 0.002, v0); }
    for (const e of [-1, 1]) { const n = s.clone().multiplyScalar(e), q = [[-w, -h], [w, -h], [w, -b], [w - b, 0], [-w + b, 0], [-w, -b]].map(([z, y]) => vert(P(e * L, y, z), n, u0 + (y + h) * 0.4, v0 + (z / w * 0.5 + 0.5) * (v1 - v0), 0, t, 0, id)); for (let i = 1; i < 5; i++) idx.push(q[0], q[i], q[i + 1]); }
  };
  let d = 0.05; while (d < LEN - 0.05) { const w = rr(0.135, 0.215), z = BRIDGE.z0 - (d + w / 2) / Math.hypot(1, BRIDGE.slope), c = at(z), e = 0.2, slope = (pathY(z + e) - pathY(z - e)) / (2 * e) / Math.hypot(1, BRIDGE.slope); c.y += rr(-0.006, 0.004); c.addScaledVector(SIDE, rr(-0.05, 0.05));
    plank(c, bridgeT(z), { w, l: 2 * BRIDGE.half + rr(0.16, 0.34), slope: slope + rr(-0.02, 0.02), roll: rr(-0.012, 0.012), yaw: rr(-0.03, 0.03), warp: rr(-0.006, 0.010) }); d += w + rr(0.018, 0.045); }

  // --- 綱・杭: 線に沿った管
  const tube = (pts, r, sides, kind, tOf, rough = 0) => {
    let up = V3(0, 1, 0), along = 0, prev = null; const id = rnd(), rings = pts.map((p, i) => { const T = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(); if (Math.abs(T.dot(up)) > 0.95) up = V3(1, 0, 0); const B = V3().crossVectors(T, up).normalize(), N = V3().crossVectors(B, T); if (i) along += p.distanceTo(pts[i - 1]); const R = typeof r === 'function' ? r(i / (pts.length - 1)) : r;
      return Array.from({ length: sides + 1 }, (_, k) => { const a = k / sides * Math.PI * 2, n = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)), q = rough ? R * (1 + rough * (Math.sin(a * 3 + id * 9) * 0.5 + Math.sin(a * 7 + along * 5) * 0.3 + Math.sin(along * 9 + a) * 0.3)) : R; return vert(p.clone().addScaledVector(n, q), n, k / sides, kind === 2 ? along / (2 * Math.PI * R) : along, kind, tOf(p), kind === 2 ? R : 0, id); }); });
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]); return rings.at(-1);
  };
  const tz = p => Math.min(1, Math.max(0, bridgeT(p.z))), H = 1.12, off = BRIDGE.half + 0.05;
  const ends = [BRIDGE.z0 + 0.75, BRIDGE.z1 - 0.75], along = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(ends[0] + (ends[1] - ends[0]) * i / n));
  const rail = z => { const t = bridgeT(z), e = t > 0 && t < 1 ? 4 * t * (1 - t) : 0; return H + 0.34 * (1 - Math.min(1, e * 1.6)); }; // 手すり綱は杭に向かって高くなる
  const deckY = z => pathY(Math.min(BRIDGE.z0, Math.max(BRIDGE.z1, z)));
  for (const s of [-1, 1]) {
    tube(along(96, z => V3(pathX(z), deckY(z) + rail(z), z).addScaledVector(SIDE, s * (off + 0.03))), 0.026, 8, 2, tz);
    tube(along(96, z => V3(pathX(z), deckY(z) + rail(z) * 0.52, z).addScaledVector(SIDE, s * (off + 0.05))), 0.015, 6, 2, tz);
    tube(along(96, z => V3(pathX(z), deckY(z) - 0.078, z).addScaledVector(SIDE, s * (off - 0.10))), 0.034, 8, 2, tz);
    // 縦の綱と、板のすぐ下への結び目
    const n = 46; for (let i = 1; i < n; i++) { const z = BRIDGE.z0 + (BRIDGE.z1 - BRIDGE.z0) * i / n, y = pathY(z), a = V3(pathX(z), y + rail(z), z).addScaledVector(SIDE, s * (off + 0.03)), b = V3(pathX(z) + rr(-0.02, 0.02), y - 0.08, z + rr(-0.03, 0.03)).addScaledVector(SIDE, s * (off - 0.08)), m = a.clone().lerp(b, 0.5).addScaledVector(SIDE, s * 0.035);
      tube([a, a.clone().lerp(m, 0.5), m, m.clone().lerp(b, 0.5), b], 0.0105, 5, 2, tz);
      for (const [p, R] of [[a, 0.036], [b, 0.044]]) tube(Array.from({ length: 9 }, (_, k) => p.clone().addScaledVector(FWD, (k / 8 - 0.5) * 0.075).addScaledVector(V3(0, 1, 0), Math.cos(k * 1.571 * 1.5) * R).addScaledVector(SIDE, Math.sin(k * 1.571 * 1.5) * R)), 0.010, 5, 2, tz); }
    // 杭
    for (const z of ends) { const g = V3(pathX(z), deckY(z), z).addScaledVector(SIDE, s * (off + 0.16)), lean = z > -90 ? -0.09 : 0.09, top = 1.78 + rr(0, 0.22), pt = Array.from({ length: 13 }, (_, i) => g.clone().add(V3(0, -0.9 + (top + 0.9) * i / 12, 0)).addScaledVector(FWD, lean * (i / 12) * 1.6));
      const ring = tube(pt, k => 0.125 - 0.022 * k, 14, 1, () => 0, 0.10), c = pt.at(-1), ci = vert(c.clone().add(V3(0, 0.02, 0)), V3(0, 1, 0), 0.5, 0.5, 0, 0, 0, 0.3), rim = ring.map((q, i) => vert(V3(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]), V3(0, 1, 0), 0.5 + Math.cos(i) * 0.02, 0.5 + Math.sin(i) * 0.02, 0, 0, 0, 0.3)); for (let i = 0; i < rim.length - 1; i++) idx.push(ci, rim[i], rim[i + 1]);
      for (const hh of [H + 0.34, (H + 0.34) * 0.52]) { const q = g.clone().add(V3(0, hh, 0)).addScaledVector(FWD, lean * (hh + 0.9) / (top + 0.9) * 1.6); tube(Array.from({ length: 41 }, (_, k) => { const a = k / 40 * Math.PI * 2 * 4; return q.clone().addScaledVector(SIDE, Math.cos(a) * 0.137).addScaledVector(FWD, Math.sin(a) * 0.137).add(V3(0, (k / 40 - 0.5) * 0.15, 0)); }), 0.017, 6, 2, () => 0); }
      // 杭を岩へ引く控えの綱
      const back = g.clone().addScaledVector(FWD, (z > -90 ? -1 : 1) * 1.9).addScaledVector(SIDE, s * 0.35); back.y -= 0.12; const a = g.clone().add(V3(0, top - 0.25, 0)).addScaledVector(FWD, lean * 1.4); tube(Array.from({ length: 9 }, (_, i) => a.clone().lerp(back, i / 8).add(V3(0, -0.07 * Math.sin(i / 8 * Math.PI), 0))), 0.021, 7, 2, () => 0); }
  }

  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(dat, 4)); g.setIndex(idx); g.computeBoundingSphere();
  const means = tA.userData.means, names = tA.userData.layers, uniforms = { pA: { value: tA }, pN: { value: tN }, uPix: { value: 0.001 }, uFoot: foot, uM0: { value: V3(...means[names[0]]) }, uM1: { value: V3(...means[names[1]]) } };
  const body = `vec3 p = position; float rr = aD.z; if(rr > 0.0) p += normal*(max(rr, distance(p, cameraPosition)*uPix*0.75) - rr); vec2 sw = bridgeSway(aD.y); p.xz += sw.x*vec2(${SIDE.x.toFixed(5)},${SIDE.z.toFixed(5)}); p.y += sw.y;`; // 遠くの綱は 1 画素より細くしない
  const lit = litMaterial({ side: THREE.DoubleSide, uniforms, vs: `in vec4 aD; uniform float uPix; ${SWAY} out vec3 vP; out vec3 vN; out vec2 vU; flat out vec2 vD; void main(){ ${body} vP=p; vN=normal; vU=uv; vD=aD.xw; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fs: `in vec3 vP; in vec3 vN; in vec2 vU; flat in vec2 vD; uniform sampler2DArray pA,pN; uniform vec3 uM0,uM1;
    void main(){
      vec3 N=normalize(gl_FrontFacing?vN:-vN), V=cameraPosition-vP; float dist=length(V); V/=dist; vec3 alb, nn=N; float rough=0.85, ao=1.0; vec4 mc=textureLod(uNoise2,vP.xz*0.23+vD.y,0.0);
      vec2 u=vU, d1=dFdx(vU), d2=dFdy(vU); vec3 dx=dFdx(vP), dy=dFdy(vP), p2=cross(dy,N), p1=cross(N,dx), T=p2*d1.x+p1*d2.x, B=p2*d1.y+p1*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
      if(vD.x<1.5){ float L=vD.x<0.5?0.0:1.0; if(L>0.5) u=vec2(vU.x*1.0,vU.y*0.9); float b=exp2(uLodBias); vec2 k=L>0.5?vec2(1.0,0.9):vec2(1.0); vec4 a=textureGrad(pA,vec3(u,L),d1*k*b,d2*k*b), n=textureGrad(pN,vec3(u,L),d1*k*b,d2*k*b);
        vec3 rel=a.rgb/(L<0.5?uM0:uM1); float l=lum(rel); vec2 t=n.xy*2.0-1.0; nn=normalize(N+(T*t.x-B*t.y)*iv*(L<0.5?1.5:1.2)); rough=n.z; ao=n.w;
        // 雨ざらしの灰色。板ごとに濃さと色味を変え、くぼみに苔を残す
        alb = L<0.5 ? mix(vec3(l),rel,0.42)*mix(vec3(0.150,0.138,0.122),vec3(0.255,0.222,0.180),fract(vD.y*7.7))*(0.75+0.5*mc.r) : mix(vec3(l),rel,0.6)*vec3(0.110,0.086,0.066);
        float m=smoothstep(0.62,0.85,mc.g+0.25*(1.0-l)+0.10*N.y)*(L<0.5?0.55:0.75); alb=mix(alb,vec3(0.050,0.062,0.020),m); rough=mix(clamp(rough+0.12,0.0,1.0),0.95,m); }
      else { float s=fract(vU.x*3.0+vU.y*0.55), c=cos(s*PI), f=smoothstep(14.0,4.0,dist); nn=normalize(N+(T+B*0.35)*iv*c*0.75*f); ao=mix(0.75,mix(0.30,1.0,pow(max(sin(s*PI),0.0),0.6)),f); float h=textureLod(uNoise2,vec2(vU.x*1.5+vU.y*0.35,vU.y*0.11+vD.y),0.0).b; alb=mix(vec3(0.150,0.118,0.078),vec3(0.275,0.225,0.155),h)*(0.8+0.4*mc.r); rough=0.95; }
      vec4 vol=lightVol(vP+vec3(0.0,1.2,0.0)); float sh=sunShadow(vP,N,vol.g,gl_FragCoord.xy); outColor=vec4(shade(Surf(alb,nn,clamp(rough,0.4,1.0),ao,0.0,0.7),vP,V,N,vol,sh),1.0); }` });
  const depth = depthMaterial({ side: THREE.DoubleSide, uniforms, vs: `in vec4 aD; uniform float uPix; ${SWAY} void main(){ ${body.replace('distance(p, cameraPosition)*uPix*0.75', '0.02')} gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }` });
  const m = new THREE.Mesh(g, lit); m.matrixAutoUpdate = false; m.userData.depth = depth; group.add(m);
  world.updates.push((dt, cam) => { uniforms.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / (1080 * world.quality().scale * world.quality().out); });
  return { tris: idx.length / 3 };
}
