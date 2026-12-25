// 峡谷の外に連なる遠い山並み(雲海から頭を出す)
import * as THREE from 'three';
import { litMaterial } from '../engine/common.js';
import { ROCKTEX } from './terrain.js';
import { SUN_AZ, pathX } from './layout.js';

const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const vn = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(X, Y) * (1 - u) + h2(X + 1, Y) * u) * (1 - v) + (h2(X, Y + 1) * (1 - u) + h2(X + 1, Y + 1) * u) * v; };
function ridge(x, z) { let s = 0, a = 0.5, w = 1, f = 1; for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(vn(x * f + i * 17.3, z * f - i * 9.1) * 2 - 1); n *= n; s += n * a * w; w = Math.min(1, n * 1.7); a *= 0.5; f *= 2.07; } return s; }

export function buildFar(tA, tN, uMean) {
  const CX = 90, CZ = -160, NA = 640, NR = 120, pos = [], idx = [];
  const ex = pathX(-212), notch = (x, z) => { const a = (Math.atan2(x - ex, -(z + 212)) - SUN_AZ) / 0.13; return 1 - 0.37 * Math.exp(-a * a); }; // 山頂から見て太陽が昇る所の谷
  const H = (x, z) => (H0(x, z) + 95) * notch(x, z) - 95;
  const H0 = (x, z) => { const r = Math.hypot(x - CX, z - CZ), k = Math.min(1, Math.max(0, (r - 430) / 700)), wx = x + 160 * (vn(x * 0.002, z * 0.002) - 0.5), wz = z + 160 * (vn(x * 0.002 + 9, z * 0.002) - 0.5); return -95 + k * k * (3 - 2 * k) * (ridge(wx * 0.00105 + 3.1, wz * 0.00105 + 1.7) * 640 * (0.55 + 0.75 * Math.min(1, r / 3600)) - 60); };
  for (let j = 0; j < NR; j++) { const r = 430 * Math.pow(4600 / 430, j / (NR - 1)); for (let i = 0; i < NA; i++) { const a = (i + (j & 1) * 0.5) / NA * Math.PI * 2, x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r; pos.push(x, H(x, z), z); } }
  for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); { const nor = []; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2], e = 6 + 0.016 * Math.hypot(x - CX, z - CZ), a = H(x - e, z) - H(x + e, z), b = H(x, z - e) - H(x, z + e), l = Math.hypot(a, 2 * e, b); nor.push(a / l, 2 * e / l, b / l); } g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); }
  const mat = litMaterial({
    uniforms: { tA: { value: tA }, tN: { value: tN }, uMean: { value: uMean } }, side: THREE.DoubleSide,
    vs: 'out vec3 vP; out vec3 vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fs: `in vec3 vP; in vec3 vN; uniform vec3 uMean[9];\n${ROCKTEX}
    // 雨水が刻んだ溝。急な面では縦に長く、緩い面では等方に
    float gul(vec2 s, float y){ float w=textureLod(uNoise2,vec2(s.x*0.0011,y*0.0016),0.0).g; vec2 v=textureLod(uNoise2,vec2(s.x*0.0043+0.2,y*0.0052),0.0).rb-0.5; vec2 q=vec2(s.x+(w-0.5)*170.0+v.x*95.0,y*0.42+v.y*60.0); float a=abs(textureLod(uNoise2,q*0.0021,0.0).r-0.5)*2.0, b=abs(textureLod(uNoise2,q*0.0057+0.3,0.0).g-0.5)*2.0, c=textureLod(uNoise2,q*0.017+0.7,0.0).b; return a*34.0+b*10.0+c*5.0; }
    vec3 rough3(vec3 p, vec3 N){ vec2 sd=normalize(N.xz+1e-4); vec3 T=vec3(-sd.y,0.0,sd.x); float s=dot(p.xz,vec2(abs(N.x)>abs(N.z)?0.0:1.0,abs(N.x)>abs(N.z)?1.0:0.0)), k=(abs(N.x)>abs(N.z)?sign(-1.0)*-T.z:T.x), e=5.0; float h0=gul(vec2(s,0),p.y), h1=gul(vec2(s+e,0),p.y), h2=gul(vec2(s,0),p.y+e); return normalize(N - T*k*(h1-h0)/e*0.85*(1.0-N.y*0.6) - vec3(0,1,0)*(h2-h0)/e*0.55); }
    void main(){ vec3 N0=normalize(vN); if(N0.y<0.0) N0=-N0; vec3 N=rough3(vP,N0), V=normalize(cameraPosition-vP), dx=dFdx(vP), dy=dFdy(vP), w=triW(N0);
      vec3 m=triAlb(vP,dx,dy,w,3.0,190.0)/uMean[3], g=triAlb(vP,dx,dy,w,8.0,120.0);
      m=mix(vec3(1.0),m,0.45); float gr=smoothstep(0.62,0.86,N.y+(lum(m)-1.0)*0.15); vec3 alb=mix(rockTint(vP,0.5)*m, g*vec3(0.55,0.62,0.45), gr);
      Surf s=Surf(alb,normalize(N+(m-1.0)*0.25),0.95,1.0,0.0,0.3); outColor=vec4(shade(s,vP,V,N,vec4(1.0,1.0,0.25,1.0),smoothstep(0.0,0.2,dot(N,uSunDir))),1.0); }`,
  });
  // 方位ごとに分け、視野外を描かない
  const grp = new THREE.Group(), K = 10, row = NR - 1; const P = g.attributes.position, sect = Array.from({ length: K }, () => []);
  for (let j = 0; j < row; j++) for (let i = 0; i < NA; i++) { const o = (j * NA + i) * 6; for (let k = 0; k < 6; k++) sect[Math.floor(i / NA * K)].push(idx[o + k]); }
  for (const s of sect) { const h = new THREE.BufferGeometry(); h.setAttribute('position', P); h.setAttribute('normal', g.attributes.normal); h.setIndex(s); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of s) b.expandByPoint(v.fromBufferAttribute(P, i)); h.boundingBox = b; h.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(h, mat); m.renderOrder = 5; m.matrixAutoUpdate = false; grp.add(m); }
  return grp;
}
