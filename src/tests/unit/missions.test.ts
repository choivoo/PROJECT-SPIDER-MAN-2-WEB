import { beforeAll, describe, expect, test } from 'vitest';
import { Sim } from './sim';
import { V } from '../../core/math';
import { MISSIONS } from '../../missions/data';
import { ProceduralCityGenerator } from '../../city/ProceduralCityGenerator';
import { newProfile } from '../../core/profile';
let s: Sim;
beforeAll(async () => { s = await Sim.create(); });

/** 규칙대로 싸우고 조사하는 봇. 목적지 이동은 순간이동으로 줄이되 판정·전투·추격은 실제 시뮬레이션을 거친다. */
function play(id: string, max = 420): boolean {
  const w = s.w, m = w.missions; w.load({ ...newProfile(), level: 4 }); m.crimeTimer = 1e9; m.start(m.byId(id)!); let step = -1, k = 0;
  return s.run(max, () => {
    k++; if (!m.active) return true; w.healHero(999); const c = m.current!, mk = m.markers()[0]; s.input.held.parry = false; w.combat.slowmo = 0;
    if (m.cine) { if (k % 20 === 0) s.input.press('jump'); return; }
    if (step !== m.step) { step = m.step; if (mk && c.t !== 'chase') w.hero.teleport(w.clearSpot(mk.at, 3)); }
    if (c.t === 'goto' && mk) { if (k % 30 === 0) w.hero.teleport(mk.at.clone().add(V(0, 1.5, 0))); }
    else if ((c.t === 'scan' || c.t === 'rescue') && mk) { if (w.hero.pos.distanceTo(mk.at) > 3) w.hero.teleport(mk.at.clone().add(V(0, 1.2, 0))); s.input.held.parry = true; }
    else if (m.drone) { const d = m.drone.pos; if (w.hero.pos.distanceTo(d) > 9) w.hero.teleport(d.clone().add(V(2, 2, 2))); }
    else if (w.enemies.some((e) => e.alive)) { const e = w.enemies.find((o) => o.alive && !o.isBoss) ?? w.enemies.find((o) => o.alive)!; s.yaw = Math.atan2(e.pos.x - w.hero.pos.x, e.pos.z - w.hero.pos.z); s.input.moveY = e.pos.distanceTo(w.hero.pos) > 4 ? 1 : 0; if (e.pos.distanceTo(w.hero.pos) > 24) w.hero.teleport(w.clearSpot(e.pos.clone().setY(w.missions.place('at' in c ? c.at : { cross: [0, 0] }).y), 3)); if (w.combat.danger < 0.12) s.input.press('parry'); else if (k % 9 === 0) s.input.press('attack'); if (k % 60 === 0) s.input.press((['ab1', 'ab2', 'ab3', 'ab4'] as const)[(k / 60) % 4]); if (e.type === 'bulwark' && k % 25 === 0) s.input.press('tether'); }
  });
}
describe('임무', () => {
  for (const d of MISSIONS) test(`${d.name}: 처음부터 끝까지 완료`, () => { expect(play(d.id)).toBe(true); expect(s.w.profile.done[d.id]).toBe(1); expect(s.w.enemies.length).toBe(0); });
  test('체크포인트에서 저장본을 이어서 시작한다', () => { const p = newProfile(); p.checkpoint = { id: 'm1', step: 4 }; s.w.load(p); expect(s.w.missions.active?.id).toBe('m1'); expect(s.w.missions.step).toBe(4); expect(s.w.missions.points.length).toBe(3); s.w.missions.abandon(); expect(p.checkpoint).toBeNull(); });
  test('시간 제한을 넘기면 그 단계부터 다시 시작한다', () => { s.input.clear(); s.w.load(newProfile()); s.w.missions.start(s.w.missions.byId('s2')!, 1); s.run(41); expect(s.w.missions.step).toBe(1); expect(s.w.missions.limit).toBeGreaterThan(30); s.w.missions.abandon(); });
  test('도시 범죄가 발생하고 다가가면 시작된다', () => { s.input.clear(); s.w.load(newProfile()); s.w.missions.crimeTimer = 0; s.run(20, () => { s.w.missions.crimeTimer = Math.min(s.w.missions.crimeTimer, 0.5); return s.w.missions.crimes.length > 0; }); const c = s.w.missions.crimes[0]; expect(c).toBeTruthy(); s.w.hero.teleport(c.at.clone().add(V(0, 1.2, 0))); s.run(0.1); expect(s.w.missions.active?.kind).toBe('crime'); s.w.missions.abandon(); });
});
describe('도시', () => {
  test('같은 시드는 같은 도시, 다른 시드는 다른 도시', () => { const a = new ProceduralCityGenerator(1).generate(), b = new ProceduralCityGenerator(1).generate(), c = new ProceduralCityGenerator(2).generate(); expect(a.solids).toEqual(b.solids); expect(a.solids).not.toEqual(c.solids); });
  test('모든 임무 위치가 유효한 지면이다', () => { for (const m of MISSIONS) for (const st of m.steps) if ('at' in st) { const p = s.w.missions.place(st.at), y = s.w.physics.groundY(p.clone().add(V(0, 3, 0)), 60); expect(y, `${m.id} ${st.t}`).not.toBeNull(); expect(Math.abs(y! - p.y), `${m.id} ${JSON.stringify(st.at)}`).toBeLessThan(8); } });
  test('차도 위에 건물이 튀어나오지 않는다', () => { for (const b of s.w.city.solids) if (b.style !== 6 && b.anchor && b.y - b.h / 2 < 5 && b.z < 795 && Math.abs(b.z + 250) > 60) for (const [v, h] of [[b.x, b.w / 2], [b.z, b.d / 2]]) { const c = Math.floor((v + 800) / 100) * 100 - 750; expect(Math.abs(v - c) + h).toBeLessThan(40); } });
});
