import { rnd, TAU, type Script } from '../core/util';
import { W } from '../render/gfx';
import type { BackdropId } from '../render/backdrops';
import { spawn, stream } from './enemies';
import { DOWN, type Enemy, type World } from './world';

type O = Partial<Enemy>;
const top = (w: World) => w.gfx.viewTop + 2;
/** 전투 평면 좌표로 지정한 지상(저고도) 유닛 배치 */
function low(w: World, type: string, x: number, dy = 0, o: O = {}) { const c = w.gfx.camera.position, z = w.bd?.groundZ ?? -17, t = c.z / (c.z - z), y = top(w) + dy; const e = spawn(w, type, x, y, o); e.gx = c.x + (x - c.x) / t; e.gy = c.y + (y - c.y) / t; e.x = x; e.y = y; return e; }

/** 웨이브 카드. 스토리는 순서대로, 무한 모드는 무작위로 조합해 쓴다 */
export const WAVE: Record<string, (w: World, t: string, s: number) => Script> = {
  *sine(w, t, s) { yield* stream(w, t, 7, .24, () => [s * 4.6, top(w), { sp: 8.5, data: { amp: s * 7, f: 2.2 } }]); },
  *twin(w, t) { w.run(stream(w, t, 6, .26, () => [-6, top(w), { sp: 9, data: { amp: 5, f: 2 } }])); yield* stream(w, t, 6, .26, () => [6, top(w), { sp: 9, data: { amp: -5, f: 2 } }]); },
  *vee(w, t, s) { yield* stream(w, t, 5, 0, i => { const k = i - 2; return [k * 2.6 + s * 1.5, top(w) + Math.abs(k) * 1.5, { sp: 8.6, data: { d: .7 + Math.abs(k) * .15 } }]; }); yield .1; },
  *deep(w, t) { yield* stream(w, t, 5, .16, i => [(i - 2) * 3.3, 8.5 - Math.abs(i - 2) * 1.2, { z: -32, a: DOWN, sp: 0 }]); },
  *arc(w, t, s) { yield* stream(w, t, 6, .22, () => [-s * (W / 2 + 2), 11, { a: s > 0 ? -.25 : Math.PI + .25, sp: 11, turn: -s * .85 }]); },
  *cross(w, t) { w.run(stream(w, t, 5, .26, () => [-W / 2 - 2, 12, { a: -.6, sp: 10.5, turn: -.25 }])); yield* stream(w, t, 5, .26, () => [W / 2 + 2, 12, { a: Math.PI + .6, sp: 10.5, turn: .25 }]); },
  *rain(w, t) { yield* stream(w, t, 11, .17, () => [rnd(-7.6, 7.6), top(w), { sp: rnd(8, 12) }]); },
  *wall(w, t, s) { const gap = Math.floor(rnd(1, 6)); yield* stream(w, t, 8, 0, i => [(i - 3.5) * 2.25, top(w) + (i === gap ? 9 : 0) + i * s * .2, { sp: 5.6 }]); yield .1; },
  *halo(w, t) { yield* stream(w, t, 8, .08, i => { const a = i / 8 * TAU; return [Math.cos(a) * 5.4, 6 + Math.sin(a) * 4.6, { z: -34, a: DOWN, sp: 0 }]; }); },
  *pincer(w, t) { yield* stream(w, t, 8, .2, i => { const s = i % 2 ? 1 : -1; return [s * (W / 2 + 1.5), 9 - i * .9, { a: s > 0 ? Math.PI : 0, sp: 5 }]; }); },
  *turrets(w) { for (const [x, d] of [[-6, 0], [5.5, 1.5], [0, 5], [-7, 8], [7, 8]] as const) low(w, 'turret', x, d); yield .1; },
  *tanks(w, _t, s) { for (let i = 0; i < 5; i++) low(w, 'tank', s * (-7 + i * 1.7), i * 1.7, { data: { vx: s * 1.4 }, spin: s * -.9 }); yield .1; },
  *mines(w) { yield* stream(w, 'mine', 9, .3, i => [((i * 3.7) % 15) - 7.3, top(w), { sp: 4.2 }]); },
  *rocks(w, _t, s) { yield* stream(w, 'rock', 9, .36, i => { const sc = rnd(.8, 1.9); return [rnd(-8, 8), top(w), { sp: rnd(4, 7.5), a: DOWN + s * rnd(-.05, .25), scale: sc, hp: 55 * sc * w.hpMul * w.d.hp, data: { w: rnd(-1.5, 1.5) }, ...(i % 4 === 0 ? { medals: 3 } : {}) } as O]; }); },
  *spinners(w) { yield* stream(w, 'spinner', 3, .5, i => [(i - 1) * 5.4, top(w), { data: { hx: (i - 1) * 5.4, hy: i === 1 ? 6.4 : 9.4, n: 4 } }]); },
  *gun(w, _t, s) { spawn(w, 'gunship', s * 4, 7, { z: -34, data: { hx: s * 3.6, hy: 8 } }); yield .1; },
  *gun2(w) { spawn(w, 'gunship', -4.6, 8, { z: -34, data: { hx: -4.6, hy: 8.8 } }); yield .7; spawn(w, 'gunship', 4.6, 8, { z: -34, data: { hx: 4.6, hy: 7.2 } }); },
  *bomb(w, _t, s) { spawn(w, 'bomber', s * 2, 9, { z: -36, data: { hx: s * 2 } }); yield .1; },
  *sent(w, _t, s) { spawn(w, 'sentinel', -5.5, top(w), { data: { hx: -5.5, hy: 10 } }); yield .8; spawn(w, 'sentinel', 5.5, top(w), { data: { hx: 5.5, hy: 10, aim: s > 0 ? 1 : 0 } }); },
  *sent3(w) { for (let i = 0; i < 3; i++) { spawn(w, 'sentinel', (i - 1) * 5.2, 10, { z: -30, data: { hx: (i - 1) * 5.2, hy: i === 1 ? 11.2 : 9.6, stay: 1 } }); yield .55; } },
  *mantas(w, _t, s) { yield* stream(w, 'manta', 3, .9, i => [(i - 1) * 5 * s, top(w), { data: { s } }]); },
  *snake(w, t, s) { yield* stream(w, t, 11, .17, () => [0, top(w), { sp: 7.2, data: { amp: s * 11, f: 1.7 } }]); },
  *box(w, t, s) { yield* stream(w, t, 12, 0, i => { const c = i % 4, r = Math.floor(i / 4); return [(c - 1.5) * 3.6 + (r % 2 ? .9 : -.9) * s, top(w) + r * 2.6, { sp: 5.2 }]; }); yield .1; },
  *gold(w, _t, s) { w.hud.toast('보급 수송대 포착', 'good'); yield* stream(w, 'pod', 6, .34, i => [s * (-6 + i * 2.4), top(w) + (i % 2) * 1.2, { medals: 7 }]); },
  *pod(w, t, s) { spawn(w, 'pod', s * 3, top(w), { drop: (t && t.length === 1 ? t : 'P') as Enemy['drop'] }); yield .1; },
};
const waitClear = (w: World, max: number) => { let t0 = -1; return () => { if (t0 < 0) t0 = w.t; return w.t - t0 > max || !w.enemies.some(e => !e.ground); }; };

