import { Vector3 } from 'three';
import type { World } from '../engine/World';
import type { InputState } from '../input/InputState';
import type { Enemy } from '../enemies/Enemy';
import { COMBOS, type AttackDef } from './data';
import { V, clamp, distXZ } from '../core/math';

export interface Projectile { pos: Vector3; vel: Vector3; dmg: number; life: number; foe: boolean; owner?: Enemy; bind?: number; kind?: 'net' | 'lift' | 'decoy' }
export type GadgetId = 'net' | 'lift' | 'pulse';
export const GADGETS: Record<GadgetId, { name: string; desc: string; max: number; recharge: number }> = {
  net: { name: '매듭탄', desc: '반경 5m의 적을 단번에 묶는다', max: 3, recharge: 9 },
  lift: { name: '부양 지뢰', desc: '적을 공중에 띄워 둔다', max: 2, recharge: 13 },
  pulse: { name: '반발 비콘', desc: '주변 적을 밀쳐 기절시킨다', max: 2, recharge: 13 },
};

/** 공격 판정, 회피·패링, 테더 전투, 투사체, 집중 게이지를 관리한다. */
export class CombatSystem {
  projectiles: Projectile[] = [];
  waves: { at: Vector3; r: number; max: number; dmg: number; owner: Enemy; hit: boolean }[] = [];
  combo = 0; comboTimer = 0; hitCount = 0; attack: AttackDef | null = null; attackSerial = 0; animOverride = '';
  parryT = 0; iframe = 0; cloak = 0; surge = 0; slowmo = 0; hurtT = 0; lastHit = 99;
  gadget: GadgetId = 'net'; gadgets: Record<GadgetId, number> = { net: 3, lift: 2, pulse: 2 }; private gadgetT = { net: 0, lift: 0, pulse: 0 };
  target: Enemy | null = null;
  private buffer: 'attack' | 'heavy' | null = null; private bufferT = 0; private fired = 0; private attackT = 0; private tetherCd = 0; private slamming = false;
  private timers: { t: number; f: () => void }[] = [];
  constructor(private w: World) {}

  reset() { this.projectiles.length = 0; this.waves.length = 0; this.timers.length = 0; this.attack = null; this.cloak = this.surge = this.iframe = this.slowmo = 0; this.combo = this.hitCount = 0; this.slamming = false; }
  after(t: number, f: () => void) { this.timers.push({ t, f }); }
  requestToken(e: Enemy): boolean {
    const ranged = e.type === 'gunner' || e.type === 'mender';
    const n = this.w.enemies.filter((o) => o.token && o.alive && (o.type === 'gunner' || o.type === 'mender') === ranged).length;
    return n < (ranged ? Math.max(1, this.w.diff.attackers - 1) : this.w.diff.attackers);
  }
  get inCombat() { return this.w.enemies.some((e) => e.alive && e.state !== 'patrol' && e.pos.distanceTo(this.w.hero.pos) < 45); }
  nearest(max: number, dir?: Vector3, filter?: (e: Enemy) => boolean): Enemy | null {
    let best: Enemy | null = null, score = Infinity;
    for (const e of this.w.enemies) {
      if (!e.alive || (filter && !filter(e))) continue;
      const to = e.pos.clone().sub(this.w.hero.pos), d = to.length();
      if (d > max) continue;
      const s = d - (dir ? to.normalize().dot(dir) * 5 : 0) + (e.state === 'bound' ? 2 : 0);
      if (s < score) { score = s; best = e; }
    }
    return best;
  }

