import { Vector3 } from 'three';
import { EventBus } from '../core/EventBus';
import { V, clamp } from '../core/math';
import { settingsStore, xpForLevel, type Profile } from '../core/profile';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { ProceduralCityGenerator } from '../city/ProceduralCityGenerator';
import type { CityData } from '../city/types';
import { HeroController, type AimInfo } from '../characters/HeroController';
import { HEROES, otherHero, type HeroId } from '../characters/heroes';
import { DIFFICULTY, type EnemyType } from '../combat/data';
import { computeMods, type Mods } from '../combat/skills';
import { CombatSystem } from '../combat/CombatSystem';
import { AbilitySystem } from '../abilities/AbilitySystem';
import { Enemy } from '../enemies/Enemy';
import { MissionSystem } from '../missions/MissionSystem';
import type { InputState } from '../input/InputState';

/** 렌더러 없이도 완전히 돌아가는 게임 시뮬레이션. 테스트는 이 클래스를 Node 에서 직접 구동한다. */
export class World {
  readonly bus = new EventBus();
  readonly hero: HeroController;
  readonly combat: CombatSystem;
  readonly abilities: AbilitySystem;
  readonly missions: MissionSystem;
  enemies: Enemy[] = [];
  mods: Mods; invulnerable = false; switchCd = 0; downT = 0; time = 0; private autosaveT = 60;

  private constructor(readonly physics: PhysicsWorld, readonly city: CityData, public profile: Profile) {
    for (const s of city.solids) physics.addSolid(s);
    physics.step(1 / 60);
    this.mods = computeMods(profile.skills, profile.hero);
    this.hero = new HeroController(physics, this.bus, V(...profile.pos));
    this.hero.yaw = profile.yaw; this.hero.winds = city.winds;
    this.combat = new CombatSystem(this); this.abilities = new AbilitySystem(this); this.missions = new MissionSystem(this);
    this.refreshMods();
  }
  static async create(profile: Profile, seed = 7319) { return new World(await PhysicsWorld.create(), new ProceduralCityGenerator(seed).generate(), profile); }

  /** 새 게임/불러오기: 도시와 물리는 재사용하고 상태만 교체한다. */
  load(profile: Profile) {
    this.missions.active = null; this.missions.crimes = []; this.missions.crimeTimer = 25; this.clearEnemies(); this.physics.clearProps(); this.combat.reset();
    this.abilities.cd = {}; this.abilities.cloakCd = 0; this.downT = 0; this.profile = profile;
    this.hero.teleport(V(...profile.pos), profile.yaw); this.refreshMods();
    const c = profile.checkpoint, def = c && this.missions.byId(c.id);
    if (c && def && c.step < def.steps.length) this.missions.start(def, c.step);
  }
  get diff() { return DIFFICULTY[settingsStore.getState().difficulty]; }
  get maxHp() { return HEROES[this.profile.hero].hp + this.mods.maxHp + (this.profile.level - 1) * 4; }
  get heroColor() { return HEROES[this.profile.hero].suits[this.profile.suit[this.profile.hero]].colors[6]; }

  refreshMods() {
    this.mods = computeMods(this.profile.skills, this.profile.hero);
    const m = this.hero.mods; m.speed = this.mods.moveSpeed * (this.profile.hero === 'raon' ? 1.08 : 1); m.swing = this.mods.swing * (this.profile.hero === 'raon' ? 1.1 : 1); m.dashCharges = this.mods.dashes;
    this.profile.hp[this.profile.hero] = clamp(this.profile.hp[this.profile.hero], 1, this.maxHp);
  }
  addFocus(n: number) { this.profile.focus = clamp(this.profile.focus + n, 0, 100); }
  healHero(n: number) { const p = this.profile; p.hp[p.hero] = clamp(p.hp[p.hero] + n, 0, this.maxHp); }
  addXp(n: number) {
    const p = this.profile; p.xp += n;
    while (p.xp >= xpForLevel(p.level)) { p.xp -= xpForLevel(p.level); p.level++; p.points += 2; this.refreshMods(); this.healHero(999); this.bus.emit('levelUp', { level: p.level }); this.bus.emit('sound', { id: 'level' }); }
  }

  switchHero(): boolean {
    if (this.switchCd > 0 || this.hero.fsm.is('down') || this.missions.cine) return false;
    this.forceHero(otherHero(this.profile.hero)); this.switchCd = 1.2;
    this.combat.iframe = Math.max(this.combat.iframe, 0.6);
    return true;
  }
  forceHero(id: HeroId) {
    if (this.profile.hero === id) return;
    this.profile.hero = id; this.combat.cloak = this.combat.surge = 0; this.combat.attack = null; if (this.hero.fsm.is('action')) this.hero.endAction();
    if (this.profile.hp[id] <= 0) this.profile.hp[id] = 1;
    this.refreshMods(); this.bus.emit('heroSwitch', { to: id }); this.bus.emit('sound', { id: 'switch' }); this.bus.emit('fx', { kind: 'ring', at: this.hero.pos.clone(), scale: 1.2 });
  }

