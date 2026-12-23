export type District = 'downtown' | 'midtown' | 'residential' | 'industrial' | 'harbor' | 'park' | 'plaza' | 'river';
/** 외벽 셰이더 스타일 */
export const STYLE = { glass: 0, concrete: 1, brick: 2, industrial: 3, stone: 4, metal: 5, flat: 6 } as const;

/** 도시를 이루는 충돌체 겸 렌더 단위. x,y,z 는 중심 좌표. */
export interface Solid {
  shape: 'box' | 'cyl';
  x: number; y: number; z: number; w: number; h: number; d: number; rot?: number;
  style: number; seed: number; color: number;
  /** 테더 앵커로 쓸 수 있는가 */
  anchor: boolean;
  /** 렌더하지 않는 충돌 전용 */
  hidden?: boolean;
}
export type DetailKind = 'ac' | 'tank' | 'antenna' | 'vent' | 'lamp' | 'tree' | 'pine' | 'bench' | 'sign' | 'container' | 'gable' | 'planter' | 'cable' | 'dome';
export interface Detail { kind: DetailKind; x: number; y: number; z: number; rot: number; sx: number; sy: number; sz: number; color: number; rx?: number }
export interface Slab { x: number; z: number; w: number; d: number; grass: boolean }
export interface WindTunnel { x: number; z: number; r: number; top: number }
export interface CityData {
  seed: number; solids: Solid[]; details: Detail[]; slabs: Slab[]; winds: WindTunnel[];
  roofs: Map<string, { x: number; y: number; z: number; w: number; d: number }>;
}
export const GRID = { n: 16, pitch: 100, half: 800, road: 22, block: 78, riverRow: 5, waterY: -4, slabH: 0.25 } as const;
export const roadCoord = (i: number) => -GRID.half + i * GRID.pitch;
export const blockCoord = (i: number) => roadCoord(i) + GRID.pitch / 2;

export function districtAt(i: number, j: number): District {
  if (j === GRID.riverRow) return 'river';
  if (i >= 6 && i <= 8 && (j === 8 || j === 9)) return 'park';
  if ((i === 9 && j === 11) || (i === 3 && j === 9)) return 'plaza';
  if (j >= 15 || (j === 14 && i >= 11)) return 'harbor';
  if (j < GRID.riverRow) return i >= 9 ? 'industrial' : 'residential';
  if (Math.hypot(i - 7.5, j - 11.5) < 3.7) return 'downtown';
  return i < 3 ? 'residential' : 'midtown';
}
export const DISTRICT_NAME: Record<District, string> = {
  downtown: '한빛 도심', midtown: '청람 상업지구', residential: '노을 주거지구', industrial: '무쇠 공업지구',
  harbor: '미르 부두', park: '달못 공원', plaza: '물결 광장', river: '은하 수로',
};
export function districtAtPos(x: number, z: number): District | null {
  const i = Math.floor((x + GRID.half) / GRID.pitch), j = Math.floor((z + GRID.half) / GRID.pitch);
  return i < 0 || j < 0 || i >= GRID.n || j >= GRID.n ? null : districtAt(i, j);
}
