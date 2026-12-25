// 全マテリアルが共有する uniform と、光・影・ノイズの GLSL
import * as THREE from 'three';
import { SUN_DIR, CAVE } from '../world/layout.js';
const cv = CAVE, g3 = a => a.map(v => v.toFixed(3)).join(',');

export const U = {
  uTime: { value: 0 }, uFrame: { value: 0 },
  uSunDir: { value: new THREE.Vector3(...SUN_DIR) },
  uSunCol: { value: new THREE.Vector3(1.0, 0.74, 0.50).multiplyScalar(9.0) },
  uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
  uAmb: { value: 2.0 },
  uSkyTint: { value: new THREE.Vector3(1, 1, 1) }, uDawn: { value: new THREE.Vector4() }, // 時の移り(daylight.js)。uDawn: 夜明けか, 空の染まり, 日の出, 空を傾ける角度
  uEnv: { value: null },
  uVol: { value: null }, uVolMin: { value: new THREE.Vector3() }, uVolInv: { value: new THREE.Vector3() },
  uCave: { value: null },
  uShadow0: { value: null }, uShadow1: { value: null },
  uShadowM0: { value: new THREE.Matrix4() }, uShadowM1: { value: new THREE.Matrix4() },
  uShadowP: { value: new THREE.Vector4() }, // 1/解像度, 近景のぼけ, 遠景のぼけ, サンプル数
  uLodBias: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0.0, 0.35) },
  uNoise2: { value: null },
};

export const COMMON = /* glsl */`
#define PI 3.14159265
uniform float uTime, uFrame, uAmb, uLodBias;
uniform vec4 uDawn; uniform vec3 uSkyTint, uSunDir, uSunCol, uSH[9], uVolMin, uVolInv, uWind;
uniform sampler2D uEnv;
uniform highp sampler3D uVol, uCave;
uniform sampler2D uNoise2;
float sat(float x){ return clamp(x,0.0,1.0); }
float lum(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p + 5.588238*mod(uFrame,64.0), vec2(0.06711056,0.00583715)))); }
// 夜明けは、朝の空の写真を太陽の高さに合わせて傾け、色を付け直す(雲の形は写真のまま)
vec3 skyTilt(vec3 d){ if(uDawn.x < 0.5) return d; vec2 s = normalize(uSunDir.xz); float a = dot(d.xz,s), c = cos(uDawn.w), n = sin(uDawn.w), y = max(d.y*c + a*n, min(d.y,0.015)); d.xz += s*(a*c - d.y*n - a); return normalize(vec3(d.x,y,d.z)); }
vec3 skyGrade(vec3 c, vec3 d){
  if(uDawn.x < 0.5) return c*uSkyTint;
  float mu = dot(normalize(d.xz+1e-5), normalize(uSunDir.xz)), h = max(d.y,0.0), nr = smoothstep(-0.25,1.0,mu), k = smoothstep(0.90,0.999,dot(d,uSunDir));
  vec3 low = mix(mix(vec3(0.150,0.190,0.300), vec3(0.92,0.40,0.30)*0.80, uDawn.y*nr), vec3(1.30,0.74,0.40), uDawn.z*nr), high = mix(vec3(0.108,0.150,0.268), vec3(0.36,0.45,0.72), uDawn.y*0.40+uDawn.z*0.60);
  c = mix(vec3(lum(c)), c, 0.45); c /= 1.0 + lum(c)*mix(0.55,0.06,uDawn.z)*k; return c*mix(low, high, smoothstep(0.03,0.45,h));
}
vec3 envDir(vec3 d, float lod){ vec3 e = skyTilt(d); vec2 u = vec2(0.5 + atan(e.x,-e.z)*0.15915494, acos(clamp(e.y,-1.0,1.0))*0.31830989); return skyGrade(textureLod(uEnv,u,lod).rgb, d); }
vec3 irradiance(vec3 n){
  return uSkyTint*max(vec3(0.0), uSH[0]*.282095*vec3(0.86,0.98,1.20) + uSH[1]*.488603*n.y + uSH[2]*.488603*n.z + uSH[3]*.488603*n.x + uSH[4]*1.092548*n.x*n.y
    + uSH[5]*1.092548*n.y*n.z + uSH[6]*.315392*(3.0*n.z*n.z-1.0) + uSH[7]*1.092548*n.x*n.z + uSH[8]*.546274*(n.x*n.x-n.y*n.y));
}
// 光の格子: R=空の見え方 G=日当たり B=照り返し。洞窟とその出口は細かい格子に切り替える
const vec3 CV0 = vec3(${g3(cv.min)}), CV1 = vec3(${g3(cv.max)});
float caveK(vec3 p){ vec3 a = p-CV0, b = CV1-p; float m = min(min(min(a.x,b.x),min(a.y,b.y)),min(a.z,b.z)); return smoothstep(0.3,3.5,m); }
vec4 lightVol(vec3 p){ float k = caveK(p); if(k >= 1.0) return textureLod(uCave, (p-CV0)/(CV1-CV0), 0.0); vec4 v = textureLod(uVol, (p-uVolMin)*uVolInv, 0.0); if(k > 0.0) v = mix(v, textureLod(uCave, (p-CV0)/(CV1-CV0), 0.0), k); return v; }
float hg(float c, float g){ float g2=g*g; return (1.0-g2)/(4.0*PI*pow(max(1.0+g2-2.0*g*c,1e-4),1.5)); }
`;

