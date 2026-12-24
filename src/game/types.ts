export type C3 = readonly [number, number, number];
/** 적 탄 색상 (선형 색공간) */
export const COL = {
  red: [1, .05, .12] as C3, pink: [1, .06, .5] as C3, blue: [.05, .32, 1] as C3, cyan: [.02, .75, 1] as C3, amber: [1, .42, .02] as C3, green: [.08, .9, .28] as C3, violet: [.45, .12, 1] as C3, white: [.75, .85, 1] as C3, gold: [1, .62, .08] as C3,
};
export type Mode = 'story' | 'boss' | 'endless' | 'daily';
export interface HudLink {
  banner(title: string, sub?: string, kind?: string): void;
  radio(who: string, text: string): void;
  warning(name: string, sub: string): void;
  boss(b: { name: string; seg: number; segs: number; ratio: number } | null): void;
  toast(text: string, kind?: string): void;
}
export interface Sfx { play(name: string, vol?: number, rate?: number, x?: number): void; music(id: string | null, fade?: number): void; intensity(v: number): void; duck(sec: number): void; vibrate(ms: number | number[]): void }
