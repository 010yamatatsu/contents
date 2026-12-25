// 世界の配置。焼き込み(tools/)と実行時の両方が同じ値を使う。
// 座標: メートル。道は z の大きい方(洞窟)から小さい方(山頂)へ進む。
//   洞窟 100〜36 → 棚道 36〜-69 → 吊り橋 -69.5〜-120 → 岩山の登り -120〜-206 → 山頂 -206〜-224
export const VERSION = 2;
export const TERRAIN_PARTS = 8; // 地形の焼き込みの分割数(tools/bake.py と合わせる)

// 太陽の方向(原点から太陽へ)。谷の朝は高さ約 13 度(HDRI の太陽と同じ)、山頂の日の出は約 7 度で、光の格子を別に焼く
const az = 0.87, el = 0.225, el2 = 0.125, dir = e => [Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)];
export const SUN_AZ = az, SUN_EL = el, SUN_EL2 = el2;
export const sunDirAt = dir;
export const SUN_DIR = dir(el), SUN_DIR2 = dir(el2);

export const CLOUD_TOP = -26;
export const BOUNDS = { min: [-120, -100, -470], max: [300, 150, 150] };
export const WALK_Z = [100, -224];
export const BRIDGE = { z0: -69.5, z1: -120, slope: 0.62, y0: 4.671, y1: 11, sag: 2.3, half: 0.72 };
export const SUMMIT_Y = 42;
export const TARN = { x: 63.3, y: 40.10, z: -213.6, rx: 4.2, rz: 3.7 }; // 山頂の池(水面の高さ)
export const HALL = { z: 85, dx: 5.2 }; // 洞窟の広間の池
export const CAVE = { min: [-17, -11, 26], max: [19, 16, 108] }; // 洞窟用の細かい光の格子の範囲

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export const baseX = z => 3.0 * Math.sin(z * 0.045) + 1.6 * Math.sin(z * 0.11 + 1.3);
const lineX = z => 0.4 + (-66 - z) * BRIDGE.slope;
const climbX = z => 37.2 + 19 * ss(-172, -210, z) + 1.6 * Math.sin((z + 128) * 0.10) * ss(-128, -140, z) * ss(-206, -190, z);
export const pathX = z => z > -58 ? baseX(z) : mix(mix(baseX(z), lineX(z), ss(-58, -68, z)), climbX(z), ss(-121, -131, z));
export const ledgeY = z => -0.055 * z + 0.9 * Math.sin(z * 0.07 + 0.5);
const climbY = z => { const t = Math.min(1, Math.max(0, (-120 - z) / 86)); return BRIDGE.y1 + (SUMMIT_Y - BRIDGE.y1) * mix(t, ss(0, 1, t), 0.25); };
export const bridgeT = z => (BRIDGE.z0 - z) / (BRIDGE.z0 - BRIDGE.z1);
export const pathY = z => { if (z > BRIDGE.z0) return ledgeY(z); if (z < BRIDGE.z1) return climbY(z); const t = bridgeT(z); return mix(BRIDGE.y0, BRIDGE.y1, t) - BRIDGE.sag * 4 * t * (1 - t); };
export const onBridge = z => z < BRIDGE.z0 && z > BRIDGE.z1;
// 洞窟の流れ: 出口の近くから湧き、奥の池へ注ぐ
export const streamX = z => pathX(z) + 2.35 + 0.35 * Math.sin(z * 0.31);
export const streamY = z => ledgeY(Math.min(z, 75)) - 0.26;

