import { AnimationMixer, BoxGeometry, Group, Mesh, MeshStandardNodeMaterial, Quaternion, SkinnedMesh, Vector3, BufferGeometry, BufferAttribute, DoubleSide, DodecahedronGeometry, type AnimationAction, type AnimationClip, type BufferGeometry as BG } from 'three/webgpu';
import { buildBody, buildSkeleton, paint, type BodyStyle, type BoneName } from '../characters/HumanoidBuilder';
import { buildClips, ONE_SHOTS, type AnimStyle } from '../animation/clips';
import { bodyMaterial } from './shaders';
import type { Palette } from '../characters/heroes';

const clipCache = new Map<AnimStyle, Map<string, AnimationClip>>(), geoCache = new Map<string, BG>();
const clips = (s: AnimStyle) => clipCache.get(s) ?? clipCache.set(s, buildClips(s)).get(s)!;

/** 스킨드 메시(2단계 LOD) + AnimationMixer. 히어로와 적이 같은 스켈레톤·클립을 공유한다. */
export class HumanoidView {
  readonly root = new Group(); readonly body = new Group(); readonly mixer: AnimationMixer; readonly bones: Record<BoneName, any>;
  readonly mat = bodyMaterial(); private hi: SkinnedMesh; private lo: SkinnedMesh; private actions = new Map<string, AnimationAction>(); private cur: AnimationAction | null = null; current = '';
  private own: BG[] = [];
  constructor(style: BodyStyle, anim: AnimStyle, pal: Palette | number[], o: { bulk?: number; scale?: number; shared?: boolean } = {}) {
    const bulk = o.bulk ?? 1, { root, bones, skeleton } = buildSkeleton(bulk); this.bones = bones;
    const geo = (d: number) => { const key = `${style}|${bulk}|${d}|${o.shared ? pal.join() : ''}`; let g = o.shared ? geoCache.get(key) : undefined; if (!g) { g = buildBody(style, bulk, d); paint(g, pal); if (o.shared) geoCache.set(key, g); else this.own.push(g); } return g; };
    this.hi = new SkinnedMesh(geo(1), this.mat.material); this.lo = new SkinnedMesh(geo(0.45), this.mat.material);
    this.body.add(root); root.updateMatrixWorld(true);
    for (const m of [this.hi, this.lo]) { m.bind(skeleton, this.body.matrixWorld.clone()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.body.add(m); }
    this.lo.visible = false; this.body.scale.setScalar(o.scale ?? 1); this.root.add(this.body);
    this.mixer = new AnimationMixer(this.body);
    for (const [n, c] of clips(anim)) { const a = this.mixer.clipAction(c); if (ONE_SHOTS.has(n)) { a.setLoop(2200, 1); a.clampWhenFinished = true; } this.actions.set(n, a); }
  }
  repaint(pal: Palette | number[]) { for (const g of this.own) paint(g, pal); }
  setMaterial(rough: number, metal: number, glow: number) { this.mat.material.roughness = rough; this.mat.material.metalness = metal; this.mat.glowGain.value = glow; }
  play(name: string, fade = 0.16, speed = 1, restart = false) {
    const a = this.actions.get(name); if (!a) return;
    a.timeScale = speed; if (a === this.cur && !restart) return;
    if (a === this.cur) { a.time = 0; a.paused = false; return; }
    a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur) { this.cur.fadeOut(fade); a.fadeIn(fade); } this.cur = a; this.current = name;
  }
  has(n: string) { return this.actions.has(n); }
  setOpacity(o: number) { const m = this.mat.material, t = o < 0.99; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } this.mat.fade.value = o; }
  lod(dist: number) { const far = dist > 26; this.hi.visible = !far; this.lo.visible = far; }
  update(dt: number) { this.mixer.update(dt); }
  dispose() { this.mixer.stopAllAction(); this.mat.material.dispose(); this.own.forEach((g) => g.dispose()); this.hi.skeleton.dispose(); }
}

