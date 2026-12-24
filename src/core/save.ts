import type { ShipId } from '../game/ships';

export interface ScoreRow { name: string; score: number; stage: number; ship: ShipId; mode: string; diff: number; date: number }
export interface SaveData {
  v: number; credits: number; ships: ShipId[]; lastShip: ShipId; paint: Partial<Record<ShipId, number>>;
  up: Record<string, number>; ach: Record<string, number>; best: Record<string, number>;
  scores: ScoreRow[]; maxStage: number; cleared: number; loop2: number; initials: string;
  stats: { kills: number; bosses: number; graze: number; bombs: number; runs: number; time: number; medals: number; maxCombo: number };
  daily: { date: string; best: number };
  opt: { music: number; sfx: number; quality: 'auto' | 'low' | 'mid' | 'high'; shake: number; sens: number; crt: boolean; mouse: boolean; autofire: boolean; vibrate: boolean; diff: number; lefty: boolean };
  tut: boolean;
}
const KEY = 'neo1945.save.v1';
const def = (): SaveData => ({
  v: 1, credits: 0, ships: ['p38', 'spit'], lastShip: 'p38', paint: {}, up: {}, ach: {}, best: {},
  scores: [
    { name: 'KIM', score: 2000000, stage: 6, ship: 'kf45', mode: 'story', diff: 1, date: 0 },
    { name: 'NOV', score: 1200000, stage: 5, ship: 'spit', mode: 'story', diff: 1, date: 0 },
    { name: 'RAY', score: 800000, stage: 4, ship: 'p51', mode: 'story', diff: 1, date: 0 },
    { name: 'SKY', score: 450000, stage: 3, ship: 'p38', mode: 'story', diff: 1, date: 0 },
    { name: 'ACE', score: 200000, stage: 2, ship: 'p38', mode: 'story', diff: 1, date: 0 },
  ],
  maxStage: 1, cleared: 0, loop2: 0, initials: 'AAA',
  stats: { kills: 0, bosses: 0, graze: 0, bombs: 0, runs: 0, time: 0, medals: 0, maxCombo: 0 },
  daily: { date: '', best: 0 },
  opt: { music: .7, sfx: .8, quality: 'auto', shake: 1, sens: 1.35, crt: false, mouse: false, autofire: true, vibrate: true, diff: 1, lefty: false },
  tut: false,
});
function load(): SaveData {
  const d = def();
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return d;
    const s = JSON.parse(raw);
    return { ...d, ...s, stats: { ...d.stats, ...s.stats }, opt: { ...d.opt, ...s.opt }, daily: { ...d.daily, ...s.daily } };
  } catch { return d; }
}
export const save = load();
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 시크릿 모드 등 저장 불가 환경 */ } }
export function resetSave() { Object.assign(save, def()); persist(); }
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
