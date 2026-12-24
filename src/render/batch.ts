import * as THREE from 'three';

/** 모든 기체가 공유하는 셰이더: 가벼운 반사 + 림라이트 + 자체발광 + 피격 플래시 */
export const env = {
  uKeyDir: { value: new THREE.Vector3(-.45, .5, .75).normalize() }, uKeyCol: { value: new THREE.Color(.95, .92, .88) }, uLow: { value: new THREE.Color(.03, .04, .07) }, uHigh: { value: new THREE.Color(.35, .45, .6) },
  uBand: { value: new THREE.Color(.1, .5, .6) }, uRim: { value: new THREE.Color(.2, .8, 1) }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
};
export function setEnv(o: { key?: number; keyI?: number; low?: number; high?: number; band?: number; bandI?: number; rim?: number; rimI?: number; dir?: [number, number, number] }) {
  if (o.key !== undefined) env.uKeyCol.value.set(o.key).multiplyScalar(o.keyI ?? .95); if (o.low !== undefined) env.uLow.value.set(o.low); if (o.high !== undefined) env.uHigh.value.set(o.high);
  if (o.band !== undefined) env.uBand.value.set(o.band).multiplyScalar(o.bandI ?? 1); if (o.rim !== undefined) env.uRim.value.set(o.rim).multiplyScalar(o.rimI ?? 1); if (o.dir) env.uKeyDir.value.set(...o.dir).normalize();
}
const VS = /* glsl */`
attribute vec3 aColor; attribute vec2 aMat; attribute vec4 aInst; attribute vec3 aTint;
varying vec3 vN, vW, vC, vO; varying float vG; varying vec4 vI;
void main(){ mat4 m = instanceMatrix; vec4 w = m * vec4(position, 1.); vW = w.xyz; vO = position; vN = normalize(mat3(m) * normal);
  vC = mix(aColor, aTint * (1. - aColor.r * .45), aMat.y); vG = aMat.x; vI = aInst; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS = /* glsl */`
