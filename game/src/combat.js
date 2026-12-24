// Rules both sides share: which action may interrupt which state, what each status does, and how a body reacts to a blow.
import { RED, WHITE, GOLD, CYAN, VIOLET } from './vfx.js';
import { clamp, wrap } from './util.js';

// ---- player state machine.  1: at any time, 'c': once the clip's cancel time has passed, number: after that many seconds, 0: never
const KIND = [[/^(hit|gbreak)/, 'hurt'], [/^(down|roll)$/, 'down'], [/^dash(B)?$|^airDash$/, 'dodge'], [/^(guard|guardHit)$/, 'guard'], [/^(a\d|plunge|airHeavy)$/, 'airAtk'], [/^(jump|fall|land|glide|jumpBig)$/, 'air'], [/^(e|e2|pull|parry|swapIn|swapHit|deflect)$/, 'skill'], [/^climb/, 'climb']];
export const stateOf = (name, clip, dead, air) => { if (dead) return 'dead'; if (!clip) return air ? 'air' : 'idle'; if (clip.cine) return 'ult'; for (const [r, s] of KIND) if (r.test(name)) return s; return clip.stay || clip.invul && clip.cancel >= 9 ? 'scene' : 'attack'; };
export const ALLOW = {
  attack: { idle: 1, attack: 'c', skill: 'c', dodge: .10, guard: 1, hurt: 'c', down: 'c', air: 1, airAtk: 'c' },
  heavy: { idle: 1, attack: 'c', skill: 'c', dodge: 'c', guard: 1, hurt: 'c', down: 'c', air: 1, airAtk: 'c' },
  e: { idle: 1, attack: .10, skill: 'c', dodge: .10, guard: 1, hurt: 'c', down: 'c' },
  r: { idle: 1, attack: 1, skill: 1, dodge: 1, guard: 1, hurt: 'c', down: 'c' },
  dash: { idle: 1, attack: 1, skill: 'c', dodge: 'c', guard: 1, hurt: 'c', down: .34, air: 1, airAtk: 1, climb: 1 },
  jump: { idle: 1, attack: 'c', skill: 'c', dodge: 'c', guard: 1, hurt: 'c', down: 'c', air: 0, climb: 1 },
  guard: { idle: 1, attack: .12, skill: 'c', dodge: 'c', hurt: 'c', down: 'c' },
  swap: { idle: 1, attack: 1, skill: 1, dodge: 1, guard: 1, hurt: 'c', down: 'c', air: 1, airAtk: 1 },
};
export const may = (act, st, c, t) => { const v = ALLOW[act][st]; if (!v) return false; if (v === 1) return st !== 'skill' || !c?.invul || t >= c.cancel; return t >= (v === 'c' ? c?.cancel ?? 0 : v); };

// ---- statuses left on enemies: n stacks for t seconds
export const STATUS = {
  seal: { name: '봉인', t: 7, max: 5, c: '#ff4a5c', col: RED }, slow: { name: '감속', t: 4, max: 1, c: '#7fe3ff', col: CYAN }, echo: { name: '잔향', t: 6, max: 5, c: '#9dffb0', col: { c: [.12, 1, .30], h: [.80, 1, .82], k: .25 } },
  crush: { name: '수압', t: 6, max: 3, c: '#6fa0ff', col: { c: [.06, .30, 1], h: [.72, .88, 1], k: .3 } }, shock: { name: '감전', t: 5, max: 3, c: '#ffd45a', col: GOLD }, light: { name: '광휘', t: 7, max: 4, c: '#fff0c0', col: { c: [1, .80, .45], h: [1, 1, .95], k: 0 } },
};
// two different marks on one body ring together
export const RESONANCE = { 'seal+slow': '정지된 자물쇠', 'echo+seal': '붉은 메아리', 'crush+seal': '가라앉는 문', 'seal+shock': '불꽃 자물쇠', 'light+seal': '여명의 열쇠', 'echo+slow': '되감긴 숲', 'crush+slow': '멈춘 파도', 'shock+slow': '정지 전류', 'light+slow': '새벽 네 시', 'crush+echo': '물속의 노래', 'echo+shock': '뇌명', 'echo+light': '빛의 기억', 'crush+shock': '감전 해류', 'crush+light': '해돋이', 'light+shock': '섬광' };