export const SHADOW = /* glsl */`
uniform highp sampler2DShadow uShadow0, uShadow1;
uniform mat4 uShadowM0, uShadowM1;
uniform vec4 uShadowP;
float pcf(highp sampler2DShadow s, vec3 c, float r, float rot, int n){
  float v = 0.0; float f = 1.0/float(n);
  for(int i=0;i<n;i++){ float k = sqrt((float(i)+0.5)*f), a = float(i)*2.39996 + rot; v += textureLod(s, vec3(c.xy + vec2(cos(a),sin(a))*k*r, c.z), 0.0); }
  return v*f;
}
// 近景・中景は影マップ、その外は焼き込みの日当たり
float sunShadow(vec3 p, vec3 n, float volSun, vec2 frag){
  float rot = ign(frag)*6.2831853; int cnt = int(uShadowP.w);
  float sl = 1.0 - sat(dot(n,uSunDir)); // 光が面をかすめるほど、判定点を面から離して縞を防ぐ
  vec3 c0 = (uShadowM0*vec4(p + n*(0.030 + 0.085*sl),1.0)).xyz; vec2 e0 = abs(c0.xy-0.5);
  if(max(e0.x,e0.y) < 0.485 && c0.z < 1.0) return pcf(uShadow0, c0, uShadowP.y, rot, cnt);
  vec3 c1 = (uShadowM1*vec4(p + n*(0.16 + 0.34*sl),1.0)).xyz; vec2 e1 = abs(c1.xy-0.5); float m1 = max(e1.x,e1.y);
  float far = smoothstep(0.25,0.75,volSun);
  if(m1 < 0.49 && c1.z < 1.0) return mix(pcf(uShadow1, c1, uShadowP.z, rot, max(cnt-2,3)), far, smoothstep(0.42,0.49,m1));
  return far;
}
`;

