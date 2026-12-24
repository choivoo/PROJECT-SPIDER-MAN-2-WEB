import { persist, save } from '../core/save';
import type { Script } from '../core/util';
import type { BackdropId } from '../render/backdrops';
import { BOSSES } from './bosses';
import type { ModDef } from './mods';
import { MODS } from './mods';
import { endlessWave, playWaves, STAGES } from './stages';
import type { World } from './world';

/** 디렉터가 UI 에 요청하는 화면. done() 이 불릴 때까지 스크립트가 기다린다 */
export interface Flow {
  stageResult(w: World, r: StageResult, done: () => void): void;
  pickMod(w: World, opts: ModDef[], done: (id: string) => void): void;
  ending(w: World, done: () => void): void;
  finish(w: World, win: boolean): void;
  unlock(id: string, n?: number): void;
}
export interface StageResult { name: string; kill: number; graze: number; medals: number; perfect: number; deaths: number; bombs: number; combo: number; bonus: number; rank: string }
const talk = function* (w: World, lines: [string, string][]): Script { for (const [a, b] of lines) { w.hud.radio(a, b); yield 3.4; } };

function* warp(w: World, bg: BackdropId, dim: number, scroll: number): Script {
  const g = w.gfx; w.clearing = true; g.warpT = 1; w.scrollT = 90; w.sfx.play('warp'); for (const p of w.players) p.enter = 0; for (let i = 0; i < 34; i++) { for (const p of w.players) if (p.active) p.y += .1 + i * .035; yield .03; } g.fadeT = 0; yield .4;
  w.setBackdrop(bg, dim); w.scrollV = 70; w.scrollT = scroll; for (const p of w.players) { p.y = -20; p.enter = 1.2; p.inv = 3; } g.warp = 1; g.warpT = 0; g.fadeT = 1; w.shots.length = 0; w.clearing = false; yield .2;
}
export function* boss(w: World, i: number, talkLine?: [string, string]): Script {
  const def = BOSSES[i]; w.sfx.music(null, 1.2); w.hud.warning(def.name, def.sub); w.sfx.play('siren'); if (talkLine) w.hud.radio(...talkLine); yield 2.6; w.sfx.music(i === 5 ? 'final' : 'boss', .1); const e = w.spawnBoss(def); w.gfx.zoomT = i === 5 ? 1.05 : 1.02; yield () => !e.alive && e.gone; w.gfx.zoomT = 1; w.gfx.hole.s = 0; w.gravity.s = 0; save.stats.bosses++; yield 1.8;
}
export const rollMods = (w: World, n = 3) => { const pool = MODS.filter(m => w.has(m.id) < m.max && !(w.flags.has('nobomb') && m.id === 'bay')); w.rng.shuffle(pool); const out: ModDef[] = []; for (const m of pool) { if (out.length >= n) break; if (m.rare && w.rng.next() < .45) continue; out.push(m); } return out.length >= n ? out : pool.slice(0, n); };
export function applyMod(w: World, id: string) { w.mods[id] = w.has(id) + 1; if (id === 'bay') for (const p of w.players) p.bombs += 2; if (id === 'life') for (const p of w.players) if (!p.out) p.lives++; if (id === 'nano') for (const p of w.players) p.shield = true; }
function* pick(w: World, f: Flow): Script { const o = rollMods(w); if (!o.length) return; let ok = false; f.pickMod(w, o, id => { applyMod(w, id); ok = true; w.sfx.play('power'); }); yield () => ok; }
const snap = (w: World) => ({ ...w.st, combo: 0 });
function rate(w: World, name: string, a: ReturnType<typeof snap>): StageResult { const s = w.st; const kill = Math.min(1, (s.kills - a.kills) / Math.max(1, s.spawned - a.spawned)); const deaths = s.deaths - a.deaths, bombs = s.bombs - a.bombs, graze = s.graze - a.graze, medals = s.medals - a.medals, perfect = s.perfect - a.perfect; const pts = kill * 50 + Math.min(20, graze / 12) + Math.min(20, perfect * 1.2) + (deaths === 0 ? 20 : 10 - deaths * 9) - bombs; const rank = pts >= 86 && deaths === 0 ? 'S' : pts >= 70 ? 'A' : pts >= 48 ? 'B' : 'C'; const bonus = Math.round((kill * 30000 + graze * 100 + medals * 150 + perfect * 1000 + (deaths === 0 ? 30000 : 0)) * (rank === 'S' ? 2 : 1) / 100) * 100; return { name, kill, graze, medals, perfect, deaths, bombs, combo: w.maxCombo, bonus, rank }; }

