import { Quaternion, Vector3 } from 'three';
import type { Collider } from '@dimforge/rapier3d-compat';
import type { EventBus } from '../core/EventBus';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { InputState } from '../input/InputState';
import type { WindTunnel } from '../city/types';
import { GRID } from '../city/types';
import { DEG, UP, V, clamp, damp, dampAngle } from '../core/math';
import { MOVE } from '../traversal/config';
import { TetherAnchorResolver } from '../traversal/TetherAnchorResolver';
import { TetherSwingController } from '../traversal/TetherSwingController';
import { TraversalStateMachine } from '../traversal/TraversalStateMachine';
import { stepGlide } from '../traversal/GlideModel';

export const CAPSULE = { radius: 0.35, half: 0.5, foot: 0.87 } as const;
export interface AimInfo { yaw: number; pitch: number; eye: Vector3; dir: Vector3 }
export interface MoveMods { speed: number; swing: number; dashCharges: number; assist: number }
export interface HeroAction { name: string; dur: number; t: number; vel: Vector3; gravity: number; cancelAt: number; iframe?: boolean }

/** 플레이어 캡슐의 모든 이동을 담당한다. 렌더링을 모르며, 외부는 pos/vel/quat/anim 만 읽는다. */
export class HeroController {
  /** 직전 스텝 위치와 렌더 보간 위치 */
  readonly prev = V(); readonly view = V();
  readonly pos = V(); readonly vel = V(); readonly quat = new Quaternion();
  readonly fsm: TraversalStateMachine;
  readonly swing = new TetherSwingController();
  readonly anchors: TetherAnchorResolver;
  readonly mods: MoveMods = { speed: 1, swing: 1, dashCharges: 2, assist: 1 };
  yaw = 0; grounded = false; surface = V(0, 0, 1); wish = V(); heading = V(0, 0, 1);
  zipTarget: { point: Vector3; perch: boolean; normal: Vector3 } | null = null;
  zipPreview: { point: Vector3; perch: boolean; normal: Vector3 } | null = null;
  action: HeroAction | null = null;
  autoChain = true;
  winds: WindTunnel[] = [];
  trick = 0; trickKind = 0; dive = 0; inWind = false; anchorMissing = 0; dodgeDir = V(); sprinting = false; climb = V();
  dashes = 2; chainCount = 0; distance = 0; landSpeed = 0; sinceLand = 9;
  private readonly body: Collider;
  private coyote = 0; private jumpBuf = 0; private swingCd = 0; private wallCd = 0; private zipCd = 0; private tick = 0;
  private safe = V(0, 2, 0);

  constructor(readonly physics: PhysicsWorld, private bus: EventBus, spawn: Vector3) {
    this.pos.copy(spawn); this.prev.copy(spawn); this.view.copy(spawn);
    this.body = physics.createActor(CAPSULE.radius, CAPSULE.half, spawn);
    this.fsm = new TraversalStateMachine(bus);
    this.anchors = new TetherAnchorResolver(physics);
  }

  teleport(p: Vector3, yaw = this.yaw) {
    this.wallCd = this.swingCd = this.zipCd = 0;
    this.pos.copy(p); this.body.setTranslation(p); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.swing.active = false; this.action = null; this.zipTarget = null;
    this.fsm.state = 'air'; this.fsm.time = 0; this.safe.copy(p);
  }
  interpolate(alpha: number) { if (this.prev.distanceToSquared(this.pos) > 9) this.view.copy(this.pos); else this.view.lerpVectors(this.prev, this.pos, alpha); }
  get speed() { return this.vel.length(); }
  get airborne() { return !this.grounded && !this.fsm.is('crawl', 'perch', 'wallrun'); }

  startAction(a: Omit<HeroAction, 't'>): boolean {
    if (!this.fsm.is('ground', 'air', 'swing', 'glide', 'perch', 'action', 'dodge')) return false;
    this.swing.active = false;
    this.fsm.set('action'); this.fsm.time = 0;
    this.action = { ...a, t: 0 };
    return true;
  }
  endAction() { this.action = null; if (this.fsm.is('action')) this.fsm.set(this.grounded ? 'ground' : 'air'); }