// 岩の柱: x, z, 半径, 頂の高さ
export const PILLARS = [
  [56, -92, 8.5, 13],
  [92, -150, 13, 45],
  [131, -112, 9.5, 27],
  [152, -212, 16, 64],
  [101, -243, 11, 33],
  [186, -78, 12, 22],
  [226, -262, 20, 52],
];
// 大瀑布の落ち口: x, y, z, 半幅。壁は谷に対して斜めで、朝日が横から当たる
export const FALLS = { x: 27, y: 74, z: -244, w: 27 };
export const FALLS_N = [0.68, 0.7332];
export const FALLS_FOOT = [FALLS.x + FALLS_N[0] * 12, FALLS.z + FALLS_N[1] * 12]; // 滝つぼ(しぶきと音の中心)
const f3 = a => a.map(v => v.toFixed(3)).join(',');
export const layoutGLSL = /* glsl */`
#define N_PILLAR ${PILLARS.length}
const vec4 PILLARS[N_PILLAR] = vec4[N_PILLAR](${PILLARS.map(p => `vec4(${f3(p)})`).join(',')});
const vec4 FALLS = vec4(${f3([FALLS.x, FALLS.y, FALLS.z, FALLS.w])});
const vec2 FALLS_N = vec2(${FALLS_N.join(',')});
const vec3 SUN_DIR = vec3(${SUN_DIR.map(v => v.toFixed(6)).join(',')});
const vec3 TARN = vec3(${f3([TARN.x, TARN.y, TARN.z])}); const vec2 TARN_R = vec2(${f3([TARN.rx, TARN.rz])});
float ss(float a, float b, float x){ float t = clamp((x-a)/(b-a),0.0,1.0); return t*t*(3.0-2.0*t); }
float baseX(float z){ return 3.0*sin(z*0.045) + 1.6*sin(z*0.11+1.3); }
float pathX(float z){ float b = baseX(z); if(z > -58.0) return b;
  float l = 0.4 + (-66.0-z)*${BRIDGE.slope}, c = 37.2 + 19.0*ss(-172.0,-210.0,z) + 1.6*sin((z+128.0)*0.10)*ss(-128.0,-140.0,z)*ss(-206.0,-190.0,z);
  return mix(mix(b,l,ss(-58.0,-68.0,z)),c,ss(-121.0,-131.0,z)); }
float ledgeY(float z){ return -0.055*z + 0.9*sin(z*0.07+0.5); }
float pathY(float z){ if(z > ${BRIDGE.z0.toFixed(1)}) return ledgeY(z);
  if(z < ${BRIDGE.z1.toFixed(1)}){ float t = clamp((-120.0-z)/86.0,0.0,1.0); return ${BRIDGE.y1.toFixed(1)} + ${(SUMMIT_Y - BRIDGE.y1).toFixed(1)}*mix(t,ss(0.0,1.0,t),0.25); }
  float t = (${BRIDGE.z0.toFixed(1)}-z)/${(BRIDGE.z0 - BRIDGE.z1).toFixed(1)}; return mix(${BRIDGE.y0},${BRIDGE.y1.toFixed(1)},t) - ${BRIDGE.sag}*4.0*t*(1.0-t); }
float streamX(float z){ return pathX(z) + 2.35 + 0.35*sin(z*0.31); }
// 道の外側(谷側)と内側(岩側)の幅、谷がどちらにあるか(+1 = x の大きい側)
float side(float z){ return z < -95.0 ? -1.0 : 1.0; }
float ledgeWo(float z){ return 2.1 + 0.8*sin(z*0.19+0.7) + 0.5*sin(z*0.43); }
float ledgeWi(float z){ return 1.7 + 0.5*sin(z*0.23+2.0); }
float pathWo(float z){ return ledgeWo(z) + 1.8*exp(-pow((z+68.0)/4.0,2.0)) + 2.0*ss(-198.0,-208.0,z); }
float pathWi(float z){ return ledgeWi(z) + 11.0*ss(-194.0,-206.0,z); }
// 山頂の台地は、道から東へ下がる(池ごしに雲海を見下ろすため)
float tarnDrop(vec3 p){ float sx = p.x - pathX(p.z); return ss(-201.0,-207.0,p.z)*(1.7*ss(0.9,3.4,sx) + 0.6*ss(11.2,13.6,sx)); }
// 棚道の張り出し(形)と、歩く所をくり抜く範囲(吊り橋の間は無し)
float ledgeK(float z){ return smoothstep(-92.0,-66.0,z) * smoothstep(62.0,40.0,z); }
float pathK(float z){ return max(ss(-74.0,-70.6,z)*ss(103.0,99.0,z), ss(-119.0,-121.6,z)*ss(-229.0,-222.0,z)); }
`;
