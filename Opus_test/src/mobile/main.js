// スマホ版の入口。風景・歩き方・音・カメラワークは PC 版と同じ部品を使い、データ・画質・操作だけを替える
import * as THREE from 'three';
import { U } from '../engine/common.js';
import { MobilePipeline, MOBILE, STEPS, Governor } from './pipe.js';
import { Loader, terrainPack, modelsPack, placePack, skyData, texture, breathe } from './load.js';
import { UI } from './ui.js';
import { Touch } from './touch.js';
import { buildTerrain } from '../world/terrain.js';
import { buildFar } from '../world/far.js';
import { populate } from '../world/populate.js';
import { buildMood } from '../world/mood.js';
import { buildDaylight } from '../world/daylight.js';
import { bridgeSway, foot } from '../world/bridge.js';
import { pathX, pathY, onBridge, bridgeT } from '../world/layout.js';
import { stamp } from '../world/pvs.js';
import { Collider, Player } from '../player.js';
import { Cinema, TOTAL } from '../cinema.js';
import { Sound } from '../audio.js';

const q = new URLSearchParams(location.search), ui = new UI(), $ = ui.$, canvas = document.querySelector('#c'), store = (k, d) => { try { return localStorage.getItem('m_' + k) ?? d; } catch { return d; } };
const fail = e => { const m = e?.stack || String(e); console.error(e); ui.fail(e?.plain ? e.message : '動かせませんでした。\n' + (e?.message && !m.includes(e.message) ? e.message + '\n' : '') + m); window.__fail = m; }; window.__stop = fail; // index.html が、起動の途中で止まったときにも呼ぶ
addEventListener('error', e => fail(e.error || e.message)); addEventListener('unhandledrejection', e => fail(e.reason));
// 前回、動き出す前に止まっていたら(メモリ不足でブラウザが閉じた場合など)、軽い画質から始める
let crashed = false; try { crashed = sessionStorage.getItem('boot') === '1'; sessionStorage.setItem('boot', '1'); } catch { /* 保存できない設定のブラウザ */ }

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.info.autoReset = false; renderer.setClearColor(0, 1); renderer.setPixelRatio(1);
renderer.debug.onShaderError = (gl, p, v, f) => { throw new Error('この端末でシェーダーを準備できませんでした\n' + [v, f].map(x => gl.getShaderInfoLog(x)).join('\n').trim().slice(0, 600) + '\n' + gl.getProgramInfoLog(p)); };
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ui.fail('描画が止まりました(メモリ不足か、ほかのアプリへの切り替えのため)。\nもう一度読み込むと続けられます。'); });
const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.12, 5200), scene = new THREE.Scene(), t0 = performance.now(), marks = {};

// ---- 読み込み
const MB = v => (v / 1e6).toFixed(1), L = await new Loader((a, b) => ui.progress(b ? a / b * 0.80 : 0, `読み込み中 ${MB(a)} / ${MB(b)}MB(${b ? Math.floor(a / b * 100) : 0}%)`)).open();
const names = ['terrain', 'place', 'models', 'pvs', 'volume', 'dawn', 'cave', 'sky', 'noise', 'collide', 'terrain_a', 'terrain_n', 'rocks_a', 'rocks_n', 'plants_a', 'plants_n', 'props_a', 'props_n', 'fir_a', 'fir_n'], D = Object.fromEntries(await Promise.all(names.map(async n => [n, await L.pack(n + '.bin')])));
marks.load = performance.now() - t0; const stage = async (k, t) => { ui.progress(0.80 + 0.20 * k, t); await breathe(); };