/** [웨이브, 적 종류, 좌우, 다음까지 대기(초)] */
type Card = [string, string, number, number];
export interface StageDef { id: number; name: string; en: string; bg: BackdropId; dim: number; scroll: number; len: number; intro: [string, string][]; mid: string; midDrop: ('P' | 'B' | 'H' | 'S')[]; a: Card[]; b: Card[]; c: Card[]; bossTalk: [string, string]; clear: [string, string] }
const SK = '관제 하늘';
export const STAGES: StageDef[] = [
  { id: 1, name: '네온 서울', en: 'NEON SEOUL 2145', bg: 'city', dim: .52, scroll: 9, len: 118, mid: 'bomber', midDrop: ['P', 'B'],
    intro: [[SK, '1945년, 폭풍 속으로 사라진 편대가 있었어.'], [SK, '200년이 지난 오늘, 그들의 신호가 블랙홀에서 잡혔다. 이륙해.']],
    a: [['sine', 'drone', 1, 2.6], ['sine', 'drone', -1, 2.4], ['pod', 'P', 1, 1.4], ['vee', 'fighter', 0, 3], ['turrets', '', 1, 2.4], ['arc', 'drone', 1, 2], ['arc', 'drone', -1, 2.6], ['deep', 'fighter', 1, 3.2], ['pod', 'P', -1, .8], ['gun', '', 1, 4.5], ['rain', 'drone', 1, 3]],
    b: [['tanks', '', 1, 1.6], ['cross', 'drone', 1, 2.6], ['pod', 'P', -1, .5], ['pincer', 'dart', 1, 3], ['gun2', '', 1, 5], ['tanks', '', -1, 1], ['vee', 'fighter', 1, 2], ['vee', 'fighter', -1, 2.6], ['pod', 'S', 1, .5], ['halo', 'drone', 1, 3], ['rain', 'dart', 1, 3]],
    c: [['box', 'drone', 1, 2.8], ['tanks', '', 1, .6], ['snake', 'fighter', 1, 3.2], ['gold', '', 1, 2.4], ['spinners', '', 1, 3.2], ['pod', 'H', 1, .5], ['pincer', 'fighter', 1, 2.6], ['gun', '', -1, 2.4], ['rain', 'drone', 1, 3]],
    bossTalk: [SK, '해태 방위망이 우리를 적으로 보고 있어! 누군가 시스템을 장악했어.'], clear: [SK, '도시는 지켰다. 신호는 하늘 위, 궤도 엘리베이터를 가리켜.'] },
  { id: 2, name: '궤도 엘리베이터', en: 'STAIRWAY TO ORBIT', bg: 'strato', dim: .46, scroll: 13, len: 122, mid: 'cruiser', midDrop: ['P', 'H'],
    intro: [[SK, '고도 3만. 엘리베이터를 따라 곧장 올라가.'], [SK, '점거당한 전함이 케이블을 지키고 있어.']],
    a: [['twin', 'drone', 1, 3], ['deep', 'fighter', 1, 2.6], ['pod', 'P', 1, .8], ['spinners', '', 1, 4], ['cross', 'fighter', 1, 3], ['sent', '', 1, 4], ['pod', 'B', -1, .8], ['pincer', 'dart', 1, 2.6], ['turrets', '', 1, 2], ['wall', 'drone', 1, 3]],
    b: [['gun2', '', 1, 3.5], ['sine', 'fighter', 1, 2.6], ['pod', 'P', 1, .8], ['halo', 'dart', 1, 3], ['bomb', '', -1, 4], ['arc', 'fighter', 1, 2.2], ['arc', 'fighter', -1, 2.8], ['pod', 'S', -1, .5], ['spinners', '', 1, 3.6], ['rain', 'dart', 1, 3]],
    c: [['snake', 'dart', -1, 2.6], ['box', 'fighter', 1, 3], ['sent3', '', 1, 3.6], ['gold', '', -1, 2.2], ['pod', 'P', 1, .5], ['cross', 'dart', 1, 2.6], ['gun2', '', 1, 3.6], ['wall', 'fighter', -1, 2.4], ['deep', 'fighter', 1, 2.6]],
    bossTalk: [SK, '거대 열원 상승 중! 리바이어던이야. 함포부터 부숴!'], clear: [SK, '대기권을 벗어난다. 이제 하늘이 검은색이야.'] },
  { id: 3, name: '저궤도', en: 'LOW EARTH ORBIT', bg: 'orbit', dim: .28, scroll: 11, len: 124, mid: 'raider', midDrop: ['P', 'B', 'S'],
    intro: [[SK, '여기서 보면 전선도 국경도 없는데 말이지.'], [SK, '감시 위성 파놉티콘이 우리 궤도를 막고 있어.']],
    a: [['vee', 'fighter', 0, 2.2], ['mines', '', 1, 3], ['pod', 'P', 1, .8], ['sent3', '', 1, 5], ['cross', 'drone', 1, 2.4], ['deep', 'crystal', 1, 3], ['gun', '', -1, 3], ['pod', 'H', 1, .5], ['pincer', 'dart', 1, 2.8], ['wall', 'fighter', -1, 3]],
    b: [['spinners', '', 1, 2.6], ['twin', 'fighter', 1, 3.4], ['pod', 'P', -1, .8], ['sent', '', 1, 4], ['halo', 'crystal', 1, 3.4], ['gun2', '', 1, 4], ['mines', '', 1, 1.4], ['arc', 'fighter', 1, 2], ['pod', 'S', 1, .5], ['rain', 'dart', 1, 2.6], ['bomb', '', 1, 4]],
    c: [['box', 'crystal', 1, 3], ['mines', '', -1, 1.2], ['snake', 'fighter', 1, 2.8], ['gold', '', 1, 2.2], ['sent3', '', 1, 3.4], ['pod', 'B', 1, .5], ['cross', 'crystal', 1, 2.6], ['mantas', '', 1, 3], ['halo', 'dart', 1, 3]],
    bossTalk: [SK, '눈을 떴어… 놈이 우리를 보고 있어!'], clear: [SK, '신호 재포착. 소행성대 너머에서 온다.'] },
  { id: 4, name: '소행성 성운', en: 'THE EMERALD BELT', bg: 'belt', dim: .26, scroll: 10, len: 126, mid: 'cruiser', midDrop: ['P', 'B', 'H'],
    intro: [[SK, '생체 반응이 너무 많아. 기계가 아니라… 둥지야.'], [SK, '암석 뒤를 조심해.']],
    a: [['rocks', '', 1, 3], ['deep', 'crystal', 1, 2.4], ['pod', 'P', 1, .8], ['mantas', '', 1, 4.5], ['cross', 'crystal', 1, 2.8], ['rocks', '', -1, 1.4], ['pincer', 'dart', 1, 3], ['pod', 'B', -1, .6], ['spinners', '', 1, 3.4], ['halo', 'crystal', 1, 3]],
    b: [['mantas', '', -1, 3.4], ['rocks', '', 1, 1.6], ['sent3', '', 1, 4.4], ['pod', 'P', 1, .8], ['twin', 'crystal', 1, 3.2], ['bomb', '', 1, 3.6], ['mines', '', 1, 1.8], ['pod', 'S', -1, .5], ['wall', 'crystal', 1, 2.8], ['rain', 'dart', 1, 2.4], ['mantas', '', 1, 4]],
    c: [['snake', 'crystal', 1, 2.6], ['rocks', '', 1, 1.4], ['box', 'dart', -1, 2.8], ['gold', '', -1, 2.2], ['mantas', '', 1, 2.8], ['pod', 'P', 1, .5], ['spinners', '', 1, 2.6], ['halo', 'crystal', 1, 2.4], ['gun2', '', 1, 4]],
    bossTalk: [SK, '여왕이다! 날개를 펴기 전에 끝내!'], clear: [SK, '별빛이 휘고 있어. 저게… 블랙홀이구나.'] },
  { id: 5, name: '강착원반', en: 'ACCRETION DISK', bg: 'disk', dim: .42, scroll: 15, len: 128, mid: 'raider', midDrop: ['P', 'B', 'S', 'H'],
    intro: [[SK, '시간이 느려지고 있어. 여기 1분이 지구의 1년이야.'], ['???', '…여기는… 제45편대… 아직… 비행 중이다…']],
    a: [['cross', 'fighter', 1, 2.4], ['mantas', '', 1, 3.6], ['pod', 'P', 1, .8], ['deep', 'zero', 1, 2.8], ['sent3', '', 1, 4], ['pincer', 'dart', 1, 2.2], ['gun2', '', 1, 3.6], ['pod', 'B', -1, .6], ['halo', 'crystal', 1, 2.8], ['vee', 'zero', 1, 2.4]],
    b: [['bomb', '', 1, 2], ['twin', 'fighter', 1, 3], ['pod', 'P', -1, .8], ['spinners', '', 1, 3], ['mantas', '', -1, 3], ['rocks', '', 1, 2], ['sent', '', 1, 3], ['pod', 'S', 1, .5], ['wall', 'zero', -1, 2.6], ['rain', 'dart', 1, 2], ['gun2', '', 1, 4.4]],
    c: [['snake', 'zero', 1, 2.6], ['box', 'crystal', 1, 2.6], ['mantas', '', -1, 2.6], ['gold', '', 1, 2.2], ['sent3', '', 1, 3], ['pod', 'H', -1, .5], ['twin', 'zero', 1, 2.6], ['bomb', '', -1, 2.6], ['halo', 'zero', 1, 3]],
    bossTalk: ['카이로스', '돌아가라. 이 너머에는 아직 끝나지 않은 하루가 있다.'], clear: [SK, '통신이… 끊긴다… 꼭… 돌아와…'] },
  { id: 6, name: '사건의 지평선', en: 'EVENT HORIZON', bg: 'inner', dim: .36, scroll: 17, len: 120, mid: 'raider', midDrop: ['P', 'B', 'S', 'H'],
    intro: [['???', '여기는 매일이 같은 날이다. 1945년의 그날.'], ['???', '우리를 멈춰 다오. 아니면, 너도 여기 남아라.']],
    a: [['vee', 'zero', 0, 1.8], ['cross', 'zero', 1, 2.4], ['pod', 'P', 1, .8], ['mantas', '', 1, 3], ['sent3', '', 1, 3.6], ['halo', 'zero', 1, 2.6], ['pincer', 'dart', 1, 2], ['pod', 'B', -1, .6], ['spinners', '', 1, 2.6], ['twin', 'crystal', 1, 2.8]],
    b: [['gun2', '', 1, 2.6], ['wall', 'zero', 1, 2.4], ['pod', 'P', -1, .8], ['bomb', '', -1, 2.6], ['deep', 'zero', 1, 2], ['mantas', '', -1, 2.6], ['pod', 'S', 1, .5], ['sent', '', 1, 2.6], ['rain', 'dart', 1, 2], ['twin', 'zero', 1, 3], ['pod', 'H', 1, 2]],
    c: [['box', 'zero', 1, 2.6], ['spinners', '', 1, 2.4], ['snake', 'zero', -1, 2.4], ['gold', '', 1, 2.2], ['mantas', '', 1, 2.4], ['pod', 'S', 1, .5], ['sent3', '', 1, 2.8], ['cross', 'zero', 1, 2], ['gun2', '', 1, 3], ['rain', 'zero', 1, 3]],
    bossTalk: ['???', '보이는가. 이것이 우리가 삼킨, 우리를 삼킨 하루다.'], clear: ['제45편대', '…고맙다. 이제 새벽이 보인다.'] },
];

