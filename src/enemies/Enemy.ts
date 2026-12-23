import { Vector3 } from 'three';
import type { Collider } from '@dimforge/rapier3d-compat';
import type { World } from '../engine/World';
import { ENEMIES, type EnemyDef, type EnemyType } from '../combat/data';
import { V, clamp, dampAngle, distXZ } from '../core/math';

export type EnemyState = 'patrol' | 'alert' | 'chase' | 'circle' | 'windup' | 'attack' | 'recover' | 'stagger' | 'air' | 'bound' | 'block' | 'retreat' | 'charge' | 'dead';
export interface Hit { dmg: number; from: Vector3; knock: number; launch: number; stun: number; kind: 'melee' | 'ability' | 'tether' | 'prop' | 'finisher'; crit?: boolean }

let nextId = 1;
export class Enemy {
  readonly id = nextId++;
  readonly def: EnemyDef;
  readonly pos = V(); readonly vel = V(); readonly home = V();
  yaw = 0; hp: number; maxHp: number; state: EnemyState = 'patrol'; t = 0; grounded = true;
  bind = 0; shield = 0; levitate = 0; aware = 0; token = false; attackKind = 0; anim = 'idle'; flash = 0; stunT = 0; removeT = 0;
  /** 보스 단계 1..3 */
  phase = 1;
  private wander = V(); private strafe = Math.random() < 0.5 ? 1 : -1; private cd = 1 + Math.random(); private hitDone = false; private blockT = 0; private windLen = 1;
  readonly half: number; readonly radius: number;
  readonly body: Collider;

  constructor(readonly type: EnemyType, private w: World, at: Vector3, alerted: boolean) {
    this.def = ENEMIES[type];
    const s = this.def.scale;
    this.radius = 0.36 * s; this.half = 0.52 * s;
    this.maxHp = this.hp = this.def.hp * w.diff.hp * (1 + (w.profile.level - 1) * 0.06);
    this.pos.copy(at); this.pos.y += this.half + this.radius + 0.05; this.home.copy(this.pos);
    this.body = w.physics.createActor(this.radius, this.half, this.pos);
    this.yaw = Math.random() * 6.28;
    if (alerted) this.set('chase');
  }
  get alive() { return this.state !== 'dead'; }
  get isBoss() { return this.type === 'boss'; }
  get helpless() { return this.state === 'stagger' || this.state === 'air' || this.state === 'bound'; }
  get center() { return this.pos; }
  feet() { return V(this.pos.x, this.pos.y - this.half - this.radius, this.pos.z); }
  /** 공격 직전 예고 시간. 완벽 회피/패링 판정과 HUD 경고가 함께 쓴다. */
  get threat(): number { return this.state === 'windup' ? Math.max(0, this.windLen - this.t) : this.state === 'charge' ? 0.2 : Infinity; }
  set(s: EnemyState) { if (this.state === 'dead') return; this.state = s; this.t = 0; this.hitDone = false; if (s !== 'windup' && s !== 'attack' && s !== 'charge') this.token = false; }

