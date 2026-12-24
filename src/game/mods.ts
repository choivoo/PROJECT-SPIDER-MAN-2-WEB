/** 출격 중 스테이지 사이에 고르는 전투 모듈 */
export interface ModDef { id: string; name: string; desc: string; icon: string; max: number; rare?: boolean }
export const MODS: ModDef[] = [
  { id: 'pierce', name: '관통 탄두', desc: '주포가 적을 1기 더 관통합니다', icon: '➳', max: 2 },
  { id: 'twin', name: '쌍발 증설', desc: '좌우로 퍼지는 보조 기총을 추가합니다', icon: '⋔', max: 3 },
  { id: 'pod', name: '유도탄 포드', desc: '추적 미사일을 주기적으로 발사합니다', icon: '✈', max: 3 },
  { id: 'spark', name: '연쇄 방전', desc: '명중 시 번개가 주변 적으로 튑니다', icon: 'ϟ', max: 2 },
  { id: 'nano', name: '나노 방벽', desc: '25초마다 1회용 실드가 재생됩니다', icon: '⬡', max: 1, rare: true },
  { id: 'graze', name: '스침 증폭기', desc: '탄을 스칠 때 하이퍼 충전량 +70%', icon: '≋', max: 2 },
  { id: 'react', name: '연쇄 폭발', desc: '격추한 적이 폭발해 주변에 피해를 줍니다', icon: '✺', max: 2 },
  { id: 'over', name: '과급 엔진', desc: '연사 속도 +14%', icon: '▲', max: 3 },
  { id: 'bay', name: '확장 폭탄창', desc: '폭탄 +2, 최대 보유량 +1', icon: '◉', max: 2 },
  { id: 'life', name: '예비 기체', desc: '잔기를 1기 보급받습니다', icon: '♥', max: 1, rare: true },
  { id: 'chrono', name: '위기 감속기', desc: '탄이 코앞까지 오면 시간이 잠시 느려집니다', icon: '◷', max: 1, rare: true },
  { id: 'magnet', name: '중력 자석', desc: '모든 아이템을 화면 어디서든 끌어옵니다', icon: '∩', max: 1 },
  { id: 'batt', name: '하이퍼 축전지', desc: '하이퍼 드라이브 지속시간 +3초', icon: '▮', max: 2 },
  { id: 'crit', name: '약점 조준기', desc: '12% 확률로 3배 피해를 줍니다', icon: '⌖', max: 2 },
  { id: 'cap', name: '차지 축전기', desc: '차지 게이지 충전 속도 +35%', icon: '⚡', max: 2 },
  { id: 'opt', name: '윙맨 드론', desc: '함께 사격하는 호위 드론을 1기 추가합니다', icon: '⟁', max: 2 },
];