export function* playWaves(w: World, s: StageDef): Script {
  const tick = (function* (): Script { for (;;) { w.prog = Math.min(1, w.prog + .1 / s.len); yield .1; } })(); const c = w.run(tick);
  for (const [k, t, d, wait] of s.a) { w.run(WAVE[k](w, t, d)); yield wait / Math.sqrt(w.d.rate); }
  yield waitClear(w, 6); w.hud.toast('대형 기체 접근', 'warn'); w.sfx.play('alarm', .5); yield 1;
  const m = spawn(w, s.mid, 0, 9, { z: -40 }); m.medals = 14; m.onKill = () => { s.midDrop.forEach((d, i) => w.item(d, m.x + (i - 1) * 1.6, m.y)); w.gfx.flash(.4); w.slow = .5; }; yield () => !m.alive || m.gone; yield 1.4;
  for (const [k, t, d, wait] of s.b) { w.run(WAVE[k](w, t, d)); yield wait / Math.sqrt(w.d.rate); }
  yield waitClear(w, 6); w.hud.toast('적 증원 접근', 'warn'); w.sfx.play('alarm', .4); yield .8;
  for (const [k, t, d, wait] of s.c) { w.run(WAVE[k](w, t, d)); yield wait / Math.sqrt(w.d.rate); }
  yield waitClear(w, 7); c.done = true;
}
/** 무한 모드용 웨이브 추첨 */
const POOL: [string, string[], number][] = [['sine', ['drone', 'fighter'], 1], ['twin', ['drone', 'fighter', 'crystal'], 2], ['vee', ['fighter', 'zero'], 1], ['deep', ['fighter', 'crystal', 'zero'], 1], ['arc', ['drone', 'fighter'], 1], ['cross', ['drone', 'crystal', 'zero'], 1], ['rain', ['drone', 'dart'], 1], ['wall', ['drone', 'fighter', 'zero'], 2], ['halo', ['drone', 'crystal', 'dart'], 2], ['pincer', ['dart'], 1], ['turrets', [''], 1], ['tanks', [''], 1], ['mines', [''], 2], ['rocks', [''], 1], ['spinners', [''], 2], ['gun', [''], 2], ['gun2', [''], 4], ['bomb', [''], 3], ['sent', [''], 3], ['sent3', [''], 5], ['mantas', [''], 4], ['snake', ['drone', 'fighter', 'crystal', 'zero'], 2], ['box', ['drone', 'fighter', 'crystal'], 3], ['gold', [''], 3]];
export function* endlessWave(w: World, lv: number): Script { const n = 3 + Math.min(5, Math.floor(lv / 2)); const pool = POOL.filter(p => p[2] <= lv + 1); for (let i = 0; i < n; i++) { const [k, ts] = w.rng.pick(pool); w.run(WAVE[k](w, w.rng.pick(ts), w.rng.next() < .5 ? 1 : -1)); if (i === 1) w.run(WAVE.pod(w, lv % 4 === 0 ? 'B' : lv % 3 === 0 ? 'S' : 'P', w.rng.next() < .5 ? 1 : -1)); yield Math.max(1.4, 3.2 - lv * .1); } yield waitClear(w, 9); }
