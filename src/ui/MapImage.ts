import { GRID, districtAt, blockCoord, roadCoord, type CityData } from '../city/types';
export const MAP_PX = 1024, MAP_HALF = 880;
export const toMap = (v: number) => (v + MAP_HALF) / (MAP_HALF * 2) * MAP_PX;
/** 도시 데이터에서 직접 그린 지도 (미니맵과 월드맵이 공유) */
export function drawCityMap(city: CityData): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = MAP_PX; const g = c.getContext('2d')!, k = MAP_PX / (MAP_HALF * 2);
  g.fillStyle = '#12494d'; g.fillRect(0, 0, MAP_PX, MAP_PX); g.fillStyle = '#d8ccb4'; g.fillRect(toMap(-830), toMap(-830), 1660 * k, (830 - 289) * k); g.fillRect(toMap(-830), toMap(-211), 1660 * k, (830 + 211) * k);
  for (let i = 0; i <= GRID.n; i++) g.fillRect(toMap(roadCoord(i) - 11), toMap(-290), 22 * k, 80 * k);
  const col = { downtown: '#c9a27a', midtown: '#d2b48c', residential: '#c98f72', industrial: '#a7a08d', harbor: '#b99a6a', park: '#8fae6a', plaza: '#e6dcc2', river: '#12494d' };
  for (let j = 0; j < GRID.n; j++) for (let i = 0; i < GRID.n; i++) { const d = districtAt(i, j); if (d === 'river') continue; g.fillStyle = col[d]; g.fillRect(toMap(blockCoord(i) - 39), toMap(blockCoord(j) - 39), 78 * k, 78 * k); }
  for (const s of city.solids) if (!s.hidden && s.anchor && s.h > 5) { const t = Math.min(1, (s.y + s.h / 2) / 150); g.fillStyle = `rgba(60,42,34,${0.16 + t * 0.5})`; g.fillRect(toMap(s.x - s.w / 2), toMap(s.z - s.d / 2), s.w * k, s.d * k); }
  return c;
}