  input(input: InputState, aimDir: Vector3) {
    const w = this.w, h = w.hero;
    if (h.fsm.is('down')) return;
    const dir = h.wish.lengthSq() > 0.1 ? h.wish : aimDir;
    this.target = this.nearest(16, dir);
    if (input.pressed.dodge) this.dodge();
    if (input.pressed.parry && !w.missions.wantsInteract) { this.parryT = w.diff.parry; this.animOverride = 'parry'; this.after(0.3, () => { if (this.animOverride === 'parry') this.animOverride = ''; }); this.checkThreatParry(); }
    if (input.pressed.attack) { this.buffer = 'attack'; this.bufferT = 0.3; }
    if (input.pressed.heavy) {
      if (!h.grounded && h.fsm.is('air') && !this.nearest(9)) h.startTrick(Math.floor(Math.random() * 3));
      else { this.buffer = 'heavy'; this.bufferT = 0.3; }
    }
    if (input.pressed.finisher) this.finisher();
    if (input.pressed.heal) this.heal();
    if (input.pressed.tether) this.tetherShot(aimDir);
    if (input.pressed.pull) this.pull(dir);
    if (input.pressed.gadget) this.useGadget(aimDir);
    if (input.pressed.gadgetNext) { const k = Object.keys(GADGETS) as GadgetId[]; this.gadget = k[(k.indexOf(this.gadget) + 1) % k.length]; }
  }

  step(dt: number) {
    const w = this.w, h = w.hero;
    for (const k of ['parryT', 'iframe', 'cloak', 'surge', 'bufferT', 'tetherCd', 'hurtT', 'comboTimer'] as const) this[k] = Math.max(0, this[k] - dt);
    this.lastHit += dt;
    if (this.comboTimer <= 0) { this.combo = 0; if (this.lastHit > 4) this.hitCount = 0; }
    for (const g of Object.keys(GADGETS) as GadgetId[]) {
      const max = GADGETS[g].max + w.mods.gadgets;
      if (this.gadgets[g] < max) { this.gadgetT[g] += dt; if (this.gadgetT[g] > GADGETS[g].recharge) { this.gadgetT[g] = 0; this.gadgets[g]++; } }
    }
    const due = this.timers.filter((t) => (t.t -= dt) <= 0); this.timers = this.timers.filter((t) => t.t > 0); due.forEach((t) => t.f());

    if (this.attack) {
      this.attackT += dt;
      const a = this.attack;
      if (this.slamming) { if (h.grounded || this.attackT > 2.2) { this.slamming = false; this.slamHit(a); this.fired = 99; this.attackT = Math.max(this.attackT, a.dur - 0.25); if (h.action) h.action.t = h.action.dur - 0.25; } }
      else if (!a.slam) while (this.fired < a.hits.length && this.attackT >= a.hits[this.fired]) { this.fired++; this.strike(a); }
      if (!h.fsm.is('action')) this.attack = null;
      else if (!this.slamming && this.attackT >= a.next && this.buffer && this.bufferT > 0) this.begin();
    } else if (this.buffer && this.bufferT > 0) this.begin();
    this.stepProjectiles(dt);
    for (const s of this.waves) {
      s.r += 15 * dt;
      const d = distXZ(s.at, h.pos);
      if (!s.hit && Math.abs(d - s.r) < 0.9 && h.feet().y - s.at.y < 0.9) { s.hit = true; this.hurtHero(s.dmg, s.owner, true); }
    }
    this.waves = this.waves.filter((s) => s.r < s.max);
    this.stepProps();
  }

