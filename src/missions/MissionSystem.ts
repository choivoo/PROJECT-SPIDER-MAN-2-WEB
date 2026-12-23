import { Vector3 } from 'three';
import type { World } from '../engine/World';
import { GRID, blockCoord, roadCoord } from '../city/types';
import { V, distXZ, makeRng } from '../core/math';
import { MISSIONS, makeCrime, type Line, type MissionDef, type Place, type Step } from './data';

export interface Marker { at: Vector3; kind: 'goal' | 'scan' | 'civilian' | 'drone' | 'main' | 'side' | 'crime'; radius: number; id?: string }
interface Point { at: Vector3; done: boolean; hold: number }

/** 데이터로 정의된 단계를 실행하는 미션 러너. 단계 시작점이 곧 체크포인트다. */
export class MissionSystem {
  active: MissionDef | null = null;
  step = 0; stepT = 0; limit = 0; points: Point[] = []; wave = 0;
  drone: { pos: Vector3; vel: Vector3; path: Vector3[]; seg: number; hold: number; speed: number } | null = null;
  crimes: { def: MissionDef; at: Vector3; ttl: number }[] = [];
  crimeTimer = 25; wantsInteract = false; prompt = ''; objective = ''; progress = 0;
  cine: { at: Vector3; dist: number; height: number; t: number } | null = null;
  private lines: Line[] = []; private lineT = 0; private lineBlocking = false; private spawned = false;
  private rng = makeRng(Date.now() & 0xffffff);
  constructor(private w: World) {}

  place(p: Place): Vector3 {
    if ('cross' in p) return V(roadCoord(p.cross[0]), 0, roadCoord(p.cross[1]));
    if ('block' in p) return V(blockCoord(p.block[0]), GRID.slabH, blockCoord(p.block[1]));
    const r = this.w.city.roofs.get(`${p.roof[0]},${p.roof[1]}`);
    return r ? V(r.x, r.y, r.z) : V(blockCoord(p.roof[0]), GRID.slabH, blockCoord(p.roof[1]));
  }
  available(): MissionDef[] { const d = this.w.profile.done; return MISSIONS.filter((m) => !d[m.id] && (!m.needs || d[m.needs])); }
  byId(id: string) { return MISSIONS.find((m) => m.id === id) ?? null; }
  get current(): Step | null { return this.active?.steps[this.step] ?? null; }
  get talking() { return this.lines.length > 0 && this.lineBlocking; }

  start(def: MissionDef, step = 0) {
    this.cleanup();
    this.active = def; this.step = step;
    this.w.bus.emit('missionStart', { id: def.id });
    // 체크포인트 재개 시 필요한 히어로를 복원
    for (let i = 0; i < step; i++) { const s = def.steps[i]; if (s.t === 'hero') this.w.forceHero(s.hero); }
    this.enter();
  }
  abandon() { const id = this.active?.id; this.cleanup(); this.active = null; this.w.profile.checkpoint = null; if (id) this.w.bus.emit('missionFail', { id, reason: '임무를 포기했다' }); }
  retry() { const d = this.active, s = this.step; if (d) { this.start(d, s); const st = d.steps[s];
    // 이동 단계는 목표가 아니라 직전 지점에서 다시 출발한다
    let a = st.t === 'goto' ? null : this.anchorOf(st);
    for (let i = s - 1; i >= 0 && !a; i--) a = this.anchorOf(d.steps[i]);
    a ??= this.place(d.at); this.w.hero.teleport(this.w.clearSpot(a, 14)); } }
  private anchorOf(s: Step): Vector3 | null { return 'at' in s ? this.place(s.at) : s.t === 'chase' ? V(roadCoord(s.path[0][0]), 0, roadCoord(s.path[0][1])) : null; }