// ---- 共有テクスチャ
await stage(0.05, '風景を組み立てています');
const lin = (t, wrap = THREE.RepeatWrapping) => { t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = wrap; if ('wrapR' in t) t.wrapR = wrap; t.needsUpdate = true; return t; }, edge = THREE.ClampToEdgeWrapping;
const volTex = p => lin(new THREE.Data3DTexture(p.a.vol, ...p.meta.dim), edge), volDay = volTex(D.volume), volDawn = volTex(D.dawn);
{ const m = D.volume.meta; U.uVol.value = volDay; U.uVolMin.value.set(...m.min); U.uVolInv.value.set(...m.max.map((v, i) => 1 / (v - m.min[i]))); }
{ const t = new THREE.Data3DTexture(D.cave.a.vol, ...D.cave.meta.dim); t.type = THREE.HalfFloatType; U.uCave.value = lin(t, edge); }
const { n2, n3 } = D.noise.meta, noise3 = lin(new THREE.Data3DTexture(D.noise.a.n3, n3, n3, n3));
{ const t = U.uNoise2.value = lin(new THREE.DataTexture(D.noise.a.n2, n2, n2)); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; }
const skyT = lin(new THREE.DataTexture(skyData(D.sky), D.sky.meta.w, D.sky.meta.rows, THREE.RGBFormat, THREE.UnsignedInt5999Type), edge); skyT.wrapS = THREE.RepeatWrapping;
{ const m = D.sky.meta, mips = []; for (let i = 0; i < m.envMips; i++) mips.push({ data: D.sky.a['env' + i], width: Math.max(1, m.envW >> i), height: Math.max(1, m.envH >> i) });
  const t = new THREE.DataTexture(mips[0].data, m.envW, m.envH, THREE.RGBAFormat, THREE.HalfFloatType); t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.wrapT = edge; t.needsUpdate = true; U.uEnv.value = t; m.sh.forEach((c, i) => U.uSH.value[i].set(...c)); }

// ---- 画質。auto は「中」から始め、実際の滑らかさに合わせて解像度を変える
const state = { quality: store('quality', 'auto'), sens: store('sens', '1'), sound: store('sound', '1'), hud: store('hud', '0') }; if (q.has('q')) state.quality = q.get('q'); if (state.quality !== 'auto' && !MOBILE[state.quality]) state.quality = 'auto';
let tier = state.quality === 'auto' ? crashed ? 'low' : 'medium' : state.quality, factor = 1, wq = {}; const NAMES = { high: '高', medium: '中', low: '低' };
const pipe = new MobilePipeline(renderer, { sky: skyT, noise3 });
const refresh = () => { wq = { ...MOBILE[tier], out: pipe.ih / 1080, scale: 1 }; }; // 草の刃や綱の太さは、実際の本描画の画素数で決める
let size = ''; function resize(force) {
  const w = innerWidth, h = innerHeight, H = Math.min(MOBILE[tier].H, Math.round(Math.min(w, h) * (+q.get('dpr') || devicePixelRatio || 1))), k = H / Math.min(w, h), cw = Math.round(w * k), ch = Math.round(h * k), id = [cw, ch, tier].join(); if (w < h && size && !force) return; if (id === size && !force) return; size = id;
  renderer.setSize(cw, ch, false); cam.aspect = cw / ch; cam.updateProjectionMatrix(); pipe.configure(cw, ch, { ...MOBILE[tier], scale: MOBILE[tier].scale * factor }); refresh();
}
const gov = new Governor({ scale: f => { factor = f; pipe.inner(MOBILE[tier].scale * f); refresh(); }, tier: (d, fps) => { const o = ['low', 'medium', 'high'], i = o.indexOf(tier) + d; if (!o[i] || (d > 0 && (fps < 57 || gov.fell))) return false; if (d < 0) gov.fell = true; tier = o[i]; factor = 1; resize(true); ui.toast(d < 0 ? '動きを滑らかにするため、画質を下げました' : '余裕があるので、画質を上げました'); return true; } });
gov.on = state.quality === 'auto'; if (gov.on && crashed) { gov.fell = true; ui.toast('前回は途中で止まったため、軽い画質で始めます'); }

