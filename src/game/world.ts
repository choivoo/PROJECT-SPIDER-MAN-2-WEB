import * as THREE from 'three';
import { clamp, Co, damp, DEG, lerp, Rng, segDist2, smooth, TAU, wrapAng, type Script } from '../core/util';
import { env, node, type Look } from '../render/batch';
import { makeBackdrop, type Backdrop, type BackdropId } from '../render/backdrops';
import { H, W, type Gfx } from '../render/gfx';
import { CELL_FILL, K } from '../render/sprites';
import { save } from '../core/save';
import type { PadState } from '../core/input';
import { SHIPS, type ShipDef, type ShipId } from './ships';
import { COL, type C3, type HudLink, type Mode, type Sfx } from './types';

export const UP = Math.PI / 2, DOWN = -Math.PI / 2;
export interface BOpt { k?: number; c?: C3; r?: number; acc?: number; max?: number; min?: number; w?: number; wt?: number; delay?: number; life?: number; fn?: (b: Bullet, w: World, dt: number) => void; hard?: boolean; data?: number }
export class Bullet { x = 0; y = 0; a = 0; sp = 0; acc = 0; max = 99; min = 0; w = 0; wt = 99; k = 0; c: C3 = COL.red; r = .2; t = 0; delay = 0; life = 12; grazed = false; spin = 0; hard = false; fn: BOpt['fn'] = undefined; data = 0; dead = false }
export interface Shot { x: number; y: number; vx: number; vy: number; dmg: number; k: number; c: C3; w: number; h: number; r: number; pierce: number; home: number; t: number; life: number; tgt: Enemy | null; last: Enemy | null; lastT: number; eat: boolean; grow: number; trail: number; own: Player | null; main: boolean }
export interface Laser { x: number; y: number; a: number; len: number; wid: number; warn: number; dur: number; t: number; c: C3; own: Enemy | null; ox: number; oy: number; w: number; rel: boolean; on: boolean }
export type ItemKind = 'P' | 'B' | 'H' | 'S' | '1' | 'C' | 'M';
export interface Item { k: ItemKind; x: number; y: number; vx: number; vy: number; t: number; mag: boolean }
interface Vis { t: number; life: number; draw: (t: number, k: number) => void }
export interface EDef { model?: string; hp: number; r: number; score: number; tint?: number; scale?: number; build?: (e: Enemy, w: World) => void; brain?: (e: Enemy, w: World) => Script; anim?: (e: Enemy, w: World, dt: number) => void; ground?: boolean; flame?: [number, number, number]; big?: number }

export class Enemy {
  x = 0; y = 0; z = 0; a = DOWN; sp = 0; turn = 0; vx = 0; vy = 0; hp = 1; maxHp = 1; r = .6; score = 100; node: THREE.Object3D = new THREE.Object3D(); co: Co | null = null; t = 0; flash = 0; alive = true; gone = false; seen = false;
  bank = 0; pitch = 0; face = true; spin = 0; rot = DOWN; ground = false; gx = 0; gy = 0; inv = false; drop: ItemKind | null = null; medals = 0; scale = 1; tint = new THREE.Color(0xffa62b); hits: [number, number, number][] | null = null; big = 0; boss: BossState | null = null; onKill: (() => void) | null = null; dissolve = 0; holo = 0; data: Record<string, number> = {}; parts: Record<string, THREE.Object3D> = {}; parent: Enemy | null = null; tx = 0; ty = 0; fol = 0; noBody = false; look: Look = {};
  constructor(public type: string, public def: EDef) {}
  /** 목표 지점으로 부드럽게 이동 */
  go(x: number, y: number, k = 1.6) { this.tx = x; this.ty = y; this.fol = k; }
}
export interface BossDef { name: string; sub: string; hp: number[]; r: number; score: number; tint: number; build(e: Enemy, w: World): void; phases: ((e: Enemy, w: World) => Script)[]; anim(e: Enemy, w: World, dt: number): void; hits(e: Enemy): [number, number, number][]; trans?: (e: Enemy, w: World, phase: number) => void; y?: number }
export interface BossState { def: BossDef; phase: number; pt: number; trans: number; form: number; formT: number; intro: number }

export class Player {
  x = 0; y = -H / 2 - 4; lives = 3; bombs = 3; maxBombs = 5; power = 1; gauge = 0; hyper = 0; hyperT = 0; inv = 3; dead = 0; out = false; fireT = 0; subT = 0; auxT = 0; bank = 0; shield = false; nanoT = 0; bombT = 0; chargeT = 0; enter = 1.2; focus = false; vx = 0; vy = 0; node: THREE.Object3D; tint: THREE.Color; beam = 0; optA = 0; firing = false; optX: number[] = []; optY: number[] = []; score = 0;
  constructor(public i: number, public ship: ShipDef, paint: number) { this.node = node('s_' + ship.id); this.node.rotation.order = 'ZYX'; this.tint = new THREE.Color(ship.paint[paint] ?? ship.paint[0]); }
  get active() { return !this.out && this.dead <= 0; }
}
export interface RunCfg { mode: Mode; diff: number; ships: ShipId[]; coop: boolean; stage: number; seed: number; flags?: string[] }
export interface Diff { name: string; sp: number; n: number; hp: number; rate: number; score: number; auto: boolean; revenge: boolean }
export const DIFFS: Diff[] = [
  { name: '훈련병', sp: .74, n: .62, hp: .78, rate: .72, score: .6, auto: true, revenge: false },
  { name: '파일럿', sp: 1, n: 1, hp: 1, rate: 1, score: 1, auto: false, revenge: false },
  { name: '에이스', sp: 1.18, n: 1.28, hp: 1.15, rate: 1.2, score: 1.6, auto: false, revenge: false },
  { name: '전설', sp: 1.32, n: 1.55, hp: 1.3, rate: 1.4, score: 2.4, auto: false, revenge: true },
];

export class World {
  t = 0; ts = 1; tsT = 1; slow = 0; players: Player[] = []; enemies: Enemy[] = []; eb: Bullet[] = []; ebn = 0; shots: Shot[] = []; lasers: Laser[] = []; items: Item[] = []; vis: Vis[] = []; scripts: Co[] = []; beams: { x: number; y0: number; y1: number; w: number; c: C3 }[] = [];
  score = 0; combo = 0; comboT = 0; maxCombo = 0; rng: Rng; d: Diff; stage = 0; loop = 0; hpMul = 1; scroll = 0; scrollV = 9; scrollT = 9; prog = 0; bd: Backdrop | null = null; bdId: BackdropId | null = null; boss: Enemy | null = null; gravity = { x: 0, y: 0, s: 0 };
  st = { kills: 0, spawned: 0, graze: 0, medals: 0, deaths: 0, bombs: 0, perfect: 0, time: 0 }; mods: Record<string, number> = {}; flags: Set<string>; medalChain = 0; nextLife = 1000000; over = false; paused = false; continues = 3; credits = 0; noBombClear = 0; shake = 1; dimA = .3; quiet = false; clearing = false;
  private grazeS = 0; private hitS = 0; private o = new THREE.Object3D(); private dim: THREE.Mesh; private rails: THREE.Mesh; private pl = { x: 0, y: 0 }; private v3 = new THREE.Vector3(); invDebug = false;
  onKill: ((e: Enemy) => void) | null = null; onStat: ((k: string, n: number) => void) | null = null;