  // ───────── 근접 공격 ─────────
  private begin() {
    const h = this.w.hero, set = COMBOS[this.w.profile.hero];
    const air = !h.grounded && !h.fsm.is('perch');
    const kind = this.buffer; this.buffer = null; this.bufferT = 0;
    let a: AttackDef;
    if (kind === 'heavy') { a = air ? set.airHeavy : set.heavy; this.combo = 0; }
    else {
      const list = air ? set.air : set.ground;
      a = list[this.combo % list.length]; this.combo = (this.combo + 1) % list.length;
    }
    this.perform(a, kind === 'heavy' ? 7 : 9);
  }
  perform(a: AttackDef, seek: number): boolean {
    const h = this.w.hero, t = this.nearest(seek, h.wish.lengthSq() > 0.1 ? h.wish : h.heading);
    const dir = h.heading.clone(); let speed = a.lunge, up = a.up ?? 0;
    if (t) {
      const to = t.pos.clone().sub(h.pos), d = Math.hypot(to.x, to.z);
      dir.set(to.x / Math.max(d, 0.01), 0, to.z / Math.max(d, 0.01));
      speed = clamp((d - 1.3 * t.def.scale) / (a.hits[0] * 0.85), 0, 34);
      if (!h.grounded && Math.abs(to.y) > 0.4) up = clamp(to.y / a.hits[0] * 0.7, -22, 12);
    }
    const g = h.grounded;
    if (!h.startAction({ name: a.anim, dur: a.slam ? 2.4 : a.dur, vel: a.slam ? V(dir.x * 6, -34, dir.z * 6) : dir.clone().multiplyScalar(speed).setY(g ? 0 : up), gravity: g ? 1 : 0.25, cancelAt: a.next })) return false;
    h.yaw = Math.atan2(dir.x, dir.z);
    this.attack = a; this.attackT = 0; this.fired = 0; this.attackSerial++; this.comboTimer = a.dur + 0.55; this.slamming = !!a.slam;
    if (this.cloak > 0 && a !== COMBOS[this.w.profile.hero].finisher) this.cloak = Math.min(this.cloak, 0.3);
    this.w.bus.emit('sound', { id: 'whoosh', gain: 0.5 });
    return true;
  }
  private strike(a: AttackDef) {
    const h = this.w.hero, m = this.w.mods, c = h.pos.clone(); let n = 0;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const airborne = !h.grounded;
    for (const e of this.w.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz) - e.radius;
      if (d > (a.aoe ?? a.range) || Math.abs(e.pos.y - c.y) > 2.3) continue;
      if (!a.aoe && d > 0.6 && (dx * fx + dz * fz) / (d + e.radius) < Math.cos(Math.min(a.arc, 3.14))) continue;
      const surge = this.surge > 0 ? 1.7 : 1, sneak = e.state === 'patrol' ? 3 : 1;
      const dealt = e.takeHit({ dmg: a.dmg * m.dmg * (airborne ? m.airDmg : 1) * surge * sneak, from: c, knock: a.knock * (this.surge > 0 ? 1.5 : 1), launch: a.launch, stun: a.stun, kind: a.focus === 0 ? 'finisher' : 'melee', crit: sneak > 1 });
      if (dealt > 0) {
        n++; this.registerHit(a.focus);
        if (this.surge > 0 && m.lifesteal) this.w.healHero(dealt * m.lifesteal);
        this.w.bus.emit('fx', { kind: a.dmg > 17 ? 'heavy' : 'hit', at: e.pos.clone().add(V(-dx * 0.25, 0.35, -dz * 0.25)), color: this.w.heroColor });
      }
    }
    if (n) { this.w.bus.emit('hitstop', { time: a.dmg > 17 ? 0.08 : 0.04 }); this.w.bus.emit('shake', { amount: a.dmg > 17 ? 0.3 : 0.1 }); this.w.bus.emit('sound', { id: a.dmg > 17 ? 'heavyHit' : 'hit' }); }
  }
  private slamHit(a: AttackDef) {
    this.w.bus.emit('fx', { kind: 'land', at: this.w.hero.feet(), scale: 1.6 }); this.w.bus.emit('sound', { id: 'slam' }); this.w.bus.emit('shake', { amount: 0.5 });
    this.blast(this.w.hero.pos, a.aoe! * this.w.mods.radius, { dmg: a.dmg, knock: a.knock, launch: a.launch, stun: a.stun });
  }
  /** 구형 범위 공격 공용 함수 */
  blast(at: Vector3, r: number, o: { dmg: number; knock: number; launch: number; stun: number; pull?: boolean }): number {
    let n = 0;
    for (const e of this.w.enemies) {
      if (!e.alive || e.pos.distanceTo(at) > r + e.radius) continue;
      const from = o.pull ? e.pos.clone().multiplyScalar(2).sub(at) : at;
      const dealt = e.takeHit({ dmg: o.dmg * (this.surge > 0 ? 1.4 : 1), from, knock: o.knock, launch: o.launch, stun: o.stun, kind: 'ability' });
      if (dealt) { n++; this.registerHit(2); }
    }
    return n;
  }
  registerHit(focus: number) { this.hitCount++; this.lastHit = 0; this.w.addFocus(focus * this.w.mods.focusGain * (this.hitCount > 15 ? 1.4 : 1)); }

  private finisher() {
    const p = this.w.profile;
    if (p.focus < 50) { this.w.bus.emit('toast', { text: '집중이 부족하다 (50 필요)', tone: 'bad' }); return; }
    const t = this.nearest(12, this.w.hero.heading); if (!t) return;
    if (this.perform(COMBOS[p.hero].finisher, 12)) { p.focus -= 50; this.iframe = 1.3; this.slowmo = 0.35; this.w.bus.emit('sound', { id: 'finisher' }); }
  }
  heal() {
    const p = this.w.profile, max = this.w.maxHp;
    if (p.hp[p.hero] >= max) return;
    if (p.focus < 25) { this.w.bus.emit('toast', { text: '집중이 부족하다 (25 필요)', tone: 'bad' }); return; }
    p.focus -= 25; this.w.healHero(this.w.mods.heal);
    this.w.bus.emit('fx', { kind: 'heal', at: this.w.hero.pos.clone() }); this.w.bus.emit('sound', { id: 'heal' });
  }

  // ───────── 방어 ─────────
  private soonest(): number {
    let t = Infinity; const h = this.w.hero.pos;
    for (const e of this.w.enemies) if (e.alive && e.pos.distanceTo(h) < (e.isBoss ? 12 : 7)) t = Math.min(t, e.threat);
    for (const p of this.projectiles) if (p.foe) { const d = p.pos.distanceTo(h); if (d < 14) t = Math.min(t, d / 30); }
    return t;
  }
  get danger() { return this.soonest(); }
  private dodge() {
    const h = this.w.hero;
    const dir = h.wish.lengthSq() > 0.05 ? h.wish.clone().normalize() : h.heading.clone().negate();
    const threat = this.soonest();
    this.attack = null; this.slamming = false;
    if (!h.startDodge(dir)) return;
    this.iframe = Math.max(this.iframe, 0.38);
    if (threat < this.w.mods.dodgeWindow + 0.1) {
      this.iframe = 0.7; this.slowmo = 0.7; this.w.addFocus(14);
      this.w.bus.emit('fx', { kind: 'perfect', at: h.pos.clone() }); this.w.bus.emit('sound', { id: 'perfect' }); this.w.bus.emit('toast', { text: '완벽 회피!', tone: 'good' });
    }
  }
  private checkThreatParry() { /* 판정은 피격 순간 hurtHero 에서 parryT 로 처리한다 */ }
  shockwave(at: Vector3, max: number, dmg: number, owner: Enemy) { this.waves.push({ at: at.clone(), r: 1, max, dmg, owner, hit: false }); this.w.bus.emit('fx', { kind: 'land', at: at.clone(), scale: 2 }); }

  /** 적 → 플레이어 피해의 유일한 입구 */
  hurtHero(dmg: number, from: Enemy | null, heavy: boolean): 'hit' | 'parry' | 'dodge' {
    const w = this.w, h = w.hero;
    if (h.fsm.is('down') || w.invulnerable) return 'dodge';
    if (this.iframe > 0) return 'dodge';
    if (this.parryT > 0) {
      this.parryT = 0; this.iframe = 0.35; this.slowmo = Math.max(this.slowmo, 0.3); w.addFocus(18);
      if (from?.alive) from.stunFor(from.isBoss ? 2.6 : 1.9);
      w.bus.emit('fx', { kind: 'parry', at: h.pos.clone().add(V(0, 0.4, 0)) }); w.bus.emit('sound', { id: 'parry' }); w.bus.emit('shake', { amount: 0.25 });
      return 'parry';
    }
    const amt = dmg * w.diff.dmg * (this.surge > 0 ? 0.6 : 1);
    w.profile.hp[w.profile.hero] -= amt; this.hurtT = 0.4; this.iframe = heavy ? 0.6 : 0.25; this.combo = 0; this.hitCount = 0;
    if (from) { const k = h.pos.clone().sub(from.pos).setY(0).normalize(); h.vel.x = k.x * (heavy ? 15 : 5); h.vel.z = k.z * (heavy ? 15 : 5); if (heavy) { h.vel.y = 6; if (h.fsm.is('ground', 'action')) { h.endAction(); h.grounded = false; h.fsm.set('air'); } } }
    this.attack = null; this.slamming = false; if (h.fsm.is('action')) h.endAction();
    this.animOverride = 'hit'; this.after(0.28, () => { if (this.animOverride === 'hit') this.animOverride = ''; });
    w.bus.emit('heroHit', { amount: amt }); w.bus.emit('sound', { id: 'hurt' }); w.bus.emit('shake', { amount: heavy ? 0.6 : 0.25 });
    if (w.profile.hp[w.profile.hero] <= 0) w.heroDown();
    return 'hit';
  }

  // ───────── 테더 전투·도구·환경 ─────────
  private hand() { const h = this.w.hero; return h.pos.clone().add(V(Math.sin(h.yaw) * 0.4, 0.45, Math.cos(h.yaw) * 0.4)); }
  private tetherShot(aim: Vector3) {
    if (this.tetherCd > 0) return;
    this.tetherCd = 0.16;
    const from = this.hand(), t = this.nearest(32, aim);
    const dir = t ? t.pos.clone().add(V(0, 0.2, 0)).sub(from).normalize() : aim.clone();
    this.projectiles.push({ pos: from, vel: dir.multiplyScalar(62), dmg: 3, life: 0.8, foe: false, bind: 1 });
    this.animOverride = 'shootTether'; this.after(0.2, () => { if (this.animOverride === 'shootTether') this.animOverride = ''; });
    if (t && this.w.hero.fsm.is('ground')) this.w.hero.yaw = Math.atan2(dir.x, dir.z);
    this.w.bus.emit('sound', { id: 'shootTether', gain: 0.7 });
  }
  private pull(dir: Vector3) {
    const h = this.w.hero, from = this.hand();
    // 근처 상자가 있으면 적에게 던진다
    const foe = this.nearest(26, dir);
    const prop = foe && this.w.physics.props.filter((p) => !p.dead && p.thrown <= 0).map((p) => ({ p, d: h.pos.distanceTo(p.body.translation() as Vector3) })).filter((o) => o.d < 14).sort((a, b) => a.d - b.d)[0]?.p;
    if (prop && foe) {
      const pt = prop.body.translation(), pp = V(pt.x, pt.y, pt.z), to = foe.pos.clone().sub(pp), time = Math.max(0.35, to.length() / 26);
      prop.body.setLinvel({ x: to.x / time, y: to.y / time + 11 * time, z: to.z / time }, true); prop.body.setAngvel({ x: 6, y: 4, z: 3 }, true);
      prop.thrown = 2.5;
      this.w.bus.emit('beam', { from, to: pp, color: 0xffe2b0, life: 0.25 }); this.w.bus.emit('sound', { id: 'line' });
      return;
    }
    const t = this.nearest(24, dir); if (!t) return;
    this.w.bus.emit('beam', { from, to: t.pos.clone(), color: 0xffe2b0, life: 0.25 }); this.w.bus.emit('sound', { id: 'line' });
    const to = h.pos.clone().sub(t.pos), d = Math.max(1, to.length()); to.divideScalar(d);
    if (t.isBoss || t.type === 'bulwark') { // 무거운 적에게는 내가 날아간다
      h.startAction({ name: 'airKick', dur: 0.35, vel: to.clone().negate().multiplyScalar(Math.min(38, d / 0.25)), gravity: 0.2, cancelAt: 0.2 });
      this.after(0.24, () => { if (t.alive && t.pos.distanceTo(h.pos) < 5) { t.takeHit({ dmg: 14, from: h.pos, knock: 3, launch: 0, stun: 0.6, kind: 'tether' }); this.registerHit(5); this.w.bus.emit('fx', { kind: 'heavy', at: t.pos.clone() }); } });
    } else {
      t.takeHit({ dmg: 4, from: h.pos.clone().multiplyScalar(-1).addScaledVector(t.pos, 2), knock: d * 1.9, launch: 5 + Math.max(0, to.y * d * 1.3), stun: 1, kind: 'tether' });
      this.registerHit(3);
    }
  }
  private useGadget(aim: Vector3) {
    const g = this.gadget;
    if (this.w.profile.hero !== 'doha') { this.w.bus.emit('toast', { text: '도구는 도하 전용이다. 라온은 능력을 사용하자.', tone: 'info' }); return; }
    if (this.gadgets[g] <= 0) { this.w.bus.emit('toast', { text: `${GADGETS[g].name} 재충전 중`, tone: 'bad' }); return; }
    this.gadgets[g]--; this.gadgetT[g] = 0;
    const t = this.nearest(20, aim), at = t ? t.pos.clone() : this.w.hero.pos.clone().addScaledVector(aim, 8), R = 5.2 * this.w.mods.radius;
    this.w.bus.emit('beam', { from: this.hand(), to: at.clone(), color: 0xf0a45a, life: 0.2 });
    this.after(0.22, () => {
      const list = this.w.enemies.filter((e) => e.alive && e.pos.distanceTo(at) < R);
      if (g === 'net') { list.forEach((e) => e.applyBind(3.2)); this.w.bus.emit('fx', { kind: 'bind', at, scale: 2 }); }
      if (g === 'lift') { list.forEach((e) => { if (!e.isBoss) { e.home.copy(e.pos); e.set('air'); e.levitate = 4.5; } else e.stunFor(1.2); }); this.w.bus.emit('fx', { kind: 'gravity', at, scale: 1.4 }); }
      if (g === 'pulse') { this.blast(at, R, { dmg: 14, knock: 14, launch: 4, stun: 2 }); this.w.bus.emit('fx', { kind: 'ring', at, scale: 2 }); }
      this.w.bus.emit('sound', { id: g === 'net' ? 'bind' : 'gravity', at });
    });
  }

  private stepProjectiles(dt: number) {
    const h = this.w.hero;
    for (const p of this.projectiles) {
      p.life -= dt;
      const len = p.vel.length() * dt, wall = this.w.physics.raycast(p.pos, p.vel.clone().normalize(), len);
      if (wall) { p.life = 0; this.w.bus.emit('fx', { kind: 'spark', at: wall.point, scale: 0.5 }); continue; }
      p.pos.addScaledVector(p.vel, dt);
      if (p.foe) {
        if (p.pos.distanceTo(h.pos) < 0.95) {
          const r = this.hurtHero(p.dmg, null, false);
          if (r === 'parry') { p.foe = false; p.dmg = 26; p.life = 2; const o = p.owner; p.vel.copy(o?.alive ? o.pos.clone().sub(p.pos).normalize() : p.vel.clone().normalize().negate()).multiplyScalar(48); }
          else if (r === 'hit') p.life = 0;
        }
      } else for (const e of this.w.enemies) if (e.alive && e.pos.distanceTo(p.pos) < 0.9 * e.def.scale + 0.25) {
        p.life = 0;
        if (p.dmg) e.takeHit({ dmg: p.dmg, from: h.pos, knock: 1, launch: 0, stun: 0.3, kind: 'tether' });
        if (p.bind) { e.applyBind(p.bind); this.w.bus.emit('fx', { kind: 'bind', at: p.pos.clone(), scale: 0.5 }); }
        break;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }
  private stepProps() {
    for (const p of this.w.physics.props) {
      if (p.thrown <= 0 || p.dead) continue;
      p.thrown -= 1 / 60;
      const t = p.body.translation(), at = V(t.x, t.y, t.z);
      const e = this.w.enemies.find((o) => o.alive && o.pos.distanceTo(at) < 1.6 * o.def.scale);
      if (e) {
        p.dead = true; p.body.setTranslation({ x: 0, y: -500, z: 0 }, false); p.body.setEnabled(false);
        this.blast(at, 3.6, { dmg: 34, knock: 9, launch: 5, stun: 1.2 });
        this.w.bus.emit('fx', { kind: 'explode', at, scale: 0.8 }); this.w.bus.emit('sound', { id: 'crash', at });
      }
    }
  }
}
