// 後段の描画パスの GLSL
import { COMMON } from './common.js';
import { layoutGLSL, CLOUD_TOP, FALLS_FOOT } from '../world/layout.js';

export const HEAD = `precision highp float; precision highp int; precision highp sampler3D;\nin vec2 vUv; layout(location=0) out vec4 o;\n`;
const RECON = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec2 uNF;
float linZ(float d){ return uNF.x*uNF.y/(uNF.y - d*(uNF.y-uNF.x)); }
// 低い解像度の画素の中心は、元の画素のちょうど境目に来ることがある。読む画素が誤差で入れ替わらないよう、わずかに片側へ寄せて決める
float depthAt(vec2 uv){ ivec2 s = textureSize(tDepth,0); return texelFetch(tDepth, clamp(ivec2(uv*vec2(s)+0.01), ivec2(0), s-1), 0).r; }
vec3 worldPos(vec2 uv, float d){ vec4 p = uInvVP*vec4(uv*2.0-1.0, d*2.0-1.0, 1.0); return p.xyz/p.w; }
`;

export const VOLUME = /* glsl */`${HEAD}${COMMON}${RECON}
uniform highp sampler3D tN3; uniform int uFogSteps, uCloudSteps; uniform vec4 uFog; uniform vec2 uRes;
const float CT = ${CLOUD_TOP.toFixed(1)};
float cloud(vec3 p, bool hi){
  vec3 w = vec3(uWind.x,0.0,uWind.z)*uTime*1.1;
  vec4 big = textureLod(uNoise2, (p.xz+w.xz*0.6)*0.0019, 0.0);
  float h = CT + (big.r-0.5)*34.0 - p.y;
  if(h < -11.0) return 0.0;
  vec4 n = textureLod(tN3, (p+w)*vec3(0.0098,0.0125,0.0098), 0.0);
  float d = smoothstep(-2.0, 9.5, h + (n.r-0.55)*30.0);
  if(hi && d > 0.0){
    vec4 e = textureLod(tN3, (p+w*1.7+vec3(0,uTime*0.25,0))*0.041, 0.0);
    d = sat(d - (1.0-d)*(e.g*0.75+e.b*0.35)*1.25);
  }
  return d;
}
// 焼き込みの範囲の外は、何にも遮られていないものとして扱う
vec4 lv(vec3 p){ vec3 u=abs((p-uVolMin)*uVolInv-0.5); float k=smoothstep(0.42,0.50,max(u.x,u.z)); return mix(lightVol(p),vec4(1.0,1.0,0.2,1.0),k); }
float fogD(vec3 p){
  float y = p.y - CT;
  float n = textureLod(tN3, p*0.0062 + vec3(uTime*0.004,0,uTime*0.002), 0.0).r;
  float f = uFog.x*exp(-max(y,0.0)*uFog.y)*(0.35+1.5*n*n) + uFog.z;
  // 滝つぼから立ちのぼるしぶき
  vec3 q = (p - vec3(${FALLS_FOOT[0].toFixed(1)}, CT+10.0, ${FALLS_FOOT[1].toFixed(1)}))*vec3(0.030,0.030,0.030);
  f += 0.034*exp(-dot(q,q))*(0.2+1.6*n);
  float ck = caveK(p); if(ck > 0.0) f += ck*0.020*(0.35+1.3*textureLod(tN3, p*0.045+vec3(uTime*0.006,uTime*0.004,0), 0.0).r);
  return f;
}
void main(){
  float d = depthAt(vUv);
  vec3 wp = worldPos(vUv, min(d,0.9999999)); vec3 rd = wp-uCam; float tm = length(rd); rd /= tm;
  bool skyPx = d >= 1.0; if(skyPx) tm = 4200.0;
  float j = ign(gl_FragCoord.xy), mu = dot(rd,uSunDir);
  vec3 up = irradiance(vec3(0,1,0));
  // --- 雲海
  vec3 cC = vec3(0); float cT = 1.0, tc = 1e5;
  float yT = CT+27.0, yB = CT-26.0, ta, tb;
  if(abs(rd.y) < 1e-4) rd.y = 1e-4;
  float a1 = (yT-uCam.y)/rd.y, a2 = (yB-uCam.y)/rd.y; ta = max(min(a1,a2),0.0); tb = min(max(a1,a2), min(tm, 3600.0));
  if(tb > ta){
    float ph = 0.72*hg(mu,0.62) + 0.28*hg(mu,-0.12), phW = 0.075, tw = 0.0;
    float len = tb-ta, inv = 1.0/float(uCloudSteps), pt = ta;
    for(int i=0;i<uCloudSteps;i++){
      float x = (float(i)+j)*inv; float t = ta + len*mix(x*sqrt(x), x*x*x, sat(len/1500.0)); float dt = max(t-pt, len*inv*0.15); pt = t;
      vec3 p = uCam+rd*t; float dn = cloud(p,true);
      if(dn > 0.01){
        vec4 v = lv(p);
        float od = cloud(p+uSunDir*5.0,false)*7.0 + cloud(p+uSunDir*17.0,false)*15.0;
        float s1 = exp(-od*0.150), s2 = exp(-od*0.034);
        vec3 sun = uSunCol*v.g*(s1*ph*1.15 + s2*phW)*mix(0.45,1.0,1.0-exp(-dn*5.0))*2.25;
        float deep = sat((CT+6.0-p.y)/30.0);
        vec3 amb = up*(0.32+0.68*v.r)*mix(0.36,0.10,deep)*uAmb;
        float ex = dn*0.105, Ti = exp(-ex*dt);
        cC += cT*(1.0-Ti)*(sun+amb); tw += cT*(1.0-Ti)*t; cT *= Ti;
        if(cT < 0.02){ cT = 0.0; break; }
      }
    }
    if(cT < 0.999) tc = tw/max(1.0-cT,1e-3);
  }
  // --- 霧と光の筋
  vec3 fC = vec3(0); float fT = 1.0, Tc = 1.0;
  float dw = uDawn.x, phF = (0.62*hg(mu,0.76) + 0.38*hg(mu,0.25))*mix(0.60,0.38,dw), tl = min(tm, 620.0), pt = 0.0; bool past = false;
  vec3 ambF = mix(up, envDir(normalize(vec3(rd.x,max(rd.y,0.04),rd.z)),3.0), 0.55)*vec3(0.84,0.98,1.16)*0.24*uAmb;
  for(int i=0;i<uFogSteps;i++){
    float x = (float(i)+j)/float(uFogSteps); float t = tl*x*sqrt(x); float dt = t-pt; pt = t;
    vec3 p = uCam+rd*t; float s = fogD(p); vec4 v = lv(p);
    if(!past && t > tc){ Tc = fT; past = true; }
    float vis = past ? cT : 1.0;
    float Ti = exp(-s*dt);
    fC += fT*(1.0-Ti)*vis*(uSunCol*v.g*phF*0.80 + ambF*mix(0.25+0.75*v.r, v.r, caveK(p)) + uSunCol*vec3(0.30,0.24,0.18)*v.b*0.05*caveK(p));
    fT *= Ti;
  }
  if(tm > 620.0){ // 遠方の大気
    float s = (uFog.x*0.5*exp(-max(uCam.y+rd.y*900.0-CT,0.0)*uFog.y) + uFog.z*0.8)*(1.0-0.35*dw); float Ti = exp(-s*min(tm-620.0, 3400.0)*0.85);
    vec3 hz = envDir(normalize(vec3(rd.x,max(rd.y,0.03),rd.z)),2.5)*0.80 + uSunCol*phF*0.14;
    fC += fT*(1.0-Ti)*(past?cT:1.0)*hz; fT *= Ti;
  }
  if(!past) Tc = fT;
  o = vec4(fC + cC*Tc, fT*cT);
}`;

export const VOLTEMP = /* glsl */`${HEAD}${RECON}
uniform sampler2D tCur, tHist; uniform mat4 uPrevVP; uniform vec2 uTx; uniform float uReset; uniform bool uEdge;
void main(){
  float d = depthAt(vUv), z0 = linZ(d), n = 1.0; vec4 c = textureLod(tCur,vUv,0.0), lo=c, hi=c, av=c;
  // 奥行きが違う所(岩と空の境目)は混ぜない。混ぜると、動いたときに岩の縁に沿って灰色の縁取りが残る。読み取りが増えるので、書き出しのときだけ行う
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) if(x!=0||y!=0){ vec2 q=vUv+vec2(x,y)*uTx; if(uEdge && abs(linZ(depthAt(q))-z0) > 0.2*z0) continue; vec4 s=textureLod(tCur,q,0.0); lo=min(lo,s); hi=max(hi,s); av+=s; n+=1.0; }
  av/=n; vec4 ex=(hi-lo)*0.35; lo-=ex; hi+=ex;
  vec3 p = worldPos(vUv,min(d,0.9999999));
  vec3 r = p-uCam; float l=length(r); p = uCam + r/l*min(l,220.0);
  vec4 q = uPrevVP*vec4(p,1.0); vec2 u = q.xy/q.w*0.5+0.5;
  float k = (q.w<=0.0||any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1)))) ? 1.0 : 0.07;
  o = mix(clamp(textureLod(tHist,u,0.0),lo,hi), mix(c,av,0.35), max(k,uReset));
}`;

export const AO = /* glsl */`${HEAD}${RECON}
uniform mat4 uProj, uInvProj; uniform vec2 uTx; uniform float uFrame; uniform int uSlices;
// 深度は最も近い画素の値なので、位置もその画素の中心で求める(ずれると斜めの面に縞が出る)
vec3 vp(vec2 uv){ vec2 R=vec2(textureSize(tDepth,0)); uv=(floor(uv*R+0.01)+0.5)/R; float d=textureLod(tDepth,uv,0.0).r; vec4 p=uInvProj*vec4(uv*2.0-1.0,d*2.0-1.0,1.0); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p + 5.588238*mod(uFrame,64.0), vec2(0.06711056,0.00583715)))); }
void main(){
  float d = depthAt(vUv); if(d>=1.0){ o=vec4(1); return; }
  vec3 P = vp(vUv); float z=-P.z; if(z>90.0){ o=vec4(1); return; }
  vec3 px=vp(vUv+vec2(uTx.x,0)), mx=vp(vUv-vec2(uTx.x,0)), py=vp(vUv+vec2(0,uTx.y)), my=vp(vUv-vec2(0,uTx.y));
  vec3 dx = abs(px.z-P.z)<abs(mx.z-P.z)?px-P:P-mx, dy = abs(py.z-P.z)<abs(my.z-P.z)?py-P:P-my;
  vec3 N = normalize(cross(dx,dy));
  float R = 0.55+z*0.035, rs = min(R*uProj[1][1]*0.5/z, 0.16); float asp = uTx.x/uTx.y;
  float n = ign(gl_FragCoord.xy), n2 = fract(n*7.13+0.37), occ=0.0;
  for(int s=0;s<uSlices;s++){
    float a = (float(s)+n)*3.14159265/float(uSlices); vec2 dir = vec2(cos(a)*asp,sin(a));
    for(int sd=0;sd<2;sd++){ float h=0.0; vec2 dd = sd==0?dir:-dir;
      for(int i=1;i<=4;i++){ float r=(float(i)-n2*0.9)/4.0; vec3 q=vp(vUv+dd*rs*r*r)-P; float l=length(q); float c=dot(q/max(l,1e-4),N)-0.10; h=max(h,c*clamp(1.4-l/R,0.0,1.0)); }
      occ += h; }
  }
  o = vec4(clamp(1.0-occ/float(uSlices*2)*1.35,0.0,1.0));
}`;

export const COMPOSITE = /* glsl */`${HEAD}${RECON}
uniform sampler2D tColor, tVol, tAO; uniform vec2 uVolRes, uAORes;
vec4 up4(sampler2D t, vec2 res, float z, bool ao){
  vec2 q = vUv*res-0.5, b=floor(q), f=q-b; vec4 s=vec4(0); float W=0.0;
  for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1); vec2 u=(clamp(b+k,vec2(0),res-1.0)+0.5)/res; float zz=linZ(depthAt(u));
    vec2 w2=mix(1.0-f,f,k); float w=(w2.x*w2.y+0.02)/(1e-3+abs(zz-z)/z); s+=textureLod(t,u,0.0)*w; W+=w; }
  return s/W;
}
void main(){
  float d=textureLod(tDepth,vUv,0.0).r, z=linZ(d); vec3 c=textureLod(tColor,vUv,0.0).rgb;
  if(d<1.0){ float ao=up4(tAO,uAORes,z,true).r; float l=dot(c,vec3(.33)); ao=mix(ao,1.0,clamp(l*0.10,0.0,0.6)); c*=mix(vec3(ao),vec3(1),0.10+0.10*clamp(c/max(l,1e-3),0.0,1.5)); }
  vec4 v=up4(tVol,uVolRes,z,false);
  o=vec4(c*v.a+v.rgb,1.0);
}`;

export const TAA = /* glsl */`${HEAD}${RECON}
uniform sampler2D tCur, tHist; uniform mat4 uPrevVP; uniform vec2 uInRes, uOutRes, uJit; uniform float uReset;
vec3 enc(vec3 c){ c=max(c,0.0); return c/(1.0+max(c.r,max(c.g,c.b))); }
vec3 dec(vec3 c){ return c/max(1.0-max(c.r,max(c.g,c.b)),1e-3); }
vec3 ycc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0,-.5)),dot(c,vec3(-.25,.5,-.25))); }
vec3 rgb(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
vec3 hist(vec2 uv){ // Catmull-Rom(5点)
  vec2 p=uv*uOutRes, c=floor(p-0.5)+0.5, f=p-c, w0=f*(-0.5+f*(1.0-0.5*f)), w1=1.0+f*f*(-2.5+1.5*f), w2=f*(0.5+f*(2.0-1.5*f)), w3=f*f*(-0.5+0.5*f);
  vec2 w12=w1+w2, t0=(c-1.0)/uOutRes, t3=(c+2.0)/uOutRes, t12=(c+w2/w12)/uOutRes;
  vec4 r=vec4(textureLod(tHist,vec2(t12.x,t0.y),0.0).rgb,1.0)*(w12.x*w0.y)+vec4(textureLod(tHist,vec2(t0.x,t12.y),0.0).rgb,1.0)*(w0.x*w12.y)
    +vec4(textureLod(tHist,t12,0.0).rgb,1.0)*(w12.x*w12.y)+vec4(textureLod(tHist,vec2(t3.x,t12.y),0.0).rgb,1.0)*(w3.x*w12.y)+vec4(textureLod(tHist,vec2(t12.x,t3.y),0.0).rgb,1.0)*(w12.x*w3.y);
  return max(r.rgb/r.a,0.0);
}
void main(){
  vec2 q = vUv*uInRes - uJit; vec2 b=floor(q); vec3 m1=vec3(0),m2=vec3(0),acc=vec3(0); float W=0.0, zb=2.0, zc=1.0, bw=0.0;
  vec3 mn=vec3(9),mx=vec3(-9);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 pc=b+vec2(x,y)+0.5, u=pc/uInRes; vec3 c=ycc(enc(textureLod(tCur,u,0.0).rgb)); vec2 dl=pc-q; float dd=dot(dl,dl), w=exp(-2.29*dd);
    m1+=c; m2+=c*c; acc+=c*w; W+=w; bw=max(bw,w); mn=min(mn,c); mx=max(mx,c);
    if(x==0||y==0){ float d=textureLod(tDepth,u,0.0).r; if(x==0&&y==0) zc=d; zb=min(zb,d); }
  }
  acc/=W; m1/=9.0; vec3 sd=sqrt(max(m2/9.0-m1*m1,0.0));
  vec3 p=worldPos(vUv,min(zb,0.9999999)); vec4 h=uPrevVP*vec4(p,1.0); vec2 hu=h.xy/h.w*0.5+0.5;
  bool off=any(lessThan(hu,vec2(0)))||any(greaterThan(hu,vec2(1)))||h.w<=0.0;
  vec3 H=ycc(hist(hu));
  vec3 lo=max(m1-1.25*sd,mn), hi=min(m1+1.25*sd,mx); vec3 cen=(lo+hi)*0.5, ext=(hi-lo)*0.5+1e-4, dv=H-cen, un=abs(dv/ext); float mu=max(un.x,max(un.y,un.z));
  if(mu>1.0) H=cen+dv/mu;
  float mv=length((hu-vUv)*uOutRes);
  float k=clamp(0.045+0.075*bw+min(mv*0.006,0.07),0.0,0.3); if(off) k=1.0;
  o=vec4(max(rgb(mix(H,acc,max(k,uReset))),0.0),min(linZ(zc),4000.0));
}`;

export const DOWN = /* glsl */`${HEAD}
uniform sampler2D tSrc; uniform vec2 uTx; uniform bool uFirst;
vec3 dec(vec3 c){ return c/max(1.0-max(c.r,max(c.g,c.b)),2e-2); }
vec3 g(vec2 k){ vec3 c=textureLod(tSrc,vUv+k*uTx,0.0).rgb; if(uFirst){ c=dec(c); float l=max(c.r,max(c.g,c.b)); c*=max(l-0.9,0.0)/max(l,1e-3)*0.75+0.25; c/=1.0+l*0.04; } return c; }
void main(){ vec3 c=g(vec2(0))*4.0; c+=g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)); c+=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*0.5; o=vec4(c/10.0,1.0); }`;
export const UP = /* glsl */`${HEAD}
uniform sampler2D tSrc; uniform vec2 uTx; uniform float uK;
void main(){ vec3 c=textureLod(tSrc,vUv,0.0).rgb*4.0; for(int i=0;i<4;i++){ vec2 s=vec2((i&1)*2-1,(i>>1)*2-1); c+=textureLod(tSrc,vUv+s*uTx,0.0).rgb*1.0; vec2 a=i<2?vec2(s.x,0):vec2(0,(i&1)*2-1); c+=textureLod(tSrc,vUv+a*uTx,0.0).rgb*2.0; } o=vec4(c/16.0*uK,1.0); }`;

const COC = /* glsl */`uniform vec4 uDof; float coc(float z){ float k=1.0/max(z,0.05)-1.0/uDof.x, n=clamp(k*0.95-0.75,0.0,1.0), f=clamp(-k*1.3-0.22,0.0,1.0); return z<uDof.x?n*uDof.y:f*uDof.z; }`;
export const DOF = /* glsl */`${HEAD}${COC}
uniform sampler2D tSrc; uniform vec2 uRes; uniform int uN;
void main(){
  vec4 s0=textureLod(tSrc,vUv,0.0); float z=s0.a, c0=coc(z), R=max(uDof.y,uDof.z*step(uDof.x,5.0)), inv=1.0/float(uN); vec4 s=vec4(s0.rgb,1.0); float near=0.0;
  float rt=6.2831*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
  for(int i=0;i<uN;i++){ float r=sqrt((float(i)+0.5)*inv),a=float(i)*2.39996+rt; vec4 c=textureLod(tSrc,vUv+vec2(cos(a),sin(a))*r*R/uRes,0.0); float cc=coc(c.a); if(c.a>z) cc=min(cc,c0*1.5); float w=smoothstep(r*R-1.0,r*R+1.0,cc); s+=vec4(c.rgb,1.0)*w; near+=c.a<z?w*cc:0.0; }
  o=vec4(s.rgb/s.a, clamp(max(c0,near*inv*1.4)/4.0,0.0,1.0));
}`;
export const FINAL = /* glsl */`${HEAD}
uniform sampler2D tSrc,tBloom,tDof; uniform vec2 uTx; uniform float uExp,uBloom,uFrame,uSharp,uDofOn,uFade; uniform vec3 uSunS; uniform vec2 uSrcRes; uniform float uUp;
vec3 bic(vec2 uv){ vec2 p=uv*uSrcRes, c=floor(p-0.5)+0.5, f=p-c, w0=f*(-0.5+f*(1.0-0.5*f)), w1=1.0+f*f*(-2.5+1.5*f), w2=f*(0.5+f*(2.0-1.5*f)), w3=f*f*(-0.5+0.5*f), w12=w1+w2, t0=(c-1.0)/uSrcRes, t3=(c+2.0)/uSrcRes, t12=(c+w2/w12)/uSrcRes;
  vec4 r=vec4(textureLod(tSrc,vec2(t12.x,t0.y),0.0).rgb,1.0)*(w12.x*w0.y)+vec4(textureLod(tSrc,vec2(t0.x,t12.y),0.0).rgb,1.0)*(w0.x*w12.y)+vec4(textureLod(tSrc,t12,0.0).rgb,1.0)*(w12.x*w12.y)+vec4(textureLod(tSrc,vec2(t3.x,t12.y),0.0).rgb,1.0)*(w3.x*w12.y)+vec4(textureLod(tSrc,vec2(t12.x,t3.y),0.0).rgb,1.0)*(w12.x*w3.y); return max(r.rgb/r.a,0.0); }
