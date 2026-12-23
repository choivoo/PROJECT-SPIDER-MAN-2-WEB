import { createStore } from 'zustand/vanilla';
import type { HeroId } from '../characters/heroes';
import type { Difficulty } from '../combat/data';

export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export interface Settings {
  quality: Quality; renderer: 'auto' | 'webgl'; fpsCap: number; shake: number; flashes: boolean; fov: number; sens: number; invertY: boolean;
  master: number; music: number; sfx: number; difficulty: Difficulty; autoChain: boolean; subtitle: number; weather: 'auto' | 'clear' | 'rain' | 'fog'; timeFlow: boolean; vibration: boolean;
}
export const defaultSettings = (): Settings => ({
  quality: 'auto', renderer: 'auto', fpsCap: 0, shake: 1, flashes: true, fov: 62, sens: 1, invertY: false, master: 0.8, music: 0.5, sfx: 0.9,
  difficulty: 'normal', autoChain: true, subtitle: 1, weather: 'auto', timeFlow: true, vibration: true,
});

/** 저장 파일에 그대로 직렬화되는 진행 상태 */
export interface Profile {
  version: 1; hero: HeroId; hp: Record<HeroId, number>; focus: number; xp: number; level: number; points: number;
  skills: Record<string, boolean>; suit: Record<HeroId, number>; accent: Record<HeroId, number | null>;
  done: Record<string, number>; checkpoint: { id: string; step: number } | null;
  pos: [number, number, number]; yaw: number; time: number; playtime: number;
  stats: { crimes: number; enemies: number; distance: number; swings: number }; savedAt: number;
}
export const newProfile = (): Profile => ({
  version: 1, hero: 'doha', hp: { doha: 120, raon: 95 }, focus: 0, xp: 0, level: 1, points: 0, skills: {}, suit: { doha: 0, raon: 0 },
  accent: { doha: null, raon: null }, done: {}, checkpoint: null, pos: [-86.5, 2, 216], yaw: -2.6, time: 16.6, playtime: 0,
  stats: { crimes: 0, enemies: 0, distance: 0, swings: 0 }, savedAt: 0,
});
export const xpForLevel = (l: number) => 120 + l * 80;

export const settingsStore = createStore<Settings>(() => defaultSettings());

/** 손상되거나 구버전인 저장 데이터를 기본값과 합쳐 안전한 형태로 만든다. */
export function sanitizeProfile(raw: unknown): Profile | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Profile>, d = newProfile();
  if (r.version !== 1 || (r.hero !== 'doha' && r.hero !== 'raon')) return null;
  const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
  return {
    ...d, ...r, version: 1, hero: r.hero,
    hp: { doha: num(r.hp?.doha, d.hp.doha), raon: num(r.hp?.raon, d.hp.raon) },
    focus: num(r.focus, 0), xp: num(r.xp, 0), level: Math.max(1, num(r.level, 1)), points: Math.max(0, num(r.points, 0)),
    skills: { ...r.skills }, suit: { ...d.suit, ...r.suit }, accent: { ...d.accent, ...r.accent }, done: { ...r.done },
    checkpoint: r.checkpoint && typeof r.checkpoint.id === 'string' ? { id: r.checkpoint.id, step: num(r.checkpoint.step, 0) } : null,
    pos: Array.isArray(r.pos) && r.pos.length === 3 && r.pos.every((v) => Number.isFinite(v)) ? r.pos : d.pos,
    yaw: num(r.yaw, 0), time: num(r.time, d.time), playtime: num(r.playtime, 0), stats: { ...d.stats, ...r.stats }, savedAt: num(r.savedAt, 0),
  };
}