/** 진행 각본에서 예외가 나면 각본만 끝나 적이 영영 나오지 않는다. 현재 스테이지부터 다시 이어 간다 */
export function* guard(w: World, make: () => Script): Script {
  for (let n = 0; ; n++) try { return yield* make(); } catch (e) { console.error(e); if (n >= 3) throw e; w.cfg = { ...w.cfg, stage: w.stage || w.cfg.stage }; w.clearing = false; w.boss = null; w.enemies.length = 0; w.gfx.fadeT = 1; w.gfx.warpT = 0; w.hud.boss(null); w.hud.toast('신호 복구, 작전 재개', 'warn'); yield .5; }
}
export function* story(w: World, f: Flow): Script {
  let first = true; const start = w.cfg.stage; let from = start - 1;
  for (let loop = w.loop; ; loop++, from = 0) {
    w.loop = loop;
    for (let i = from; i < 6; i++) {
      const s = STAGES[i]; w.stage = s.id; w.hpMul = [1, 1.3, 1.6, 1.95, 2.3, 2.6][i];
      if (first) { w.setBackdrop(s.bg, s.dim); w.scrollT = w.scrollV = s.scroll; w.gfx.fadeT = 1; first = false; yield .3; } else yield* warp(w, s.bg, s.dim, s.scroll);
      if (s.id > save.maxStage) { save.maxStage = s.id; persist(); }
      const a = snap(w); w.sfx.music('s' + s.id, .8); w.hud.banner(s.name, `STAGE ${loop ? loop + 1 + '-' : ''}${s.id}  ${s.en}`, 'stage'); yield 1.3; w.run(talk(w, s.intro)); yield .5;
      yield* playWaves(w, s); yield* boss(w, i, s.bossTalk);
      w.clearing = true; w.clearBullets(false); f.unlock('stage' + s.id); w.sfx.music('clear', .2); w.hud.radio(...s.clear); yield 1.2;
      const r = rate(w, s.name, a); w.addScore(r.bonus / w.d.score); if (r.rank === 'S') f.unlock('rankS'); if (r.deaths === 0) f.unlock('nodeath'); if (r.bombs === 0) f.unlock('nobomb'); let ok = false; f.stageResult(w, r, () => (ok = true)); yield () => ok;
      if (i < 5) yield* pick(w, f);
    }
    // 엔딩: 블랙홀 너머 1945년의 새벽
    f.unlock('clear'); if (loop) f.unlock('loop2'); if (w.cfg.diff >= 2) f.unlock('ace'); if (w.cfg.diff >= 3) f.unlock('legend'); if (start === 1 && w.continues === 3 && w.cfg.diff >= 1) f.unlock('onecc'); save.cleared++; persist();
    const g = w.gfx; w.sfx.music(null, 2); g.warpT = 1; w.scrollT = 90; w.sfx.play('warp'); yield 1; g.flash(1); g.fadeT = 0; yield .5; w.setBackdrop('dawn', 0); w.scrollV = w.scrollT = 6; g.warp = 0; g.warpT = 0; for (const p of w.players) { p.y = -18; p.enter = 2; p.x = w.cfg.coop ? (p.i ? 3 : -3) : 0; } g.fadeT = 1; g.flash(1); w.sfx.music('ending', 1); yield 2.5; let go = false; f.ending(w, () => (go = true)); yield () => go; w.clearing = true;
  }
}
export function* bossRush(w: World, f: Flow): Script {
  const order: number[] = [0, 1, 2, 3, 4, 5]; let first = true; w.run((function* () { yield .5; for (const p of w.players) p.hyper = .5; })());
  for (const i of order) { const s = STAGES[i]; w.stage = s.id; w.hpMul = 1.5; if (first) { w.setBackdrop(s.bg, s.dim); w.scrollT = w.scrollV = s.scroll; w.gfx.fadeT = 1; first = false; yield .3; } else yield* warp(w, s.bg, s.dim, s.scroll); w.hud.banner(`라운드 ${i + 1}`, 'BOSS RUSH', 'stage'); yield 2; yield* boss(w, i); w.clearing = true; yield 1.2; if (i < 5) { yield* pick(w, f); } w.clearing = false; }
  f.unlock('rush'); w.clearing = true; yield 1; f.finish(w, true);
}
export function* endless(w: World, f: Flow): Script {
  const bgs = [...STAGES]; let bag: number[] = [], prev = -1; for (let lv = 1; ; lv++) {
    const s = bgs[Math.floor((lv - 1) / 5) % 6]; w.hpMul = 1 + lv * .13; w.d.sp += .006; w.d.n += .014; w.stage = s.id;
    if ((lv - 1) % 5 === 0) { if (lv === 1) { w.setBackdrop(s.bg, s.dim); w.scrollT = w.scrollV = s.scroll; w.gfx.fadeT = 1; yield .3; } else yield* warp(w, s.bg, s.dim, s.scroll); w.sfx.music('s' + s.id, .8); }
    w.prog = ((lv - 1) % 5) / 5; w.hud.banner(`웨이브 ${lv}`, w.cfg.mode === 'daily' ? '오늘의 도전' : 'ENDLESS', 'wave'); yield 1.8; yield* endlessWave(w, lv); if (lv >= 10) f.unlock('wave10'); if (lv >= 25) f.unlock('wave25');
    if (lv % 5 === 0) { if (!bag.length) { bag = w.rng.shuffle([0, 1, 2, 3, 4, 5]); if (bag[bag.length - 1] === prev) bag.reverse(); } prev = bag.pop()!; yield* boss(w, prev); w.clearing = true; yield 1; yield* pick(w, f); w.clearing = false; w.sfx.music('s' + s.id, .8); } else if (lv % 5 === 2 || lv === 1) { w.clearing = true; yield .8; yield* pick(w, f); w.clearing = false; } yield .8; w.st.bombs += 0; (w as World & { wave?: number }).wave = lv;
  }
}
/** 일일 도전 규칙 */
export const DAILY: { id: string; name: string; desc: string; mul: number }[] = [
  { id: 'fast', name: '고속 탄막', desc: '적 탄속 +20%', mul: 1.3 }, { id: 'dense', name: '탄막 과잉', desc: '적 탄 수 +25%', mul: 1.3 }, { id: 'tough', name: '강화 장갑', desc: '적 내구도 +30%', mul: 1.2 },
  { id: 'nobomb', name: '폭탄 금지', desc: '폭탄을 쓸 수 없습니다', mul: 1.4 }, { id: 'onelife', name: '단 한 번', desc: '잔기 1기로 시작합니다', mul: 1.6 }, { id: 'hyperdrive', name: '하이퍼 과부하', desc: '하이퍼 게이지가 가득 찬 채 출격', mul: 1 },
];