export const LIGHT = /* glsl */`
struct Surf { vec3 alb; vec3 n; float rough; float ao; float trans; float spec; };
vec3 shade(Surf s, vec3 p, vec3 V, vec3 gn, vec4 vol, float shadow){
  vec3 L = uSunDir; float nl = dot(s.n,L), nv = max(dot(s.n,V),1e-3);
  // 直射: 拡散 + GGX
  vec3 H = normalize(L+V); float nh = sat(dot(s.n,H)), vh = sat(dot(V,H));
  float a = max(s.rough*s.rough, 0.02), a2 = a*a, dn = nh*nh*(a2-1.0)+1.0;
  float D = a2/(PI*dn*dn), k = a*0.5, G = 0.25/((max(nl,0.0)*(1.0-k)+k)*(nv*(1.0-k)+k)+1e-4);
  float F = 0.04 + 0.96*pow(1.0-vh,5.0);
  vec3 dir = (s.alb/PI + D*G*F*s.spec) * max(nl,0.0);
  // 葉の透過光
  float back = pow(sat(dot(-V,L)*0.5+0.5), 4.0)*0.75 + 0.35;
  dir += s.trans*(s.alb*vec3(1.15,1.25,0.55))/PI * sat(0.35-nl*0.65)*back*1.9;
  vec3 col = dir*uSunCol*shadow;
  // 環境光: 空の見え方 × 近くの遮蔽。暗部にも岩からの照り返しを残す
  float sky = vol.r, ao = s.ao;
  vec3 aoc = vec3(ao) / (vec3(ao) + (1.0-ao)*(1.0-s.alb*0.65)); // 明るい岩は遮蔽部にも色が回る
  vec3 amb = irradiance(s.n)*sky*uAmb;
  vec3 bounceCol = uSunCol*vec3(0.30,0.24,0.18)*0.80;
  amb += bounceCol*vol.b*(0.6+0.4*dot(s.n,normalize(vec3(-L.x,-0.35,-L.z))));
  amb += irradiance(vec3(0,1,0))*0.10*min(sky*4.0,1.0);
  col += amb*s.alb*aoc;
  vec3 R = reflect(-V,s.n); float fr = 0.04 + (max(1.0-s.rough,0.04)-0.04)*pow(1.0-nv,5.0);
  col += envDir(R, 1.5+s.rough*4.0)*fr*sky*ao*ao*s.spec*0.9*uAmb;
  return col;
}
`;

export function litMaterial({ vs, fs, uniforms = {}, defines = {}, ...rest }) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, defines, uniforms: { ...U, ...uniforms },
    vertexShader: `precision highp float;\n${COMMON}\n${vs}`,
    fragmentShader: `precision highp float; precision highp int; precision highp sampler2DArray;\nlayout(location=0) out vec4 outColor;\n${COMMON}\n${SHADOW}\n${LIGHT}\n${fs}`,
    ...rest,
  });
  return m;
}
// 影マップ用(深度のみ)
export function depthMaterial({ vs, fs = 'void main(){}', uniforms = {}, defines = {}, ...rest }) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, defines: { ...defines, SHADOW_PASS: 1 }, uniforms: { ...U, ...uniforms },
    vertexShader: `precision highp float;\n${COMMON}\n${vs}`,
    fragmentShader: `precision highp float; precision highp sampler2DArray;\n${fs}`, colorWrite: false, ...rest,
  });
}

export async function loadPack(name, onProgress) {
  const r = await fetch(`assets/baked/${name}`);
  if (!r.ok) throw new Error(`焼き込みデータ ${name} を読めません (${r.status})`);
  const buf = await r.arrayBuffer(); onProgress?.(buf.byteLength);
  const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), head = (4 + n + 7) & ~7;
  const T = { Float32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Int8Array }, a = {};
  for (const [k, [o, len, t]] of Object.entries(meta.bufs)) a[k] = new T[t](buf, head + o, len / T[t].BYTES_PER_ELEMENT);
  return { meta, a };
}
export async function loadTexArray(name, aniso, skipMip = 0) {
  const { meta, a } = await loadPack(name); const mips = [];
  for (let i = skipMip; a['m' + i]; i++) { const s = Math.max(1, meta.size >> i); mips.push({ data: new Uint8Array(a['m' + i].buffer, a['m' + i].byteOffset, a['m' + i].byteLength), width: s, height: s }); }
  const t = new THREE.CompressedArrayTexture(mips, mips[0].width, mips[0].height, meta.layers.length, THREE.RGBA_BPTC_Format, THREE.UnsignedByteType);
  t.colorSpace = meta.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
  t.userData = meta; return t;
}
