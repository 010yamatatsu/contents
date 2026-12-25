// 水面: 広間の池、洞窟の流れ、山頂の池。前のフレームの画を画面上でたどって反射させる
import * as THREE from 'three';
import { litMaterial, U } from '../engine/common.js';
import { pathX, ledgeY, streamX, streamY, HALL, TARN } from './layout.js';

const VS = 'in vec4 aW; out vec3 vP; out vec4 vW; void main(){ vP=position; vW=aW; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }'; // aW: 深さ, 流れの向き xz, 流れの速さ
const FS = /* glsl */`in vec3 vP; in vec4 vW; uniform sampler2D tPrev, tWave; uniform mat4 uPVP; uniform vec4 uKind; // x: さざ波 y: しずくの波紋 z: 濁り w: 反射の歩数
vec3 dec(vec3 c){ return c/max(1.0-max(c.r,max(c.g,c.b)),2e-3); }
vec2 grad(vec2 p, float k){ return textureLod(tWave,p,k).rg; }
vec2 drops(vec2 p){ vec2 s=vec2(0); for(int k=0;k<2;k++){ vec2 q=p/(1.7+float(k)*0.9)+float(k)*7.3, i=floor(q); vec2 h=fract(sin(vec2(dot(i,vec2(127.1,311.7)),dot(i,vec2(269.5,183.3)))+float(k)*3.0)*43758.5);
  float T=3.2+h.x*3.0, t=mod(uTime+h.y*9.0,T); vec2 d=(fract(q)-0.25-0.5*h)*(1.7+float(k)*0.9); float r=length(d), w=r-t*0.34; float a=exp(-w*w*160.0)*exp(-t*1.1)*smoothstep(0.75,0.35,r); s+=d/max(r,1e-3)*cos(w*46.0)*a; } return s; }
void main(){
  vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; vec2 f=vW.yz; vec2 fx=dFdx(vP.xz), fy=dFdy(vP.xz); float sp=vW.w, lod=log2(max(sqrt(max(dot(fx,fx),dot(fy,fy)))*0.42*float(textureSize(uNoise2,0).x)*1.3,1.0))+0.3+1.7*min(sp*2.0,1.0); // 1 画素に入る範囲で波をならし、反射がぎざぎざに割れるのを防ぐ
  // 流れに乗って動く 2 組の波を、交互に入れ替えて伸びを防ぐ
  float T=2.6, a0=fract(uTime/T), a1=fract(uTime/T+0.5), m=abs(a0*2.0-1.0); vec2 q=vP.xz;
  vec2 g=mix(grad(q*0.42-f*sp*a0*T*0.42,lod),grad(q*0.42-f*sp*a1*T*0.42+0.37,lod),m)*0.030*(uKind.x+sp*1.6);
  g+=mix(grad(q*1.6-f*sp*a0*T*1.6,lod+1.9),grad(q*1.6-f*sp*a1*T*1.6+0.71,lod+1.9),m)*0.0065*(uKind.x+sp*3.0);
  vec2 wd=uWind.xz*uTime; g+=(grad(q*0.23-wd*0.035,lod)*0.020+grad(q*0.9-wd*0.09,lod+1.0)*0.006)*uKind.x; if(uKind.y>0.0) g+=drops(q)*0.10*uKind.y*smoothstep(16.0,6.0,dist);
  vec3 N=normalize(vec3(-g.x,1.0,-g.y)); float nv=max(dot(N,V),0.0), F=0.02+0.98*pow(1.0-nv,5.0);
  vec3 R=reflect(-V,N); R.y=max(R.y,0.02); R=normalize(R);
  vec4 vol=lightVol(vP+vec3(0,0.9,0)); float fast=smoothstep(0.10,0.35,sp); vec3 rc=envDir(R,mix(1.0,4.0,fast))*uAmb*mix(1.0,vol.r,smoothstep(0.9,0.4,vol.r)); float hitK=0.0;
  // --- 画面上の反射(前のフレーム)
  int n=int(uKind.w); float t=0.15, pt=0.0; bool hit=false; vec2 hu=vec2(0);
  for(int i=0;i<n;i++){ vec4 c=uPVP*vec4(vP+R*t,1.0); if(c.w<0.1) break; vec2 u=c.xy/c.w*0.5+0.5; if(any(lessThan(u,vec2(0.0)))||any(greaterThan(u,vec2(1.0)))) break;
    float z=textureLod(tPrev,u,0.0).a; if(c.w>z+0.02+t*0.01 && c.w<z+0.5+t*0.55){ float lo=pt,hi=t; for(int k=0;k<4;k++){ float md=(lo+hi)*0.5; vec4 e=uPVP*vec4(vP+R*md,1.0); vec2 w=e.xy/e.w*0.5+0.5; if(e.w>textureLod(tPrev,w,0.0).a+0.02) hi=md; else lo=md; hu=w; } hit=true; break; }
    pt=t; t*=1.0+5.2/float(n)*1.05; t+=0.05; }
  if(!hit){ vec4 c=uPVP*vec4(R,0.0); if(c.w>0.0){ vec2 u=c.xy/c.w*0.5+0.5; if(all(greaterThan(u,vec2(0.0)))&&all(lessThan(u,vec2(1.0)))&&textureLod(tPrev,u,0.0).a>500.0){ hit=true; hu=u; } } }
  if(hit){ vec2 ed=smoothstep(vec2(0.0),vec2(0.10),hu)*smoothstep(vec2(1.0),vec2(0.90),hu); hitK=ed.x*ed.y*(1.0-0.86*fast); /* 急な流れは波立つので、くっきりした映り込みを抑え、空の柔らかい反射を主にする */ vec3 hc=dec(textureLod(tPrev,hu,0.0).rgb); rc=mix(rc,min(hc,vec3(60.0)),hitK);  }
  // 日差しのきらめき(反射の画に入らない分)
  float sh=sunShadow(vP,vec3(0,1,0),vol.g,gl_FragCoord.xy); vec3 H=normalize(uSunDir+V); float nh=max(dot(N,H),0.0); rc+=uSunCol*sh*pow(nh,900.0)*28.0*(1.0-hitK*0.6)*step(0.0,uSunDir.y);
  float dep=max(vW.x,0.0), a=1.0-exp(-dep*uKind.z*(1.0+0.6/max(nv,0.25)));
  vec3 body=vec3(0.018,0.050,0.048)*(irradiance(vec3(0,1,0))*uAmb*vol.r*0.9+uSunCol*(vol.b*0.20+sh*0.10*max(uSunDir.y,0.0)));
  // 流れの白い筋と、岸の泡
  vec2 qx=dFdx(q)*vec2(0.9,0.35), qy=dFdy(q)*vec2(0.9,0.35); float fo=0.0; if(sp>0.05){ float x=mix(textureGrad(uNoise2,q*vec2(0.9,0.35)-f*sp*a0*T*0.35,qx,qy).g,textureGrad(uNoise2,q*vec2(0.9,0.35)-f*sp*a1*T*0.35+0.5,qx,qy).g,m); fo=smoothstep(0.70,0.92,x+0.10*exp(-dep*9.0))*0.40*min(sp,1.0); }
  vec3 foam=vec3(0.62,0.68,0.70)*(irradiance(vec3(0,1,0))*uAmb*vol.r*0.32+uSunCol*(vol.b*0.09+sh*0.05));
  float edge=smoothstep(0.0,0.035,vW.x); float al=(F+(1.0-F)*a)*edge; vec3 col=(rc*F+body*(1.0-F)*a)*edge; col=mix(col,foam,fo*edge); al=mix(al,1.0,fo*edge);
  outColor=vec4(col,al);
}`;