  private cleanup() {
    this.points = []; this.drone = null; this.limit = 0; this.wave = 0; this.spawned = false; this.lines = []; this.cine = null; this.wantsInteract = false; this.prompt = ''; this.progress = 0;
    this.w.bus.emit('dialog', null); this.w.bus.emit('cinematic', { active: false });
    this.w.clearEnemies(); this.w.physics.clearProps(); this.w.combat.reset();
  }
  private say(lines: Line[] | undefined, blocking = false) { if (!lines?.length) return; this.lines = [...lines]; this.lineBlocking = blocking; this.lineT = 0; this.showLine(); }
  private showLine() { const l = this.lines[0]; this.lineT = l ? 1.6 + l.text.length * 0.075 : 0; this.w.bus.emit('dialog', l ? { ...l, time: this.lineT } : null); }
  /** 대사 넘기기 (컷신·대화) */
  skipLine() { if (this.lines.length) this.lineT = 0; }

  private enter() {
    const s = this.current; if (!s || !this.active) return;
    this.stepT = 0; this.points = []; this.drone = null; this.limit = 0; this.wave = 0; this.spawned = false; this.progress = 0; this.cine = null;
    if (this.active.kind !== 'crime') this.w.profile.checkpoint = { id: this.active.id, step: this.step };
    this.w.bus.emit('missionStep', { id: this.active.id, step: this.step });
    this.objective = 'text' in s ? s.text : '';
    switch (s.t) {
      case 'talk': this.say(s.lines); break;
      case 'cine': this.cine = { at: this.place(s.at), dist: s.dist ?? 20, height: s.height ?? 9, t: 0 }; this.w.bus.emit('cinematic', { active: true }); this.say(s.lines, true); break;
      case 'hero': this.w.forceHero(s.hero); break;
      case 'goto': this.limit = s.limit ?? 0; this.say(s.say); break;
      case 'scan': case 'rescue': {
        const c = this.place(s.at); this.limit = s.t === 'rescue' ? s.limit : 0; const roof = 'roof' in s.at;
        for (let i = 0; i < s.count; i++) { const a = i / s.count * 6.283 + 0.6, r = roof ? 2.5 : 10 + (i % 2) * 5; this.points.push({ at: this.w.clearSpot(V(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r), 0, c.y), done: false, hold: 0 }); }
        if (s.t === 'scan') this.say(s.say);
        break;
      }
      case 'fight': case 'boss': break;
      case 'chase': {
        const path = s.path.map(([i, j]) => V(roadCoord(i), 9, roadCoord(j)));
        this.drone = { pos: path[0].clone(), vel: V(), path, seg: 1, hold: 0, speed: s.speed }; break;
      }
    }
  }
  private next() {
    const def = this.active!; if (this.cine) { this.cine = null; this.w.bus.emit('cinematic', { active: false }); }
    this.step++;
    if (this.step < def.steps.length) { this.enter(); if (def.kind !== 'crime') this.w.bus.emit('save', { reason: '체크포인트' }); return; }
    const keep = this.lines; this.cleanup(); this.active = null; this.objective = '';
    if (keep.length) { this.lines = keep; this.lineBlocking = false; this.showLine(); }
    if (def.kind === 'crime') { this.w.profile.stats.crimes++; this.crimeTimer = 30; }
    else { this.w.profile.done[def.id] = (this.w.profile.done[def.id] ?? 0) + 1; this.w.profile.checkpoint = null; }
    const replay = def.kind !== 'crime' && this.w.profile.done[def.id] > 1, xp = replay ? Math.round(def.xp * 0.3) : def.xp;
    this.w.addXp(xp); this.w.bus.emit('missionDone', { id: def.name, xp }); this.w.bus.emit('save', { reason: '임무 완료' });
  }
  fail(reason: string) {
    if (!this.active) return;
    this.w.bus.emit('missionFail', { id: this.active.name, reason });
    if (this.active.kind === 'crime') { this.cleanup(); this.active = null; this.objective = ''; this.crimeTimer = 30; } else this.retry();
  }