// ---- 風景
const aniso = MOBILE.medium.aniso, tex = async (n, k = 1) => texture(D[n], renderer, k), astc = renderer.extensions.has('WEBGL_compressed_texture_astc');
const [tA, tN, rA, rN, pA, pN, prA, prN, fA, fN] = await Promise.all([tex('terrain_a', aniso), tex('terrain_n', aniso), tex('rocks_a', aniso), tex('rocks_n', aniso), tex('plants_a'), tex('plants_n'), tex('props_a', aniso), tex('props_n', aniso), tex('fir_a'), tex('fir_n')]);
await stage(0.12, '風景を組み立てています'); const packT = terrainPack(D.terrain); await breathe();
const terrain = buildTerrain(packT, tA, tN); scene.add(terrain.group, buildFar(tA, tN, terrain.uniforms.uMean.value));
{ let o = 0; const s = D.pvs.a.seg, seg = D.pvs.meta.len.map(n => Array.from(s.subarray(o, o += n))); if (!terrain.setPVS({ stamp: stamp(terrain.chunks), seg })) throw new Error('見える範囲の一覧が地形と合いません'); }
const collider = new Collider(D.collide), player = new Player(collider, canvas); player.spawn(97, -0.35);
const world = { terrain, collider, cam, scene, pipe, quality: () => wq, updates: [(dt, cam) => terrain.update(cam, wq.tol)], pre: placePack(D.place), src: { fir: [fA, fN, D.fir_a.meta], sets: [modelsPack(D.models), rA, rN, pA, pN, prA, prN] } };
buildDaylight(world, pipe, volDay, volDawn); buildMood(world, pipe, D.cave); await stage(0.25, '草木と岩を並べています'); await populate(world, p => p); pipe.shadowHook = world.shadowHook; world.info = D.place.meta.info;
for (const k of Object.keys(D)) delete D[k]; world.pre = world.src = null; marks.build = performance.now() - t0 - marks.load; resize(true);

// ---- 進める・描く(PC 版の main.js と同じ)
const advance = dt => { U.uTime.value += dt; for (const f of world.updates) f(dt, cam); }, frame = dt => { advance(dt); pipe.render(scene, cam, dt); };
const onDeck = () => onBridge(cam.position.z) && Math.abs(cam.position.x - pathX(cam.position.z)) < 1.2;
const ride = (t, sag, on) => { const z = cam.position.z; foot.value.set(bridgeT(z), sag, 0); if (on) { const [a, b] = bridgeSway(z, t); cam.position.x += a; cam.position.y += b; } };
const cut = () => { pipe.reset = 1; pipe.focusSnap = true; pipe.shadows.forEach(s => { s.at = null; }); pipe.job = null; };

// ---- 音は読み込み中に作っておき、最初のタップで鳴らす(ブラウザは、触れる前の音を許さない)
let sound = null; await stage(0.35, '音を作っています'); try { sound = new Sound(); world.sound = sound; player.onStep = v => sound.step(player.pos, v); player.onLand = v => sound.land(player.pos, v); sound.mute(state.sound === '0'); if (sound.c.state === 'running') sound.c.suspend(); } catch (e) { console.warn('音を出せません', e); ui.note('この端末では音を出せません。'); }
marks.sound = performance.now() - t0 - marks.load - marks.build;

// ---- シェーダーの準備と下描き
await pipe.warmCount(scene, cam, (n, m) => ui.progress(0.80 + 0.20 * (0.40 + 0.45 * n / m), `描画の準備 ${n} / ${m}`));
{ const cu = []; pipe.fade = 0; scene.traverse(o => { if (o.frustumCulled) { cu.push(o); o.frustumCulled = false; } }); const spots = [[-214, -0.8], [-95, 0.4], [97, 0], [20, -0.2]];
  for (const [i, [z, yaw]] of spots.entries()) { await stage(0.86 + 0.03 * i, '描画の準備 仕上げ'); cam.position.set(pathX(z), pathY(z) + 1.66, z); cam.rotation.set(0, yaw, 0, 'YXZ'); cam.updateMatrixWorld(); cut(); frame(1 / 60); }
  cu.forEach(o => { o.frustumCulled = true; }); terrain.group.traverse(o => { if (o.geometry) for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) a.array = null; }); // 送り終えた地形の控えを捨て、メモリを空ける
  // この端末の速さをざっと測り、始めの解像度を決める
  const gl = renderer.getContext(), px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < 6; i++) frame(1 / 60); wait(); const s = performance.now(); for (let i = 0; i < 4; i++) frame(1 / 60); wait(); marks.probe = (performance.now() - s) / 4;
  if (gov.on && !crashed) { const m = marks.probe; if (m > 60) { tier = 'low'; gov.fell = true; gov.step = 1; } else gov.step = m > 38 ? 0 : m > 27 ? 1 : 2; factor = STEPS[gov.step]; resize(true); }
  cut(); pipe.fade = 0; U.uTime.value = 0; }
