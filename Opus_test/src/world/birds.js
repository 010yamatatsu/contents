// 谷を舞う鳥。羽ばたきと滑空を繰り返し、群れごとに大きな輪を描く
import * as THREE from 'three';
import { litMaterial } from '../engine/common.js';

let seed = 97; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, rr = (a, b) => a + (b - a) * rnd();
// 群れ: 中心 x, y, z, 輪の半径, 羽数, 大きさ, 回る向き
const FLOCKS = [[62, 30, -48, 40, 7, 0.62, 1], [96, 46, -128, 34, 5, 0.70, -1], [104, 47, -262, 24, 8, 0.66, 1], [40, 26, -170, 22, 3, 0.62, -1]];

export function buildBirds(group) {
  const V = [], I = [], half = [[0.05, -0.17], [0.05, 0.13], [0.46, -0.25], [0.44, 0.06], [0.74, -0.16], [0.72, 0.04], [1.06, 0.12]]; // 翼の片側(前縁と後縁)
  for (const s of [1, -1]) { const b = V.length / 3; for (const [x, z] of half) V.push(x * s, 0, z); for (const t of [[0, 2, 1], [1, 2, 3], [2, 4, 3], [3, 4, 5], [4, 6, 5]]) I.push(...t.map(i => i + b)); }
  { const b = V.length / 3; V.push(0, 0.01, -0.46, 0.075, 0.02, -0.12, -0.075, 0.02, -0.12, 0.05, 0.01, 0.24, -0.05, 0.01, 0.24, 0.13, 0, 0.52, -0.13, 0, 0.52, 0, -0.07, -0.05); I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4, b + 4, b + 5, b + 6, b, b + 7, b + 1, b, b + 2, b + 7, b + 7, b + 3, b + 1, b + 7, b + 2, b + 4); } // 胴と尾
  const A = [], B = []; let n = 0;
  for (const [x, y, z, r, c, size, dir] of FLOCKS) { const ph = rnd() * 6.28, w = dir * rr(7.5, 9.5) / r; for (let i = 0; i < c; i++, n++) { A.push(x + rr(-4, 4), y + rr(-3.5, 3.5), z + rr(-4, 4), r * rr(0.86, 1.16)); B.push(ph + rr(-0.42, 0.42), w, size * rr(0.85, 1.15), rnd() * 40); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = n;
  const mat = litMaterial({ side: THREE.DoubleSide,
    vs: `in vec4 iA; in vec4 iB; out vec3 vP;
    vec3 at(float t){ float a=iB.x+iB.y*t; return iA.xyz+vec3(cos(a)*iA.w, 2.6*sin(a*1.3+iB.w)+0.8*sin(t*0.7+iB.w*2.0), sin(a)*iA.w*0.72)+0.9*vec3(sin(t*0.53+iB.w*3.0),0.0,cos(t*0.61+iB.w*5.0)); }
    void main(){ float t=uTime; vec3 c=at(t), f=normalize(at(t+0.12)-c), f2=normalize(at(t+0.8)-at(t+0.68)), r=normalize(cross(f,vec3(0,1,0))); float bank=clamp(dot(f2,r)*2.6,-0.9,0.9); r=normalize(r-vec3(0,1,0)*bank); vec3 u=cross(r,f);
      float k=smoothstep(-0.15,0.35,sin(t*0.55+iB.w*1.7)), ph=t*(9.5+fract(iB.w)*2.5)+iB.w*9.0, x=abs(position.x), a=0.10+k*(0.55*sin(ph)), b=0.02+k*0.75*sin(ph-0.9); // k: 羽ばたき 1 / 滑空 0
      float o=max(x-0.46,0.0), i=min(x,0.46); vec3 p=vec3(sign(position.x)*(i*cos(a)+o*cos(a+b)), position.y+i*sin(a)+o*sin(a+b), position.z);
      vP=c+(r*p.x+u*p.y-f*p.z)*iB.z; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`,
    fs: `in vec3 vP; void main(){ vec3 N=normalize(cross(dFdx(vP),dFdy(vP))), V=normalize(cameraPosition-vP); if(dot(N,V)<0.0) N=-N; vec4 vol=vec4(0.9,1.0,0.15,1.0); outColor=vec4(shade(Surf(vec3(0.030,0.028,0.026),N,0.8,1.0,0.0,0.4),vP,V,N,vol,1.0),1.0); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); return n;
}