  takeHit(h: Hit): number {
    if (!this.alive) return 0;
    const w = this.w;
    const dir = this.pos.clone().sub(h.from).setY(0); if (dir.lengthSq() < 0.01) dir.set(0, 0, 1); dir.normalize();
    const front = -(Math.sin(this.yaw) * dir.x + Math.cos(this.yaw) * dir.z) > 0.2;
    this.aware = 1;
    if ((this.type === 'bulwark' && front && !this.helpless && h.kind === 'melee' && this.stunT <= 0 && this.state !== 'recover') || this.state === 'block') {
      if (h.kind === 'melee') { w.bus.emit('fx', { kind: 'shield', at: this.pos.clone().add(V(0, 0.4, 0)) }); w.bus.emit('sound', { id: 'clang', at: this.pos }); if (this.state !== 'windup') this.set('block'); return 0; }
    }
    let dmg = h.dmg;
    if (this.shield > 0) { dmg *= 0.3; }
    if (this.isBoss && this.stunT <= 0) dmg *= 0.55;
    if (this.state === 'bound') dmg *= 1.25;
    this.hp -= dmg; this.flash = 0.12;
    w.bus.emit('damage', { at: this.pos.clone().add(V(0, 1 * this.def.scale, 0)), amount: Math.round(dmg), crit: h.crit || h.kind === 'finisher' });
    if (this.hp <= 0) { this.die(dir, h); return dmg; }
    if (this.isBoss) {
      const p = this.hp / this.maxHp; const next = p < 0.34 ? 3 : p < 0.67 ? 2 : 1;
      if (next > this.phase) { this.phase = next; this.stunT = 0; this.set('retreat'); w.onBossPhase(this); }
      return dmg;
    }
    const strong = h.kind !== 'melee' || this.def.poise === 0 || h.launch > 6;
    if (!strong && this.state !== 'recover') return dmg;
    this.vel.x = dir.x * h.knock; this.vel.z = dir.z * h.knock;
    this.stunT = Math.max(this.stunT, h.stun);
    if (h.launch !== 0) { this.vel.y = h.launch; this.grounded = false; this.set('air'); }
    else if (!this.grounded) { this.vel.y = Math.max(this.vel.y, 2.6); this.set('air'); }
    else if (this.state !== 'bound') this.set('stagger');
    return dmg;
  }
  applyBind(amount: number) {
    if (!this.alive) return;
    this.bind += amount * (this.type === 'bulwark' ? 0.6 : 1);
    this.aware = 1;
    if (this.isBoss) { if (this.bind >= 6) { this.bind = 0; if (this.state === 'windup') this.set('recover'); } return; }
    if (this.bind >= 3) { this.bind = 3; this.vel.x = this.vel.z = 0; this.set('bound'); this.w.bus.emit('fx', { kind: 'bind', at: this.pos.clone() }); this.w.bus.emit('sound', { id: 'bind', at: this.pos }); }
    else if (this.state !== 'air') { this.stunT = 0.35; this.set('stagger'); }
  }
  stunFor(t: number) { this.stunT = t; this.vel.x = this.vel.z = 0; this.set('stagger'); }

  private die(dir: Vector3, h: Hit) {
    this.token = false; this.hp = 0;
    this.vel.set(dir.x * Math.max(5, h.knock), Math.max(3, h.launch), dir.z * Math.max(5, h.knock));
    this.state = 'dead'; this.t = 0; this.grounded = false; this.removeT = this.isBoss ? 9 : 3.2;
    this.w.onEnemyDown(this);
  }