marks.total = performance.now() - t0;

// ---- 画面と操作
const touch = new Touch({ pad: $('.pad'), stick: $('.stick'), knob: $('.stick i'), jump: $('.jump'), run: $('.run') }, player); touch.sens = +state.sens; touch.onUse = k => { if (k === 'move') $('.tip.a').classList.add('off'); if (k === 'look') $('.tip.b').classList.add('off'); };
const film = new Cinema(), title = new Cinema(); title.t = 45; let mode = 'menu', prev = '', begun = false, sag = 0, upright = false, wake = null, dim = 0;
const setTier = k => { gov.on = k === 'auto'; gov.fell = false; gov.step = 2; factor = 1; tier = k === 'auto' ? 'medium' : k; gov.clear(2); resize(true); };
ui.bind(state, (k, v) => { if (k === 'quality') setTier(v); if (k === 'sens') touch.sens = +v; if (k === 'sound') sound?.mute(v === '0'); if (k === 'hud') { $('.hud').hidden = v !== '1'; pipe.prof = v === '1'; } }); $('.hud').hidden = state.hud !== '1'; pipe.prof = state.hud === '1';
{ const n = []; if (document.documentElement.dataset.only === 'mobile' && !matchMedia('(pointer: coarse)').matches) n.push('公開しているのはスマホ用の画質です。PC ではマウスで画面を操作できます。'); if (!astc) n.push('この端末は圧縮テクスチャ(ASTC)に対応していないため、岩や草の模様を半分の細かさで表示しています。'); if (n.length) ui.note(n.join('')); }
const resume = () => { if (sound && sound.c.state !== 'running') sound.c.resume().catch(() => {}); }, hush = () => { if (sound?.c.state === 'running') sound.c.suspend().catch(() => {}); };
const awake = async on => { try { if (on && !wake) { wake = await navigator.wakeLock?.request('screen'); wake?.addEventListener('release', () => { wake = null; }); } else if (!on && wake) { wake.release(); wake = null; } } catch { /* 使えない環境では何もしない */ } }; // 眺めている間に画面が暗くなるのを防ぐ
// 横向きの全画面にする。iPhone の Safari のように使えない機器では、そのまま続ける
const wide = async () => { try { if (matchMedia('(pointer: coarse)').matches && ui.can && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* 許されない環境 */ } };
function go(m) {
  if (mode === m) return; if (m === 'walk') { if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } if (prev === 'film' || mode === 'film') player.spawn(Math.max(-218, Math.min(97, cam.position.z)), -0.3); if (!begun || prev === 'film') { player.fade = 0; begun = true; } cut(); } else if (m === 'film') { if (film.t >= TOTAL - 0.1) film.t = 0; cut(); }
  if (m !== 'menu') prev = m; mode = m; player.active = m === 'walk'; touch.enable(m === 'walk'); if (m !== 'walk') player.keys.clear(); $('.play').hidden = m !== 'walk'; $('.pause').hidden = m === 'menu'; $('.menu').classList.toggle('off', m !== 'menu'); ui.root.classList.toggle('film', m === 'film'); dim = 3; $('.pause').classList.remove('dim'); awake(m !== 'menu'); gov.clear(1.5);
  if (m === 'menu') { $('.walk').textContent = begun && prev === 'walk' ? '続きを歩く' : prev === 'film' ? 'ここから歩く' : '歩いて探索する'; $('.film').textContent = prev === 'film' && film.t > 1 && film.t < TOTAL ? '続きを眺める' : '眺める(約3分)'; hush(); } else resume();
}
$('.walk').onclick = () => { resume(); wide(); go('walk'); }; $('.film').onclick = () => { resume(); wide(); if (prev !== 'film') film.t = 0; go('film'); }; $('.pause').onclick = () => go('menu'); $('.full').onclick = () => wide(); $('.full').hidden = !ui.can;
$('.pad').addEventListener('pointerdown', () => { if (mode !== 'menu') resume(); dim = 3; $('.pause').classList.remove('dim'); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode !== 'menu') go('menu'); hush(); } }); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && mode !== 'menu') go('menu'); });
const turn = () => { const v = innerWidth < innerHeight; if (v !== upright) { upright = v; $('.turn').classList.toggle('off', !v); touch.release(); if (v) hush(); else { if (mode !== 'menu') resume(); touch.rest(); } gov.clear(2); } };
let rz = 0; const onSize = () => { turn(); clearTimeout(rz); rz = setTimeout(() => { turn(); resize(); touch.rest(); }, 160); }; addEventListener('resize', onSize); addEventListener('orientationchange', onSize); turn(); resize(); ui.ready();

