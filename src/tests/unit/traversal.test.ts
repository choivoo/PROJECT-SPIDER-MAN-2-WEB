import { beforeAll, describe, expect, test } from 'vitest';
import { Sim } from './sim';
import { V } from '../../core/math';
let s: Sim;
beforeAll(async () => { s = await Sim.create(); });
/** 도시 생성은 한 번만, 상태만 초기화한다. */
const at = (x: number, y: number, z: number, yaw = 0) => { s.input.clear(); s.w.missions.crimeTimer = 1e9; s.w.hero.teleport(V(x, y, z), yaw); s.yaw = yaw; s.pitch = 0; s.log.length = 0; s.w.hero.dive = 0; return s.w.hero; };
/** 도심 (200, z) 도로에서 스윙 시작 */
const swing = (x: number, z: number, yaw: number) => { const h = at(x, 1.2, z, yaw); s.run(0.6); s.input.moveY = 1; s.input.held.swing = true; s.run(0.3); s.input.press('jump'); s.run(1 / 60); s.input.release('jump'); return h; };

describe('지상', () => {
  test('걷기·달리기·질주 속도가 구분된다', () => { const h = at(200, 1.2, 210); s.run(0.6); expect(h.fsm.state).toBe('ground'); s.input.moveY = 0.4; s.run(0.8); const walk = h.speed; s.input.moveY = 1; s.run(0.8); const run = h.speed; s.input.held.swing = true; s.run(0.8); expect(walk).toBeLessThan(5); expect(run).toBeGreaterThan(walk + 3); expect(h.speed).toBeGreaterThan(run + 3); });
  test('점프하고 같은 높이로 착지한다', () => { const h = at(200, 1.2, 210); s.run(0.6); const y = h.pos.y; let top = 0; s.input.press('jump'); s.run(1.4, () => { top = Math.max(top, h.pos.y); }); expect(top - y).toBeGreaterThan(1.7); expect(h.pos.y).toBeCloseTo(y, 1); });
  test('건물을 뚫고 지나가지 않는다', () => { const r = s.w.city.solids.find((b) => b.shape === 'box' && b.anchor && b.h > 60 && b.y - b.h / 2 < 1)!; const h = at(r.x, 1.3, r.z - r.d / 2 - 3, 0); s.input.moveY = 1; s.run(0.8); expect(h.pos.z).toBeLessThan(r.z - r.d / 2); });
});
describe('스윙', () => {
  test('공원 한가운데처럼 앵커가 없으면 연결되지 않고 안전하게 내려온다', () => { const h = swing(0, 100, 0); s.run(1.2); expect(s.log).not.toContain('swing'); expect(h.pos.y).toBeGreaterThan(0.5); });
  test('높은 건물 사이에서 연속 스윙으로 빠르게 나아간다', () => { const h = swing(200, 210, 0), z = h.pos.z, sw = s.w.profile.stats.swings; s.run(15); expect(h.pos.z - z).toBeGreaterThan(250); expect(s.log.filter((l) => l === 'swing').length).toBeGreaterThan(3); expect(s.w.profile.stats.swings).toBeGreaterThan(sw); });
  test('낮은 주거지에서도 추락 없이 이어진다', () => { const h = swing(-300, -700, Math.PI / 2), x = h.pos.x; s.run(12); expect(h.pos.x - x).toBeGreaterThan(170); expect(h.pos.y).toBeGreaterThan(0.4); });
  test('빠르게 떨어지다가도 줄을 걸어 지면 충돌을 피한다', () => { const h = at(200, 130, 410, 0); h.vel.set(0, -45, 5); s.input.moveY = 1; s.input.held.swing = true; let low = 999; s.run(4, () => { low = Math.min(low, h.pos.y); }); expect(s.log).toContain('swing'); expect(low).toBeGreaterThan(1.2); });
  test('버튼을 떼면 관성이 남는다', () => { const h = swing(200, 210, 0); s.run(6, () => h.fsm.is('swing') && h.speed > 24); const v = h.speed; expect(v).toBeGreaterThan(22); s.input.held.swing = false; s.run(0.1); expect(h.fsm.state).toBe('air'); expect(h.speed).toBeGreaterThan(v * 0.85); });
  test('모서리로 돌진해도 건물 안에 갇히지 않는다', () => { for (const yaw of [0.5, 0.9, 1.3, -0.7]) { const h = swing(200, 410, yaw); s.run(5); const inside = s.w.city.solids.some((b) => b.shape === 'box' && !b.hidden && Math.abs(h.pos.x - b.x) < b.w / 2 - 0.1 && Math.abs(h.pos.z - b.z) < b.d / 2 - 0.1 && Math.abs(h.pos.y - b.y) < b.h / 2 - 0.1); expect(inside).toBe(false); } });
  test('터치 스틱처럼 흔들리는 아날로그 입력에서도 유지된다', () => { const h = swing(200, 210, 0), z = h.pos.z; s.run(8, (t) => { s.input.moveX = Math.sin(t * 7) * 0.25; s.input.moveY = 0.75 + Math.sin(t * 11) * 0.2; }); expect(h.pos.z - z).toBeGreaterThan(90); });
});
describe('벽·집·활공', () => {
  const tower = () => s.w.city.solids.filter((b) => b.shape === 'box' && b.anchor && b.h > 60 && b.w > 18 && b.y - b.h / 2 < 1 && Math.abs(b.z - 350) < 250)[0];
  test('벽 달리기로 올라간다', () => { const b = tower(), h = at(b.x, 1.4, b.z - b.d / 2 - 2.5, 0); s.input.moveY = 1; s.run(0.12); s.input.press('jump'); s.run(1.5); expect(s.log).toContain('wallrun'); expect(h.pos.y).toBeGreaterThan(9); });
  test('벽에 매달려 멈추고, 기어오르고, 뛰어내린다', () => { const b = tower(), h = at(b.x, 20, b.z - b.d / 2 - 0.6, 0); s.input.moveY = 1; s.input.held.cling = true; s.run(0.3); s.input.held.cling = false; s.input.moveY = 0; s.run(0.2); expect(h.fsm.state).toBe('crawl'); const y = h.pos.y; s.run(1); expect(h.pos.y).toBeCloseTo(y, 1); s.input.moveY = 1; s.run(1); expect(h.pos.y).toBeGreaterThan(y + 3); s.input.moveY = 0; s.input.press('jump'); s.run(0.1); expect(h.fsm.state).toBe('air'); expect(h.vel.z).toBeLessThan(-3); });
  test('돌출부 아래(천장)에 붙어 이동한다', () => { const c = s.w.city.solids.find((q) => q.w === 22 && q.d === 13)!, h = at(c.x, c.y - c.h / 2 - 1.2, c.z); h.vel.y = 9; s.input.held.cling = true; s.run(0.35); s.input.held.cling = false; expect(h.fsm.state).toBe('crawl'); expect(h.surface.y).toBeLessThan(-0.7); const x = h.pos.x; s.input.moveX = 1; s.run(0.8); expect(Math.abs(h.pos.x - x)).toBeGreaterThan(2); expect(h.fsm.state).toBe('crawl'); });
  test('집으로 옥상에 닿고 포인트 런치로 튀어 나간다', () => { const all = s.w.city.solids, b = all.find((q) => q.shape === 'box' && q.anchor && q.w > 14 && q.h > 25 && q.h < 60 && q.y - q.h / 2 < 1 && !all.some((o) => o !== q && Math.abs(o.x - q.x) < q.w / 2 && Math.abs(o.z - q.z) < q.d / 2 && o.y > q.y))!, top = b.y + b.h / 2, h = at(b.x, top + 6, b.z - b.d / 2 - 34, 0); s.pitch = -0.2; let ok = false;  s.input.press('zip'); s.run(2.5, () => (ok = h.fsm.is('perch'))); expect(ok).toBe(true); s.input.press('jump'); s.run(0.05); expect(h.speed).toBeGreaterThan(28); });
  test('활공은 자유낙하보다 훨씬 천천히 내려간다', () => { const h = at(0, 200, 500, 0); h.vel.set(0, 0, 14); s.input.press('glide'); s.run(4); expect(h.fsm.state).toBe('glide'); expect(h.pos.y).toBeGreaterThan(155); expect(h.pos.z).toBeGreaterThan(540); });
  test('바람길에서는 솟아오른다', () => { const w = s.w.city.winds[0], h = at(w.x, 40, w.z, 0); h.vel.set(0, 0, 9); s.input.press('glide'); s.input.moveX = 1; s.run(2.2); expect(h.pos.y).toBeGreaterThan(50); });
  test('물에 빠져도 되돌아온다', () => { const h = at(50, 1, -250, 0); s.run(4); expect(h.pos.y).toBeGreaterThan(-5); expect(Number.isFinite(h.pos.x)).toBe(true); });
  test('낮은 프레임(20Hz 스텝)에서도 스윙이 안정적이다', () => { const h = swing(200, 210, 0); s.run(8, undefined, 1 / 20); expect(h.speed).toBeLessThan(75); expect(h.pos.y).toBeGreaterThan(0.3); expect(h.pos.y).toBeLessThan(220); });
});