  spawnEnemy(type: EnemyType, at: Vector3, alerted = false) { const e = new Enemy(type, this, at, alerted); this.enemies.push(e); return e; }
  clearEnemies() { for (const e of this.enemies) e.dispose(); this.enemies = []; }
  alertNear(p: Vector3, r: number) { for (const e of this.enemies) if (e.state === 'patrol' && e.pos.distanceTo(p) < r) { e.aware = 1; e.set('alert'); } }
  onEnemyDown(e: Enemy) {
    this.profile.stats.enemies++; this.addFocus(8); this.addXp(e.def.xp);
    this.bus.emit('enemyDown', { type: e.type, at: e.pos.clone() }); this.bus.emit('sound', { id: 'down', at: e.pos });
    if (e.isBoss) { this.combat.slowmo = 1.2; this.bus.emit('shake', { amount: 1 }); for (const o of this.enemies) if (o !== e && o.alive) o.takeHit({ dmg: 999, from: e.pos, knock: 6, launch: 4, stun: 1, kind: 'prop' }); }
  }
  onBossPhase(e: Enemy) {
    this.bus.emit('toast', { text: e.phase === 2 ? '갠트리: 지면이 울린다. 충격파는 뛰어넘어라!' : '갠트리: 마지막 출력까지 끌어올린다!', tone: 'bad' }); this.bus.emit('sound', { id: 'alarm' });
    const kinds: EnemyType[] = e.phase === 2 ? ['brawler', 'gunner'] : ['dasher', 'brawler', 'mender'];
    kinds.forEach((k, i) => this.spawnEnemy(k, this.clearSpot(V(e.home.x + Math.cos(i * 2.1) * 13, 0.3, e.home.z + Math.sin(i * 2.1) * 13), 0, 0.3), true));
  }
  heroDown() {
    if (this.hero.fsm.is('down')) return;
    this.hero.swing.active = false; this.hero.action = null; this.hero.fsm.state = 'down'; this.hero.fsm.time = 0; this.downT = 2.6; this.combat.reset(); this.combat.slowmo = 0.8;
    this.bus.emit('heroDown', {});
  }

  /** 건물에 겹치지 않는 지면 위치를 찾아 준다. */
  clearSpot(p: Vector3, offset = 0, y?: number): Vector3 {
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4, r = offset + (i ? 1 + i * 0.8 : 0), q = V(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
      const base = (y ?? p.y), hit = this.physics.raycast(V(q.x, base + 6, q.z), V(0, -1, 0), 40);
      if (hit && Math.abs(hit.point.y - base) < 1.5 && hit.normal.y > 0.7) {
        const free = [0, 1.57, 3.14, 4.71].every((t) => { const h = this.physics.raycast(V(q.x, hit.point.y + 1, q.z), V(Math.cos(t), 0, Math.sin(t)), 0.9); return !h; });
        if (free) return V(q.x, hit.point.y + (offset ? 1.2 : 0), q.z);
      }
    }
    return V(p.x, (y ?? p.y) + 1.2, p.z);
  }

  step(dt: number, input: InputState, aim: AimInfo) {
    this.time += dt; this.switchCd = Math.max(0, this.switchCd - dt); this.profile.playtime += dt;
    const locked = !!this.missions.cine || this.hero.fsm.is('down');
    if (locked) { if (input.pressed.jump || input.pressed.attack || input.pressed.parry) this.missions.skipLine(); }
    this.missions.update(dt, input.held.parry && !locked, input.pressed.parry && !locked);
    if (!locked) {
      if (input.pressed.switchHero) this.switchHero();
      this.abilities.input(input); this.combat.input(input, aim.dir);
    }
    const swings = this.hero.chainCount;
    this.hero.autoChain = settingsStore.getState().autoChain;
    this.hero.step(dt, input, aim, locked);
    if (this.hero.chainCount > swings) this.profile.stats.swings++;
    this.combat.step(dt); this.abilities.step(dt);
    if (!this.missions.cine) for (const e of this.enemies) e.step(dt);
    if (this.enemies.some((e) => !e.alive && e.removeT <= 0)) { this.enemies.filter((e) => !e.alive && e.removeT <= 0).forEach((e) => e.dispose()); this.enemies = this.enemies.filter((e) => e.alive || e.removeT > 0); }
    if (this.physics.props.length) this.physics.step(dt);
    if (this.downT > 0) { this.downT -= dt; if (this.downT <= 0) this.revive(); }
    if (!this.combat.inCombat && this.combat.lastHit > 6 && !this.hero.fsm.is('down')) this.healHero(4 * dt);
    const p = this.profile; p.pos = [this.hero.pos.x, this.hero.pos.y, this.hero.pos.z]; p.yaw = this.hero.yaw; p.stats.distance = p.stats.distance + this.hero.speed * dt;
    if (settingsStore.getState().timeFlow) p.time = (p.time + dt / 75) % 24;
    this.autosaveT -= dt; if (this.autosaveT <= 0 && !this.combat.inCombat) { this.autosaveT = 60; this.bus.emit('save', { reason: '자동 저장' }); }
  }
  private revive() {
    this.hero.fsm.state = 'air'; this.hero.fsm.time = 0; this.profile.hp[this.profile.hero] = this.maxHp; this.profile.focus = Math.max(this.profile.focus, 30);
    if (this.missions.active) this.missions.fail('쓰러졌다. 체크포인트에서 다시 시작한다');
    else { this.clearEnemies(); this.hero.teleport(this.clearSpot(V(this.hero.pos.x, 0, this.hero.pos.z), 6)); }
    this.combat.iframe = 2;
  }
}
