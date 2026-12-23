/** 도시 생성 결과 요약과 유효성 검사. 사용: npm run city:report -- [시드] */
import { ProceduralCityGenerator } from '../../src/city/ProceduralCityGenerator';
const seed = Number(process.argv[2]) || 7319, c = new ProceduralCityGenerator(seed).generate(), errors: string[] = [];
for (const s of c.solids) { if (![s.x, s.y, s.z, s.w, s.h, s.d].every(Number.isFinite) || s.w <= 0 || s.h <= 0 || s.d <= 0) errors.push(`잘못된 상자 ${JSON.stringify(s)}`); }
const anchors = c.solids.filter((s) => s.anchor), tall = Math.max(...anchors.map((s) => s.y + s.h / 2)), kinds: Record<string, number> = {}; for (const d of c.details) kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
console.log(`시드 ${seed}\n충돌체 ${c.solids.length}, 줄을 걸 수 있는 구조물 ${anchors.length}, 최고 높이 ${tall.toFixed(0)}m\n장식 ${c.details.length}: ${JSON.stringify(kinds)}\n바람길 ${c.winds.length}, 옥상 기록 ${c.roofs.size}`);
if (anchors.length < 300) errors.push('줄을 걸 구조물이 너무 적다'); if (c.roofs.size < 100) errors.push('옥상이 너무 적다');
if (errors.length) { console.error(errors.slice(0, 10).join('\n')); process.exit(1); }