// which way a blow lands, seen from the body: front, back, left, right
export const side = (yaw, dx, dz) => { const a = wrap(Math.atan2(dx, dz) - yaw), q = Math.abs(a); return q < .8 ? 'F' : q > 2.35 ? 'B' : a > 0 ? 'L' : 'R'; };

// mixed into every enemy
export const Body = {
  mark(k, n = 1, by) {
    const S = STATUS[k]; if (!S || this.dead) return; const m = this.st ??= {}; for (const o in m) if (o !== k && m[o].by !== by && !this.resT) { const key = [k, o].sort().join('+'); this.resT = 5; this.ring_ = { name: RESONANCE[key], by, k, o, t: .18 }; delete m[o]; break; }
    const q = m[k] ??= { n: 0, t: 0, d: 0 }; q.n = Math.min(S.max, q.n + n); q.t = S.t; q.by = by; q.pow = by?.pow ?? 1;
    if (k === 'seal' && q.n >= S.max) { delete m.seal; this.locked = this.o.elite || !this.o.hp ? .7 : 1.8; const p = this.at(0, 1.2, 0); this.fx.ring(p, 2.2, .5, RED, 'cam'); this.fx.flare(p, 6, .3, RED); this.g.vfx.sigil(this.pos, 2.0 * Math.max(.7, this.k), 1.2, RED, 0); this.g.audio.play('lock', this.pos); this.harm(1500 * q.pow, 14); }
  },
  harm(d, post = 0) { d = Math.round(d); this.g.hud.num(this.at(0, 2, 0), d, 's'); this.hurt(d, post, { quiet: 1 }); },
  has(k) { return this.st?.[k]?.n ?? 0; },
  // counts the statuses down and returns how much time passes for this body
  tick(dt) {
    let k = 1; if (this.resT > 0) this.resT = Math.max(0, this.resT - dt); const R = this.ring_; if (R && (R.t -= dt) <= 0) { this.ring_ = null; this.resonate(R); }
    const m = this.st; if (m) for (const n in m) { const q = m[n]; if ((q.t -= dt) <= 0) { delete m[n]; continue; } if (n === 'slow') k = Math.min(k, this.o.elite || !this.o.hp ? .72 : .42); if (n === 'echo' && !this.dead && (q.d -= dt) <= 0) { q.d = .8; this.harm(130 * q.n * q.pow); } if (n === 'shock' && !this.dead && (q.d -= dt) <= 0) { q.d = 1.3; this.g.chain?.(this, 160 * q.n * q.pow); } }
    if (this.locked > 0) { this.locked -= dt; k = 0.02; } return dt * k;
  },
  resonate(R) { if (this.dead) return; const a = STATUS[R.k].col, b = STATUS[R.o].col, p = this.at(0, 1.2, 0), f = this.g.vfx; f.ring(p, 3.4, .6, a, 'cam'); f.ring(p, 2.4, .45, b, 'cam'); f.flare(p, 9, .4, a); f.sparks(p, 40, 11, { c: b.c.map(v => v * 3), h: a.h.map(v => v * 3) }); f.sigil(this.pos, 2.6, 1, a, 3); this.g.hud.toast(R.name ?? '공명'); this.g.audio.play('reso', this.pos); this.harm(3200 * (R.by?.pow ?? 1) * (1 + (R.by?.X?.reso ?? 0)), 22);
    // what the second voice adds: slow holds, echo mends, crush covers, shock runs on, light feeds
    const has = k => R.k === k || R.o === k, P = this.g.party, mine = R.by && !R.by.remote; if (has('slow')) this.locked = Math.max(this.locked ?? 0, this.o.elite || !this.o.hp ? .5 : 1.4); if (mine && has('echo')) P?.heal(.04); if (mine && has('crush')) P?.shield(Math.round(R.by.maxHp * .07)); if (has('shock')) this.g.chain?.(this, 900 * (R.by?.pow ?? 1)); if (mine && has('light')) for (const q of P?.alive ?? []) q.energy = Math.min(100, q.energy + 7);
    R.by && (R.by.energy = Math.min(100, R.by.energy + 8)); this.g.party?.onResonance?.(R); },
};
