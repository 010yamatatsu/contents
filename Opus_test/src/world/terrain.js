// 焼き込んだ地形メッシュと、その岩・地面のマテリアル
import * as THREE from 'three';
import { litMaterial, depthMaterial } from '../engine/common.js';
import { pathX, pathY } from './layout.js';
import { stamp, segOf, reach } from './pvs.js';

const VS = /* glsl */`
in vec4 aA; in vec4 aB;
#ifndef SHADOW_PASS
out vec3 vP; out vec3 vN; out vec4 vM; out float vAO;
#endif
void main(){
#ifndef SHADOW_PASS
  vP = position; vN = aA.xyz*2.0-1.0; vAO = aA.w; vM = aB;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0);
}`;

export const ROCKTEX = /* glsl */`
uniform sampler2DArray tA, tN;
struct Samp { vec4 a; vec3 n; float r; float ao; };
// 向きの近い 1〜2 面だけを読む三面投影。勾配は外で一度だけ計算する
void triAdd(inout Samp s, vec2 uv, vec2 gx, vec2 gy, float l, float w, int ax, float sg){
  vec4 a = textureGrad(tA, vec3(uv,l), gx, gy), n = textureGrad(tN, vec3(uv,l), gx, gy);
  vec2 t = n.xy*2.0-1.0;
  s.a += a*w; s.r += n.z*w; s.ao += n.w*w;
  s.n += w*(ax==0 ? vec3(0.0,t.y,t.x*sg) : ax==1 ? vec3(t.x,0.0,-t.y) : vec3(t.x*sg,t.y,0.0));
}
Samp tri3(vec3 p, vec3 dx, vec3 dy, vec3 n, vec3 w, float layer, float size){
  Samp s; s.a=vec4(0); s.n=vec3(0); s.r=0.0; s.ao=0.0;
  float k = 1.0/size, b = exp2(uLodBias); vec3 q=p*k; dx*=k*b; dy*=k*b;
  if(w.x>0.01) triAdd(s, vec2(q.z,-q.y), vec2(dx.z,-dx.y), vec2(dy.z,-dy.y), layer, w.x, 0, 1.0);
  if(w.y>0.01) triAdd(s, q.xz, dx.xz, dy.xz, layer, w.y, 1, 1.0);
  if(w.z>0.01) triAdd(s, vec2(q.x,-q.y)+0.37, vec2(dx.x,-dx.y), vec2(dy.x,-dy.y), layer, w.z, 2, 1.0);
  return s;
}
vec3 triAlb(vec3 p, vec3 dx, vec3 dy, vec3 w, float layer, float size){
  float k = 1.0/size; vec3 q=p*k; dx*=k; dy*=k; vec3 c=vec3(0);
  if(w.x>0.01) c += w.x*textureGrad(tA, vec3(q.z,-q.y,layer), vec2(dx.z,-dx.y), vec2(dy.z,-dy.y)).rgb;
  if(w.y>0.01) c += w.y*textureGrad(tA, vec3(q.xz,layer), dx.xz, dy.xz).rgb;
  if(w.z>0.01) c += w.z*textureGrad(tA, vec3(q.x,-q.y,layer), vec2(dx.x,-dx.y), vec2(dy.x,-dy.y)).rgb;
  return c;
}
vec3 triW(vec3 n){ vec3 w = pow(abs(n),vec3(5.0)); w = max(w/(w.x+w.y+w.z)-0.12,0.0); return w/(w.x+w.y+w.z); }
// 岩全体の色。スキャン岩にも同じ関数を使い、地形と色を合わせる
vec3 rockTint(vec3 p, float lay){
  float n1 = textureLod(uNoise2, p.xz*0.0021+p.y*0.0013, 0.0).r, n2 = textureLod(uNoise2, vec2(p.x+p.z,p.y*0.22)*0.021, 0.0).g;
  vec3 warm = vec3(0.300,0.252,0.200), grey = vec3(0.236,0.243,0.246), dark = vec3(0.085,0.088,0.092);
  vec3 c = mix(grey, warm, smoothstep(0.35,0.95,lay*0.45+n1*0.70));
  // 水が垂れた黒い筋
  float st = textureLod(uNoise2, vec2((p.x+p.z)*0.034, p.y*0.0035), 0.0).b;
  return mix(c, dark, smoothstep(0.52,0.80,st)*0.72*(0.5+0.5*n2));
}
`;