  step(dt: number) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt); this.cd -= dt; this.shield = Math.max(0, this.shield - dt); this.blockT -= dt;
    const hero = this.w.hero, d = distXZ(this.pos, hero.pos), dy = hero.pos.y - this.pos.y;
    const to = V(hero.pos.x - this.pos.x, 0, hero.pos.z - this.pos.z); if (d > 0.01) to.divideScalar(d);
    const move = V(); let face = Math.atan2(to.x, to.z);
    const visible = this.w.combat.cloak <= 0;

    if (this.levitate > 0) {
      this.levitate -= dt; this.vel.set(0, clamp((this.home.y + 2.6 - this.pos.y) * 3, -2, 4), 0); this.anim = 'float';
      this.state = 'air'; this.t = 0; this.grounded = false; this.integrate(dt, false); return;
    }
    switch (this.state) {
      case 'patrol': {
        this.anim = 'walk';
        if (this.t > 3 || this.wander.lengthSq() === 0) { this.t = 0; const a = Math.random() * 6.28; this.wander.set(this.home.x + Math.cos(a) * 5, 0, this.home.z + Math.sin(a) * 5); }
        const g = this.wander.clone().sub(this.pos).setY(0);
        if (g.length() > 0.6) { g.normalize(); move.copy(g).multiplyScalar(1.6); face = Math.atan2(g.x, g.z); } else { this.anim = 'idle'; face = this.yaw; }
        const inView = d < 24 && Math.abs(dy) < 14 && (d < 7 || Math.sin(this.yaw) * to.x + Math.cos(this.yaw) * to.z > 0.25);
        this.aware = clamp(this.aware + (inView && visible ? dt * (1.6 - d / 24) : -dt * 0.3), 0, 1);
        if (this.aware >= 1) { this.set('alert'); this.w.alertNear(this.pos, 18); }
        break;
      }
      case 'alert': this.anim = 'alert'; if (this.t > 0.45) this.set('chase'); break;
      case 'chase': case 'circle': {
        if (!visible) { this.aware = 0; this.home.copy(this.pos); this.set('patrol'); break; }
        if (d > 75) { this.aware = 0; this.set('patrol'); break; }
        const ranged = this.type === 'gunner' || this.type === 'mender';
        const ideal = ranged ? 11 : this.isBoss ? 5 : 4.2;
        if (d > ideal + 1.5) { move.copy(to).multiplyScalar(this.def.speed); this.anim = 'run'; }
        else {
          const s = V(to.z, 0, -to.x).multiplyScalar(this.strafe);
          move.copy(s).multiplyScalar(this.def.speed * 0.32); if (d < ideal - 1) move.addScaledVector(to, -this.def.speed * 0.45);
          this.anim = 'guardWalk'; if (Math.random() < dt * 0.4) this.strafe *= -1;
        }
        if (!ranged && !this.isBoss && this.hp < this.maxHp * 0.22 && Math.random() < dt * 0.35) { this.set('retreat'); break; }
        if (this.type === 'mender' && this.cd < 0) { const ally = this.w.enemies.find((e) => e !== this && e.alive && !e.isBoss && e.shield <= 0 && e.pos.distanceTo(this.pos) < 16); if (ally) { ally.shield = 6; this.cd = 4.5; this.w.bus.emit('beam', { from: this.pos.clone(), to: ally.pos.clone(), color: 0x5fe0d0, life: 0.5, wave: 0.2 }); this.set('recover'); break; } }
        const reach = this.isBoss ? 9 : ranged ? this.def.range : this.type === 'dasher' ? 7 : 5.2;
        if (this.cd < 0 && d < reach && Math.abs(dy) < (ranged ? 25 : 4) && this.w.combat.requestToken(this)) {
          this.token = true; this.state = 'windup'; this.t = 0; this.hitDone = false;
          this.attackKind = this.isBoss ? this.pickBossAttack(d) : 0;
          this.windLen = this.def.windup * this.w.diff.windup * (this.isBoss ? [1, 0.95, 0.8][this.phase - 1] : 1);
          this.w.bus.emit('sound', { id: 'warn', at: this.pos, gain: 0.5 });
        }
        break;
      }
      case 'windup':
        this.anim = this.isBoss ? ['bossWind', 'bossCharge', 'bossSlamWind', 'bossWind'][this.attackKind] : this.type === 'gunner' || this.type === 'mender' ? 'aim' : 'windup';
        if (!(this.type === 'gunner' || this.type === 'mender') && !this.isBoss && d > this.def.range * 0.8) move.copy(to).multiplyScalar(this.def.speed * 0.85);
        if (this.t >= this.windLen) { if (this.isBoss && this.attackKind === 1) { this.set('charge'); this.token = true; this.wander.copy(to); } else { this.set('attack'); this.token = true; } }
        break;
      case 'charge': {
        this.anim = 'bossCharge'; face = Math.atan2(this.wander.x, this.wander.z);
        const before = this.pos.clone(); this.vel.x = this.wander.x * 19; this.vel.z = this.wander.z * 19;
        if (!this.hitDone && d < 2.6 && Math.abs(dy) < 2.5) { this.hitDone = true; this.w.combat.hurtHero(this.def.dmg * 1.2, this, true); }
        this.integrate(dt, true); this.yaw = dampAngle(this.yaw, face, 12, dt);
        if (this.t > 0.2 && before.distanceTo(this.pos) < 19 * dt * 0.35) { // 벽에 박으면 큰 빈틈
          this.w.bus.emit('shake', { amount: 0.8 }); this.w.bus.emit('fx', { kind: 'explode', at: this.pos.clone(), scale: 1.2 }); this.w.bus.emit('sound', { id: 'slam', at: this.pos });
          this.stunFor(3.4); this.w.bus.emit('toast', { text: '갠트리가 벽에 부딪혔다! 지금 공격하라', tone: 'good' });
        } else if (this.t > 1.5) this.set('recover');
        return;
      }
      case 'attack': this.attackStep(dt, d, dy, to, move); break;
      case 'recover': this.anim = 'guardWalk'; if (this.t > this.def.recover * (this.isBoss && this.phase === 3 ? 0.6 : 1)) { this.cd = this.isBoss ? 0.5 : 0.7 + Math.random() * 1.4; this.set('chase'); } break;
      case 'block': this.anim = 'block'; if (this.t > 0.8) { this.cd = 0; this.set('chase'); } break;
      case 'stagger': this.anim = this.stunT > 1 ? 'stun' : 'hit'; this.stunT -= dt; face = this.yaw; this.vel.x *= 0.88; this.vel.z *= 0.88; if (this.stunT <= 0) this.set('chase'); this.integrate(dt, true); return;
      case 'air': this.anim = 'fall'; this.stunT -= dt; this.integrate(dt, false); if (this.grounded && this.t > 0.1) { this.stunT = Math.max(this.stunT, 0.7); this.set('stagger'); this.anim = 'downed'; } return;
      case 'bound': this.anim = 'bound'; this.vel.x *= 0.8; this.vel.z *= 0.8; this.bind -= dt * 0.42; if (this.bind <= 0) { this.bind = 0; this.set('chase'); } this.integrate(dt, true); return;
      case 'retreat':
        this.anim = 'run'; move.copy(to).multiplyScalar(-this.def.speed); face = Math.atan2(-to.x, -to.z);
        if (this.isBoss) { this.anim = 'bossSlamWind'; move.set(0, 0, 0); face = Math.atan2(to.x, to.z); if (this.t > 1.3) { this.w.combat.shockwave(this.feet(), 16, this.def.dmg, this); this.set('recover'); } }
        else if (this.t > 2.4) { this.cd = 0.5; this.set('chase'); }
        break;
      case 'dead':
        this.anim = 'downed'; this.removeT -= dt; this.integrate(dt, this.grounded);
        if (this.grounded) { this.vel.x *= 0.86; this.vel.z *= 0.86; } return;
    }
    // 동료와 겹치지 않기
    for (const o of this.w.enemies) if (o !== this && o.alive) { const s = distXZ(o.pos, this.pos); if (s < 1.5 && s > 0.01) { move.x += (this.pos.x - o.pos.x) / s * 2.2; move.z += (this.pos.z - o.pos.z) / s * 2.2; } }
    this.vel.x += (move.x - this.vel.x) * Math.min(1, 10 * dt); this.vel.z += (move.z - this.vel.z) * Math.min(1, 10 * dt);
    this.yaw = dampAngle(this.yaw, face, this.state === 'attack' ? 2 : 9, dt);
    this.integrate(dt, true);
  }

  private pickBossAttack(d: number) { const r = Math.random(); if (this.phase >= 2 && r < 0.35) return 2; if (d > 5.5 || r < 0.55) return 1; return this.phase === 3 && r > 0.8 ? 2 : 0; }

  private attackStep(_dt: number, d: number, dy: number, to: Vector3, move: Vector3) {
    if (this.type === 'gunner' || this.type === 'mender') {
      this.anim = 'shoot';
      if (!this.hitDone) {
        this.hitDone = true;
        const from = this.pos.clone().add(V(to.x * 0.6, 0.45, to.z * 0.6));
        const aim = this.w.hero.pos.clone().addScaledVector(this.w.hero.vel, d / 60).sub(from).normalize();
        this.w.combat.projectiles.push({ pos: from, vel: aim.multiplyScalar(30), dmg: this.def.dmg, life: 2.2, foe: true, owner: this });
        this.w.bus.emit('sound', { id: 'shot', at: this.pos });
      }
      if (this.t > 0.35) this.set('recover');
      return;
    }
    if (this.isBoss) {
      this.anim = this.attackKind === 2 ? 'bossSlam' : 'bossSwing';
      if (!this.hitDone && this.t > 0.16) {
        this.hitDone = true;
        this.w.bus.emit('shake', { amount: 0.45 }); this.w.bus.emit('sound', { id: 'slam', at: this.pos });
        if (this.attackKind === 2) this.w.combat.shockwave(this.feet(), 15, this.def.dmg, this);
        else if (d < this.def.range + 0.8 && Math.abs(dy) < 3) this.w.combat.hurtHero(this.def.dmg, this, true);
      }
      if (this.t > 0.6) this.set(this.phase === 3 && this.attackKind === 0 && Math.random() < 0.5 ? 'windup' : 'recover');
      return;
    }
    this.anim = this.type === 'bulwark' ? 'hammer' : this.type === 'dasher' ? 'spinKick' : 'jabR';
    if (this.t < 0.14) move.copy(to).multiplyScalar(this.type === 'dasher' ? 15 : 7);
    if (!this.hitDone && this.t > 0.12) { this.hitDone = true; if (d < this.def.range + 0.35 && Math.abs(dy) < 2.1) this.w.combat.hurtHero(this.def.dmg, this, false); }
    if (this.t > 0.42) this.set('recover');
  }

  private integrate(dt: number, snap: boolean) {
    this.vel.y = this.grounded && this.vel.y <= 0 ? -2 : this.vel.y - 22 * dt;
    const r = this.w.physics.move(this.body, this.vel.clone().multiplyScalar(dt), snap && this.grounded);
    const p = this.body.translation(); this.pos.set(p.x, p.y, p.z);
    this.grounded = r.grounded && this.vel.y <= 0.5;
    if (this.pos.y < -6) { this.hp = 0; if (this.alive) this.die(V(0, 0, 1), { dmg: 0, from: this.pos, knock: 0, launch: 0, stun: 0, kind: 'prop' }); this.vel.set(0, 0, 0); }
  }
  dispose() { this.w.physics.removeActor(this.body); }
}
