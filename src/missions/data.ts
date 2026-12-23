import type { EnemyType } from '../combat/data';
import type { HeroId } from '../characters/heroes';

/** 위치 표기: 교차로 [i,j], 블록 옥상 {roof:[i,j]}, 블록 중앙 지면 {block:[i,j]} */
export type Place = { cross: [number, number] } | { roof: [number, number] } | { block: [number, number] };
export interface Line { who: string; text: string }
export type Step =
  | { t: 'talk'; lines: Line[] }
  | { t: 'cine'; at: Place; lines: Line[]; dist?: number; height?: number }
  | { t: 'hero'; hero: HeroId }
  | { t: 'goto'; at: Place; text: string; radius?: number; limit?: number; say?: Line[] }
  | { t: 'scan'; at: Place; count: number; text: string; say?: Line[] }
  | { t: 'rescue'; at: Place; count: number; text: string; limit: number }
  | { t: 'fight'; at: Place; text: string; waves: EnemyType[][]; say?: Line[] }
  | { t: 'chase'; path: [number, number][]; text: string; speed: number }
  | { t: 'boss'; at: Place; text: string; say?: Line[] };
export interface MissionDef { id: string; kind: 'main' | 'side' | 'crime'; name: string; desc: string; at: Place; xp: number; needs?: string; steps: Step[] }

export const MISSIONS: MissionDef[] = [
  { id: 'm1', kind: 'main', name: '무게를 다는 사람', desc: '정전된 물결 광장으로 향한다.', at: { cross: [7, 10] }, xp: 180, steps: [
    { t: 'hero', hero: 'doha' },
    { t: 'cine', at: { cross: [7, 10] }, lines: [{ who: '도하', text: '또 정전이네. 이번 주만 세 번째야.' }, { who: '라온', text: '광장 쪽에서 이상한 소리가 나. 발전기 우는 소리 말고, 사람들 비명.' }, { who: '도하', text: '금방 갈게. 옥상으로 가로지르면 이 분이면 돼.' }] },
    { t: 'goto', at: { roof: [8, 11] }, text: '옥상 중계기로 이동', radius: 22, say: [{ who: '라온', text: '달리다가 뛰어올라서 테더를 걸어. 누르고 있으면 알아서 이어질 거야.' }] },
    { t: 'fight', at: { block: [9, 11] }, text: '물결 광장의 조수단 제압', waves: [['brawler', 'brawler', 'brawler'], ['brawler', 'gunner', 'brawler', 'dasher']], say: [{ who: '도하', text: '잿빛 조수단? 부두에나 있을 녀석들이 왜 여기까지.' }] },
    { t: 'scan', at: { block: [9, 11] }, count: 3, text: '끊긴 전력선 조사', say: [{ who: '도하', text: '끊어진 게 아니야. 누가 깔끔하게 잘라 갔어. 구리가 아니라 코일을 노렸네.' }] },
    { t: 'talk', lines: [{ who: '라온', text: '코일이면 대형 자석이야. 크레인만 한 걸 움직이려는 거지.' }, { who: '도하', text: '크레인이라면... 짚이는 사람이 하나 있어.' }] },
  ] },
  { id: 'm2', kind: 'main', name: '골목의 박자', desc: '라온이 조수단의 무전을 따라간다.', at: { cross: [4, 9] }, xp: 220, needs: 'm1', steps: [
    { t: 'hero', hero: 'raon' },
    { t: 'cine', at: { cross: [4, 9] }, lines: [{ who: '라온', text: '무전에도 박자가 있거든. 세 박 쉬고 두 번 끊는 녀석, 그게 전령이야.' }, { who: '도하', text: '들키지 말고 따라붙어.' }, { who: '라온', text: '들키면? 그땐 내가 연주하는 거지.' }] },
    { t: 'chase', path: [[4, 9], [4, 7], [7, 7], [7, 10], [10, 10], [10, 12]], text: '전령 드론을 따라잡아 붙들기', speed: 21 },
    { t: 'fight', at: { cross: [10, 12] }, text: '드론 회수조 제압', waves: [['dasher', 'dasher', 'gunner'], ['mender', 'brawler', 'brawler', 'gunner']], say: [{ who: '라온', text: '관객이 이렇게 많을 줄은 몰랐는데. 첫 곡은 짧게 갈게.' }] },
    { t: 'talk', lines: [{ who: '라온', text: '드론 기록을 땄어. 코일이 전부 북쪽 공업지구로 갔어.' }] },
  ] },
  { id: 'm3', kind: 'main', name: '무쇠 공업지구', desc: '수로 건너 공장에서 사람들을 구한다.', at: { cross: [11, 6] }, xp: 260, needs: 'm2', steps: [
    { t: 'cine', at: { cross: [11, 6] }, lines: [{ who: '도하', text: '공장 굴뚝에서 불꽃이 튀어. 안에 야간조가 있을 시간인데.' }, { who: '라온', text: '사람 먼저. 코일은 나중이야.' }] },
    { t: 'goto', at: { cross: [11, 3] }, text: '바람길을 타고 공장 지대로', radius: 26, limit: 100 },
    { t: 'rescue', at: { cross: [11, 3] }, count: 3, text: '고립된 야간조 구조', limit: 110 },
    { t: 'fight', at: { cross: [11, 3] }, text: '공장을 점거한 조수단 제압', waves: [['bulwark', 'brawler', 'gunner'], ['bulwark', 'dasher', 'dasher', 'mender']], say: [{ who: '도하', text: '방패 든 녀석은 띄우거나 묶어서 상대해.' }] },
    { t: 'talk', lines: [{ who: '야간조 반장', text: '갠트리가 다 가져갔어. 부두를 통째로 들어 올리겠다고 하더라고.' }, { who: '도하', text: '강 반장님... 결국 거기까지 가셨구나.' }] },
  ] },
  { id: 'm4', kind: 'main', name: '갠트리', desc: '부두 끝에서 옛 상사와 마주한다.', at: { cross: [12, 13] }, xp: 500, needs: 'm3', steps: [
    { t: 'cine', at: { block: [12, 14] }, dist: 26, height: 12, lines: [{ who: '갠트리', text: '이 도시는 우리가 들어 올린 무게로 서 있다. 그런데 부두를 닫겠다고?' }, { who: '도하', text: '사람이 사는 곳에 크레인을 떨어뜨린다고 부두가 돌아오진 않아요, 반장님.' }, { who: '갠트리', text: '그럼 네 무게를 보여 봐라, 윤도하.' }] },
    { t: 'boss', at: { block: [12, 14] }, text: '갠트리를 쓰러뜨려라', say: [{ who: '라온', text: '돌진할 때 옆으로 피해! 벽에 박게 만들면 한참 못 일어나.' }] },
    { t: 'cine', at: { block: [12, 14] }, dist: 14, height: 5, lines: [{ who: '갠트리', text: '...무거웠다. 혼자 들고 있기엔.' }, { who: '도하', text: '이제 같이 들어요. 부두 일은 처음부터 그랬잖아요.' }, { who: '라온', text: '불이 돌아온다. 봐, 도시가 다시 소리를 내.' }] },
  ] },
  { id: 's1', kind: 'side', name: '지붕 위의 정원', desc: '노을 주거지구 옥상 화분의 센서를 고친다.', at: { cross: [2, 8] }, xp: 90, steps: [
    { t: 'talk', lines: [{ who: '온실지기 할머니', text: '바람이 센서를 다 날려 버렸지 뭐냐. 옥상마다 하나씩이란다.' }] },
    { t: 'goto', at: { roof: [1, 8] }, text: '첫 번째 옥상', radius: 14 }, { t: 'goto', at: { roof: [2, 10] }, text: '두 번째 옥상', radius: 14 },
    { t: 'scan', at: { roof: [2, 10] }, count: 1, text: '센서 고치기', say: [{ who: '온실지기 할머니', text: '토마토가 익으면 제일 먼저 부르마.' }] } ] },
  { id: 's2', kind: 'side', name: '첨탑 경주', desc: '제한 시간 안에 도심 옥상을 차례로 통과한다.', at: { cross: [6, 11] }, xp: 120, steps: [
    { t: 'talk', lines: [{ who: '라온', text: '나보다 느리면 저녁은 네가 사는 거다?' }] },
    { t: 'goto', at: { roof: [6, 12] }, text: '첨탑 1', radius: 20, limit: 40 }, { t: 'goto', at: { roof: [9, 12] }, text: '첨탑 2', radius: 20, limit: 40 },
    { t: 'goto', at: { roof: [8, 13] }, text: '첨탑 3', radius: 20, limit: 35 }, { t: 'goto', at: { roof: [5, 11] }, text: '결승 첨탑', radius: 20, limit: 45 } ] },
  { id: 's3', kind: 'side', name: '막차를 놓친 사람들', desc: '달못 공원에서 길 잃은 시민을 돕는다.', at: { cross: [6, 10] }, xp: 100, steps: [
    { t: 'rescue', at: { block: [7, 9] }, count: 4, text: '시민 찾아 돕기', limit: 120 },
    { t: 'fight', at: { block: [7, 9] }, text: '공원의 소매치기 제압', waves: [['brawler', 'dasher', 'brawler']] } ] },
  { id: 's4', kind: 'side', name: '컨테이너 도둑', desc: '부두에서 화물을 빼돌리는 조수단을 막는다.', at: { cross: [5, 15] }, xp: 140, steps: [
    { t: 'fight', at: { cross: [5, 15] }, text: '도둑 제압', waves: [['gunner', 'gunner', 'brawler'], ['bulwark', 'brawler', 'mender']] },
    { t: 'chase', path: [[5, 15], [8, 15], [8, 13], [11, 13]], text: '달아나는 운반 드론 붙들기', speed: 23 } ] },
];