  startDodge(dir: Vector3): boolean {
    if (!this.fsm.can('dodge') || (this.fsm.is('dodge') && this.fsm.time < 0.3)) return false;
    this.dodgeDir.copy(dir); this.action = null; this.swing.active = false;
    this.fsm.set('dodge'); this.fsm.time = 0;
    if (!this.grounded) this.vel.y = Math.max(this.vel.y, 3);
    this.bus.emit('sound', { id: 'dodge' });
    return true;
  }

  step(dt: number, input: InputState, aim: AimInfo, locked: boolean) {
    this.prev.copy(this.pos); this.tick++; this.fsm.time += dt; this.sinceLand += dt;
    this.coyote -= dt; this.jumpBuf -= dt; this.swingCd -= dt; this.wallCd -= dt; this.zipCd -= dt;
    this.anchorMissing = Math.max(0, this.anchorMissing - dt); this.trick = Math.max(0, this.trick - dt);
    const mx = locked ? 0 : input.moveX, my = locked ? 0 : input.moveY;
    const sy = Math.sin(aim.yaw), cy = Math.cos(aim.yaw);
    // 카메라 기준 이동 의도 (오른쪽 = (-cos, sin))
    this.wish.set(sy * my - cy * mx, 0, cy * my + sy * mx);
    if (this.wish.lengthSq() > 1) this.wish.normalize();
    const flat = Math.hypot(this.vel.x, this.vel.z);
    if (this.wish.lengthSq() > 0.04) this.heading.copy(this.wish).normalize();
    else if (flat > 5) this.heading.set(this.vel.x / flat, 0, this.vel.z / flat);
    else this.heading.set(sy, 0, cy);
    if (!locked && input.pressed.jump) this.jumpBuf = 0.15;
    if (this.tick % 6 === 0) this.zipPreview = this.fsm.is('zip') ? null : this.anchors.findZipPoint(aim.eye, aim.dir, this.pos);

    const before = this.pos.clone();
    if (!locked) this.commonInput(input, aim);
    switch (this.fsm.state) {
      case 'ground': this.ground(dt, input); break;
      case 'air': this.air(dt, input); break;
      case 'swing': this.swinging(dt, input, locked); break;
      case 'wallrun': this.wallrun(dt, mx, my); break;
      case 'crawl': this.crawl(dt, mx, my, input, aim); break;
      case 'glide': this.glide(dt, mx, my, input); break;
      case 'zip': this.zipping(dt); break;
      case 'perch': this.perch(input); break;
      case 'action': this.actionMove(dt); break;
      case 'dodge': this.dodging(dt); break;
      case 'down': this.vel.x *= 0.92; this.vel.z *= 0.92; this.fall(dt); this.move(dt, true); break;
    }
    this.distance += before.distanceTo(this.pos);
    this.bounds();
    this.orient(dt);
  }

  // ───────── 공용 입력 ─────────
  private commonInput(input: InputState, _aim: AimInfo) {
    if (input.pressed.zip && this.zipCd <= 0 && this.fsm.can('zip')) {
      const z = this.anchors.findZipPoint(_aim.eye, _aim.dir, this.pos);
      if (z) {
        this.zipTarget = z; this.zipCd = 0.35; this.swing.active = false; this.fsm.set('zip');
        this.bus.emit('sound', { id: 'line' });
      } else if (this.dashes > 0 && !this.grounded) {
        // 잡을 곳이 없으면 짧은 공중 대시
        this.dashes--; this.zipCd = 0.4;
        const h = Math.max(MOVE.dashSpeed, Math.hypot(this.vel.x, this.vel.z) + 5);
        this.vel.set(this.heading.x * h, Math.max(this.vel.y, 4.5), this.heading.z * h);
        this.bus.emit('sound', { id: 'dash' }); this.bus.emit('fx', { kind: 'ring', at: this.pos.clone(), scale: 0.6 });
      }
    }
    const canSwing = this.fsm.is('air', 'glide') || (this.fsm.is('ground') && input.pressed.jump) || (this.fsm.is('perch') && this.fsm.time > 0.35);
    if (input.held.swing && this.swingCd <= 0 && canSwing && !this.grounded) this.tryAttach();
    if (input.pressed.glide) {
      if (this.fsm.is('glide')) this.fsm.set('air');
      else if (this.fsm.is('air', 'swing') || (this.fsm.is('wallrun', 'perch'))) {
        if (this.fsm.is('wallrun')) this.vel.addScaledVector(this.surface, 9);
        if (this.fsm.is('perch')) this.vel.copy(this.heading).multiplyScalar(14).setY(5);
        this.swing.active = false; this.grounded = false;
        const h = Math.hypot(this.vel.x, this.vel.z);
        if (h < 10) { this.vel.x = this.heading.x * 12; this.vel.z = this.heading.z * 12; }
        this.fsm.set('glide'); this.bus.emit('sound', { id: 'wing' });
      }
    }
  }

