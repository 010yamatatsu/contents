// 描画の流れ: 影 → 本描画(低解像度) → 霧と雲 → AO → 合成 → TAA で拡大 → 被写界深度 → ブルーム → 仕上げ
import * as THREE from 'three';
import { U } from './common.js';
import * as P from './passes.js';

export const QUALITY = {
  // film は mp4 書き出し専用(1 コマに時間をかけられるので、「高」よりさらに上げる)
  film: { out: 1.0, scale: 1.0, vol: 0.5, fog: 32, cloud: 64, ao: 4, shadow: 4096, pcf: 16, dof: 40, grass: 1.0, aniso: 8, tol: 1.2, ssr: 48, edge: true },
  // out: 仕上げ前の解像度(画面比) scale: 本描画の解像度(out 比) tol: 地形の許容誤差(画素)
  high: { out: 1.0, scale: 0.78, vol: 0.45, fog: 16, cloud: 34, ao: 2, shadow: 2048, pcf: 8, dof: 18, grass: 1.0, aniso: 4, tol: 2.2, ssr: 30 },
  medium: { out: 0.74, scale: 0.72, vol: 0.36, fog: 10, cloud: 17, ao: 1, shadow: 2048, pcf: 4, dof: 8, grass: 0.6, aniso: 2, tol: 5.5, ssr: 20 },
  low: { out: 0.667, scale: 0.75, vol: 0.40, fog: 9, cloud: 16, ao: 1, shadow: 1024, pcf: 4, dof: 0, grass: 0.4, aniso: 2, tol: 6.0, ssr: 14 },
};
const R11 = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false, generateMipmaps: false };
const F16 = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Pipeline {
  constructor(renderer, tex) {
    this.r = renderer; this.tex = tex; this.frame = 0; this.reset = 1; this.rts = [];
    this.exposure = 0.92; this.dof = { focus: 12, near: 7, far: 2.4 }; this.fade = 1; this.focusAuto = true; this.target = null; this.full = false; this.minK = 0; this.partial = false; // minK: 新しい絵を混ぜる割合の下限 partial: 重ね描きの途中(仕上げを省く) target: 仕上げの描き先(null = 画面) full: 影を分割せず毎コマ更新
    this.cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fs = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.fs.add(this.quad);
    const V = { value: null };
    this.shared = { tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector2() }, uFrame: U.uFrame };
    const mk = (fs, u, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,1.0,1.0); }', fragmentShader: fs, uniforms: { ...U, ...this.shared, ...u }, depthTest: false, depthWrite: false, ...o });
    const v2 = () => ({ value: new THREE.Vector2() }), t = () => ({ value: null });
    this.m = {
      sky: mk(P.SKY, { tSky: { value: tex.sky } }, { depthTest: true, depthFunc: THREE.LessEqualDepth }),
      vol: mk(P.VOLUME, { tN3: { value: tex.noise3 }, uFogSteps: { value: 12 }, uCloudSteps: { value: 24 }, uFog: { value: new THREE.Vector4(0.0046, 0.030, 0.00042, 0) }, uRes: v2() }),
      volT: mk(P.VOLTEMP, { uEdge: { value: false }, tCur: t(), tHist: t(), uTx: v2(), uReset: { value: 1 } }),
      ao: mk(P.AO, { uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uTx: v2(), uSlices: { value: 1 } }),
      comp: mk(P.COMPOSITE, { tColor: t(), tVol: t(), tAO: t(), uVolRes: v2(), uAORes: v2() }),
      taa: mk(P.TAA, { tCur: t(), tHist: t(), uInRes: v2(), uOutRes: v2(), uJit: v2(), uInvVP: { value: new THREE.Matrix4() }, uReset: { value: 1 } }),
      down: mk(P.DOWN, { tSrc: t(), uTx: v2(), uFirst: { value: false } }),
      up: mk(P.UP, { tSrc: t(), uTx: v2(), uK: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }),
      dof: mk(P.DOF, { tSrc: t(), uRes: v2(), uN: { value: 16 }, uDof: { value: new THREE.Vector4() } }),
      fin: mk(P.FINAL, { tSrc: t(), tBloom: t(), tDof: t(), uTx: v2(), uSrcRes: v2(), uUp: { value: 0 }, uExp: { value: 1 }, uBloom: { value: 0.075 }, uSharp: { value: 0.16 }, uDofOn: { value: 1 }, uFade: { value: 1 }, uSunS: { value: new THREE.Vector3() } }),
    };
    this.shadows = [{ half: 24, z: 160, snap: 6, every: 0 }, { half: 118, z: 420, snap: 22, every: 0 }].map((c, i) => ({ ...c, i, cam: new THREE.OrthographicCamera(-c.half, c.half, c.half, -c.half, 1, c.z * 2), at: null }));
    // GPU 時間の計測
    const gl = renderer.getContext(); this.gl = gl; this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.prof = false; this.pend = []; this.times = {};
  }
  rt(w, h, o) { const r = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }); this.rts.push(r); return r; }
  configure(w, h, q) {
    this.free(this.rts); this.rts = [];
    this.q = q; this.W = w; this.H = h; w = this.w = Math.round(w * q.out); h = this.h = Math.round(h * q.out); this.inner(q.scale);
    this.hist = [this.rt(w, h, F16), this.rt(w, h, F16)]; this.dofRT = this.rt(w / 2, h / 2, F16);
    this.bloom = []; for (let i = 0, bw = w / 2, bh = h / 2; i < 6; i++, bw /= 2, bh /= 2) this.bloom.push(this.rt(bw, bh, R11));
    for (const c of this.shadows) {
      for (const r of [c.rt, c.back]) { r?.depthTexture.dispose(); r?.dispose(); }
      const mk = () => { const d = new THREE.DepthTexture(q.shadow, q.shadow, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(q.shadow, q.shadow, { depthTexture: d, depthBuffer: true, format: THREE.RedFormat }); };
      c.rt = mk(); c.back = mk(); c.at = null; this.job = null; U['uShadow' + c.i].value = c.rt.depthTexture;
    }
    U.uShadowP.value.set(1 / q.shadow, 3.2 / 2048, 1.7 / 2048, q.pcf);
    this.m.vol.uniforms.uFogSteps.value = q.fog; this.m.vol.uniforms.uCloudSteps.value = q.cloud; this.m.ao.uniforms.uSlices.value = q.ao; this.m.volT.uniforms.uEdge.value = !!q.edge;
    this.reset = 1;
  }
  free(rts) { rts?.forEach(r => { r.depthTexture?.dispose(); r.dispose(); }); }
  // 本描画の解像度(仕上げ前の画面に対する比)に関わる描き先を作る。仕上げ側の画は残すので、途中で変えても絵は途切れない
  inner(scale) {
    const q = this.q, S = scale * (this.testScale || 1), iw = this.iw = Math.round(this.w * S), ih = this.ih = Math.round(this.h * S), outer = this.rts; this.free(this.inn); this.rts = [];
    const dt = new THREE.DepthTexture(iw, ih, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.main = this.rt(iw, ih, { ...R11, depthBuffer: true, depthTexture: dt }); this.comp = this.rt(iw, ih, R11);
    const vw = iw * q.vol, vh = ih * q.vol; this.vol = this.rt(vw, vh, F16); this.volH = [this.rt(vw, vh, F16), this.rt(vw, vh, F16)];
    this.ao = this.rt(iw / 2, ih / 2, { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: false });
    this.inn = this.rts; this.rts = outer; this.volNew = 1; U.uLodBias.value = Math.log2(scale * q.out) - 0.35;
  }
  // 本描画・影・画面処理のシェーダーを、実際の描き先を指定して一度に頼み、並列に準備させる
  async warm(scene, cam) {
    const r = this.r, jobs = [], sw = []; r.setRenderTarget(this.main); jobs.push(r.compileAsync(scene, cam));
    for (const k in this.m) { this.quad.material = this.m[k]; r.setRenderTarget(k === 'fin' ? null : this.main); jobs.push(r.compileAsync(this.fs, this.cam2)); }
    scene.traverse(o => { if (o.isMesh && o.userData.depth) { sw.push([o, o.material]); o.material = o.userData.depth; } }); r.setRenderTarget(this.shadows[0].rt); jobs.push(r.compileAsync(scene, this.shadows[0].cam)); for (const [o, m] of sw) o.material = m;
    r.setRenderTarget(null); await Promise.all(jobs);
  }
  begin(n) { if (!this.prof || !this.tq) return; const q = this.gl.createQuery(); this.gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q); this.cur = [n, q]; }
  end() { if (!this.cur) return; this.gl.endQuery(this.tq.TIME_ELAPSED_EXT); this.pend.push(this.cur); this.cur = null; }
  collect() { const gl = this.gl; this.pend = this.pend.filter(([n, q]) => { if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true; if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) (this.times[n] ??= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); return false; }); }
  pass(m, target, clear = false) { this.quad.material = m; this.r.setRenderTarget(target); if (clear) this.r.clear(); this.r.render(this.fs, this.cam2); }

  // 影マップは動いた分だけ描き直す。重いので 3 フレームに分けて裏の 1 枚に描き、終わったら差し替える
  shadow(scene, cam) {
    if (this.sunMoved) { this.sunMoved = false; for (const c of this.shadows) c.at = null; }
    if (!this.job) {
      const d = U.uSunDir.value, fwd = cam.getWorldDirection(new THREE.Vector3());
      for (const c of this.shadows) {
        const want = cam.position.clone().addScaledVector(fwd, c.half * 0.55); if (c.at && c.at.distanceTo(want) < c.snap && c.sun.dot(d) > 1 - (this.full ? 1e-10 : 5e-6)) continue; // 日の出の間は太陽の動きにも合わせる
        c.at = want; c.sun = d.clone(); const tx = 2 * c.half / this.q.shadow, C = c.cam;
        C.position.copy(want).addScaledVector(d, c.z); C.up.set(0, 1, 0); C.lookAt(want); C.updateMatrixWorld();
        // 画素の格子に合わせ、更新時の影のちらつきを防ぐ
        const s = new THREE.Vector3().applyMatrix4(C.matrixWorldInverse), X = new THREE.Vector3().setFromMatrixColumn(C.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(C.matrixWorld, 1);
        C.position.addScaledVector(X, s.x - Math.round(s.x / tx) * tx).addScaledVector(Y, s.y - Math.round(s.y / tx) * tx); C.updateMatrixWorld(); C.updateProjectionMatrix();
        const M = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - (c.i ? 0.0005 : 0.00025), 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse);
        this.job = { c, M, part: 0 }; break;
      }
      if (!this.job) return;
    }
    const { c, M, part } = this.job, sw = []; if (part === 2 && !c.i) this.shadowHook?.(cam, true);
    scene.traverse(o => { if (!o.isMesh) return; const u = o.userData, on = u.depth && !(c.i && u.nearOnly) && (u.multi ? part < 2 : part === 2);
      if (on) { sw.push([o, o.material, o.visible]); o.material = u.depth; u.multi?.cast(c.cam, part, c.i); } else if (o.visible) { sw.push([o, o.material, true]); o.visible = false; } });
    this.r.setRenderTarget(c.back); if (part === 0) this.r.clear(); this.begin('shadow'); this.r.render(scene, c.cam); this.end();
    for (const [o, m, v] of sw) { o.material = m; o.visible = v; o.userData.multi?.main(); }
    if (part === 2 && !c.i) this.shadowHook?.(cam, false);
    if (++this.job.part === 3) { [c.rt, c.back] = [c.back, c.rt]; U['uShadow' + c.i].value = c.rt.depthTexture; U['uShadowM' + c.i].value.copy(M); this.job = null; }
  }

  render(scene, cam, dt) {
    const r = this.r, m = this.m, s = this.shared; this.frame++; U.uFrame.value = this.frame;
    r.info.reset(); cam.updateMatrixWorld();
    const n = this.reset || this.full ? 6 : 1; for (let i = 0; i < n; i++) this.shadow(scene, cam);
    // 揺らし(TAA 用)
    const J = (this.frame % 32) + 1, jx = halton(J, 2) - 0.5, jy = halton(J, 3) - 0.5;
    cam.updateProjectionMatrix(); const VP0 = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    cam.projectionMatrix.elements[8] += -2 * jx / this.iw; cam.projectionMatrix.elements[9] += -2 * jy / this.ih; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    s.uInvVP.value.copy(VP).invert(); s.uCam.value.copy(cam.position); s.uNF.value.set(cam.near, cam.far); if (this.reset) this.prevVP = VP0.clone(); s.uPrevVP.value.copy(this.prevVP);
    s.tDepth.value = null;
    this.begin('scene'); r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); this.end(); this.sceneTris = r.info.render.triangles; this.sceneCalls = r.info.render.calls;
    this.begin('sky'); this.pass(m.sky, this.main); this.end();
    s.tDepth.value = this.main.depthTexture;
    // 霧・雲
    this.begin('volume'); m.vol.uniforms.uRes.value.set(this.vol.width, this.vol.height); this.pass(m.vol, this.vol);
    let u = m.volT.uniforms; u.tCur.value = this.vol.texture; u.tHist.value = this.volH[1].texture; u.uTx.value.set(1 / this.vol.width, 1 / this.vol.height); u.uReset.value = this.reset || this.volNew; this.volNew = 0; this.pass(m.volT, this.volH[0]); this.end();
    this.begin('ao'); u = m.ao.uniforms; u.uProj.value.copy(cam.projectionMatrix); u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uTx.value.set(1 / this.ao.width, 1 / this.ao.height); this.pass(m.ao, this.ao); this.end();
    this.begin('composite'); u = m.comp.uniforms; u.tColor.value = this.main.texture; u.tVol.value = this.volH[0].texture; u.tAO.value = this.ao.texture; u.uVolRes.value.set(this.vol.width, this.vol.height); u.uAORes.value.set(this.ao.width, this.ao.height); this.pass(m.comp, this.comp); this.end();
    this.begin('taa'); u = m.taa.uniforms; u.tCur.value = this.comp.texture; u.tHist.value = this.hist[1].texture; u.uInRes.value.set(this.iw, this.ih); u.uOutRes.value.set(this.w, this.h); u.uJit.value.set(-jx, -jy); u.uReset.value = Math.max(this.reset, this.minK); u.uInvVP.value.copy(VP0).invert(); this.pass(m.taa, this.hist[0]); this.end();
    if (this.partial) { this.hist.reverse(); this.volH.reverse(); this.prevVP = VP0; this.reset = 0; cam.updateProjectionMatrix(); return; }
    const src = this.hist[0].texture;
    if (this.q.dof) { this.begin('dof'); u = m.dof.uniforms; u.tSrc.value = src; u.uRes.value.set(this.w, this.h); u.uDof.value.set(this.dof.focus, this.dof.near * this.h / 1080, this.dof.far * this.h / 1080, 0); u.uN.value = this.q.dof; this.pass(m.dof, this.dofRT); this.end(); }
    this.begin('bloom'); let p = src, pw = this.w, ph = this.h;
    for (let i = 0; i < 6; i++) { u = m.down.uniforms; u.tSrc.value = p; u.uTx.value.set(1 / pw, 1 / ph); u.uFirst.value = i === 0; this.pass(m.down, this.bloom[i]); p = this.bloom[i].texture; pw = this.bloom[i].width; ph = this.bloom[i].height; }
    for (let i = 5; i > 0; i--) { u = m.up.uniforms; u.tSrc.value = this.bloom[i].texture; u.uTx.value.set(1 / this.bloom[i].width, 1 / this.bloom[i].height); u.uK.value = [0, .75, .8, .9, 1.0, 1.1][i]; this.pass(m.up, this.bloom[i - 1]); } this.end();
    this.begin('final'); u = m.fin.uniforms; u.tSrc.value = src; u.tBloom.value = this.bloom[0].texture; u.tDof.value = this.dofRT.texture; u.uTx.value.set(1 / this.w, 1 / this.h); u.uSrcRes.value.set(this.w, this.h); u.uUp.value = this.w < this.W ? 1 : 0; u.uExp.value = this.exposure; u.uDofOn.value = this.q.dof ? 1 : 0; u.uFade.value = this.fade; this.pass(m.fin, this.target); this.end();
    this.hist.reverse(); this.volH.reverse(); this.prevVP = VP0; this.reset = 0;
    cam.updateProjectionMatrix(); if (this.prof) this.collect();
  }
}