const fw = new THREE.Vector3(), upv = new THREE.Vector3(); let last = 0, fpsA = [], ran = 0;
const loop = t => {
  requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (upright || document.hidden) return; const dt = Math.min(0.05, raw || 0.016); // 縦向きの間は、進行も描画も止める
  if (mode === 'film') { if (film.apply(cam, dt)) cut(); pipe.fade = film.fade; if (film.t >= TOTAL) { film.t = 0; prev = ''; begun = false; go('menu'); } if (dim > 0 && (dim -= dt) <= 0) $('.pause').classList.add('dim'); }
  else if (mode === 'menu' && !prev) { title.t = 45 + 4 * Math.sin(U.uTime.value * 0.07); title.apply(cam); pipe.fade = Math.min(1, pipe.fade + dt); }
  else if (prev === 'film') film.apply(cam, 0);
  else { player.update(mode === 'walk' ? dt : 0); player.apply(cam); pipe.fade = player.fade; }
  const on = onDeck(); sag += ((on && mode === 'walk' && player.ground ? 1 : 0) - sag) * (1 - Math.exp(-6 * dt)); ride(U.uTime.value, sag, on); frame(dt);
  if (sound && mode !== 'menu') { cam.getWorldDirection(fw); upv.set(0, 1, 0).applyQuaternion(cam.quaternion); sound.update(dt, cam.position, fw, upv); }
  if (mode !== 'menu') gov.tick(raw, t / 1000); if (ran < 10 && (ran += dt) >= 10) try { sessionStorage.removeItem('boot'); } catch { /* 保存できない設定のブラウザ */ }
  fpsA.push(raw); if (fpsA.length >= 30) { if (state.hud === '1') { const s = [...fpsA].sort((a, b) => a - b), g = Object.values(pipe.times).reduce((s, v) => s + (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0), 0); $('.hud').textContent = `${(fpsA.length / fpsA.reduce((a, b) => a + b, 0)).toFixed(0)} fps(遅いコマ ${(s.at(-1) * 1000).toFixed(0)}ms)\n画質 ${NAMES[tier]}${gov.on ? '・自動' : ''} ${pipe.iw}×${pipe.ih} → ${pipe.W}×${pipe.H}${g ? `\nGPU ${g.toFixed(1)}ms` : ''}\n${astc ? 'ASTC' : 'ASTCなし'}${pipe.r11 ? '' : '・RGBA16F'} 起動 ${(marks.total / 1000).toFixed(1)}秒`; } pipe.times = {}; fpsA = []; }
};
requestAnimationFrame(t => { last = t; loop(t); });
window.__m = { pipe, player, cam, scene, U, world, touch, gov, film, go, frame, cut, marks, setTier, THREE, get mode() { return mode; }, get tier() { return tier; }, get upright() { return upright; }, get sound() { return sound; } };