const CL = [pathY(-120.5), pathY(-206)].map(v => v.toFixed(2)); // 石段の下端と上端の高さ
const FS = /* glsl */`
in vec3 vP; in vec3 vN; in vec4 vM; in float vAO;
uniform vec3 uMean[9];
${ROCKTEX}
void main(){
  vec3 N = normalize(vN), V = cameraPosition - vP; float dist = length(V); V /= dist;
  vec3 dx = dFdx(vP), dy = dFdy(vP), w = triW(N), Ng = normalize(cross(dx,dy)+1e-12);
  // 実際の三角形に対して斜めすぎる投影面は使わない(彫りの側面で模様が引き伸ばされるのを防ぐ)
  { vec3 g = w*smoothstep(0.10,0.34,abs(Ng)); g += (1.0-g.x-g.y-g.z)*triW(Ng); w = mix(g, w, smoothstep(22.0,40.0,dist)); }
  float grass = vM.x, path = vM.y, moss = vM.z, lay = vM.w;
  vec4 mc = textureLod(uNoise2, vP.xz*0.031, 0.0); float mix1 = textureLod(uNoise2, vP.xz*0.21, 0.0).g + 0.6*textureLod(uNoise2, vP.xz*0.83, 0.0).b - 0.8;
  float ground = sat((grass+path)*1.6 - 0.25 + (mc.r-0.5)*0.4 + mix1*0.75 + 0.45*smoothstep(0.84,0.95,N.y) - 1.2*smoothstep(0.66,0.44,mix(abs(Ng.y),N.y,0.7)));
  // 山頂の道から池へ下りる土手は、急でも草の生えた土にする
  float bank = vP.z < -202.0 ? smoothstep(-202.5,-205.0,vP.z)*smoothstep(-227.0,-224.5,vP.z)*smoothstep(56.7,57.4,vP.x)*smoothstep(61.4,60.2,vP.x)*smoothstep(39.7,40.2,vP.y)*smoothstep(0.30,0.45,N.y) : 0.0;
  ground = max(ground, bank); grass = max(grass, bank*(0.62+0.5*mix1));
  if(vP.z < -120.5) ground = max(ground, smoothstep(0.22,0.50, path + mix1*0.22 + (mc.r-0.5)*0.15)*smoothstep(0.02,0.12,N.y+0.1)); // 石段は、段の側面も砂利と土で通す(三角形の形に岩が出るのを防ぐ)
  vec3 alb; vec3 nn; float rough, ao = 1.0;
  float gsel = ground > 0.5 ? 1.0 : 0.0;
  if(gsel < 0.5){
    // 岩: 大(24m)・中(6m)・近接(2.4m)の三段。塊ごとに岩質を変える
    float L = lay > 0.5 ? 2.0 : 1.0; float sz = L < 1.5 ? 8.4 : 9.5; // 形に彫り込んだ凹凸と同じ層・縮尺
    Samp m = tri3(vP, dx, dy, N, w, L, sz);
    vec3 macro = triAlb(vP, dx, dy, w, 1.0, 34.0)/uMean[1];
    vec3 rel = pow(m.a.rgb/uMean[int(L)], vec3(0.80)); float rl = lum(rel);
    rel = mix(vec3(rl), rel, 0.34); float soft = smoothstep(16.0,5.0,dist); float ck = soft*(1.0-smoothstep(0.10,0.70,rl)); rel = mix(rel, vec3(1.0), 0.62*ck); // 写真に焼き付いた割れ目の影は、近くでは墨の帯に見えるので和らげる
    alb = rockTint(vP, lay)*rel*mix(vec3(1.0), macro, 0.55);
    nn = m.n*mix(0.22, 0.95, smoothstep(1.2, 5.5, dist))*(1.0-0.75*ck); // 至近では圧縮の升目が見えるため、近接用の凹凸に任せる
     rough = mix(0.62,0.95,m.r); ao = mix(m.ao, 1.0, max(0.35*soft, 0.75*ck));
    float nearK = smoothstep(26.0, 9.0, dist), detL = 1.0;
    if(nearK > 0.01){
      Samp d = tri3(vP+3.1, dx, dy, N, w, 0.0, 2.35);
      vec3 dr = d.a.rgb/uMean[0]; detL = lum(dr);
      alb *= mix(vec3(1.0), pow(mix(vec3(lum(dr)),dr,0.4), vec3(0.85)), nearK*0.85);
      nn += d.n*nearK*mix(1.35, 1.0, smoothstep(1.2, 5.5, dist)); ao *= mix(1.0, d.ao, nearK); rough = mix(rough, d.r, nearK*0.5);
    }
    // 苔。くぼみと上向きの面に付く
    float mh = 0.13*rl*(nearK > 0.01 ? mix(1.0, detL, nearK) : 1.0);
    float mk = smoothstep(0.42,0.72, moss*0.85 + (0.55-rl*0.35)*0.5 + (mc.g-0.5)*0.55 - 0.12);
    vec3 mcol = mix(vec3(0.055,0.075,0.018), vec3(0.135,0.140,0.035), mc.b)*(0.45+mh*2.6);
    alb = mix(alb, mcol, mk*0.82); rough = mix(rough,0.95,mk); nn *= 1.0-0.35*mk;
  } else {
    // 地面: 小道は砂利、まわりは土と草地
    float sk = smoothstep(-202.0,-207.0,vP.z)*0.9, yk = clamp(vP.y-41.0,-0.9,1.0), sd = abs(vP.y-41.05) < 0.95 ? sk : 0.0; // 急な土手では高さの分だけ模様をずらし、引き伸ばしを防ぐ
    float sc = vP.z < -120.5 ? 1.0 : 0.0, ye = clamp(vP.y, ${CL[0]}, ${CL[1]}), sg = vP.z > -206.0 && ye == vP.y ? sc : 0.0; if(vP.z < -206.0) ye = ${CL[1]}; // 石段は登った高さも道のりに数え、段の側面の引き伸ばしを防ぐ
    vec2 uv = vP.xz - vec2(yk*sk,ye*sc); vec2 gx=(dx.xz-vec2(dx.y*sd,dx.y*sg))*exp2(uLodBias), gy=(dy.xz-vec2(dy.y*sd,dy.y*sg))*exp2(uLodBias);
    vec4 aP = textureGrad(tA, vec3(uv/2.1,4.0), gx/2.1, gy/2.1);
    vec4 aS = textureGrad(tA, vec3(uv/2.9+0.3,5.0), gx/2.9, gy/2.9);
    float kp = sat(0.5 + (path*1.7-0.75) + (aP.a-aS.a)*0.9 + (mc.r-0.5)*0.9);
    kp = smoothstep(0.35,0.65,kp);
    float l = kp > 0.5 ? 4.0 : 5.0; float s = l > 4.5 ? 2.9 : 2.1, o = l > 4.5 ? 0.3 : 0.0;
    vec4 t = textureGrad(tN, vec3(uv/s+o,l), gx/s, gy/s);
    alb = mix(aS.rgb*vec3(0.95,0.92,0.85), aP.rgb*vec3(0.62,0.60,0.58), kp);
    vec4 aG = textureGrad(tA, vec3(uv/5.5,6.0), gx/5.5, gy/5.5);
    float g = smoothstep(0.35,0.75, grass*0.9 + (aG.a-0.5)*0.5 + (mc.g-0.5)*0.5);
    alb = mix(alb, aG.rgb/uMean[6]*mix(vec3(0.050,0.062,0.018),vec3(0.105,0.095,0.032),mc.b), g*0.85);
    alb *= 0.75+0.5*mc.a;
    vec2 tn = t.xy*2.0-1.0; nn = vec3(tn.x,0.0,-tn.y)*1.1; rough = t.z; ao = t.w;
  }
  vec3 n = normalize(N + nn);
  float cvk = caveK(vP); vec4 vol = lightVol(vP + N*mix(2.4, 0.55, cvk));
  float sh = dot(N,uSunDir) > -0.25 ? sunShadow(vP, N, vol.g, gl_FragCoord.xy) : 0.0;
  // 細かな凹凸の自己影
  sh *= smoothstep(-0.05,0.30,dot(N,uSunDir)+ao*0.35-0.2);
  Surf s = Surf(alb, n, clamp(rough,0.35,1.0), vAO*ao, 0.0, 1.0);
  outColor = vec4(shade(s, vP, V, N, vol, sh), 1.0);
#ifdef DBG
  outColor = vec4(DBG==1?vec3(vAO):DBG==2?vec3(vol.r):DBG==3?vec3(vol.b):DBG==4?vec3(sh):DBG==5?alb*3.0:vec3(ao),1.0);
#endif
}`;