uniform vec3 uKeyDir, uKeyCol, uLow, uHigh, uBand, uRim, uCam; uniform float uTime; varying vec3 vN, vW, vC, vO; varying float vG; varying vec4 vI;
float h3(vec3 p){ return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.7))) * 43758.55); }
vec3 envc(vec3 r){ vec3 c = mix(uLow, uHigh, smoothstep(-.5, 1., r.z)); float b = (r.z - .12) * 6.; c += uBand * exp(-b*b) * .9; return c + uKeyCol * pow(max(dot(r, uKeyDir), 0.), 48.) * .9; }
void main(){ if (vI.z > .001) { float d = h3(vO * 7.); if (d < vI.z) discard; }
  vec3 N = normalize(vN), Vw = normalize(uCam - vW); float nv = max(dot(N, Vw), 0.); float nl = dot(N, uKeyDir);
  vec3 q = abs(vO * 1.55 + .013); vec3 f = abs(fract(q) - .5); float ln = max(step(.475, f.x) * step(abs(N.x), .8), step(.475, f.y)); float pan = h3(q + .5) * .22 + .86; // 패널 라인과 판별 명암
  vec3 alb = vC * pan * (1. - ln * .38);
  float k = smoothstep(-.15, .25, nl) * .55 + smoothstep(.35, .8, nl) * .45; // 약한 툰 단계
  vec3 c = alb * (mix(uLow * 2.2, uHigh, N.z * .5 + .5) + uKeyCol * k * .8); float fr = pow(1. - nv, 4.);
  c += envc(reflect(-Vw, N)) * mix(alb * .55 + .03, vec3(.6), fr) * .7; c += uRim * pow(1. - nv, 3.) * .4;
  c = mix(c, vC * 1.35 * vI.y + vec3(.1) * vI.y, clamp(vG, 0., 1.)); c += vC * max(vG - 1., 0.) * 2.2 * vI.y;
  if (vI.x > 0.) c = mix(c, vec3(2.4, 2.2, 1.9), min(vI.x, 1.) * .75); else if (vI.x < 0.) c = mix(c, vec3(c.r * .3 + 1.6, c.g * .25, c.b * .2), -vI.x * .6);
  if (vI.w > 0.) { float e = pow(1. - nv, 1.6) * 1.6 + .12 + step(.93, fract(vW.y * 2.4 - uTime * 2.)) * .5; gl_FragColor = vec4(mix(uRim, vC, .35) * e, 1.) * vI.w; return; }
  gl_FragColor = vec4(c, 1.); }`;
export const modelMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: env });
/** 홀로그램(폭탄 편대, 유령기)용: 같은 셰이더에 가산 혼합 */
export const holoMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: env, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

class Batch {
  mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute; n = 0;
  constructor(geo: THREE.BufferGeometry, public cap: number, holo: boolean) {
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.inst.setUsage(THREE.DynamicDrawUsage); this.tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInst', this.inst); g.setAttribute('aTint', this.tint);
    this.mesh = new THREE.InstancedMesh(g, holo ? holoMat : modelMat, cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = holo ? 12 : 10; this.mesh.count = 0; this.mesh.visible = false;
  }
}
export interface Look { flash?: number; glow?: number; dissolve?: number; holo?: number; tint?: THREE.Color }
const WHITE = new THREE.Color(.6, .65, .7);

/** 모델 id 별 InstancedMesh. 매 프레임 begin → add… → end */
export class ModelBatches {
  private map = new Map<string, Batch>(); private geos = new Map<string, () => THREE.BufferGeometry>(); private built = new Map<string, THREE.BufferGeometry>();
  constructor(private scene: THREE.Scene) {}
  define(id: string, fn: () => THREE.BufferGeometry) { this.geos.set(id, fn); }
  geo(id: string) { let g = this.built.get(id); if (!g) { const f = this.geos.get(id); if (!f) throw new Error('unknown model ' + id); g = f(); this.built.set(id, g); } return g; }
  private get(id: string, holo: boolean, need: number) {
    const key = holo ? id + '#h' : id; let b = this.map.get(key);
    if (!b || b.n + need > b.cap) { const cap = b ? b.cap * 2 : 16; const nb = new Batch(this.geo(id), cap, holo); if (b) { nb.n = b.n; nb.mesh.instanceMatrix.array.set(b.mesh.instanceMatrix.array); nb.inst.array.set(b.inst.array); nb.tint.array.set(b.tint.array); this.scene.remove(b.mesh); b.mesh.dispose(); } this.scene.add(nb.mesh); this.map.set(key, nb); b = nb; }
    return b;
  }
  begin() { this.map.forEach(b => (b.n = 0)); }
  add(id: string, m: THREE.Matrix4, l: Look = {}) {
    const holo = (l.holo ?? 0) > 0; const b = this.get(id, holo, 1), i = b.n++; m.toArray(b.mesh.instanceMatrix.array as Float32Array, i * 16);
    const a = b.inst.array as Float32Array; a[i * 4] = l.flash ?? 0; a[i * 4 + 1] = l.glow ?? 1; a[i * 4 + 2] = l.dissolve ?? 0; a[i * 4 + 3] = l.holo ?? 0; const t = l.tint ?? WHITE, c = b.tint.array as Float32Array; c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b;
  }
  /** Object3D 트리를 순회하며 userData.model 이 있는 노드를 추가 */
  addTree(o: THREE.Object3D, l: Look) { o.updateMatrixWorld(true); this.walk(o, l); }
  private walk(o: THREE.Object3D, l: Look) { if (!o.visible) return; const id = o.userData.model as string | undefined; if (id) { const ol = o.userData.look as Look | undefined; this.add(id, o.matrixWorld, ol ? { ...l, ...ol } : l); } for (const c of o.children) this.walk(c, l); }
  end() { this.map.forEach(b => { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (b.n) { const im = b.mesh.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, b.n * 16); im.needsUpdate = true; b.inst.clearUpdateRanges(); b.inst.addUpdateRange(0, b.n * 4); b.inst.needsUpdate = true; b.tint.clearUpdateRanges(); b.tint.addUpdateRange(0, b.n * 3); b.tint.needsUpdate = true; } }); }
}
/** 노드 생성 도우미 */
export function node(model: string | null, parent?: THREE.Object3D, x = 0, y = 0, z = 0, sx = 1): THREE.Object3D { const o = new THREE.Object3D(); if (model) o.userData.model = model; o.position.set(x, y, z); if (sx !== 1) o.scale.set(sx, 1, 1); parent?.add(o); return o; }