  constructor(public gfx: Gfx, public sfx: Sfx, public hud: HudLink, public cfg: RunCfg) {
    this.rng = new Rng(cfg.seed); this.d = { ...DIFFS[cfg.diff] }; this.flags = new Set(cfg.flags ?? []); const up = save.up;
    if (this.flags.has('fast')) this.d.sp *= 1.2; if (this.flags.has('dense')) this.d.n *= 1.25; if (this.flags.has('tough')) this.d.hp *= 1.3;
    cfg.ships.slice(0, cfg.coop ? 2 : 1).forEach((id, i) => {
      const p = new Player(i, SHIPS[id], save.paint[id] ?? 0); p.x = cfg.coop ? (i ? 3 : -3) : 0; p.lives = this.flags.has('onelife') ? 1 : 3 + (up.life ?? 0); p.maxBombs = 5 + (up.bomb ?? 0); p.bombs = this.flags.has('nobomb') ? 0 : 3 + (up.bomb ?? 0); p.power = Math.min(5, 1 + (up.power ?? 0) + (cfg.mode === 'boss' ? 3 : 0) + Math.min(3, cfg.stage - 1)); if (id === 'geobuk') p.shield = true; if (cfg.coop && i === 1 && cfg.ships[0] === id) p.tint.set(0x46d7ff); this.players.push(p);
    });
    if (this.flags.has('hyperdrive')) this.players.forEach(p => (p.hyper = 1));
    for (let i = 0; i < 1800; i++) this.eb.push(new Bullet());
    const dg = new THREE.PlaneGeometry(400, 400); this.dim = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ color: 0x010208, transparent: true, opacity: .3, depthWrite: false })); this.dim.position.z = -5; this.dim.renderOrder = 5; gfx.scene.add(this.dim);
    const rg = new THREE.PlaneGeometry(400, 200); this.rails = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: 0 } }, vertexShader: `varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fragmentShader: `varying vec2 p; uniform float t; void main(){ float d = abs(p.x) - ${(W / 2 + .35).toFixed(2)}; if (d < -.4) discard; float l = exp(-abs(d) * 9.); float s = step(.92, fract(p.y * .25 + t * .4)) * exp(-abs(d) * 3.); vec3 c = vec3(1., .5, .08) * (l * .7 + s * .5); gl_FragColor = vec4(c, smoothstep(0., .1, d) * .58); }` })); this.rails.frustumCulled = false; this.rails.renderOrder = 45; gfx.scene.add(this.rails);
  }
  dispose() { this.gfx.scene.remove(this.dim, this.rails); this.bd?.dispose(); this.bd = null; }
  setBackdrop(id: BackdropId, dim = .3) { if (this.bdId !== id) { this.bd?.dispose(); this.bd = makeBackdrop(id, this.gfx); this.bdId = id; this.gfx.scene.add(this.bd.group); } this.dimA = dim; this.scroll = 0; this.prog = 0; }
  run(s: Script) { const c = new Co(s); this.scripts.push(c); return c; }
  has(m: string) { return this.mods[m] ?? 0; }
  n(v: number) { return Math.max(1, Math.round(v * this.d.n)); }
  get mult() { return 1 + Math.min(7, Math.floor(this.combo / 12)); }

  /* ───── 조준과 탄막 ───── */
  near(x: number, y: number): Player | null { let b: Player | null = null, bd = 1e9; for (const p of this.players) if (p.active) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; b = p; } } return b; }
  aim(x: number, y: number) { const p = this.near(x, y); return p ? Math.atan2(p.y - y, p.x - x) : DOWN; }
  shoot(x: number, y: number, a: number, sp: number, o: BOpt = {}) {
    if (this.ebn >= this.eb.length || this.quiet) return null; if (Math.abs(x) > W / 2 + 6 || y > H / 2 + 5 || y < -H / 2 - 2) return null;
    const b = this.eb[this.ebn++]; const m = this.d.sp * (1 + this.loop * .1); b.x = x; b.y = y; b.a = a; b.sp = sp * m; b.acc = (o.acc ?? 0) * m; b.max = (o.max ?? 99) * m; b.min = (o.min ?? 0) * m; b.w = o.w ?? 0; b.wt = o.wt ?? 99; b.k = o.k ?? K.ORB; b.c = o.c ?? COL.red; b.r = o.r ?? .23; b.t = 0; b.delay = o.delay ?? 0; b.life = o.life ?? 14; b.grazed = false; b.spin = 0; b.hard = !!o.hard; b.fn = o.fn; b.data = o.data ?? 0; b.dead = false; return b;
  }
  fan(x: number, y: number, a: number, sp: number, n: number, spread: number, o?: BOpt) { for (let i = 0; i < n; i++) this.shoot(x, y, a + (n > 1 ? (i / (n - 1) - .5) * spread : 0), sp, o); }
  ring(x: number, y: number, sp: number, n: number, off = 0, o?: BOpt) { for (let i = 0; i < n; i++) this.shoot(x, y, off + (i / n) * TAU, sp, o); }
  laser(o: Partial<Laser> & { a: number }) { const l: Laser = { x: 0, y: 0, len: 44, wid: .5, warn: 1, dur: 1.4, t: 0, c: COL.red, own: null, ox: 0, oy: 0, w: 0, rel: false, on: false, ...o }; this.lasers.push(l); this.sfx.play('charge', .5); return l; }
  clearBullets(toMedal = false, x = 0, y = 0, r = 999) {
    let c = 0; for (let i = this.ebn - 1; i >= 0; i--) { const b = this.eb[i]; if ((b.x - x) ** 2 + (b.y - y) ** 2 > r * r) continue; this.gfx.fx.emit(K.GLOW, b.x, b.y, 0, 0, 0, 0, .5, .1, .25, b.c[0], b.c[1], b.c[2], .8); if (toMedal && c++ % 3 === 0 && this.items.length < 90) this.item('M', b.x, b.y, true); this.kill(i); }
    if (r > 100) for (const l of this.lasers) if (l.t < l.warn + l.dur) l.t = l.warn + l.dur;
  }
  private kill(i: number) { const last = --this.ebn; const t = this.eb[i]; this.eb[i] = this.eb[last]; this.eb[last] = t; }

  /* ───── 아군 탄 ───── */
  fire(p: Player | null, x: number, y: number, a: number, sp: number, dmg: number, o: Partial<Shot> = {}) {
    if (this.shots.length > 700) return; const main = o.main ?? true; this.shots.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: dmg * this.dmgMul(p), k: K.VULCAN, c: COL.cyan, w: .75, h: .55, r: .28, pierce: (main ? this.has('pierce') : 0), home: 0, t: 0, life: 3, tgt: null, last: null, lastT: 0, eat: false, grow: 0, trail: 0, own: p, main, ...o });
  }
  dmgMul(p: Player | null) { return (1 + (save.up.atk ?? 0) * .06) * (p && p.hyperT > 0 ? 1.6 : 1) * (this.cfg.coop ? .72 : 1); }
  rate(p: Player) { return (1 + this.has('over') * .14) * (p.hyperT > 0 ? 1.35 : 1); }
  target(x: number, y: number, ex?: Set<Enemy>): Enemy | null { let b: Enemy | null = null, bd = 1e9; for (const e of this.enemies) { if (!this.hittable(e) || ex?.has(e)) continue; const d = (e.x - x) ** 2 + (e.y - y) ** 2 - e.big * 20; if (d < bd) { bd = d; b = e; } } return b; }
  hittable(e: Enemy) { return e.alive && !e.inv && e.z > -2.5 && e.z < 3 || (e.alive && e.ground && !e.inv) ? e.y < H / 2 + .8 && e.y > -H / 2 - 1 && Math.abs(e.x) < W / 2 + 1.5 : false; }
  /** 원과 적의 충돌 */
  touch(e: Enemy, x: number, y: number, r: number) { if (e.hits) { for (const h of e.hits) { const dx = e.x + h[0] - x, dy = e.y + h[1] - y, R = h[2] + r; if (dx * dx + dy * dy < R * R) return true; } return false; } const dx = e.x - x, dy = e.y - y, R = e.r * e.scale + r; return dx * dx + dy * dy < R * R; }

  hurt(e: Enemy, dmg: number, x: number, y: number, p: Player | null, src: 'main' | 'sub' | 'bomb' | 'chain' = 'main') {
    if (!e.alive || e.inv) return; if (this.has('crit') && src !== 'bomb' && Math.random() < .12 * this.has('crit')) { dmg *= 3; this.gfx.fx.emit(K.CROSS, x, y, .5, 0, 0, 0, .9, .2, .22, 1, .8, .3, 1); }
    if (e.boss && src === 'bomb') dmg *= .55; e.hp -= dmg; e.flash = Math.min(1, e.flash + .35); if (p && src !== 'bomb') { p.gauge = Math.min(3, p.gauge + dmg * .00062 * (1 + this.has('cap') * .35 + (save.up.charge ?? 0) * .1)); }
    if (this.t - this.hitS > .045) { this.hitS = this.t; this.sfx.play(e.big ? 'hitBig' : 'hit', .35, 1, e.x); }
    if (Math.random() < .4 * this.gfx.fx.density) { const a = Math.random() * TAU; this.gfx.fx.emit(K.SPARK, x, y, .3, Math.cos(a) * 9, Math.sin(a) * 9, 0, .22, .05, .2, 1, .75, .4, .9, 3); }
    if (e.boss || e.big) this.comboT = Math.max(this.comboT, 2.6);
    if (src === 'main' && this.has('spark') && Math.random() < .035 * this.has('spark')) this.chain(x, y, 3, 26, p, e);
    if (e.hp <= 0) { if (e.boss) this.bossPhase(e); else this.destroy(e, p); }
  }
  chain(x: number, y: number, hops: number, dmg: number, p: Player | null, from?: Enemy) {
    const seen = new Set<Enemy>(from ? [from] : []); let cx = x, cy = y; const pts: [number, number][] = [[x, y]]; const hit: Enemy[] = [];
    for (let i = 0; i < hops; i++) { const e = this.target(cx, cy, seen); if (!e || (e.x - cx) ** 2 + (e.y - cy) ** 2 > 150) break; seen.add(e); cx = e.x; cy = e.y; pts.push([cx, cy]); hit.push(e); }
    if (pts.length < 2) return; this.bolt(pts, COL.cyan, .3); this.sfx.play('zap', .4); for (const e of hit) this.hurt(e, dmg * this.dmgMul(p), e.x, e.y, p, 'chain');
  }
  bolt(pts: [number, number][], c: C3, life = .28, w = 1) { const seg: [number, number][] = []; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 1.3)); for (let k = 0; k < n; k++) { const j = k ? .5 : 0; seg.push([lerp(ax, bx, k / n) + (Math.random() - .5) * j * 1.6, lerp(ay, by, k / n) + (Math.random() - .5) * j * 1.6]); } } seg.push(pts[pts.length - 1]); this.addVis(life, (_t, k) => { for (let i = 0; i < seg.length - 1; i++) this.line(seg[i][0], seg[i][1], seg[i + 1][0], seg[i + 1][1], .28 * w * (1 - k), c, 1 - k * .6); }); }
  line(ax: number, ay: number, bx: number, by: number, wid: number, c: C3, a = 1, z = .2) { const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); this.gfx.under.add(K.LASER, (ax + bx) / 2, (ay + by) / 2, z, Math.atan2(dy, dx), l / 2 + wid * .3, wid, c[0], c[1], c[2], a, 1); }
  addVis(life: number, draw: Vis['draw']) { this.vis.push({ t: 0, life, draw }); }
  addScore(v: number) { this.score += v * this.d.score * (this.cfg.coop ? 1 : 1); if (this.score >= this.nextLife) { this.nextLife += this.nextLife < 2e6 ? 1500000 : 3000000; for (const p of this.players) if (!p.out) p.lives++; this.hud.toast('잔기 추가!', 'good'); this.sfx.play('oneup'); } }
  popup(s: string, x: number, y: number, c: C3 = [1, 1, 1], size = .42) { this.addVis(.75, (_t, k) => this.gfx.text.text(s, x, y + k * 1.6, .6, size * (k < .12 ? .7 + k * 3.4 : 1.1), c, 1 - k * k)); }

  destroy(e: Enemy, p: Player | null) {
    if (!e.alive) return; e.alive = false; this.st.kills++; this.combo++; this.comboT = 4; if (this.combo > this.maxCombo) this.maxCombo = this.combo; const sc = Math.round(e.score * this.mult / 10) * 10; this.addScore(sc); if (e.score >= 300) this.popup(String(sc), e.x, e.y, [1, .8, .35]);
    if (this.combo % 50 === 0) { this.hud.toast(`${this.combo} 콤보`, 'combo'); this.sfx.play('combo', .6); }
    this.explode(e.x, e.y, e.big ? (e.big > 1 ? 3 : 2) : e.r * e.scale > .85 ? 1.25 : .85, e.big); if (p) p.hyper = Math.min(1, p.hyper + (e.big ? .06 : .006));
    if (e.drop) this.item(e.drop, e.x, e.y); const m = e.medals || (e.big ? 6 : Math.random() < .3 ? 1 : 0); for (let i = 0; i < m; i++) this.item('M', e.x + (Math.random() - .5) * e.r, e.y + (Math.random() - .5) * e.r);
    if (this.has('react')) { const R = 2.2 + this.has('react') * .8; for (const o of this.enemies) if (o !== e && o.alive && this.hittable(o) && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < R * R) this.hurt(o, 24 * this.has('react'), o.x, o.y, p, 'chain'); this.gfx.fx.emit(K.RING, e.x, e.y, 0, 0, 0, 0, .4, R, .35, 1, .5, .1, .8); }
    if ((this.d.revenge || this.loop > 0) && !e.ground && e.y > -6 && e.type !== 'rock') this.fan(e.x, e.y, this.aim(e.x, e.y), 7, e.big ? 7 : 1, e.big ? 1 : 0, { c: COL.violet, r: .2 });
    e.onKill?.(); this.onKill?.(e);
  }

  /* ───── 폭발 연출 ───── */
  explode(x: number, y: number, s: number, big = 0, c: C3 = [1, .38, .08]) {
    const f = this.gfx.fx, D = -this.scrollV * .25; f.emit(K.GLOW, x, y, .4, 0, 0, 0, 1.2 * s, 3.4 * s, .22, 1, .7, .4, 1); f.emit(K.RING, x, y, .2, 0, 0, 0, .3 * s, 2.6 * s, .38, c[0], c[1], c[2], .8);
    for (let i = f.count(5 + s * 5); i > 0; i--) { const a = Math.random() * TAU, v = Math.random() * 4.2 * s; f.emit(Math.random() < .5 ? K.PUFF1 : K.PUFF2, x + Math.cos(a) * .3 * s, y + Math.sin(a) * .3 * s, .3 + Math.random(), Math.cos(a) * v, Math.sin(a) * v + D, 2, .5 * s, (1.1 + Math.random() * .7) * s, .45 + Math.random() * .4 * Math.sqrt(s), c[0], c[1], c[2], 1, 2.6); }
    for (let i = f.count(8 + s * 8); i > 0; i--) { const a = Math.random() * TAU, v = (6 + Math.random() * 16) * Math.sqrt(s); f.emit(K.SPARK, x, y, .4, Math.cos(a) * v, Math.sin(a) * v, 0, .28 * Math.sqrt(s), .05, .3 + Math.random() * .4, 1, .55, .2, 1, 3.2); }
    for (let i = f.count(3 + s * 3); i > 0; i--) { const a = Math.random() * TAU, v = 3 + Math.random() * 9; f.emit(K.SHARD, x, y, .5, Math.cos(a) * v, Math.sin(a) * v + D, 4, .3 * Math.sqrt(s), .12, .6 + Math.random() * .6, .16, .15, .17, 1, 1.4); }
    this.sfx.play(s > 1.8 ? 'boomL' : s > 1 ? 'boomM' : 'boomS', s > 1.8 ? .9 : .55, .9 + Math.random() * .25, x); if (s > 1.8) { this.gfx.addShock(x, y, .028, .45, .5); this.gfx.addShake(.55); } else if (s > 1.1) this.gfx.addShake(.22); void big;
  }

  /* ───── 아이템 ───── */
  item(k: ItemKind, x: number, y: number, mag = false) { this.items.push({ k, x: clamp(x, -W / 2 + .8, W / 2 - .8), y, vx: k === 'M' ? (Math.random() - .5) * 5 : (Math.random() < .5 ? -1 : 1) * 2.2, vy: k === 'M' ? 3 + Math.random() * 3 : 3, t: k === 'M' ? Math.random() * 2 : 0, mag }); }
  private take(it: Item, p: Player) {
    const pop = (s: string, c: C3) => this.popup(s, it.x, it.y + .8, c); this.gfx.fx.emit(K.RING, it.x, it.y, .3, 0, 0, 0, .2, 1.4, .3, 1, .8, .3, .7);
    switch (it.k) {
      case 'M': { const gl = Math.pow(Math.max(0, Math.sin(it.t * 4.2)), 6) > .55 && !it.mag; this.medalChain++; const v = (gl ? 2000 : 200) * Math.min(5, 1 + Math.floor(this.medalChain / 40)); this.addScore(v * this.mult); this.st.medals++; this.credits += gl ? 3 : 1; if (gl) { this.st.perfect++; pop(String(v * this.mult), [1, .85, .3]); this.sfx.play('medalGold', .5); } else this.sfx.play('medal', .22, 1 + (this.medalChain % 8) * .05); break; }
      case 'P': if (p.power < 5) { p.power++; pop(p.power === 5 ? 'MAX' : 'POWER', [1, .4, .2]); } else { this.addScore(4000 * this.mult); pop(String(4000 * this.mult), [1, .7, .2]); } this.sfx.play('power'); break;
      case 'B': if (!this.flags.has('nobomb')) { if (p.bombs < p.maxBombs + this.has('bay')) p.bombs++; else this.addScore(10000); } pop('BOMB', [.3, .9, 1]); this.sfx.play('power', .9, 1.2); break;
      case 'H': p.hyper = 1; pop('HYPER', [.8, .4, 1]); this.sfx.play('power', .9, 1.4); break;
      case 'S': p.shield = true; pop('SHIELD', [.3, 1, .6]); this.sfx.play('shield'); break;
      case '1': p.lives++; pop('1UP', [.4, 1, .5]); this.sfx.play('oneup'); break;
      case 'C': this.credits += 50; pop('+50', [1, .85, .3]); this.sfx.play('medalGold'); break;
    }
  }

  /* ───── 적 생성 ───── */
  add(type: string, def: EDef, x: number, y: number, o: Partial<Enemy> = {}) {
    const e = new Enemy(type, def); e.x = x; e.y = y; e.gx = x; e.gy = y; e.r = def.r; e.score = def.score; e.scale = def.scale ?? 1; e.big = def.big ?? 0; e.ground = !!def.ground; if (def.tint !== undefined) e.tint.set(def.tint);
    e.maxHp = e.hp = def.hp * this.d.hp * this.hpMul * (this.cfg.coop && !e.big ? 1 : 1) * (1 + this.loop * .3); if (def.model) e.node.userData.model = def.model; e.node.rotation.order = 'ZYX'; def.build?.(e, this); Object.assign(e, o); if (def.brain) e.co = new Co(def.brain(e, this)); this.enemies.push(e); if (!e.parent) this.st.spawned++; return e;
  }
  spawnBoss(def: BossDef) {
    const e = new Enemy('boss', { hp: def.hp[0], r: def.r, score: def.score }); e.x = 0; e.y = this.gfx.viewTop + 9; e.r = def.r; e.score = def.score; e.big = 3; e.tint.set(def.tint); e.face = false; e.node.rotation.order = 'ZYX'; e.boss = { def, phase: -1, pt: 0, trans: 0, form: 0, formT: 0, intro: 3.2 }; e.inv = true; const hm = this.d.hp * (1 + this.loop * .35) * (this.cfg.mode === 'endless' || this.cfg.mode === 'daily' ? this.hpMul : 1); e.maxHp = e.hp = def.hp[0] * hm; e.data.hm = hm;
    def.build(e, this); e.hits = def.hits(e); e.go(0, def.y ?? 8, 1.1); this.enemies.push(e); this.boss = e; this.st.spawned++; return e;
  }
  private bossPhase(e: Enemy) {
    const b = e.boss!; const def = b.def; if (b.trans > 0 && b.phase >= 0) return; const next = b.phase + 1; this.clearBullets(true); for (const o of this.enemies) if (o.parent === e && o.alive && next >= def.phases.length) this.destroy(o, null);
    if (next >= def.phases.length) { this.killBoss(e); return; }
    b.phase = next; b.pt = 0; e.co = null; e.maxHp = e.hp = def.hp[next] * e.data.hm; e.inv = true; if (next > 0) { b.trans = 2; this.explode(e.x, e.y, 2.4, 2); this.gfx.flash(.35); this.sfx.play('transform'); for (let i = 0; i < 3; i++) this.item(i === 0 ? 'P' : i === 1 && Math.random() < .5 ? 'B' : 'M', e.x + (i - 1) * 2, e.y); this.addScore(20000 * next); } else b.trans = .05; def.trans?.(e, this, next);
  }
  private killBoss(e: Enemy) {
    e.alive = true; e.inv = true; e.co = null; e.boss!.trans = 99; this.hud.boss(null); this.quiet = true; this.slow = 1.4; this.sfx.duck(3); this.sfx.play('bossDie'); const w = this; this.gfx.flash(.6); for (const o of this.enemies) if (o !== e && o.alive) this.destroy(o, null);
    this.run((function* () { for (let i = 0; i < 16; i++) { w.explode(e.x + (Math.random() - .5) * 6, e.y + (Math.random() - .5) * 5, 1 + Math.random() * 1.2, 0); e.flash = 1; w.gfx.addShake(.5); yield .13; } w.gfx.flash(1); w.gfx.addShock(e.x, e.y, .07, 1.3, 1.1); w.gfx.ab = .03; w.gfx.addShake(1.4); w.explode(e.x, e.y, 5, 2); w.explode(e.x, e.y, 3.4, 2, [.2, .5, 1]); e.alive = false; e.gone = true; w.st.kills++; w.addScore(e.score * w.mult); w.popup(String(e.score * w.mult), e.x, e.y, [1, .85, .3], .7); for (let i = 0; i < 26; i++) w.item('M', e.x + (Math.random() - .5) * 8, e.y + (Math.random() - .5) * 5); w.onKill?.(e); if (w.boss === e) w.boss = null; w.quiet = false; })());
  }

  /* ───── 플레이어 ───── */
  private hitPlayer(p: Player) {
    if (p.inv > 0 || !p.active || this.clearing || this.invDebug) return;
    if (p.shield) { p.shield = false; p.inv = 1.4; this.clearBullets(false, p.x, p.y, 5); this.gfx.addShock(p.x, p.y, .04, .5, .5); this.sfx.play('shieldBreak'); this.gfx.addShake(.5); this.sfx.vibrate(40); return; }
    if (this.d.auto && p.bombs > 0) { this.useBomb(p); this.hud.toast('자동 폭탄'); return; }
    p.dead = 1.35; p.lives--; this.st.deaths++; this.combo = 0; this.medalChain = 0; this.explode(p.x, p.y, 2, 1, [.3, .6, 1]); this.gfx.flash(.4, 0xff4422); this.gfx.addShake(1); this.gfx.ab = .025; this.slow = .55; this.sfx.play('die'); this.sfx.vibrate([60, 40, 120]);
    if (p.power > 1) { p.power--; this.item('P', p.x, p.y + 2); } p.hyperT = 0; p.gauge = 0; if (p.lives <= 0) { p.out = true; p.dead = 0; }
    this.clearBullets(false, p.x, p.y, 7);
  }
  useBomb(p: Player) { if (p.bombs <= 0 || p.bombT > 0 || !p.active || this.clearing) return; p.bombs--; this.st.bombs++; p.bombT = 2.6; p.inv = Math.max(p.inv, 3.4); this.gfx.addShake(.9); this.gfx.flash(.55, p.ship.hex); this.sfx.play('bomb'); this.sfx.vibrate(80); this.clearBullets(false); p.ship.bomb(this, p); }
  /** 폭탄 구간: 매 틱 화면 전체 피해 + 탄 소거 */
  *sweep(p: Player, sec: number, dps: number, clear = true): Script { for (let t = 0; t < sec; t += .1) { if (clear) this.clearBullets(false); for (const e of [...this.enemies]) if (this.hittable(e)) this.hurt(e, dps * .1 * this.dmgMul(p), e.x + (Math.random() - .5) * e.r, e.y + (Math.random() - .5) * e.r, p, 'bomb'); yield .1; } }
  useCharge(p: Player) { const lv = Math.floor(p.gauge); if (lv < 1 || p.chargeT > 0 || !p.active || this.clearing) return; p.gauge -= lv; p.chargeT = .6; p.inv = Math.max(p.inv, .5); this.sfx.play('chargeFire', .9, 1 + (3 - lv) * .1); this.gfx.addShake(.3); this.popup('LV' + lv, p.x, p.y + 2, p.ship.col, .55); p.ship.charge(this, p, lv); }
  useHyper(p: Player) { if (p.hyper < 1 || p.hyperT > 0 || !p.active || this.clearing) return; p.hyper = 0; p.hyperT = 6 + this.has('batt') * 3; p.inv = Math.max(p.inv, 1.2); this.sfx.play('hyper'); this.gfx.flash(.4, 0xc090ff); this.gfx.addShock(p.x, p.y, .06, 1.2, .8); this.clearBullets(true, p.x, p.y, 9); this.hud.toast('하이퍼 드라이브', 'hyper'); this.sfx.vibrate(50); }
  revive() { for (const p of this.players) { p.out = false; p.lives = 3; p.bombs = Math.max(p.bombs, this.flags.has('nobomb') ? 0 : 3); p.power = Math.max(p.power, 3); p.dead = 0; p.inv = 4; p.enter = 1; p.y = -H / 2 - 3; } this.over = false; this.score = Math.floor(this.score * .5); this.clearBullets(false); }

  private updPlayer(p: Player, s: PadState, drag: { x: number; y: number } | null, mouse: { x: number; y: number } | null, dt: number, real: number) {
    if (p.out) return; p.node.visible = p.dead <= 0;
    if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) { p.dead = 0; p.x = this.cfg.coop ? (p.i ? 3 : -3) : 0; p.y = -H / 2 - 4; p.enter = 1.1; p.inv = 3.6; p.bombs = this.flags.has('nobomb') ? 0 : Math.max(p.bombs, 3 + (save.up.bomb ?? 0)); } return; }
    p.inv = Math.max(0, p.inv - dt); p.bombT = Math.max(0, p.bombT - dt); p.chargeT = Math.max(0, p.chargeT - dt); const ox = p.x, oy = p.y;
    if (p.hyperT > 0) { p.hyperT -= dt; if (Math.random() < .5) this.gfx.fx.emit(K.GLOW, p.x + (Math.random() - .5) * 2, p.y - 1, 0, 0, -8, 0, .5, .1, .35, .6, .3, 1, .8); }
    if (this.has('nano') && !p.shield) { p.nanoT += dt; if (p.nanoT > 25) { p.nanoT = 0; p.shield = true; this.sfx.play('shield', .7); } }
    p.focus = s.focus; const v = p.ship.speed * (1 + (save.up.speed ?? 0) * .04) * (s.focus ? .45 : 1);
    if (p.enter > 0) { p.enter -= dt; p.y = lerp(p.y, -8.5, 1 - Math.exp(-3.2 * dt)); if (Math.hypot(s.mx, s.my) > .3 && p.y > -H / 2 + 1) p.enter = 0; } else { p.x += s.mx * v * dt; p.y += s.my * v * dt; }
    if (drag && (drag.x || drag.y)) { const mv = 60 * real; const l = Math.hypot(drag.x, drag.y), k = l > mv ? mv / l : 1; p.x += drag.x * k; p.y += drag.y * k; if (p.y > -H / 2 + 1) p.enter = 0; }
    if (mouse) { const dx = mouse.x - p.x, dy = mouse.y - p.y, l = Math.hypot(dx, dy), mv = 34 * dt; if (l > .02) { const k = Math.min(1, mv / l, 18 * dt); p.x += dx * k; p.y += dy * k; } }
    p.x = clamp(p.x, -W / 2 + .7, W / 2 - .7); if (p.enter <= 0) p.y = clamp(p.y, -H / 2 + 1.2, H / 2 - 1.5);
    p.vx = damp(p.vx, (p.x - ox) / Math.max(dt, 1e-4), 14, dt); p.vy = damp(p.vy, (p.y - oy) / Math.max(dt, 1e-4), 14, dt); p.bank = damp(p.bank, clamp(p.vx / 15, -1, 1), 11, dt); p.optA += dt;
    if (this.clearing) { p.firing = false; return; }
    if (s.bomb) this.useBomb(p); if (s.charge) this.useCharge(p); if (s.hyper) this.useHyper(p);
    const no = 2 * this.has('opt'); for (let i = 0; i < no; i++) { const sd = i % 2 ? 1 : -1, row = i >> 1; const tx = p.x + sd * (p.focus ? 1.1 + row * .7 : 2.3 + row * 1), ty = p.y - .5 - row * .8 + Math.sin(this.t * 3 + i) * .15; p.optX[i] = damp(p.optX[i] ?? p.x, tx, 14, dt); p.optY[i] = damp(p.optY[i] ?? p.y, ty, 14, dt); }
    p.firing = s.fire && p.enter < .5; const rt = this.rate(p); p.beam = Math.max(0, p.beam - dt * 6);
    if (p.firing) { p.ship.fire(this, p, dt * rt); p.auxT -= dt * rt; if (p.auxT <= 0) { p.auxT = .16; const tw = this.has('twin'); for (let i = 1; i <= tw; i++) for (const sd of [-1, 1]) this.fire(p, p.x + sd * .5, p.y + .3, UP - sd * i * .19, 34, 3.4, { c: p.ship.col, w: .6, h: .45 }); for (let i = 0; i < no; i++) this.fire(p, p.optX[i], p.optY[i] + .4, UP, 38, 4.2, { c: p.ship.col, w: .6, h: .45 }); } p.subT -= dt * rt; if (p.subT <= 0) { p.subT = .9; for (let i = 0; i < this.has('pod') * 2; i++) this.missile(p, p.x + (i % 2 ? .9 : -.9), p.y, UP + (i % 2 ? -1 : 1) * (.7 + (i >> 1) * .4), 9); } }
    // 피격과 스침
    let near = 99; const gm = 1 + this.has('graze') * .7;
    for (let i = this.ebn - 1; i >= 0; i--) { const b = this.eb[i]; if (b.delay > 0) continue; const dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy; if (d2 > 4) continue; const hr = b.r * .62 + .13; if (d2 < hr * hr) { if (p.inv <= 0) { this.kill(i); this.hitPlayer(p); break; } } else { const gr = b.r + .95; near = Math.min(near, d2); if (d2 < gr * gr && !b.grazed && p.inv <= 0) { b.grazed = true; this.st.graze++; p.hyper = Math.min(1, p.hyper + .0085 * gm); this.addScore(50 * this.mult); if (p.hyperT > 0) { this.item('M', b.x, b.y, true); this.kill(i); } if (this.t - this.grazeS > .05) { this.grazeS = this.t; this.sfx.play('graze', .3, 1 + Math.random() * .2); } this.gfx.fx.emit(K.SPARK, p.x + dx * .5, p.y + dy * .5, .5, dx * 9, dy * 9, 0, .2, .03, .22, .7, .9, 1, .9, 2); } } }
    if (this.has('chrono') && near < 1 && p.inv <= 0) this.slow = Math.max(this.slow, .12);
    if (p.inv <= 0 && !this.clearing) { for (const e of this.enemies) { if (!e.alive || e.noBody || e.ground || e.z < -1.2 || e.dissolve > .3) continue; if (this.touch(e, p.x, p.y, -.12)) { this.hitPlayer(p); if (!e.big) this.hurt(e, 200, e.x, e.y, p); break; } } for (const l of this.lasers) if (l.on) { const ex = l.x + Math.cos(l.a) * l.len, ey = l.y + Math.sin(l.a) * l.len, R = l.wid * .55 + .1; if (segDist2(p.x, p.y, l.x, l.y, ex, ey) < R * R) { this.hitPlayer(p); break; } } }
  }
  missile(p: Player | null, x: number, y: number, a: number, dmg: number, c: C3 = [1, .5, .15]) { this.fire(p, x, y, a, 13, dmg, { k: K.MISSILE, c, w: .5, h: .42, r: .35, home: 7, life: 3.2, trail: 1, main: false }); }

  /* ───── 메인 루프 ───── */
  update(real: number, pads: PadState[], drag: { x: number; y: number }, mouse: { x: number; y: number } | null) {
    this.slow = Math.max(0, this.slow - real); this.tsT = this.slow > 0 ? .32 : 1; this.ts = damp(this.ts, this.tsT, 14, real); const dt = real * this.ts; this.t += dt; this.st.time += dt; const g = this.gfx; g.fx.update(dt);
    this.scrollV = damp(this.scrollV, this.scrollT, 1.6, dt); this.scroll += this.scrollV * dt; this.bd?.update(dt, this.t, this.scroll, this.prog);
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 0; } }
    for (const c of this.scripts) try { c.update(dt); } catch (e) { console.error(e); c.done = true; } if (this.scripts.some(c => c.done)) this.scripts = this.scripts.filter(c => !c.done);
    this.players.forEach((p, i) => this.updPlayer(p, pads[i], i === 0 ? drag : null, i === 0 ? mouse : null, dt, real)); if (!this.over && this.players.every(p => p.out)) this.over = true;
    this.updShots(dt); this.updEnemies(dt); this.updBullets(dt); this.updItems(dt);
    for (const v of this.vis) v.t += dt; this.vis = this.vis.filter(v => v.t < v.life);
    let cx = 0, n = 0; for (const p of this.players) if (p.active) { cx += p.x; n++; } g.camXT = n ? (cx / n) * (g.wide ? .16 : .07) : 0; const lead = this.players.find(p => p.active); g.roll = damp(g.roll, lead ? -lead.bank * .012 : 0, 4, dt);
  }
  private updShots(dt: number) {
    const S = this.shots; let n = 0;
    for (let i = 0; i < S.length; i++) {
      const s = S[i]; s.t += dt; let dead = s.t > s.life; if (s.home > 0 && s.t > .12) { if (!s.tgt || !this.hittable(s.tgt)) s.tgt = this.target(s.x, s.y); const e = s.tgt; const sp = Math.min(34, Math.hypot(s.vx, s.vy) + 42 * dt); let a = Math.atan2(s.vy, s.vx); if (e) a += clamp(wrapAng(Math.atan2(e.y - s.y, e.x - s.x) - a), -s.home * dt, s.home * dt) * (1 + s.t); s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp; }
      s.x += s.vx * dt; s.y += s.vy * dt; if (s.grow) { s.w += s.grow * dt; s.h += s.grow * dt; s.r += s.grow * dt * .55; } if (s.y > H / 2 + 2.5 || s.y < -H / 2 - 3 || Math.abs(s.x) > W / 2 + 3) dead = true;
      if (s.trail && Math.random() < .55) this.gfx.fx.emit(K.PUFF1, s.x, s.y, 0, -s.vx * .1, -s.vy * .1, 0, .14, .32, .32, s.c[0], s.c[1], s.c[2], .7);
      if (s.eat) for (let j = this.ebn - 1; j >= 0; j--) { const b = this.eb[j]; const dx = b.x - s.x, dy = b.y - s.y, R = s.r + b.r; if (dx * dx + dy * dy < R * R) { this.gfx.fx.emit(K.GLOW, b.x, b.y, 0, 0, 0, 0, .4, .1, .2, b.c[0], b.c[1], b.c[2], .8); this.kill(j); this.addScore(20); } }
      if (!dead) for (const e of this.enemies) { if (!this.hittable(e)) continue; if (e === s.last && this.t - s.lastT < .12) continue; if (!this.touch(e, s.x, s.y, s.r)) continue; this.hurt(e, s.dmg, s.x, s.y + .2, s.own, s.main ? 'main' : 'sub'); s.last = e; s.lastT = this.t; if (s.pierce-- <= 0) { dead = true; this.gfx.fx.emit(K.GLOW, s.x, s.y + .3, .3, 0, 0, 0, .55, .1, .1, s.c[0], s.c[1], s.c[2], .9); if (s.trail) this.gfx.fx.emit(K.PUFF2, s.x, s.y, .3, 0, 0, 0, .4, .8, .3, 1, .5, .15, 1); break; } }
      if (!dead) S[n++] = s;
    } S.length = n;
  }
  private updEnemies(dt: number) {
    for (const e of this.enemies) {
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 7); const b = e.boss;
      if (b) this.updBoss(e, b, dt); else e.co?.update(dt * (e.y < H / 2 + 6 ? 1 : 1));
      if (e.ground) { e.gy -= this.scrollV * dt; e.gx += e.vx * dt; this.v3.set(e.gx, e.gy, this.bd?.groundZ ?? -17); this.gfx.toPlane(this.v3, this.pl); e.x = this.pl.x; e.y = this.pl.y; if (e.y < -H / 2 - 4) e.gone = true; }
      else if (!e.parent) { const ox = e.x; if (e.fol > 0) { e.x = damp(e.x, e.tx, e.fol, dt); e.y = damp(e.y, e.ty, e.fol, dt); } e.a += e.turn * dt; e.x += (Math.cos(e.a) * e.sp + e.vx) * dt; e.y += (Math.sin(e.a) * e.sp + e.vy) * dt; if (e.face) { e.rot += wrapAng(e.a - e.rot) * Math.min(1, dt * 12); e.bank = damp(e.bank, clamp(-e.turn * .55, -1.1, 1.1), 6, dt); } else e.bank = damp(e.bank, clamp((e.x - ox) / Math.max(dt, 1e-4) / 14, -.6, .6), 4, dt); }
      e.def.anim?.(e, this, dt); if (!b && !e.parent) { const inn = e.y < H / 2 + .5 && e.y > -H / 2 - .5 && Math.abs(e.x) < W / 2 + .5; if (inn) e.seen = true; const m = 3 + e.r * e.scale; if (e.y < -H / 2 - m || (e.seen && (Math.abs(e.x) > W / 2 + m + 2 || e.y > H / 2 + m + 8)) || e.t > 60) e.gone = true; }
      if (e.parent && (!e.parent.alive || e.parent.gone)) e.gone = true;
    }
    if (this.enemies.some(e => e.gone || !e.alive)) this.enemies = this.enemies.filter(e => e.alive && !e.gone);
  }
  private updBoss(e: Enemy, b: BossState, dt: number) {
    b.pt += dt; b.form = damp(b.form, b.formT, 2.2, dt); e.hits = b.def.hits(e); b.def.anim(e, this, dt); if (b.trans >= 90) return;
    if (b.phase < 0) { b.intro -= dt; this.hud.boss({ name: b.def.name, seg: 0, segs: b.def.phases.length, ratio: 1 - clamp(b.intro / 3) }); if (b.intro <= 0) this.bossPhase(e); return; }
    if (b.trans > 0) { b.trans -= dt; e.inv = true; if (b.phase > 0 && Math.random() < dt * 14) this.explode(e.x + (Math.random() - .5) * 5, e.y + (Math.random() - .5) * 4, .8); if (b.trans <= 0) { b.trans = 0; e.inv = false; b.pt = 0; e.co = new Co(b.def.phases[b.phase](e, this)); } }
    else { e.co?.update(dt); if (b.pt > 75) e.hp -= e.maxHp * dt * .08; if (e.hp <= 0) this.bossPhase(e); }
    this.hud.boss({ name: b.def.name, seg: b.phase, segs: b.def.phases.length, ratio: clamp(e.hp / e.maxHp) });
  }
  private updBullets(dt: number) {
    const g = this.gravity;
    for (let i = this.ebn - 1; i >= 0; i--) {
      const b = this.eb[i]; if (b.delay > 0) { b.delay -= dt; continue; } b.t += dt; if (b.acc) b.sp = clamp(b.sp + b.acc * dt, b.min, b.max); if (b.w && b.t < b.wt) b.a += b.w * dt; b.fn?.(b, this, dt);
      let vx = Math.cos(b.a) * b.sp, vy = Math.sin(b.a) * b.sp; if (g.s && !b.hard) { const dx = g.x - b.x, dy = g.y - b.y, d = Math.max(3, Math.hypot(dx, dy)); vx += (dx / d) * g.s * dt * (14 / d); vy += (dy / d) * g.s * dt * (14 / d); b.a = Math.atan2(vy, vx); }
      b.x += vx * dt; b.y += vy * dt; b.spin += dt * 5; if (b.dead || b.t > b.life || Math.abs(b.x) > W / 2 + 2.5 || b.y > H / 2 + 6 || b.y < -H / 2 - 2) this.kill(i);
    }
    for (const l of this.lasers) { l.t += dt; if (l.own) { if (!l.own.alive || l.own.gone) l.t = Math.max(l.t, l.warn + l.dur); l.x = l.own.x + l.ox; l.y = l.own.y + l.oy; } const was = l.on; l.on = l.t > l.warn && l.t < l.warn + l.dur; if (l.on && !was) { this.sfx.play('laser', .7); this.gfx.addShake(.2); } if (l.t > l.warn * .7 || l.rel) l.a += l.w * dt * (l.t > l.warn ? 1 : .3); } this.lasers = this.lasers.filter(l => l.t < l.warn + l.dur + .25);
  }
  private updItems(dt: number) {
    const mr = 2.6 * (1 + (save.up.magnet ?? 0) * .3); const I = this.items; let n = 0;
    for (const it of I) {
      it.t += dt; const p = this.near(it.x, it.y); let got = false; if (p) { const dx = p.x - it.x, dy = p.y - it.y, d = Math.hypot(dx, dy) || 1; if (d < 1.15) { this.take(it, p); got = true; } else if ((it.mag && it.t > .25) || this.has('magnet') || this.clearing || p.y > 6.5 || (d < mr * (it.k === 'M' ? 1 : .75))) { const v = it.mag || this.clearing ? 30 : 17; it.x += (dx / d) * v * dt; it.y += (dy / d) * v * dt; if (!got) { I[n++] = it; } continue; } } if (got) continue;
      if (it.k === 'M') { it.vy = Math.max(-5.2, it.vy - 11 * dt); it.vx *= Math.exp(-1.6 * dt); it.x += it.vx * dt; it.y += it.vy * dt; if (Math.abs(it.x) > W / 2 - .4) { it.x = clamp(it.x, -W / 2 + .4, W / 2 - .4); it.vx *= -1; } } else { it.vy = it.t < 11 ? it.vy : -4; it.x += it.vx * dt; it.y += it.vy * dt * .9; if (Math.abs(it.x) > W / 2 - .9) { it.vx = -Math.sign(it.x) * Math.abs(it.vx); it.x = clamp(it.x, -W / 2 + .9, W / 2 - .9); } if (it.t < 11) { if (it.y > H / 2 - 3) it.vy = -3; if (it.y < -H / 2 + 2) it.vy = 3; } }
      if (it.y > -H / 2 - 2) I[n++] = it; else if (it.k === 'M') this.medalChain = Math.max(0, this.medalChain - 8);
    } I.length = n;
  }

  /* ───── 그리기 ───── */
  draw() {
    const g = this.gfx, u = g.under, o = g.over, m = g.models; u.begin(); o.begin(); g.text.begin(); m.begin(); env.uCam.value.copy(g.camera.position); env.uTime.value = this.t; (this.dim.material as THREE.MeshBasicMaterial).opacity = this.dimA; this.rails.visible = g.wide; (this.rails.material as THREE.ShaderMaterial).uniforms.t.value = this.t; this.bd?.draw?.(m); const fl = .85 + Math.sin(this.t * 60) * .15;
    for (const p of this.players) {
      if (!p.active) continue; const blink = p.inv > 0 && p.bombT <= 0 && Math.floor(this.t * 18) % 2 === 0; const nd = p.node; nd.position.set(p.x, p.y, .2); nd.rotation.set(clamp(-p.vy * .012, -.25, .25), p.bank * .85, -p.bank * .06); m.addTree(nd, { tint: p.tint, flash: blink ? .5 : 0, glow: p.hyperT > 0 ? 1.6 : 1 });
      const c = p.ship.col; for (const [ex, ey, es] of p.ship.jets) { const jx = p.x + ex * Math.cos(p.bank * .85), l = es * (1.5 + clamp(p.vy * .05, -.5, .8)) * fl; u.add(K.FLAME, jx, p.y + ey - l * .8, .1, UP, l, es * .7, c[0], c[1], c[2], .95, 1); }
      for (const [ex, ey] of p.ship.props) { u.add(K.PROP, p.x + ex * Math.cos(p.bank * .85), p.y + ey, .4, Math.sin(this.t * 90) * .06, .66, .13, c[0], c[1], c[2], .55 + Math.sin(this.t * 70) * .25, 1); }
      for (let i = 0; i < p.optX.length && i < 2 * this.has('opt'); i++) { this.o.position.set(p.optX[i], p.optY[i], .2); this.o.rotation.set(0, p.bank * .6, 0); this.o.scale.setScalar(1.1); this.o.updateMatrix(); m.add('p_opt', this.o.matrix, { tint: p.tint }); u.add(K.FLAME, p.optX[i], p.optY[i] - .55, .1, UP, .4 * fl, .2, c[0], c[1], c[2], .9); }
      if (p.shield) o.add(K.HEX, p.x, p.y, .4, this.t * .6, 1.75, 1.75, .15, 1, .55, .5 + Math.sin(this.t * 5) * .12, 1); if (p.hyperT > 0) { o.add(K.RING, p.x, p.y, .3, 0, 2 + Math.sin(this.t * 14) * .15, 2 + Math.sin(this.t * 14) * .15, .7, .3, 1, .7, 1); u.add(K.GLOW, p.x, p.y, 0, 0, 3.4, 3.4, .4, .12, .9, .5, 1); }
      if (p.gauge >= 1) u.add(K.GLOW, p.x, p.y + .4, 0, 0, 1.6 + Math.floor(p.gauge) * .3, 1.6 + Math.floor(p.gauge) * .3, c[0], c[1], c[2], .16 + Math.sin(this.t * 10) * .06, 1);
      o.add(K.ORB, p.x, p.y, .5, 0, p.focus ? .34 : .24, p.focus ? .34 : .24, 1, .15, .2, p.focus ? 1 : .8, .8); if (p.focus) o.add(K.RETICLE, p.x, p.y, .5, this.t * 1.5, 1, 1, 1, .5, .2, .7, 1); if (this.cfg.coop) g.text.text((p.i + 1) + 'P', p.x, p.y - 2.3, .5, .34, p.i ? [.3, .85, 1] : [1, .7, .25]);
    }
    for (const s of this.shots) { const a = Math.atan2(s.vy, s.vx); u.add(s.k, s.x, s.y, .1, a, s.w, s.h, s.c[0], s.c[1], s.c[2], (s.life - s.t < .2 && s.grow ? (s.life - s.t) * 5 : 1) * .86, .7); }
    for (const b of this.beams) { const l = (b.y1 - b.y0) / 2; u.add(K.LASER, b.x, b.y0 + l, .1, UP, l, b.w * fl, b.c[0], b.c[1], b.c[2], 1, 1); u.add(K.PLASMA, b.x, b.y0, .15, 0, b.w * 1.1, b.w * 1.1, b.c[0], b.c[1], b.c[2], 1, 1); u.add(K.PLASMA, b.x, b.y1, .15, this.t, b.w * (1.3 + Math.random() * .5), b.w * (1.3 + Math.random() * .5), b.c[0], b.c[1], b.c[2], 1, 1); } this.beams.length = 0;
    for (const e of this.enemies) this.drawEnemy(e);
    for (const it of this.items) this.drawItem(it);
    for (const v of this.vis) v.draw(v.t, v.t / v.life);
    for (const l of this.lasers) { const c = l.c, mx = l.x + Math.cos(l.a) * l.len / 2, my = l.y + Math.sin(l.a) * l.len / 2; if (l.t < l.warn) { const k = l.t / l.warn; o.add(K.LASER, mx, my, .1, l.a, l.len / 2, .06 + .05 * Math.sin(this.t * 40), c[0], c[1], c[2], .35 + k * .5, 1); o.add(K.GLOW, l.x, l.y, .2, 0, (1 - k) * 2.6 + .4, (1 - k) * 2.6 + .4, c[0], c[1], c[2], k, 1); } else { const k = l.t - l.warn, f = Math.min(1, k * 9) * clamp((l.warn + l.dur + .25 - l.t) * 5); o.add(K.LASER, mx, my, .1, l.a, l.len / 2, l.wid * 1.9 * f * (1 + Math.sin(this.t * 50) * .06), c[0], c[1], c[2], 1, 1.2); o.add(K.PLASMA, l.x, l.y, .2, 0, l.wid * 3 * f, l.wid * 3 * f, c[0], c[1], c[2], 1, 1); } }
    const F = 1.14 / CELL_FILL; for (let i = 0; i < this.ebn; i++) { const b = this.eb[i], c = b.c; if (b.delay > 0) { if (b.delay < .5) o.add(K.GLOW, b.x, b.y, .2, 0, b.r * 3, b.r * 3, c[0], c[1], c[2], .6 - b.delay, 1); continue; } const s = b.r * F * (b.t < .12 ? 1.9 - b.t * 7.5 : 1), sp = b.k === K.ORB ? 0 : b.k === K.STAR || b.k === K.BIG ? b.spin : b.a; const lw = b.k === K.NEEDLE || b.k === K.KUNAI ? 1.7 : b.k === K.RICE ? 1.35 : 1; o.add(b.k, b.x, b.y, .3, sp, s * lw, s * lw, c[0], c[1], c[2], 1, 1); }
    if (this.gravity.s) g.hole.s = .8; m.end(); u.end(); o.end(); g.text.end();
  }
  private drawEnemy(e: Enemy) {
    const n = e.node; let z = e.z; if (e.ground) { z = this.bd?.groundZ ?? -17; n.position.set(e.gx, e.gy, z); n.scale.setScalar(e.scale * 1.32); n.rotation.set(e.pitch, 0, e.spin); if (e.y < H / 2 && e.y > -H / 2) this.gfx.under.add(K.RETICLE, e.x, e.y, 0, this.t * .8, 1.5 * e.scale, 1.5 * e.scale, 1, .25, .1, .35, .6); } else { n.position.set(e.x, e.y, z); n.scale.setScalar(e.scale); if (!e.parent) n.rotation.set(e.pitch, e.bank, (e.face ? e.rot - UP : e.boss ? 0 : Math.PI) + e.spin); }
    const depth = z < -3 && !e.ground ? smooth(-30, -3, z) : 1; this.gfx.models.addTree(n, { tint: e.tint, flash: e.boss ? Math.min(.07, e.flash * .09) : e.flash * (e.big ? .16 : .6), dissolve: e.dissolve, holo: e.holo, glow: .5 + depth * .5, ...e.look });
    const f = e.def.flame; if (f && !e.ground) { const s = Math.sin(e.rot), c = Math.cos(e.rot), L = f[2] * (1.2 + Math.sin(this.t * 50 + e.gx) * .15) * e.scale; for (const sd of f[0] ? [-1, 1] : [0]) { const lx = sd * f[0] * e.scale, ly = f[1] * e.scale - L * .7; this.gfx.under.add(K.FLAME, e.x + ly * c + lx * s, e.y + ly * s - lx * c, z - .1, e.rot, L, L * .42, 1, .3, .08, .8 * depth, .8); } }
    if (z < -3 && !e.ground && z > -26) this.gfx.under.add(K.RETICLE, e.x, e.y, 0, this.t * 2, 1 + (-z) * .07, 1 + (-z) * .07, 1, .3, .1, .25 * depth, .5);
  }
  private drawItem(it: Item) {
    const o = this.gfx.over; if (it.k === 'M') { const gl = Math.pow(Math.max(0, Math.sin(it.t * 4.2)), 6); o.add(K.BAR, it.x, it.y, .2, 0, .5, .5, 1, .55, .07, 1, .5 + gl); if (gl > .5 && !it.mag) o.add(K.CROSS, it.x + .15, it.y + .12, .25, 0, gl * 1.1, gl * 1.1, 1, .9, .6, gl, 1); return; }
    const k = { P: K.I_P, B: K.I_B, H: K.I_H, S: K.I_S, '1': K.I_1, C: K.I_C }[it.k], c: C3 = { P: [1, .16, .06], B: [.04, .6, 1], H: [.5, .12, 1], S: [.05, .9, .4], '1': [.1, 1, .2], C: [1, .55, .05] }[it.k] as unknown as C3; const s = 1.05 + Math.sin(it.t * 6) * .07; o.add(K.GLOW, it.x, it.y, .1, 0, 1.9, 1.9, c[0], c[1], c[2], .5, 1); o.add(k, it.x, it.y, .2, 0, s, s, c[0], c[1], c[2], 1, 1); this.o.position.set(it.x, it.y, .3); this.o.rotation.set(it.t * 1.7, it.t * 2.3, 0); this.o.scale.setScalar(1.15); this.o.updateMatrix(); this.gfx.models.add('p_cap', this.o.matrix, { tint: new THREE.Color(c[0], c[1], c[2]) });
  }
}
void DEG;