  tryAttach(): boolean {
    const a = this.anchors.find(this.pos, this.heading, this.speed);
    if (!a) { this.anchorMissing = 0.5; this.swingCd = 0.08; return false; }
    if (!this.fsm.set('swing')) return false;
    const gy = this.physics.groundY(this.pos) ?? GRID.waterY;
    const ahead = this.physics.groundY(this.pos.clone().addScaledVector(this.heading, 12).setY(this.pos.y + 0.5)) ?? gy;
    this.swing.attach(a.point, this, this.heading, a.side, Math.max(gy, Math.min(ahead, this.pos.y - 3)));
    this.anchors.lastSide = a.side; this.chainCount++; this.dashes = this.mods.dashCharges;
    this.bus.emit('sound', { id: 'line' });
    return true;
  }

  // ───────── 상태별 이동 ─────────
  private ground(dt: number, input: InputState) {
    this.chainCount = 0; this.dashes = this.mods.dashCharges; this.dive = 0;
    const mag = Math.min(1, this.wish.length());
    this.sprinting = input.held.swing && mag > 0.5;
    const top = (this.sprinting ? MOVE.sprint : mag < 0.5 ? MOVE.walk : MOVE.run) * this.mods.speed;
    const flat = Math.hypot(this.vel.x, this.vel.z);
    // 빠르게 착지하면 관성을 살려 미끄러지듯 감속한다.
    const want = this.wish.clone().multiplyScalar(mag > 0.05 ? top / Math.max(mag, 0.001) * mag : 0);
    const over = flat > top + 1 && mag > 0.3;
    const acc = (over ? 16 : mag > 0.05 ? MOVE.groundAccel : 48) * dt;
    const dx = want.x - this.vel.x, dz = want.z - this.vel.z, dl = Math.hypot(dx, dz);
    if (dl > 0) { const k = Math.min(1, acc / dl); this.vel.x += dx * k; this.vel.z += dz * k; }
    this.vel.y = -2;
    if (this.jumpBuf > 0) return this.jump(input);
    this.parkour(mag);
    this.move(dt, true);
    if (!this.grounded) { this.coyote = 0.12; this.vel.y = Math.max(this.vel.y, 0) * 0; this.fsm.set('air'); }
  }
  private jump(input: InputState) {
    this.jumpBuf = 0; this.grounded = false;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.vel.y = MOVE.jump + (input.held.swing ? 3.5 : 0) + sp * 0.06;
    this.pos.y += 0.02; this.fsm.set('air'); this.fsm.time = 0;
    this.swingCd = input.held.swing ? 0.28 : 0;
    this.bus.emit('sound', { id: 'jump' }); this.bus.emit('fx', { kind: 'dust', at: this.feet() });
  }
  /** 허리 높이 장애물은 속도를 유지한 채 뛰어넘는다. */
  private parkour(mag: number) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (mag < 0.4 || sp < 5) return;
    const d = V(this.vel.x / sp, 0, this.vel.z / sp);
    const low = this.physics.raycast(this.feet().add(V(0, 0.55, 0)), d, 0.6 + sp * 0.09);
    if (!low || low.normal.y > 0.5) return;
    if (this.physics.raycast(this.feet().add(V(0, 1.75, 0)), d, 1.4 + sp * 0.09)) return;
    this.vel.y = 7.4; this.grounded = false; this.fsm.set('air'); this.trick = 0.45; this.trickKind = 3;
    this.move(1 / 60, false);
  }

  private air(dt: number, input: InputState) {
    if (this.coyote > 0 && this.jumpBuf > 0) return this.jump(input);
    const flat = Math.hypot(this.vel.x, this.vel.z);
    if (this.wish.lengthSq() > 0.02) {
      const dirDot = flat > 0.1 ? (this.vel.x * this.wish.x + this.vel.z * this.wish.z) / flat : 0;
      const a = MOVE.airAccel * (flat > 16 && dirDot > 0.6 ? 0.12 : 1) * dt;
      this.vel.x += this.wish.x * a; this.vel.z += this.wish.z * a;
      if (flat > 6) { // 속력 보존 선회
        const k = 1.3 * dt, w = this.heading;
        this.vel.x += (w.x * flat - this.vel.x) * k; this.vel.z += (w.z * flat - this.vel.z) * k;
      }
    }
    this.dive = damp(this.dive, input.held.cling && this.vel.y < 2 ? 1 : 0, 6, dt);
    this.fall(dt, 1 + this.dive * 0.9);
    this.move(dt, false);
    if (this.grounded) this.land(); else this.tryWall(input);
  }
  private fall(dt: number, mul = 1) {
    this.vel.y = Math.max(this.vel.y - MOVE.gravity * mul * dt, -MOVE.terminal * (mul > 1.2 ? 1.15 : 1));
    this.updraft(dt);
  }
  private updraft(dt: number) {
    this.inWind = false;
    for (const w of this.winds) if (Math.hypot(this.pos.x - w.x, this.pos.z - w.z) < w.r && this.pos.y < w.top) {
      this.inWind = true; this.vel.y = Math.min(this.vel.y + (this.fsm.is('glide') ? 62 : 30) * dt, 24);
    }
  }
  private land() {
    this.landSpeed = -this.prevVy; this.sinceLand = 0;
    this.trick = 0; this.fsm.set('ground');
    if (this.landSpeed > 12) {
      this.bus.emit('sound', { id: 'land', gain: clamp(this.landSpeed / 40, 0.2, 1) });
      this.bus.emit('fx', { kind: 'land', at: this.feet(), scale: clamp(this.landSpeed / 30, 0.4, 1.5) });
      if (this.landSpeed > 30) this.bus.emit('shake', { amount: 0.35 });
    }
  }

  private swinging(dt: number, input: InputState, locked: boolean) {
    const jump = !locked && this.jumpBuf > 0;
    const apex = this.swing.pastApex(this, this.heading);
    if (locked || !input.held.swing || jump || (this.autoChain && apex)) {
      this.jumpBuf = 0;
      this.swing.release(this, jump);
      this.swingCd = jump ? 0.35 : 0.22;
      this.fsm.set('air');
      this.bus.emit('sound', { id: 'release' });
      return this.air(dt, input);
    }
    const wish = this.wish.lengthSq() > 0.04 ? this.wish : this.heading.clone().multiplyScalar(0.7);
    const delta = this.swing.step(this, wish, dt, this.mods.assist * this.mods.swing);
    // 로프가 짧은데 지면이 가까우면 더 감는다.
    if (this.tick % 5 === 0) {
      const g = this.physics.groundY(this.pos, 30);
      if (g !== null && this.vel.y < 0 && this.pos.y - g < 4) this.swing.targetLength = Math.max(6, this.swing.targetLength - 2.5);
    }
    this.apply(delta, false);
    if (this.grounded) { this.swing.active = false; this.land(); this.swingCd = 0.2; }
    else this.tryWall(input);
    if (!this.fsm.is('swing')) this.swing.active = false;
  }

  private tryWall(input: InputState) {
    if (this.wallCd > 0) return;
    const n = this.normals.find((m) => Math.abs(m.y) < 0.35);
    if (!n) {
      const c = this.normals.find((m) => m.y < -0.7);
      if (c && input.held.cling && this.fsm.can('crawl')) { this.surface.copy(c); this.fsm.set('crawl'); this.vel.set(0, 0, 0); }
      return;
    }
    const into = -(this.wish.x * n.x + this.wish.z * n.z);
    if (into < 0.2 && !input.held.cling && !(this.fsm.is('swing') && this.speed > 14)) return;
    const h = this.physics.raycast(this.pos, n.clone().negate(), 1.1);
    if (!h) return;
    this.surface.copy(h.normal);
    // 충돌로 깎이기 전 속도로 판단한다
    const fast = Math.max(this.speed, this.prevSpeed) > 5 && !input.held.cling;
    if (!this.fsm.set(fast ? 'wallrun' : 'crawl')) return;
    this.swing.active = false;
    const sp = clamp(this.prevSpeed * 0.8, MOVE.wallRun, 26);
    if (fast) {
      const along = this.wish.clone().addScaledVector(n, -this.wish.dot(n));
      this.climb.set(along.x, Math.max(0.15, into), along.z).normalize();
      this.vel.copy(this.climb).multiplyScalar(sp);
    } else this.vel.set(0, 0, 0);
    this.bus.emit('sound', { id: 'step' });
  }

  private wallrun(dt: number, mx: number, my: number) {
    const n = this.surface;
    if (this.jumpBuf > 0) return this.wallJump();
    const right = V().crossVectors(UP, n).normalize(); // 벽을 바라볼 때의 화면 오른쪽
    const into = -(this.wish.x * n.x + this.wish.z * n.z), side = this.wish.dot(right);
    if (Math.hypot(mx, my) < 0.2) { this.fsm.set('crawl'); this.vel.set(0, 0, 0); return; }
    if (into < -0.6) { this.wallCd = 0.25; this.vel.copy(n).multiplyScalar(6).setY(3); this.fsm.set('air'); return; }
    const want = right.clone().multiplyScalar(side).addScaledVector(UP, Math.max(0.06, into)).normalize();
    this.climb.lerp(want, 1 - Math.exp(-9 * dt)).normalize();
    const sp = damp(this.vel.length(), MOVE.wallRun * this.mods.speed, 0.9, dt);
    this.vel.copy(this.climb).multiplyScalar(sp);
    this.apply(this.vel.clone().addScaledVector(n, -2).multiplyScalar(dt), false);
    const h = this.physics.raycast(this.pos, n.clone().negate(), 1.3);
    if (h && Math.abs(h.normal.y) < 0.4) { this.surface.copy(h.normal); this.stick(h.point, h.normal); }
    else if (this.climb.y > 0.35) this.vaultTop();
    else { this.wallCd = 0.2; this.vel.addScaledVector(UP, 5); this.fsm.set('air'); }
    if (this.grounded && this.climb.y < 0) this.fsm.set('ground');
  }
  private vaultTop() {
    const f = this.surface.clone().negate();
    this.vel.set(f.x * 7, 8.5, f.z * 7); this.wallCd = 0.4; this.trick = 0.45; this.trickKind = 3; this.fsm.set('air');
  }
  private wallJump() {
    this.jumpBuf = 0; this.wallCd = 0.3;
    const n = this.surface, h = this.wish.lengthSq() > 0.1 ? this.wish : n;
    const out = Math.max(9, this.vel.length() * 0.6);
    this.vel.set(n.x * out + h.x * 6, n.y < -0.5 ? -2 : MOVE.jump + 1.5, n.z * out + h.z * 6);
    this.fsm.set('air'); this.bus.emit('sound', { id: 'jump' });
  }
  private stick(point: Vector3, n: Vector3) {
    const gap = n.y < -0.5 ? CAPSULE.half + CAPSULE.radius + 0.03 : CAPSULE.radius + 0.03;
    this.pos.copy(point).addScaledVector(n, gap); this.body.setTranslation(this.pos);
  }

  /** 임의 방향 표면(벽·천장·돌출부) 부착 이동. 안쪽/바깥쪽 모서리를 레이로 이어 넘는다. */
  private crawl(dt: number, mx: number, my: number, input: InputState, aim: AimInfo) {
    if (this.jumpBuf > 0) return this.wallJump();
    if (input.pressed.cling && this.fsm.time > 0.3) { this.wallCd = 0.5; this.vel.copy(this.surface).multiplyScalar(2.5); this.fsm.set('air'); return; }
    const n = this.surface;
    let t: Vector3;
    if (Math.abs(n.y) > 0.7) t = this.wish.clone();
    else {
      const right = V().crossVectors(UP, n).normalize();
      const facing = Math.sin(aim.yaw) * n.x + Math.cos(aim.yaw) * n.z;
      t = right.multiplyScalar(mx * (facing > 0.3 ? -1 : 1)).addScaledVector(UP, my);
    }
    const run = input.held.swing && t.lengthSq() > 0.3 && Math.abs(n.y) < 0.4;
    if (run) { this.climb.copy(t).normalize(); this.vel.copy(this.climb).multiplyScalar(MOVE.wallRun * 0.7); this.fsm.set('wallrun'); return; }
    if (t.lengthSq() < 0.02) { this.vel.set(0, 0, 0); return; }
    if (t.lengthSq() > 1) t.normalize();
    this.climb.copy(t).normalize();
    this.vel.copy(t).multiplyScalar(MOVE.crawl * this.mods.speed);
    const step = this.vel.length() * dt, dir = this.climb;
    const reach = Math.abs(dir.y) > 0.5 && Math.abs(n.y) < 0.5 ? CAPSULE.half + CAPSULE.radius + 0.1 : CAPSULE.radius + 0.15;
    const inner = this.physics.raycast(this.pos, dir, reach + step);
    if (inner) {
      if (inner.normal.y > 0.7) { this.wallCd = 0.4; this.vel.set(0, -1, 0); this.fsm.set('air'); return; }
      this.surface.copy(inner.normal); this.stick(inner.point, inner.normal); return;
    }
    const next = this.pos.clone().addScaledVector(dir, step);
    const under = this.physics.raycast(next, n.clone().negate(), 1.4);
    if (under) { this.surface.copy(under.normal); this.stick(under.point, under.normal); return; }
    if (dir.y > 0.5) return this.vaultTop();
    const outer = this.physics.raycast(next.clone().addScaledVector(dir, 0.5).addScaledVector(n, -0.9), dir.clone().negate(), 1.6);
    if (outer && outer.normal.y < 0.7) { this.surface.copy(outer.normal); this.stick(outer.point, outer.normal); }
    else { this.wallCd = 0.3; this.fsm.set('air'); }
  }

  private glide(dt: number, mx: number, my: number, input: InputState) {
    if (this.jumpBuf > 0) { this.jumpBuf = 0; this.fsm.set('air'); this.vel.y += 4; return this.air(dt, input); }
    this.updraft(dt);
    this.yaw = stepGlide(this.vel, { turn: mx, pitch: my, updraft: 0 }, dt);
    this.bank = damp(this.bank, mx, 5, dt);
    this.move(dt, false);
    if (this.grounded) this.land(); else this.tryWall(input);
  }
  bank = 0;

  private zipping(dt: number) {
    const z = this.zipTarget!;
    const to = z.point.clone().sub(this.pos), dist = to.length();
    this.vel.copy(to).multiplyScalar(MOVE.zipSpeed / Math.max(dist, 0.01));
    const step = MOVE.zipSpeed * dt;
    if (dist > step + 0.05 && this.fsm.time < 2.2) {
      // 출발점에서 시야를 확인했으므로 목표 근처 모서리에서는 위로 비껴간다.
      const before = this.pos.clone();
      this.apply(this.vel.clone().multiplyScalar(dt), false);
      if (before.distanceTo(this.pos) > step * 0.3 || dist > 6) { if (before.distanceTo(this.pos) > 0.02) return; }
      if (dist > 6) { this.vel.multiplyScalar(0.3); this.zipTarget = null; this.fsm.set('air'); return; }
    }
    this.pos.copy(z.point); this.body.setTranslation(this.pos); this.zipTarget = null; this.dashes = this.mods.dashCharges;
    if (z.perch) { this.fsm.set('perch'); this.vel.set(0, 0, 0); if (this.jumpBuf > 0) this.launch(); }
    else { this.surface.copy(z.normal); this.vel.set(0, 0, 0); this.fsm.set('crawl'); }
  }
  /** 도착 직후 0.35초 안에 점프하면 포인트 런치 */
  private perch(input: InputState) {
    this.grounded = true;
    if (this.jumpBuf > 0) { if (this.fsm.time < 0.35) return this.launch(); return this.jump(input); }
    if (this.wish.lengthSq() > 0.05 && this.fsm.time > 0.12) { this.fsm.set('ground'); }
  }
  private launch() {
    this.jumpBuf = 0; this.grounded = false;
    this.vel.set(this.heading.x * MOVE.launchFwd, MOVE.launchUp, this.heading.z * MOVE.launchFwd);
    this.fsm.set('air'); this.trick = 0.8; this.trickKind = 1; this.swingCd = 0.3;
    this.bus.emit('sound', { id: 'launch' }); this.bus.emit('fx', { kind: 'ring', at: this.pos.clone(), scale: 1 });
    this.bus.emit('shake', { amount: 0.15 });
  }

  private actionMove(dt: number) {
    const a = this.action;
    if (!a) { this.fsm.set(this.grounded ? 'ground' : 'air'); return; }
    a.t += dt;
    const k = Math.max(0, 1 - a.t / (a.dur * 0.7));
    this.vel.x = a.vel.x * k; this.vel.z = a.vel.z * k;
    if (a.vel.y !== 0) { this.vel.y = a.vel.y; if (a.vel.y > 0) a.vel.y = Math.max(0, a.vel.y - MOVE.gravity * dt); }
    else this.vel.y = this.grounded ? -2 : Math.max(-MOVE.terminal, this.vel.y * (a.gravity < 1 ? 0.85 : 1) - MOVE.gravity * a.gravity * dt);
    this.move(dt, this.grounded && a.vel.y <= 0);
    if (a.t >= a.dur) this.endAction();
  }
  private dodging(dt: number) {
    const k = clamp(1 - this.fsm.time / 0.42, 0, 1);
    this.vel.x = this.dodgeDir.x * (6 + 15 * k); this.vel.z = this.dodgeDir.z * (6 + 15 * k);
    this.fall(dt, 0.6); this.move(dt, this.grounded);
    if (this.fsm.time > 0.42) this.fsm.set(this.grounded ? 'ground' : 'air');
  }

  // ───────── 충돌 적용 ─────────
  private normals: Vector3[] = []; private prevVy = 0; private prevSpeed = 0;
  private move(dt: number, snap: boolean) { this.apply(this.vel.clone().multiplyScalar(dt), snap); }
  private apply(delta: Vector3, snap: boolean) {
    this.prevVy = this.vel.y; this.prevSpeed = this.vel.length();
    const r = this.physics.move(this.body, delta, snap);
    const p = this.body.translation(); this.pos.set(p.x, p.y, p.z);
    this.grounded = r.grounded && this.vel.y <= 0.5; this.normals = r.normals;
    for (const n of r.normals) { const d = this.vel.dot(n); if (d < 0) this.vel.addScaledVector(n, -d); }
    if (this.grounded && this.pos.y > 0 && this.tick % 20 === 0) this.safe.copy(this.pos);
  }
  feet() { return V(this.pos.x, this.pos.y - CAPSULE.foot, this.pos.z); }

  private bounds() {
    if (this.pos.y < GRID.waterY + 0.8) { // 물에 빠지면 테더로 튕겨 올라온다
      this.bus.emit('fx', { kind: 'splash', at: V(this.pos.x, GRID.waterY, this.pos.z), scale: 1.5 }); this.bus.emit('sound', { id: 'splash' });
      if (Math.abs(this.pos.x) > 860 || Math.abs(this.pos.z) > 860) this.teleport(this.safe.clone().add(V(0, 1, 0)));
      else { this.pos.y = GRID.waterY + 0.9; this.body.setTranslation(this.pos); this.vel.y = 27; this.grounded = false; this.swing.active = false; this.fsm.state = 'air'; this.fsm.time = 0; }
    }
    const lim = 900;
    if (Math.abs(this.pos.x) > lim) this.vel.x -= Math.sign(this.pos.x) * 1.4;
    if (Math.abs(this.pos.z) > lim) this.vel.z -= Math.sign(this.pos.z) * 1.4;
    if (this.pos.y < -60 || !Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) this.teleport(this.safe.clone().add(V(0, 1, 0)));
  }

  // ───────── 몸 방향 (렌더러가 그대로 사용) ─────────
  private orient(dt: number) {
    const s = this.fsm.state, q = new Quaternion();
    const flat = Math.hypot(this.vel.x, this.vel.z);
    if (s !== 'glide' && s !== 'crawl' && s !== 'wallrun' && flat > 0.6 && !(s === 'action')) {
      const target = s === 'ground' && this.wish.lengthSq() > 0.04 ? Math.atan2(this.wish.x, this.wish.z) : Math.atan2(this.vel.x, this.vel.z);
      this.yaw = dampAngle(this.yaw, target, s === 'swing' ? 7 : 13, dt);
    }
    const f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (s === 'crawl' || s === 'wallrun') {
      const n = this.surface;
      if (s === 'crawl') {
        let up = this.climb.clone().addScaledVector(n, -this.climb.dot(n));
        if (up.lengthSq() < 0.1) up = Math.abs(n.y) > 0.7 ? f.clone() : UP.clone();
        basis(q, n.clone().negate(), up.normalize());
      } else { // 발이 벽을 딛고 진행 방향을 본다
        const up = n.clone().multiplyScalar(0.92).addScaledVector(UP, 0.4 * (1 - Math.abs(this.climb.y))).normalize();
        basis(q, this.climb.clone().addScaledVector(up, -this.climb.dot(up)).normalize(), up);
      }
      this.yaw = Math.atan2(-n.x, -n.z);
    } else if (s === 'swing') {
      const rope = this.swing.anchor.clone().sub(this.pos).normalize();
      const up = rope.clone().multiplyScalar(0.75).addScaledVector(UP, 0.55).normalize();
      const dir = this.speed > 2 ? this.vel.clone().normalize().lerp(f, 0.45) : f;
      basis(q, dir.addScaledVector(up, -dir.dot(up)).normalize(), up);
    } else if (s === 'glide') {
      const pitch = Math.atan2(-this.vel.y, Math.max(flat, 1));
      q.setFromAxisAngle(UP, this.yaw).multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), pitch * 0.7 + 72 * DEG))
        .premultiply(new Quaternion().setFromAxisAngle(f, this.bank * 0.65));
    } else if (s === 'zip') {
      const d = this.vel.clone().normalize();
      const r = V().crossVectors(UP, d); if (r.lengthSq() < 0.01) r.set(1, 0, 0);
      basis(q, d.clone().cross(r.normalize()).negate().normalize(), d);
      q.slerp(new Quaternion().setFromAxisAngle(UP, this.yaw), 0.35);
    } else {
      q.setFromAxisAngle(UP, this.yaw);
      if (s === 'air') {
        const p = clamp(this.dive, 0, 1) * 128 * DEG + clamp(flat / 60, 0, 1) * 0.35;
        q.multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), p));
        if (this.trick > 0) {
          const span = this.trickKind === 3 ? 0.45 : 0.8, k = 1 - this.trick / span, e = k * k * (3 - 2 * k) * Math.PI * 2;
          const ax = this.trickKind === 1 ? V(0, 1, 0) : this.trickKind === 2 ? V(0, 0, 1) : V(1, 0, 0);
          q.multiply(new Quaternion().setFromAxisAngle(ax, this.trickKind === 0 ? -e : e));
        }
      }
    }
    this.quat.slerp(q, this.trick > 0 && s === 'air' ? 0.75 : 1 - Math.exp(-(s === 'action' ? 24 : 12) * dt));
  }
  startTrick(kind: number) { if (this.fsm.is('air') && this.trick <= 0) { this.trick = 0.8; this.trickKind = kind; this.bus.emit('sound', { id: 'dodge', gain: 0.5 }); return true; } return false; }
}

/** forward(+Z)·up(+Y) 로 쿼터니언을 만든다. 두 벡터는 직교해야 한다. */
function basis(q: Quaternion, fwd: Vector3, up: Vector3) {
  const r = V().crossVectors(up, fwd).normalize(), f = V().crossVectors(r, up).normalize();
  const m = [r.x, up.x, f.x, r.y, up.y, f.y, r.z, up.z, f.z], tr = m[0] + m[4] + m[8];
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q.set((m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4); }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q.set(s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s); }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q.set((m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s); }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q.set((m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s); }
  return q.normalize();
}
