import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, RingGeometry, SphereGeometry, Vector3, type Camera } from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { FxKind } from '../core/EventBus';
const T = TSL as any;
interface P { p: Vector3; v: Vector3; life: number; max: number; size: number; grav: number; drag: number; col: Color; grow: number }
const MAX = 520;

/** 카메라를 향하는 리본. 테더 줄, 전투 빔, 음파 호를 모두 이것으로 그린다. */
export class Ribbon {
  readonly mesh: Mesh; private pos: Float32Array; readonly mat: MeshBasicNodeMaterial; readonly opacity = T.uniform(1);
  constructor(readonly seg: number, color: number, additive = false) {
    this.pos = new Float32Array((seg + 1) * 6); const g = new BufferGeometry(), idx: number[] = [], uv = new Float32Array((seg + 1) * 4);
    for (let i = 0; i <= seg; i++) { uv.set([i / seg, 0, i / seg, 1], i * 4); if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const at = new BufferAttribute(this.pos, 3); at.setUsage(DynamicDrawUsage); g.setAttribute('position', at); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mat = new MeshBasicNodeMaterial({ color, side: DoubleSide, transparent: true, depthWrite: false }); if (additive) this.mat.blending = AdditiveBlending;
    this.mat.opacityNode = this.opacity.mul(T.smoothstep(0, 0.25, T.uv().y).mul(T.smoothstep(1, 0.75, T.uv().y)));
    this.mesh = new Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  set(at: (t: number, out: Vector3) => void, width: number, eye: Vector3) {
    const p = new Vector3(), q = new Vector3(), d = new Vector3(), s = new Vector3();
    for (let i = 0; i <= this.seg; i++) {
      at(i / this.seg, p); at(Math.min(1, (i + 1) / this.seg), q); if (i === this.seg) { at((i - 1) / this.seg, d); d.subVectors(p, d); } else d.subVectors(q, p);
      s.subVectors(eye, p); const w = width * Math.max(1, s.length() * 0.055); s.cross(d).normalize().multiplyScalar(w);
      this.pos.set([p.x + s.x, p.y + s.y, p.z + s.z, p.x - s.x, p.y - s.y, p.z - s.z], i * 6);
    }
    this.mesh.geometry.getAttribute('position').needsUpdate = true; this.mesh.visible = true;
  }
}

/** 파티클·충격파 링·빔 풀. 모두 재사용하므로 전투 중 메모리 할당이 거의 없다. */
export class Fx {
  readonly group = new Group();
  density = 1; private ps: P[] = []; private add: InstancedMesh; private soft: InstancedMesh; private psSoft: P[] = [];
  private rings: { m: Mesh; t: number; max: number; size: number; op: any }[] = []; private spheres: { m: Mesh; t: number; size: number; op: any; inward: boolean }[] = [];
  private beams: { r: Ribbon; from: Vector3; to: Vector3; life: number; max: number; wave: number }[] = [];
  constructor() {
    const mk = (additive: boolean) => {
      const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); if (additive) m.blending = AdditiveBlending;
      const d = T.length(T.uv().sub(0.5)); m.opacityNode = additive ? T.smoothstep(0.5, 0.05, d) : T.smoothstep(0.5, 0.1, d).mul(0.4);
      const i = new InstancedMesh(new PlaneGeometry(1, 1), m, MAX); i.frustumCulled = false; for (let k = 0; k < MAX; k++) { i.setMatrixAt(k, new Matrix4().makeScale(0, 0, 0)); i.setColorAt(k, new Color(1, 1, 1)); } i.instanceMatrix.setUsage(DynamicDrawUsage); this.group.add(i); return i;
    };
    this.add = mk(true); this.soft = mk(false);
    for (let i = 0; i < 12; i++) { const op = T.uniform(0), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending }); m.opacityNode = op; const r = new Mesh(new RingGeometry(0.86, 1, 48), m); r.visible = false; this.group.add(r); this.rings.push({ m: r, t: 9, max: 0.5, size: 1, op }); }
    for (let i = 0; i < 8; i++) { const op = T.uniform(0), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending }); const f = T.pow(T.float(1).sub(T.abs(T.dot(T.normalize(T.cameraPosition.sub(T.positionWorld)), T.normalWorld))), 2.2); m.opacityNode = op.mul(f); const s = new Mesh(new SphereGeometry(1, 24, 16), m); s.visible = false; this.group.add(s); this.spheres.push({ m: s, t: 9, size: 1, op, inward: false }); }
    for (let i = 0; i < 14; i++) { const r = new Ribbon(18, 0xffffff, true); this.group.add(r.mesh); this.beams.push({ r, from: new Vector3(), to: new Vector3(), life: 0, max: 1, wave: 0 }); }
  }
  private emit(n: number, at: Vector3, speed: number, col: number, o: Partial<P> & { up?: number; soft?: boolean; spread?: number } = {}) {
    const list = o.soft ? this.psSoft : this.ps; n = Math.ceil(n * this.density);
    for (let i = 0; i < n && list.length < MAX; i++) {
      const v = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8)); v.y = v.y * (o.spread ?? 1) + (o.up ?? 0);
      const max = (o.max ?? 0.45) * (0.6 + Math.random() * 0.7); list.push({ p: at.clone(), v, life: max, max, size: (o.size ?? 0.16) * (0.6 + Math.random() * 0.8), grav: o.grav ?? 0, drag: o.drag ?? 2, col: new Color(col), grow: o.grow ?? 0 });
    }
  }
  ring(at: Vector3, size: number, color: number, max = 0.5, flat = true, cam?: Camera) { const r = this.rings.reduce((a, b) => (a.t / a.max > b.t / b.max ? a : b)); r.t = 0; r.max = max; r.size = size; r.m.position.copy(at); (r.m.material as MeshBasicNodeMaterial).color.set(color); if (flat) r.m.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2); else if (cam) r.m.quaternion.copy(cam.quaternion); r.m.visible = true; }
  private sphere(at: Vector3, size: number, color: number, inward = false) { const s = this.spheres.reduce((a, b) => (a.t > b.t ? a : b)); s.t = 0; s.size = size; s.inward = inward; s.m.position.copy(at); (s.m.material as MeshBasicNodeMaterial).color.set(color); s.m.visible = true; }
  beam(from: Vector3, to: Vector3, color: number, life: number, wave = 0) { const b = this.beams.reduce((a, c) => (a.life < c.life ? a : c)); b.from.copy(from); b.to.copy(to); b.life = b.max = life; b.wave = wave; (b.r.mat as MeshBasicNodeMaterial).color.set(color); }
  play(kind: FxKind, at: Vector3, s = 1, color = 0xffd9a0, cam?: Camera) {
    const up = at.clone(); up.y += 0.12;
    switch (kind) {
      case 'hit': this.emit(9, at, 7, color, { size: 0.13 }); this.ring(at, 0.8, color, 0.18, false, cam); break;
      case 'heavy': this.emit(20, at, 11, color, { size: 0.2, max: 0.55 }); this.ring(at, 1.7, color, 0.28, false, cam); this.sphere(at, 1.3, color); break;
      case 'dust': this.emit(5, at, 2, 0xb8aa92, { soft: true, size: 0.5, up: 0.5, grow: 1.4, max: 0.6 }); break;
      case 'land': this.emit(18 * s, up, 7 * s, 0xb8aa92, { soft: true, size: 0.9 * s, spread: 0.15, up: 0.8, grow: 2.4, max: 0.9 }); this.ring(up, 3.2 * s, 0xc9bda4, 0.45); break;
      case 'splash': this.emit(46, at, 7, 0xbfe0e6, { size: 0.3, up: 9, grav: 20, max: 1 }); this.ring(up, 4, 0xbfe0e6, 0.8); break;
      case 'gravity': this.sphere(at, 4 * s, 0xffa040, true); this.ring(up, 5 * s, 0xffb060, 0.6); this.emit(26 * s, at, 5 * s, 0xffb860, { size: 0.16, up: 3, grav: -6, max: 0.8 }); this.emit(8 * s, at, 4, 0x6a6258, { soft: true, size: 0.4, up: 5, grav: 12, max: 0.9 }); break;
      case 'sonic': for (let i = 0; i < 3; i++) this.ring(at.clone().add(new Vector3(0, i * 0.45 - 0.4, 0)), (3 + i * 1.3) * s, 0xc8ff5a, 0.32 + i * 0.12); this.sphere(at, 3 * s, 0xb0f060); this.emit(12 * s, at, 9 * s, 0xe0ffa0, { size: 0.1 }); break;
      case 'spark': this.emit(10, at, 6, 0xffc070, { size: 0.09, grav: 14 }); break;
      case 'ring': this.ring(at, 3 * s, color, 0.4, false, cam); this.emit(10, at, 5, color, { size: 0.12 }); break;
      case 'bind': this.emit(14 * s, at, 5 * s, 0xffe2b0, { size: 0.12 }); this.ring(at, 1.6 * s, 0xffe2b0, 0.3); break;
      case 'parry': this.sphere(at, 2, 0xffffff); this.ring(at, 2.6, 0xfff0c0, 0.3, false, cam); this.emit(24, at, 12, 0xfff0c0, { size: 0.12 }); break;
      case 'perfect': this.ring(at, 3, 0xffffff, 0.45, false, cam); this.ring(at, 2, 0x9fe8e0, 0.6, false, cam); break;
      case 'shield': this.sphere(at, 1.1, 0x9fd8ff); this.emit(8, at, 6, 0xcfeaff, { size: 0.1 }); break;
      case 'heal': this.emit(20, at, 2, 0xa8f0b0, { size: 0.16, up: 2.4, max: 0.9 }); break;
      case 'explode': this.sphere(at, 4 * s, 0xffa050); this.emit(46 * s, at, 13 * s, 0xffb060, { size: 0.3, grav: 8, max: 0.8 }); this.emit(16 * s, at, 5, 0x5a544c, { soft: true, size: 1.4, grow: 3, up: 2, max: 1.3 }); this.ring(up, 6 * s, 0xffc080, 0.5); break;
    }
  }
  wisp(at: Vector3, color: number, size = 0.1) { this.emit(1, at, 0.5, color, { size, max: 0.5 }); }
  update(dt: number, cam: Camera) {
    const m = new Matrix4(), s = new Vector3(), c = new Color(), up = new Quaternion().copy(cam.quaternion);
    const run = (list: P[], mesh: InstancedMesh, additive: boolean) => {
      let w = 0;
      for (const p of list) { p.life -= dt; if (p.life <= 0) continue; p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt)); p.v.y -= p.grav * dt; p.p.addScaledVector(p.v, dt); p.size += p.grow * dt; list[w] = p; const k = p.life / p.max; mesh.setMatrixAt(w, m.compose(p.p, up, s.setScalar(p.size * (additive ? k : Math.min(1, k * 2))))); mesh.setColorAt(w, c.copy(p.col).multiplyScalar(additive ? 1.6 * k : 1)); w++; }
      list.length = w; mesh.count = Math.max(1, w); if (!w) mesh.setMatrixAt(0, m.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    run(this.ps, this.add, true); run(this.psSoft, this.soft, false);
    for (const r of this.rings) { if (r.t >= r.max) { r.m.visible = false; continue; } r.t += dt; const k = Math.min(1, r.t / r.max), e = 1 - (1 - k) ** 3; r.m.scale.setScalar(Math.max(0.01, r.size * e)); r.op.value = (1 - k) * 0.85; }
    for (const q of this.spheres) { if (q.t >= 0.4) { q.m.visible = false; continue; } q.t += dt; const k = Math.min(1, q.t / 0.4), e = q.inward ? 1 - k * 0.8 : 1 - (1 - k) ** 3; q.m.scale.setScalar(Math.max(0.01, q.size * e)); q.op.value = (1 - k) * 1.3; }
    const side = new Vector3(), d = new Vector3();
    for (const b of this.beams) {
      if (b.life <= 0) { b.r.mesh.visible = false; continue; } b.life -= dt; const k = Math.max(0, b.life / b.max); d.subVectors(b.to, b.from); side.set(-d.z, 0, d.x).normalize();
      b.r.opacity.value = k; b.r.set((t, o) => { o.copy(b.from).addScaledVector(d, t); if (b.wave) { const a = Math.sin(t * 34 - b.life * 60) * b.wave * Math.sin(t * Math.PI); o.addScaledVector(side, a); o.y += Math.cos(t * 27 + b.life * 50) * b.wave * 0.5 * Math.sin(t * Math.PI); } }, b.wave ? 0.09 : 0.025, cam.position);
    }
  }
}
