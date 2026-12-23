import type { HeroId } from '../characters/heroes';

export interface Mods {
  dmg: number; airDmg: number; maxHp: number; focusGain: number; cooldown: number; ability: number; surgeTime: number; cloakTime: number;
  chain: number; radius: number; dodgeWindow: number; moveSpeed: number; swing: number; dashes: number; gadgets: number; heal: number; lifesteal: number;
}
export const baseMods = (): Mods => ({ dmg: 1, airDmg: 1, maxHp: 0, focusGain: 1, cooldown: 1, ability: 1, surgeTime: 10, cloakTime: 7, chain: 3, radius: 1, dodgeWindow: 0.24, moveSpeed: 1, swing: 1, dashes: 2, gadgets: 0, heal: 38, lifesteal: 0 });

export interface Skill { id: string; tree: HeroId | 'common'; name: string; desc: string; cost: number; req?: string; apply: (m: Mods) => void }
export const SKILLS: Skill[] = [
  { id: 'c1', tree: 'common', name: '가벼운 발', desc: '지상·벽 이동 속도 +12%', cost: 1, apply: (m) => { m.moveSpeed += 0.12; } },
  { id: 'c2', tree: 'common', name: '긴 호', desc: '스윙 가속 보조 +30%', cost: 1, req: 'c1', apply: (m) => { m.swing += 0.3; } },
  { id: 'c3', tree: 'common', name: '허공의 발판', desc: '공중 대시 +1회', cost: 1, req: 'c2', apply: (m) => { m.dashes += 1; } },
  { id: 'c4', tree: 'common', name: '단단한 몸', desc: '최대 체력 +30', cost: 1, apply: (m) => { m.maxHp += 30; } },
  { id: 'c5', tree: 'common', name: '예민한 감각', desc: '완벽 회피 판정 +45%', cost: 1, req: 'c4', apply: (m) => { m.dodgeWindow *= 1.45; } },
  { id: 'c6', tree: 'common', name: '두 번째 숨', desc: '회복량 +50%', cost: 2, req: 'c5', apply: (m) => { m.heal *= 1.5; } },
  { id: 'd1', tree: 'doha', name: '납추', desc: '중량 타격 등 능력 피해 +25%', cost: 1, apply: (m) => { m.ability += 0.25; } },
  { id: 'd2', tree: 'doha', name: '넓은 궤도', desc: '능력 범위 +25%', cost: 1, req: 'd1', apply: (m) => { m.radius += 0.25; } },
  { id: 'd3', tree: 'doha', name: '임계 질량', desc: '과중력 지속 +5초', cost: 2, req: 'd2', apply: (m) => { m.surgeTime += 5; } },
  { id: 'd4', tree: 'doha', name: '공구 벨트', desc: '도구 최대 보유 +2', cost: 1, apply: (m) => { m.gadgets += 2; } },
  { id: 'd5', tree: 'doha', name: '되감기', desc: '능력 재사용 대기 -20%', cost: 2, req: 'd4', apply: (m) => { m.cooldown *= 0.8; } },
  { id: 'd6', tree: 'doha', name: '인력', desc: '과중력 중 타격 시 체력 흡수', cost: 2, req: 'd3', apply: (m) => { m.lifesteal = 0.12; } },
  { id: 'r1', tree: 'raon', name: '증폭', desc: '능력 피해 +25%', cost: 1, apply: (m) => { m.ability += 0.25; } },
  { id: 'r2', tree: 'raon', name: '긴 메아리', desc: '메아리 연쇄 대상 +2', cost: 1, req: 'r1', apply: (m) => { m.chain += 2; } },
  { id: 'r3', tree: 'raon', name: '무반향', desc: '굴절 은신 지속 +4초', cost: 1, req: 'r2', apply: (m) => { m.cloakTime += 4; } },
  { id: 'r4', tree: 'raon', name: '공중 박자', desc: '공중 공격 피해 +30%', cost: 1, apply: (m) => { m.airDmg += 0.3; } },
  { id: 'r5', tree: 'raon', name: '빠른 템포', desc: '능력 재사용 대기 -20%', cost: 2, req: 'r4', apply: (m) => { m.cooldown *= 0.8; } },
  { id: 'r6', tree: 'raon', name: '앙코르', desc: '집중 획득 +35%', cost: 2, req: 'r5', apply: (m) => { m.focusGain += 0.35; } },
];
/** 공통 트리 + 현재 히어로 트리만 합산한다. */
export function computeMods(owned: Record<string, boolean>, hero: HeroId): Mods {
  const m = baseMods();
  for (const s of SKILLS) if (owned[s.id] && (s.tree === 'common' || s.tree === hero)) s.apply(m);
  return m;
}