const CRIME_FIGHT: EnemyType[][][] = [[['brawler', 'brawler', 'gunner']], [['brawler', 'dasher', 'brawler', 'gunner']], [['bulwark', 'brawler', 'brawler']], [['mender', 'dasher', 'gunner']]];
export function makeCrime(i: number, j: number, r: () => number, level: number): MissionDef {
  const at: Place = { cross: [i, j] }, k = r(), base = { id: `crime-${i}-${j}-${Math.floor(r() * 1e6)}`, kind: 'crime' as const, at, xp: 45 + level * 5 };
  if (k < 0.55) return { ...base, name: '노상 습격', desc: '조수단이 거리를 점거했다.', steps: [{ t: 'fight', at, text: '조수단 제압', waves: CRIME_FIGHT[Math.min(CRIME_FIGHT.length - 1, Math.floor(r() * (1.5 + level)))] }] };
  if (k < 0.8) { const a = Math.min(15, Math.max(1, i + (r() < 0.5 ? 3 : -3))), b = Math.min(15, Math.max(6, j + (r() < 0.5 ? 2 : -2))); return { ...base, name: '도난 드론 추격', desc: '훔친 부품을 실은 드론이 달아난다.', steps: [{ t: 'chase', path: [[i, j], [a, j], [a, b]], text: '드론을 붙들어라', speed: 20 }] }; }
  return { ...base, name: '갇힌 시민', desc: '사고 현장에서 도움을 청한다.', steps: [{ t: 'rescue', at, count: 2, text: '시민 구조', limit: 70 }] };
}