// 分割して焼いたデータを 1 本の頂点・索引の並びにつなぐ
function join(packs) {
  const cat = (k, T) => { const o = new T(packs.reduce((s, p) => s + p.a[k].length, 0)); let i = 0; for (const p of packs) { o.set(p.a[k], i); i += p.a[k].length; } return o; };
  const chunks = []; let vo = 0, io = 0; for (const p of packs) { for (const c of p.meta.chunks) chunks.push({ ...c, vo: c.vo + vo, io: c.io + io, lod: c.lod.map(l => [l[0] + io, l[1], l[2]]) }); vo += p.a.pos.length / 4; io += p.a.idx.length; }
  return { meta: { chunks }, a: { pos: cat('pos', Uint16Array), attr: cat('attr', Uint8Array), idx: cat('idx', Uint32Array) } };
}
function unpack(packs) {
  const { meta, a } = join(packs);
  const n = a.pos.length / 4, pos = new Float32Array(n * 3), nor = new Uint8Array(n * 4), msk = new Uint8Array(n * 4);
  const idx = new Uint32Array(a.idx.length);
  for (const c of meta.chunks) {
    const s = c.ext / 65535;
    for (let i = c.vo; i < c.vo + c.vc; i++) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = a.pos[i * 4 + k] * s + c.lo[k]; nor[i * 4 + k] = a.attr[i * 8 + k]; }
      nor[i * 4 + 3] = a.pos[i * 4 + 3] >> 8; for (let k = 0; k < 4; k++) msk[i * 4 + k] = a.attr[i * 8 + 4 + k];
    }
    for (const [o, n] of c.lod) for (let i = o; i < o + n; i++) idx[i] = a.idx[i] + c.vo;
  }
  return { chunks: meta.chunks, pos, nor, msk, idx };
}
// packs: 焼き込みデータの並び。スマホ版は、戻し終えた { chunks, pos, nor, msk, idx } を渡す
export function buildTerrain(packs, tA, tN) {
  const { chunks, pos, nor, msk, idx } = packs.chunks ? packs : unpack(packs);
  const P = new THREE.BufferAttribute(pos, 3), A = new THREE.BufferAttribute(nor, 4, true), B = new THREE.BufferAttribute(msk, 4, true), I = new THREE.BufferAttribute(idx, 1);
  const uniforms = { tA: { value: tA }, tN: { value: tN }, uMean: { value: tA.userData.layers.map(l => new THREE.Vector3(...tA.userData.means[l])) } };
  const mat = litMaterial({ vs: VS, fs: FS, uniforms, defines: new URLSearchParams(location.search).has('dbg') ? { DBG: new URLSearchParams(location.search).get('dbg') } : {} }), dep = depthMaterial({ vs: VS, side: THREE.DoubleSide });
  const group = new THREE.Group(), C = chunks, K = C.length;
  if (new URLSearchParams(location.search).has('pvs')) for (const c of C) { // 可視一覧を焼くときだけ、塊ごとのメッシュを作る
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setIndex(I); g.boundingBox = new THREE.Box3(new THREE.Vector3(...c.lo), new THREE.Vector3(...c.hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.userData = { chunk: c }; group.add(m);
  }
  // 全部の塊を 1 つのメッシュにし、描く範囲の一覧を渡して 1 回の命令で描く(WEBGL_multi_draw。three.js の BatchedMesh と同じ経路)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('aA', A); g.setAttribute('aB', B); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const batch = new THREE.Mesh(g, mat), list = () => ({ s: new Int32Array(K), c: new Int32Array(K), n: 0 }), main = list(), cast = list(), lodOf = new Uint8Array(K), D = new Float32Array(K), box = new Float32Array(K * 6); C.forEach((c, k) => box.set([...c.lo, ...c.hi], k * 6));
  const use = l => { batch._multiDrawStarts = l.s; batch._multiDrawCounts = l.c; batch._multiDrawCount = l.n; }, push = (l, k, j) => { const r = C[k].lod[j]; l.s[l.n] = r[0] * 4; l.c[l.n++] = r[1]; };
  batch.isBatchedMesh = true; batch._multiDrawInstances = batch._colorsTexture = batch._matricesTexture = batch._indirectTexture = null; use(main); batch.frustumCulled = false; batch.matrixAutoUpdate = false; batch.renderOrder = 1; group.add(batch); // 草や石のあとに描き、隠れる画素の計算を省く
  const fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), F = new Float32Array(24), planes = cam => { fr.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); fr.planes.forEach((p, i) => F.set([p.normal.x, p.normal.y, p.normal.z, p.constant], i * 4)); };
  const inside = k => { const o = k * 6; for (let i = 0; i < 24; i += 4) { const a = F[i], b = F[i + 1], c = F[i + 2]; if (a * box[o + (a > 0 ? 3 : 0)] + b * box[o + (b > 0 ? 4 : 1)] + c * box[o + (c > 0 ? 5 : 2)] + F[i + 3] < 0) return false; } return true; };
  let pvs = null; const setPVS = p => { if (p?.stamp !== stamp(C)) return false; pvs = p.seg.map((s, i) => { const u = new Uint8Array(K); for (const k of [i - 1, i, i + 1]) for (const c of p.seg[k] || []) u[c] = 1; return u; }); return true; };
  // 画面上の誤差が tol 画素を超えない、いちばん粗い段階を選び、見える塊を手前から順に並べる
  const ord = [], update = (cam, tol) => { cam.updateMatrixWorld(); planes(cam); const { x, y, z } = cam.position, see = pvs && Math.abs(x - pathX(z)) < reach(z) && pvs[segOf(z)], px = 2 * Math.tan(cam.fov * Math.PI / 360) / 1080 * tol; ord.length = 0;
    for (let k = 0; k < K; k++) { const o = k * 6, dx = Math.max(box[o] - x, 0, x - box[o + 3]), dy = Math.max(box[o + 1] - y, 0, y - box[o + 4]), dz = Math.max(box[o + 2] - z, 0, z - box[o + 5]), d = D[k] = Math.sqrt(dx * dx + dy * dy + dz * dz), L = C[k].lod; lodOf[k] = L[2][2] <= d * px ? 2 : L[1][2] <= d * px ? 1 : 0; if ((!see || see[k]) && inside(k)) ord.push(k); }
    ord.sort((a, b) => D[a] - D[b]); main.n = 0; for (const k of ord) push(main, k, lodOf[k]); use(main); };
  // 影: 奇数番と偶数番の 2 回に分けて描く(1 コマの負荷をならす)
  batch.userData = { depth: dep, multi: { cast: (cam, part, far) => { planes(cam); cast.n = 0; for (let k = part; k < K; k += 2) if (inside(k)) push(cast, k, far ? 1 : lodOf[k]); use(cast); }, main: () => use(main) } };
  return { update, setPVS, group, mat, uniforms, pos, nor, msk, idx, chunks };
}