// 波の傾きの表。256 段階の模様から直に傾きを取ると反射が段々に割れるので、ならした高さから小数で作っておく
function waveTex() {
  const { width: n, data: d } = U.uNoise2.value.image, ch = d.length / (n * n), m = n - 1; let h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) h[i] = (d[i * ch] + 0.5 * d[i * ch + 1]) / 255;
  for (const [ax, ay] of [[1, 0], [0, 1]]) { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const at = k => h[((y + ay * k) & m) * n + ((x + ax * k) & m)]; o[y * n + x] = (at(-2) + at(2) + 4 * (at(-1) + at(1)) + 6 * at(0)) / 16; } h = o; }
  const g = new Uint16Array(n * n * 2), H = THREE.DataUtils.toHalfFloat; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 2; g[i] = H((h[y * n + ((x + 1) & m)] - h[y * n + ((x - 1) & m)]) * n / 2); g[i + 1] = H((h[((y + 1) & m) * n + x] - h[((y - 1) & m) * n + x]) * n / 2); }
  const t = new THREE.DataTexture(g, n, n, THREE.RGFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export function buildWater(world, group, pipe) {
  const wave = waveTex();
  const col = world.collider, mats = [];
  const mat = (kind, steps) => { const m = litMaterial({ vs: VS, fs: FS, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tWave: { value: wave }, tPrev: { value: null }, uPVP: { value: new THREE.Matrix4() }, uKind: { value: new THREE.Vector4(...kind, 24) } } }); m.userData.steps = steps; mats.push(m); return m; };
  const mesh = (pos, dat, idx, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(dat, 4)); g.setIndex(idx); g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.renderOrder = 15; o.matrixAutoUpdate = false; group.add(o); return o; };
  const disc = (cx, y, cz, rx, rz, m, flow) => { const pos = [], dat = [], idx = [], N = 56, K = 14; for (let j = 0; j <= K; j++) for (let i = 0; i < N; i++) { const r = j / K, a = i / N * Math.PI * 2, x = cx + Math.cos(a) * rx * r, z = cz + Math.sin(a) * rz * r, d = col.dist(x, y, z), f = flow ? flow(x, z) : [0, 0, 0]; pos.push(x, y, z); dat.push(d, ...f); }
    for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); } return mesh(pos, dat, idx, m); };
  const hallX = pathX(HALL.z) + HALL.dx, hallY = streamY(75) + 0.03, inlet = 79;
  disc(hallX, hallY, HALL.z, 6.4, 8.8, mat([0.10, 1.0, 0.95]), (x, z) => { const d = Math.hypot(x - streamX(inlet), z - inlet), k = Math.max(0, 1 - d / 4); return [0.25 * k, k, k * 0.45]; });
  { const pos = [], dat = [], idx = [], n = 190, K = 10; for (let i = 0; i <= n; i++) { const z = 38.5 + (80.5 - 38.5) * i / n, x = streamX(z), dx = (streamX(z + 0.2) - streamX(z - 0.2)) / 0.4, l = Math.hypot(dx, 1), y = Math.max(streamY(z), hallY - 0.005), sl = (streamY(z - 0.7) - streamY(z + 0.7)) / 1.4; for (let k = 0; k <= K; k++) { const w = (k / K * 2 - 1) * 1.35, X = x + w / l, Z = z - w * dx / l; pos.push(X, y, Z); dat.push(col.dist(X, y, Z), dx / l, 1 / l, Math.min(1.1, 0.35 + Math.max(0, sl) * 7) * (z > 77 ? Math.max(0, (80.5 - z) / 3.5) : 1)); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k; idx.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); } mesh(pos, dat, idx, mat([0.30, 0.25, 0.75])).material.side = THREE.DoubleSide; }
  const tarn = disc(TARN.x, TARN.y, TARN.z, TARN.rx * 1.25, TARN.rz * 1.25, mat([0.13, 0, 1.25]));
  mats.forEach(m => { m.side = THREE.DoubleSide; });
  world.updates.push((dt, cam) => { const s = world.quality().ssr; for (const m of mats) { m.uniforms.tPrev.value = pipe.hist[1].texture; if (pipe.prevVP) m.uniforms.uPVP.value.copy(pipe.prevVP); m.uniforms.uKind.value.w = s; } });
  return { tarn };
}