vec3 dec(vec3 c){ return c/max(1.0-max(c.r,max(c.g,c.b)),1e-3); }
// AgX(Troy Sobotka 考案)の近似と、映画風の味付け
vec3 agx(vec3 v){
  const mat3 A=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104);
  v=A*v; v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.0,1.0);
  vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+0.4298*x2+0.1191*v-0.00232;
}
vec3 agxInv(vec3 v){ const mat3 A=mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116); return A*v; }
void main(){
  vec3 c;
  if(uUp>0.5) c=min(bic(vUv),0.999); // 拡大時: バイキュビック自体に輪郭を立てる効果がある
  else { c=textureLod(tSrc,vUv,0.0).rgb;
    vec3 n=textureLod(tSrc,vUv+vec2(0,uTx.y),0.0).rgb,s=textureLod(tSrc,vUv-vec2(0,uTx.y),0.0).rgb,e=textureLod(tSrc,vUv+vec2(uTx.x,0),0.0).rgb,w=textureLod(tSrc,vUv-vec2(uTx.x,0),0.0).rgb;
    vec3 mn=min(c,min(min(n,s),min(e,w))),mx=max(c,max(max(n,s),max(e,w)));
    vec3 am=sqrt(clamp(min(mn,1.0-mx)/max(mx,1e-4),0.0,1.0)); vec3 k=-am*uSharp; c=clamp((c+(n+s+e+w)*k)/(1.0+4.0*k),0.0,0.999); }
  if(uDofOn>0.5){ vec4 d=textureLod(tDof,vUv,0.0); c=mix(c,d.rgb,smoothstep(0.22,0.60,d.a)); }
  c=dec(c); vec3 b=textureLod(tBloom,vUv,0.0).rgb; c=mix(c,b,uBloom);
  vec2 q=vUv-0.5; c*=1.0-dot(q,q)*0.62;
  c*=uExp;
  c=agx(c);
  // 色の分離: 暗部は青緑、明部は琥珀。中間のコントラストを足す
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=pow(max(c,0.0),vec3(1.24)); c*=1.10; l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,1.30);
  c+=mix(vec3(-0.012,0.002,0.016),vec3(0.018,0.004,-0.016),smoothstep(0.12,0.75,l))*smoothstep(0.0,0.1,l);
  c=agxInv(c); c=clamp(c,0.0,1.0);
  float g=fract(sin(dot(gl_FragCoord.xy+mod(uFrame,61.0)*17.0,vec2(12.9898,78.233)))*43758.5453)-0.5; c+=g*(0.014*(1.0-l)+0.004);
  o=vec4(c*uFade,1.0);
}`;
export const SKY = /* glsl */`${HEAD}${COMMON}
uniform sampler2D tSky; uniform mat4 uInvVP; uniform vec3 uCam;
void main(){ vec4 p=uInvVP*vec4(vUv*2.0-1.0,1.0,1.0); vec3 d=normalize(p.xyz/p.w-uCam);
  vec3 e=skyTilt(d); float v=acos(clamp(e.y,-1.0,1.0))*0.31830989*(180.0/94.0); vec3 c=v<0.999?skyGrade(textureLod(tSky,vec2(0.5+atan(e.x,-e.z)*0.15915494,v),0.0).rgb,d):envDir(d,1.0);
  float mu=dot(d,uSunDir); c*=mix(vec3(1.30,1.62,1.86),vec3(1.05,0.97,0.86),smoothstep(-0.75,0.85,mu)); c/=1.0+lum(c)*0.09; c+=uSunCol*mix(1.6,5.0,uDawn.x)*smoothstep(0.99988-0.00006*uDawn.x,0.99996,mu)*step(0.0,d.y); o=vec4(c,1.0); }`;
