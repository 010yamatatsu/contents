// 歩道の各区間から見える地形の塊の一覧(PVS)。焼き込みで作り、実行時は見えない塊を描かない
import * as THREE from 'three';
import { pathX, pathY, WALK_Z } from './layout.js';

export const SEG = 4; // 区間の長さ(m)
export const stamp = chunks => chunks.length + ':' + chunks.reduce((s, c) => (s * 31 + c.io + c.vc) >>> 0, 7); // 地形を焼き直したら古い一覧を使わないための印
export const reach = z => z > 62 ? 9 : z < -196 ? 13 : 4; // 一覧が正しい横の範囲(広間と山頂は広い)
export const segOf = z => Math.max(0, Math.min(Math.ceil((WALK_Z[0] - WALK_Z[1]) / SEG) - 1, Math.floor((WALK_Z[0] - z) / SEG)));

// 開発時: 各区間の 12 か所から全方向を塊の番号で塗り、写った番号を集める
export function bakePVS(renderer, terrain, part, parts) {
  const S = 256, rt = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Uint8Array(S * S * 4), scene = new THREE.Scene(), n = terrain.chunks.length, N = Math.ceil((WALK_Z[0] - WALK_Z[1]) / SEG), out = [];
  for (const m of terrain.group.children) { const c = m.userData.chunk; if (!c) continue; const i = terrain.chunks.indexOf(c) + 1, l = c.lod[0], g = new THREE.BufferGeometry(); g.setAttribute('position', m.geometry.attributes.position); g.setIndex(m.geometry.index); g.setDrawRange(l[0], l[1]); g.boundingBox = m.geometry.boundingBox; g.boundingSphere = m.geometry.boundingSphere;
    scene.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Vector3((i & 255) / 255, (i >> 8) / 255, 1) } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }', fragmentShader: 'precision highp float; uniform vec3 c; layout(location=0) out vec4 o; void main(){ o=vec4(c,1.0); }' }))); }
  const cam = new THREE.PerspectiveCamera(92, 1, 0.1, 3000), D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0.001], [0, -1, 0.001], [0, 0, 1], [0, 0, -1]];
  const from = Math.floor(N * part / parts), to = Math.floor(N * (part + 1) / parts);
  for (let s = from; s < to; s++) { const see = new Set(), wide = reach(WALK_Z[0] - s * SEG) > 4, at = wide ? [[-4, 1.7], [0, 0.9], [0, 2.7], [4, 1.7], [8, 1.7]] : [[-0.7, 0.9], [0.9, 0.9], [-0.7, 2.7], [1.2, 2.7]];
    for (const dz of [0, 0.5, 1]) for (const [dx, h] of at) { const z = WALK_Z[0] - (s + dz) * SEG; cam.position.set(pathX(z) + dx, pathY(z) + h, z);
      for (const d of D) { cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]); cam.updateMatrixWorld(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); for (let i = 0; i < px.length; i += 4) if (px[i + 2]) see.add(px[i] + px[i + 1] * 256 - 1); } }
    out.push([...see]); }
  renderer.setRenderTarget(null); return { stamp: stamp(terrain.chunks), n, from, seg: out };
}