  markers(): Marker[] {
    const out: Marker[] = [], s = this.current;
    if (!this.active) {
      for (const m of this.available()) out.push({ at: this.place(m.at), kind: m.kind === 'main' ? 'main' : 'side', radius: 5, id: m.id });
      for (const c of this.crimes) out.push({ at: c.at, kind: 'crime', radius: 18 });
      return out;
    }
    if (!s) return out;
    if (s.t === 'goto') out.push({ at: this.place(s.at), kind: 'goal', radius: s.radius ?? 12 });
    if (s.t === 'fight' || s.t === 'boss') { if (!this.spawned) out.push({ at: this.place(s.at), kind: 'goal', radius: 24 }); }
    for (const p of this.points) if (!p.done) out.push({ at: p.at, kind: s.t === 'rescue' ? 'civilian' : 'scan', radius: 2.4 });
    if (this.drone) out.push({ at: this.drone.pos, kind: 'drone', radius: 10 });
    return out;
  }
  /** 전투/임무 현장 주변은 차량·보행자가 피한다 */
  arena(): Vector3 | null { const s = this.current; return s && (s.t === 'fight' || s.t === 'boss' || s.t === 'rescue' || s.t === 'scan') ? this.place(s.at) : null; }

  update(dt: number, interactHeld: boolean, interactPressed: boolean) {
    const w = this.w, h = w.hero;
    this.wantsInteract = false; this.prompt = ''; this.stepT += dt;
    if (this.cine) this.cine.t += dt;
    if (this.lines.length) { this.lineT -= dt; if (this.lineT <= 0) { this.lines.shift(); this.showLine(); } }
    if (!this.active) return this.idle(dt, interactPressed);
    const s = this.current; if (!s) return;
    if (this.limit > 0) { this.limit -= dt; if (this.limit <= 0) return this.fail('시간 초과'); }
    switch (s.t) {
      case 'hero': return this.next();
      case 'talk': if (!this.lines.length || this.stepT > 1.2 && this.step === this.active.steps.length - 1) this.next(); return;
      case 'cine': if (!this.lines.length) this.next(); return;
      case 'goto': { const g = this.place(s.at); this.progress = 0; if (distXZ(g, h.pos) < (s.radius ?? 12) && Math.abs(g.y - h.pos.y) < 26) this.next(); return; }
      case 'scan': case 'rescue': return this.holdPoints(dt, interactHeld, s.t === 'rescue' ? '구조하기' : '조사하기');
      case 'fight': return this.fight(s.waves, s);
      case 'boss': return this.fight([['boss']], s);
      case 'chase': return this.chase(dt);
    }
  }
  private holdPoints(dt: number, held: boolean, label: string) {
    const h = this.w.hero;
    for (const p of this.points) {
      if (p.done || p.at.distanceTo(h.pos) > 3.4) { if (!p.done) p.hold = 0; continue; }
      this.wantsInteract = true; this.prompt = label;
      p.hold = held ? p.hold + dt : 0; this.progress = p.hold / 1;
      if (p.hold >= 1) { p.done = true; this.progress = 0; this.w.bus.emit('fx', { kind: 'heal', at: p.at.clone() }); this.w.bus.emit('sound', { id: 'perfect' }); }
    }
    const left = this.points.filter((p) => !p.done).length;
    this.objective = `${(this.current as { text: string }).text} (${this.points.length - left}/${this.points.length})`;
    if (!left) this.next();
  }
  private fight(waves: string[][], s: Extract<Step, { t: 'fight' | 'boss' }>) {
    const c = this.place(s.at);
    if (!this.spawned) {
      if (this.w.hero.pos.distanceTo(c) > 48) return;
      this.spawned = true; this.say(s.say); this.spawnWave(waves[0], c);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4, p = this.w.clearSpot(V(c.x + Math.cos(a) * 13, c.y, c.z + Math.sin(a) * 13), 0, c.y); this.w.physics.spawnProp(p.add(V(0, 0.3, 0))); }
      return;
    }
    const alive = this.w.enemies.filter((e) => e.alive).length;
    this.objective = s.t === 'boss' ? s.text : `${s.text} (${this.wave + 1}/${waves.length}차 · 남은 적 ${alive})`;
    if (alive === 0) { this.wave++; if (this.wave < waves.length) this.spawnWave(waves[this.wave], c); else this.next(); }
    else if (this.w.hero.pos.distanceTo(c) > 150) this.fail('현장을 벗어났다');
  }
  spawnWave(types: string[], c: Vector3) {
    types.forEach((t, i) => { const a = i / types.length * 6.283 + this.wave, r = t === 'boss' ? 8 : 9 + (i % 2) * 3; this.w.spawnEnemy(t as never, this.w.clearSpot(V(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r), 0, c.y), this.wave > 0 || t === 'boss'); });
  }
  private chase(dt: number) {
    const d = this.drone!, h = this.w.hero, dist = d.pos.distanceTo(h.pos);
    const goal = d.path[d.seg];
    // 너무 멀면 살짝 기다려 주고, 붙으면 달아난다
    const sp = d.speed * (dist > 70 ? 0.35 : dist > 35 ? 0.8 : 1.05) * (d.hold > 0 ? 0.75 : 1);
    const to = goal.clone().sub(d.pos), L = to.length();
    d.vel.lerp(to.multiplyScalar(sp / Math.max(L, 0.01)), 1 - Math.exp(-4 * dt)); d.pos.addScaledVector(d.vel, dt);
    d.pos.y = 9 + Math.sin(this.stepT * 2) * 1.2;
    if (L < 4) { if (++d.seg >= d.path.length) return this.fail('드론이 달아났다'); }
    if (dist > 190) return this.fail('드론을 놓쳤다');
    if (dist < 13) { d.hold += dt; if (Math.floor(d.hold * 8) !== Math.floor((d.hold - dt) * 8)) this.w.bus.emit('beam', { from: h.pos.clone(), to: d.pos.clone(), color: 0xffe2b0, life: 0.18 }); }
    else d.hold = Math.max(0, d.hold - dt * 0.35);
    this.progress = d.hold / 2.2;
    if (d.hold > 2.2) { this.w.bus.emit('fx', { kind: 'explode', at: d.pos.clone(), scale: 0.8 }); this.w.bus.emit('sound', { id: 'crash' }); this.next(); }
  }
  private idle(dt: number, pressed: boolean) {
    const h = this.w.hero.pos; this.objective = '';
    for (const m of this.available()) if (distXZ(this.place(m.at), h) < 6 && h.y < 8) {
      this.wantsInteract = true; this.prompt = `${m.kind === 'main' ? '메인' : '사이드'} 임무 시작: ${m.name}`; if (pressed) this.start(m); return;
    }
    this.crimeTimer -= dt;
    if (this.crimeTimer <= 0 && this.crimes.length < 2) {
      this.crimeTimer = 35 + this.rng() * 30;
      const ci = Math.round((h.x + 800) / 100), cj = Math.round((h.z + 800) / 100);
      const i = Math.min(15, Math.max(1, ci + Math.round((this.rng() - 0.5) * 5))), j = Math.min(14, Math.max(1, cj + Math.round((this.rng() - 0.5) * 5)));
      const at = V(roadCoord(i), 0, roadCoord(j)), d = distXZ(at, h);
      if (j !== 5 && j !== 6 && d > 90 && d < 320) { this.crimes.push({ def: makeCrime(i, j, this.rng, this.w.profile.level), at, ttl: 150 }); this.w.bus.emit('toast', { text: `범죄 발생: ${this.crimes.at(-1)!.def.name} (${Math.round(d)}m)`, tone: 'info' }); this.w.bus.emit('sound', { id: 'alarm', gain: 0.6 }); }
      else this.crimeTimer = 2;
    }
    for (const c of this.crimes) c.ttl -= dt;
    const near = this.crimes.find((c) => distXZ(c.at, h) < 42);
    this.crimes = this.crimes.filter((c) => c.ttl > 0 && c !== near);
    if (near) this.start(near.def);
  }
}
