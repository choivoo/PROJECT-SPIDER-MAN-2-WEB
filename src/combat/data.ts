import type { HeroId } from '../characters/heroes';

export interface AttackDef {
  anim: string; dur: number; hits: number[]; dmg: number; range: number; arc: number; lunge: number;
  knock: number; launch: number; stun: number; next: number; up?: number; aoe?: number; focus: number; slam?: boolean;
}
const A = (anim: string, dur: number, hit: number | number[], dmg: number, o: Partial<AttackDef> = {}): AttackDef => ({
  anim, dur, hits: Array.isArray(hit) ? hit : [hit], dmg, range: 2.6, arc: 1.3, lunge: 7, knock: 3, launch: 0, stun: 0.45, next: dur * 0.62, focus: 5, ...o,
});

/** 히어로별 콤보 표. 도하는 느리고 강하게, 라온은 빠르고 여러 번. */
export const COMBOS: Record<HeroId, { ground: AttackDef[]; air: AttackDef[]; heavy: AttackDef; airHeavy: AttackDef; finisher: AttackDef }> = {
  doha: {
    ground: [A('jabR', 0.4, 0.15, 11), A('hookL', 0.42, 0.17, 12), A('kick', 0.5, 0.21, 15, { knock: 5 }), A('hammer', 0.68, 0.33, 24, { knock: 12, stun: 0.9, focus: 9 })],
    air: [A('airJab', 0.36, 0.13, 11, { up: 2 }), A('airKick', 0.4, 0.15, 13, { up: 2 }), A('airHammer', 0.6, 0.27, 24, { knock: 9, launch: -18, stun: 0.9 })],
    heavy: A('uppercut', 0.6, 0.24, 18, { launch: 12.5, knock: 1, stun: 1.1, focus: 7 }),
    airHeavy: A('slam', 0.9, 0.5, 28, { aoe: 5.5, knock: 9, launch: 6, stun: 1, slam: true }),
    finisher: A('finisher', 1.25, [0.35, 0.62, 0.92], 45, { aoe: 3.2, knock: 6, stun: 1.6, lunge: 14, focus: 0 }),
  },
  raon: {
    ground: [A('snap', 0.28, 0.1, 8, { lunge: 9 }), A('snapL', 0.28, 0.1, 8, { lunge: 9 }), A('spinKick', 0.4, [0.13, 0.25], 8, { arc: 3.2 }), A('flipKick', 0.42, 0.18, 12), A('burstPalm', 0.55, 0.24, 20, { knock: 11, stun: 0.8, focus: 8 })],
    air: [A('airSnap', 0.28, 0.1, 8, { up: 2.5 }), A('airSpin', 0.38, [0.12, 0.24], 8, { up: 2.5 }), A('airKick', 0.34, 0.13, 10, { up: 2.5 }), A('airHammer', 0.55, 0.25, 20, { knock: 8, launch: -16, stun: 0.8 })],
    heavy: A('riseKick', 0.5, 0.19, 15, { launch: 13, knock: 1, stun: 1.1, focus: 7 }),
    airHeavy: A('slam', 0.8, 0.42, 22, { aoe: 5, knock: 8, launch: 5, stun: 1, slam: true }),
    finisher: A('finisherB', 1.15, [0.2, 0.4, 0.6, 0.88], 34, { aoe: 3.4, knock: 6, stun: 1.6, lunge: 16, focus: 0 }),
  },
};

export type EnemyType = 'brawler' | 'gunner' | 'bulwark' | 'dasher' | 'mender' | 'boss';
export interface EnemyDef {
  name: string; hp: number; speed: number; range: number; dmg: number; windup: number; recover: number; scale: number; bulk: number;
  poise: number; xp: number; colors: [number, number, number, number, number, number, number];
}
export const ENEMIES: Record<EnemyType, EnemyDef> = {
  brawler: { name: '조수단 싸움꾼', hp: 58, speed: 5.4, range: 2.1, dmg: 11, windup: 0.62, recover: 0.8, scale: 1, bulk: 1.05, poise: 0, xp: 12, colors: [0x5f6e5a, 0x3b3a36, 0xd8c23e, 0x24221f, 0xc99870, 0x3a2c22, 0xffe066] },
  gunner: { name: '조수단 리벳수', hp: 42, speed: 4.4, range: 17, dmg: 9, windup: 0.85, recover: 1.5, scale: 0.98, bulk: 0.95, poise: 0, xp: 14, colors: [0x8a7f66, 0x4b5560, 0xe25a3a, 0x24221f, 0xc99870, 0x3a2c22, 0xff7050] },
  bulwark: { name: '조수단 방벽꾼', hp: 130, speed: 3.6, range: 2.7, dmg: 21, windup: 0.95, recover: 1.2, scale: 1.18, bulk: 1.5, poise: 2, xp: 28, colors: [0x4a5a66, 0x8a8f90, 0xe07a30, 0x1e2226, 0xc99870, 0x3a2c22, 0xffa050] },
  dasher: { name: '조수단 칼바람', hp: 50, speed: 8.2, range: 2.3, dmg: 13, windup: 0.42, recover: 0.7, scale: 0.96, bulk: 0.88, poise: 0, xp: 18, colors: [0xb9b0a0, 0x6d3f52, 0xe8e0c8, 0x2a2026, 0xc99870, 0x3a2c22, 0xffb0d0] },
  mender: { name: '조수단 수리공', hp: 48, speed: 4.2, range: 11, dmg: 7, windup: 0.9, recover: 1.8, scale: 1, bulk: 1, poise: 0, xp: 22, colors: [0xd9d3c2, 0x3f7f86, 0x5fe0d0, 0x263033, 0xc99870, 0x3a2c22, 0x70fff0] },
  boss: { name: '갠트리', hp: 950, speed: 5, range: 4.4, dmg: 24, windup: 0.85, recover: 1.1, scale: 1.75, bulk: 1.75, poise: 99, xp: 300, colors: [0xc78a2e, 0x3d4246, 0xb8432c, 0x1c1e20, 0xb98660, 0x5a5048, 0xff8a3a] },
};

export type Difficulty = 'story' | 'easy' | 'normal' | 'hard';
export const DIFFICULTY: Record<Difficulty, { name: string; dmg: number; hp: number; windup: number; attackers: number; parry: number }> = {
  story: { name: '스토리', dmg: 0.35, hp: 0.65, windup: 1.45, attackers: 1, parry: 0.36 },
  easy: { name: '쉬움', dmg: 0.65, hp: 0.85, windup: 1.2, attackers: 1, parry: 0.3 },
  normal: { name: '보통', dmg: 1, hp: 1, windup: 1, attackers: 2, parry: 0.23 },
  hard: { name: '어려움', dmg: 1.45, hp: 1.25, windup: 0.82, attackers: 3, parry: 0.17 },
};
