import { Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, Quaternion, Scene, SphereGeometry, TorusGeometry, Vector3, AdditiveBlending, BufferGeometry, LineBasicNodeMaterial, LineSegments, BufferAttribute, type PerspectiveCamera } from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { World } from './World';
import type { Enemy } from '../enemies/Enemy';
import { ENEMIES } from '../combat/data';
import { HEROES, type HeroId, type Palette } from '../characters/heroes';
import { ClothStrip, DebrisRing, GliderRig, HumanoidView } from '../rendering/HumanoidView';
import { Ribbon, type Fx } from '../rendering/Fx';
import { PropBuilder } from '../rendering/geo';
import { propMaterial } from '../rendering/shaders';
import { CAPSULE } from '../characters/HeroController';
import { V, clamp } from '../core/math';
const T = TSL as any;

/** 시뮬레이션 상태를 읽어 히어로·적·투사체·임무 소품을 화면에 옮긴다. 게임 규칙은 여기에 없다. */
export class Views {
  heroes: Record<HeroId, HumanoidView>; private foes = new Map<number, { v: HumanoidView; e: Enemy; bubble: Mesh; ropes: Group; state: string }>(); private scarf: ClothStrip[]; private sash: ClothStrip; private glider: Record<HeroId, GliderRig>; private debris = new DebrisRing(); private rope: Ribbon; private lastAction: unknown = null; private lastDodge = -1; private t = 0;
  private shots: InstancedMesh; private crates: InstancedMesh; private waves: Mesh[] = []; private pillars: Mesh[] = []; private drone: Mesh; private civs: HumanoidView[] = []; private debug: LineSegments; private rays: LineSegments; showDebug = false;
  constructor(private scene: Scene, private w: World, private fx: Fx) {
    const mk = (h: HeroId) => { const v = new HumanoidView(h, h, this.palette(h), { bulk: h === 'doha' ? 1.06 : 0.94, scale: h === 'doha' ? 1.02 : 0.97 }); scene.add(v.root); return v; }; this.heroes = { doha: mk('doha'), raon: mk('raon') };
    this.scarf = [new ClothStrip(9, 0.95, 0.07, 0xf08a35), new ClothStrip(8, 0.75, 0.06, 0xf08a35)]; this.sash = new ClothStrip(7, 0.6, 0.055, 0xb8e04a); [...this.scarf, this.sash].forEach((c) => scene.add(c.mesh)); this.glider = { doha: new GliderRig(0xf08a35, 0x2b2f33), raon: new GliderRig(0xd8d4e6, 0x5c4a8a) };
    for (const h of ['doha', 'raon'] as const) { const g = this.glider[h].group; g.rotation.x = -Math.PI / 2; g.position.set(0, 0.05, -0.23); this.heroes[h].bones.chest.add(g); }
    scene.add(this.debris.group); this.rope = new Ribbon(16, 0xfff0d2); scene.add(this.rope.mesh);
    this.shots = new InstancedMesh(new SphereGeometry(0.11, 8, 6), new MeshBasicNodeMaterial({ color: 0xffffff }), 40); this.shots.setColorAt(0, new Color()); this.shots.frustumCulled = false; scene.add(this.shots);
    const crate = new PropBuilder().box(1, 1, 1, 0x9a6b42, [0, 0, 0]); for (const s of [-1, 1]) for (const a of [-1, 1]) { crate.box(1.04, 0.12, 0.12, 0x5e4028, [0, s * 0.46, a * 0.46]).box(0.12, 1.04, 0.12, 0x5e4028, [s * 0.46, 0, a * 0.46]).box(0.12, 0.12, 1.04, 0x5e4028, [s * 0.46, a * 0.46, 0]); } this.crates = new InstancedMesh(crate.build(), propMaterial(), 24); this.crates.castShadow = this.crates.receiveShadow = true; this.crates.frustumCulled = false; scene.add(this.crates);
    for (let i = 0; i < 4; i++) { const m = new Mesh(new CylinderGeometry(1, 1, 0.9, 64, 1, true), new MeshBasicNodeMaterial({ color: 0xff8a3a, transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending })); (m.material as any).opacityNode = T.uv().y.oneMinus().mul(0.8); m.visible = false; scene.add(m); this.waves.push(m); }
    for (let i = 0; i < 10; i++) { const m = new Mesh(new CylinderGeometry(1, 1, 1, 28, 1, true), new MeshBasicNodeMaterial({ color: 0xf08a35, transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, fog: false })); (m.material as any).opacityNode = T.pow(T.uv().y.oneMinus(), 2.5).mul(0.24); m.visible = false; m.frustumCulled = false; scene.add(m); this.pillars.push(m); }
    const d = new PropBuilder().box(1.1, 0.5, 1.5, 0x3d4246, [0, 0, 0]).box(0.8, 0.3, 0.6, 0xb8432c, [0, 0.3, 0.2]).box(0.9, 0.7, 0.9, 0x9a6b42, [0, -0.65, 0]).box(0.6, 0.1, 0.05, 0xff6a3a, [0, 0.05, 0.77], undefined, 1); for (const x of [-1, 1]) for (const z of [-1, 1]) d.cyl(0.55, 0.55, 0.05, 0x99a4a8, [x * 1, 0.25, z * 0.9], undefined, 16).box(1, 0.08, 0.1, 0x24282a, [x * 0.6, 0.12, z * 0.75], [0, -x * z * 0.6, 0]); this.drone = new Mesh(d.build(), propMaterial()); this.drone.castShadow = true; this.drone.visible = false; scene.add(this.drone);
    const line = (c: number) => { const l = new LineSegments(new BufferGeometry(), new LineBasicNodeMaterial({ color: c, vertexColors: true })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; }; this.debug = line(0xffffff); this.rays = line(0xffffff);
  }
  palette(h: HeroId): Palette { const p = this.w.profile, s = HEROES[h].suits[p.suit[h]] ?? HEROES[h].suits[0], c = [...s.colors] as Palette; if (p.accent[h] !== null) c[2] = p.accent[h]!; return c; }
  refreshSuits() { for (const h of ['doha', 'raon'] as const) { const s = HEROES[h].suits[this.w.profile.suit[h]] ?? HEROES[h].suits[0], c = this.palette(h); this.heroes[h].repaint(c); this.heroes[h].setMaterial(s.rough, s.metal, s.glow); if (h === 'doha') this.scarf.forEach((x) => (x.color = c[2])); else this.sash.color = c[2]; } }

  private heroAnim(v: HumanoidView) {
    const h = this.w.hero, c = this.w.combat, sp = Math.hypot(h.vel.x, h.vel.z), s = h.fsm.state;
    if (s === 'action' && h.action) { v.play(h.action.name, 0.07, 1, h.action !== this.lastAction); this.lastAction = h.action; return; } this.lastAction = null;
    if (s === 'dodge') { const fresh = h.fsm.time < this.lastDodge || v.current !== 'dodge'; this.lastDodge = h.fsm.time; v.play('dodge', 0.06, 1, fresh); return; } this.lastDodge = 99;
    if (s === 'down') return v.play('downed', 0.1);
    if (c.animOverride && (s === 'ground' || s === 'air') && v.has(c.animOverride)) return v.play(c.animOverride, 0.06);
    switch (s) {
      case 'ground': if (sp < 0.5) { if (h.sinceLand < 0.36 && h.landSpeed > 13) return v.play('land', 0.05); return v.play(c.inCombat ? 'guard' : 'idle', 0.22); } if (sp < 4.8) return v.play('walk', 0.18, sp / 3.1); if (sp < 11) return v.play('run', 0.16, clamp(sp / 8.6, 0.7, 1.3)); return v.play('sprint', 0.16, clamp(sp / 14.5, 0.8, 1.7));
      case 'air': if (h.trick > 0) return v.play(h.trickKind === 1 ? 'spread' : 'tuck', 0.12); if (h.dive > 0.45) return v.play('dive', 0.22); return v.play(h.vel.y > 1.5 ? 'jump' : 'fall', h.vel.y > 1.5 ? 0.1 : 0.32);
      case 'swing': { const n = h.swing.side > 0 ? 'L' : 'R'; return v.play((h.vel.y < 1 ? 'swingDown' : 'swingUp') + n, 0.3); }
      case 'wallrun': return v.play('wallrun', 0.12, clamp(sp + Math.abs(h.vel.y), 8, 24) / 14); case 'crawl': return v.play(h.vel.lengthSq() > 0.3 ? 'crawl' : 'cling', 0.16); case 'glide': return v.play('glide', 0.2); case 'zip': return v.play('zip', 0.08); case 'perch': return v.play('perch', 0.1);
    }
  }
  update(dt: number, cam: PerspectiveCamera, simDt: number) {
    this.t += dt; const w = this.w, h = w.hero, id = w.profile.hero, v = this.heroes[id];
    for (const k of ['doha', 'raon'] as const) this.heroes[k].root.visible = k === id;
    this.heroAnim(v); v.root.position.copy(h.view); v.root.quaternion.copy(h.quat); v.body.position.y = -CAPSULE.foot; v.update(simDt); v.mat.flash.value = w.combat.hurtT > 0.3 ? 0.5 : 0; v.setOpacity(w.combat.cloak > 0 ? 0.22 : cam.position.distanceTo(h.view) < 1.1 ? 0.35 : 1); v.lod(0); v.root.updateMatrixWorld(true);
    // 옷감
    const chest = v.bones.chest.matrixWorld, X = new Vector3().setFromMatrixColumn(chest, 0).normalize(), Z = new Vector3().setFromMatrixColumn(chest, 2).normalize(), Y = new Vector3().setFromMatrixColumn(chest, 1).normalize(), neck = new Vector3().setFromMatrixPosition(v.bones.neck.matrixWorld), back = Z.clone().negate();
    this.scarf.forEach((c, i) => { c.mesh.visible = id === 'doha'; if (id === 'doha') c.update(neck.clone().addScaledVector(Z, -0.13).addScaledVector(X, i ? 0.05 : -0.05).addScaledVector(Y, -0.01), back, X, dt, this.t + i); });
    this.sash.mesh.visible = id === 'raon'; if (id === 'raon') this.sash.update(new Vector3().setFromMatrixPosition(v.bones.hips.matrixWorld).addScaledVector(X, 0.15).addScaledVector(Z, -0.06), back.clone().addScaledVector(X, 0.5).normalize(), Z, dt, this.t);
    this.glider[id].update(h.fsm.is('glide'), dt, h.bank); this.debris.group.position.copy(h.feet()).add(h.view).sub(h.pos); this.debris.update(w.combat.surge > 0, dt, this.t); v.mat.glowGain.value = (HEROES[id].suits[w.profile.suit[id]]?.glow ?? 1.6) * (w.combat.surge > 0 ? 2.4 : 1);
    // 테더 줄
    const zip = h.fsm.is('zip') && h.zipTarget; if (h.swing.active || zip) { const hand = new Vector3().setFromMatrixPosition((zip || h.swing.side > 0 ? v.bones.haL : v.bones.haR).matrixWorld), end = zip ? zip.point : h.swing.anchor, k = h.swing.active ? clamp(h.swing.time / 0.12, 0, 1) : 1, tip = hand.clone().lerp(end, k), sag = h.swing.taut || zip ? 0.05 : 1.2; this.rope.opacity.value = 1; this.rope.set((t, o) => { o.lerpVectors(hand, tip, t); o.y -= Math.sin(t * Math.PI) * sag; }, 0.022, cam.position); } else this.rope.mesh.visible = false;
    if (w.combat.surge > 0 && Math.random() < 0.4) this.fx.wisp(h.view.clone().add(V(Math.random() - 0.5, Math.random() * 1.6 - 0.8, Math.random() - 0.5)), 0xffb050, 0.16);
    this.enemies(dt, simDt, cam); this.missionProps(dt, cam, simDt); this.misc();
  }
  private enemies(dt: number, simDt: number, cam: PerspectiveCamera) {
    const seen = new Set<number>();
    for (const e of this.w.enemies) {
      seen.add(e.id); let f = this.foes.get(e.id);
      if (!f) { const D = ENEMIES[e.type], v = new HumanoidView(e.type, 'foe', D.colors, { bulk: D.bulk, scale: D.scale, shared: true }); v.setMaterial(0.75, 0.08, 1.8); this.scene.add(v.root); const bubble = new Mesh(new SphereGeometry(1.1, 20, 14), new MeshBasicNodeMaterial({ color: 0x70fff0, transparent: true, depthWrite: false, blending: AdditiveBlending })); (bubble.material as any).opacityNode = T.pow(T.float(1).sub(T.abs(T.dot(T.normalize(T.cameraPosition.sub(T.positionWorld)), T.normalWorld))), 2).mul(0.8); v.root.add(bubble); const ropes = new Group(), rm = new MeshBasicNodeMaterial({ color: 0xffe2b0 }); for (let i = 0; i < 6; i++) { const t = new Mesh(new TorusGeometry(0.3 * D.bulk, 0.018, 5, 20), rm); t.position.y = -0.35 + i * 0.17; t.rotation.set(Math.PI / 2 + Math.sin(i * 2) * 0.25, Math.cos(i * 3) * 0.25, 0); t.scale.y = 0.85; ropes.add(t); } v.root.add(ropes); f = { v, e, bubble, ropes, state: '' }; this.foes.set(e.id, f); }
      const { v } = f, tag = `${e.state}${e.state === 'windup' || e.state === 'attack' ? e.attackKind : ''}`; const restart = tag !== f.state; f.state = tag; v.root.position.copy(e.pos); v.root.rotation.y = e.yaw; v.body.position.y = -(e.half + e.radius);
      let a = e.anim; if (a === 'idle' && !v.has('idle')) a = 'guard'; const sp = Math.hypot(e.vel.x, e.vel.z); v.play(a, 0.12, a === 'run' || a === 'walk' ? clamp(sp / (a === 'run' ? 7 : 2.4), 0.6, 1.6) : 1, restart && (e.state === 'attack' || e.state === 'stagger' || e.state === 'windup')); v.mat.flash.value = e.flash > 0 ? 0.8 : e.threat < 0.2 ? 0.25 : 0; const dist = cam.position.distanceTo(e.pos); v.lod(dist); if (dist < 90) v.update(simDt); f.bubble.visible = e.shield > 0; f.ropes.visible = e.state === 'bound'; if (!e.alive) v.setOpacity(clamp(e.removeT / 0.8, 0, 1));
    }
    for (const [id, f] of this.foes) if (!seen.has(id)) { this.scene.remove(f.v.root); f.v.dispose(); this.foes.delete(id); } void dt;
  }
  private missionProps(dt: number, cam: PerspectiveCamera, simDt: number) {
    const m = this.w.missions, marks = m.markers().filter((k) => k.kind !== 'drone'); let n = 0;
    for (const k of marks) { if (n >= this.pillars.length) break; if (k.at.distanceTo(cam.position) > 700) continue; const p = this.pillars[n++], small = k.kind === 'scan' || k.kind === 'civilian', r = small ? 0.7 : Math.min(k.radius * 0.35, 5), H = small ? 3.2 : 46; p.visible = true; p.scale.set(r, H, r); p.position.set(k.at.x, k.at.y + H / 2, k.at.z); (p.material as MeshBasicNodeMaterial).color.set(k.kind === 'crime' ? 0xff5030 : k.kind === 'side' ? 0x6fd6c4 : small ? 0xf3ead8 : 0xf08a35); } for (; n < this.pillars.length; n++) this.pillars[n].visible = false;
    this.drone.visible = !!m.drone; if (m.drone) { this.drone.position.copy(m.drone.pos); this.drone.rotation.set(0.12, Math.atan2(m.drone.vel.x, m.drone.vel.z), Math.sin(this.t * 3) * 0.06); }
    const c = m.current?.t === 'rescue' ? m.points : []; while (this.civs.length < c.length) { const i = this.civs.length, v = new HumanoidView('civilian', 'foe', [[0xb8644a, 0x39424a, 0, 0x6a5a4a, 0xd9a47e, 0x2a201a, 0], [0x4a7c80, 0x4a4038, 0, 0x2f3a40, 0x9a6244, 0x15121a, 0], [0xd8b45a, 0x39424a, 0, 0xe0d6c4, 0xe8bd98, 0x6a4a2a, 0]][i % 3], { bulk: 0.92, scale: 0.95 }); this.scene.add(v.root); this.civs.push(v); }
    this.civs.forEach((v, i) => { const p = c[i]; v.root.visible = !!p; if (!p) return; v.root.position.copy(p.at); v.root.lookAt(this.w.hero.pos.x, p.at.y, this.w.hero.pos.z); v.play(p.done ? 'idle' : 'stun', 0.3); v.update(simDt); }); void dt;
    for (const wt of this.w.city.winds) if (Math.hypot(wt.x - cam.position.x, wt.z - cam.position.z) < 220) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = wt.r * Math.sqrt(Math.random()); this.fx.wisp(V(wt.x + Math.cos(a) * r, Math.random() * 90, wt.z + Math.sin(a) * r), 0xbfeff5, 0.5); }
  }
  private misc() {
    const m = new Matrix4(), c = new Color(), ps = this.w.combat.projectiles; this.shots.count = Math.max(1, Math.min(40, ps.length)); this.shots.setMatrixAt(0, m.makeScale(0, 0, 0)); ps.slice(0, 40).forEach((p, i) => { this.shots.setMatrixAt(i, m.makeTranslation(p.pos.x, p.pos.y, p.pos.z)); this.shots.setColorAt(i, c.set(p.foe ? 0xff6a3a : 0xfff0d2)); this.fx.wisp(p.pos, p.foe ? 0xff6a3a : 0xffe2b0, 0.18); }); this.shots.instanceMatrix.needsUpdate = true; if (this.shots.instanceColor) this.shots.instanceColor.needsUpdate = true;
    const props = this.w.physics.props; this.crates.count = Math.max(1, props.length); this.crates.setMatrixAt(0, m.makeScale(0, 0, 0)); props.slice(0, 24).forEach((p, i) => { const t = p.body.translation(), q = p.body.rotation(); this.crates.setMatrixAt(i, m.compose(new Vector3(t.x, t.y, t.z), new Quaternion(q.x, q.y, q.z, q.w), new Vector3().setScalar(p.size))); }); this.crates.instanceMatrix.needsUpdate = true;
    this.waves.forEach((v, i) => { const s = this.w.combat.waves[i]; v.visible = !!s; if (s) { v.position.copy(s.at); v.position.y += 0.45; v.scale.set(s.r, 1, s.r); } });
    this.debug.visible = this.rays.visible = this.showDebug; if (!this.showDebug) return;
    // 충돌체 와이어: 플레이어 근처만 추린다
    const h = this.w.hero.pos, pos: number[] = [], col: number[] = []; for (const s of this.w.city.solids) { if (Math.abs(s.x - h.x) > 70 || Math.abs(s.z - h.z) > 70) continue; const [a, b, d] = [s.w / 2, s.h / 2, s.d / 2], v = [[-a, -b, -d], [a, -b, -d], [a, -b, d], [-a, -b, d], [-a, b, -d], [a, b, -d], [a, b, d], [-a, b, d]]; for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) for (const k of [i, j]) { pos.push(s.x + v[k][0], s.y + v[k][1], s.z + v[k][2]); if (s.anchor) col.push(0.3, 1, 0.6); else col.push(0.5, 0.5, 0.5); } } this.lines(this.debug, pos, col);
    const rp: number[] = [], rc: number[] = []; for (const r of this.w.hero.anchors.lastRays) { rp.push(...r.from.toArray(), ...r.to.toArray()); const k = r.ok ? [1, 0.7, 0.1] : [0.6, 0.1, 0.1]; rc.push(...k, ...k); } if (this.w.hero.swing.active) { rp.push(...h.toArray(), ...this.w.hero.swing.pivot.toArray()); rc.push(1, 1, 1, 1, 1, 1); } this.lines(this.rays, rp, rc);
  }
  private lines(l: LineSegments, p: number[], c: number[]) { l.geometry.dispose(); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p.length ? p : [0, 0, 0, 0, 0, 0]), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(c.length ? c : [0, 0, 0, 0, 0, 0]), 3)); l.geometry = g; }
}