/** 베를레 적분 천 조각: 도하의 스카프 꼬리, 라온의 허리 끈 */
export class ClothStrip {
  readonly mesh: Mesh; private p: Vector3[] = []; private o: Vector3[] = []; private pos: Float32Array; private ready = false;
  constructor(private n: number, private len: number, private width: number, color: number) {
    for (let i = 0; i <= n; i++) { this.p.push(new Vector3()); this.o.push(new Vector3()); }
    this.pos = new Float32Array((n + 1) * 6); const g = new BufferGeometry(), ix: number[] = []; for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new BufferAttribute(this.pos, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array((n + 1) * 6), 3)); g.setIndex(ix);
    this.mesh = new Mesh(g, new MeshStandardNodeMaterial({ color, roughness: 0.85, side: DoubleSide })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  set color(c: number) { (this.mesh.material as MeshStandardNodeMaterial).color.set(c); }
  update(anchor: Vector3, back: Vector3, right: Vector3, dt: number, t: number) {
    const seg = this.len / this.n; dt = Math.min(dt, 1 / 30);
    if (!this.ready || this.p[0].distanceTo(anchor) > 8) { this.p.forEach((p, i) => { p.copy(anchor).addScaledVector(back, i * seg); this.o[i].copy(p); }); this.ready = true; }
    const shift = new Vector3().subVectors(anchor, this.p[0]);
    for (let i = 1; i <= this.n; i++) { const p = this.p[i], v = p.clone().sub(this.o[i]).multiplyScalar(0.94); this.o[i].copy(p); p.add(v); p.y -= 9 * dt * dt; p.addScaledVector(right, Math.sin(t * 9 + i * 0.9) * 0.0016 * (1 + shift.length() * 30)); p.addScaledVector(shift, 0.25 * (1 - i / this.n)); }
    this.p[0].copy(anchor);
    for (let k = 0; k < 4; k++) for (let i = 1; i <= this.n; i++) { const a = this.p[i - 1], b = this.p[i], d = b.clone().sub(a), L = d.length() || 1e-4; if (i === 1) { const s = d.dot(back); if (s < 0.02) { b.addScaledVector(back, 0.02 - s); } } d.multiplyScalar((L - seg) / L); if (i === 1) b.sub(d); else { a.addScaledVector(d, 0.5); b.sub(d.multiplyScalar(0.5)); } this.p[0].copy(anchor); }
    for (let i = 0; i <= this.n; i++) { const w = this.width * (0.6 + 0.5 * (i / this.n)), q = this.p[i]; this.pos.set([q.x + right.x * w, q.y + right.y * w, q.z + right.z * w, q.x - right.x * w, q.y - right.y * w, q.z - right.z * w], i * 6); }
    this.mesh.geometry.getAttribute('position').needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

/** 등짐에서 펼쳐지는 딱딱한 삼각 활공 날개 (캔버스 + 살대) */
export class GliderRig {
  readonly group = new Group(); private wings: Group[] = []; open = 0;
  constructor(color: number, spar: number) {
    for (const s of [-1, 1]) {
      const w = new Group(), g = new BufferGeometry(), v = [0, 0, 0.62, 1.75, 0.16, -0.35, 1.2, 0.1, -0.62, 0.62, 0.04, -0.5, 0.05, 0, -0.75];
      g.setAttribute('position', new BufferAttribute(new Float32Array(v.map((x, i) => (i % 3 === 0 ? x * s : x))), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]); g.computeVertexNormals();
      w.add(new Mesh(g, new MeshStandardNodeMaterial({ color, side: DoubleSide, roughness: 0.8 })));
      const bar = (a: Vector3, b: Vector3) => { const m = new Mesh(new BoxGeometry(0.03, 0.03, a.distanceTo(b)), new MeshStandardNodeMaterial({ color: spar, metalness: 0.7, roughness: 0.35 })); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), b.clone().sub(a).normalize()); w.add(m); };
      bar(new Vector3(0, 0, 0.62), new Vector3(1.75 * s, 0.16, -0.35)); bar(new Vector3(0, 0, 0.5), new Vector3(1.2 * s, 0.1, -0.62)); bar(new Vector3(0, 0, 0.3), new Vector3(0.62 * s, 0.04, -0.5));
      w.children.forEach((c) => (c.castShadow = true)); w.userData.s = s; this.wings.push(w); this.group.add(w);
    }
    this.group.visible = false;
  }
  update(on: boolean, dt: number, bank: number) {
    this.open += ((on ? 1 : 0) - this.open) * (1 - Math.exp(-14 * dt)); this.group.visible = this.open > 0.03;
    for (const w of this.wings) { const s = w.userData.s; w.scale.set(Math.max(0.02, this.open), 1, 0.4 + 0.6 * this.open); w.rotation.z = s * (0.08 + (1 - this.open) * 0.9) + bank * 0.08; }
  }
}

/** 과중력 상태에서 몸 주위를 도는 돌·쇳조각 */
export class DebrisRing {
  readonly group = new Group(); private bits: { m: Mesh; r: number; a: number; y: number; s: number }[] = []; private k = 0;
  constructor() { const g = [new DodecahedronGeometry(0.09), new BoxGeometry(0.2, 0.05, 0.08), new DodecahedronGeometry(0.06)], mats = [new MeshStandardNodeMaterial({ color: 0x6d675e, roughness: 0.95 }), new MeshStandardNodeMaterial({ color: 0x9a7048, metalness: 0.7, roughness: 0.4 })]; for (let i = 0; i < 22; i++) { const m = new Mesh(g[i % 3], mats[i % 2]); m.castShadow = true; this.group.add(m); this.bits.push({ m, r: 0.65 + (i % 5) * 0.13, a: i * 2.4, y: 0.25 + (i % 8) * 0.2, s: 1.6 + (i % 4) * 0.5 }); } this.group.visible = false; }
  update(on: boolean, dt: number, t: number) { this.k += ((on ? 1 : 0) - this.k) * (1 - Math.exp(-6 * dt)); this.group.visible = this.k > 0.03; if (!this.group.visible) return; for (const b of this.bits) { const a = b.a + t * b.s, r = b.r * (2 - this.k); b.m.position.set(Math.cos(a) * r, b.y + Math.sin(t * 2 + b.a) * 0.08, Math.sin(a) * r); b.m.rotation.set(a * 2, a, b.a); b.m.scale.setScalar(this.k); } }
}
export const tmpQ = new Quaternion();
