import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { Sim } from './sim';
import { V } from '../../core/math';
import { settingsStore } from '../../core/profile';
import { ABILITIES } from '../../abilities/AbilitySystem';
let s: Sim;
beforeAll(async () => { s = await Sim.create(); });
const O = V(150, 1.2, 350); // 물결 광장
beforeEach(() => { settingsStore.setState({ difficulty: 'normal' }); s.input.clear(); const w = s.w; w.missions.active = null; w.missions.crimes = []; w.missions.crimeTimer = 1e9; w.clearEnemies(); w.combat.reset(); w.abilities.cd = {}; w.abilities.cloakCd = 0; w.forceHero('doha'); w.profile.focus = 0; w.healHero(999); w.hero.teleport(O.clone(), 0); s.yaw = 0; s.run(0.5); w.combat.iframe = 0; });
const foe = (t: any, dz = 2, dx = 0, alert = true) => s.w.spawnEnemy(t, V(O.x + dx, 0.3, O.z + dz), alert);
const wait = (sec: number, f: () => boolean) => s.run(sec, () => f());

describe('공격', () => {
  test('콤보가 적을 쓰러뜨리고 집중과 경험치를 준다', () => { const e = foe('brawler'); const xp = s.w.profile.xp; wait(8, () => { s.w.combat.iframe = 1; s.input.press('attack'); return !e.alive; }); expect(e.alive).toBe(false); expect(s.w.profile.focus).toBeGreaterThan(10); expect(s.w.profile.xp + s.w.profile.level * 1000).toBeGreaterThan(xp + 1000); });
  test('등 뒤 멀리 있는 적은 맞지 않는다', () => { const e = foe('brawler', -30, 0, false); s.input.press('attack'); s.run(0.6); expect(e.hp).toBe(e.maxHp); });
  test('띄우기로 적이 공중에 뜨고 공중 콤보가 이어진다', () => { const e = foe('brawler', 1.6); s.w.combat.iframe = 9; s.input.press('heavy'); let top = 0; wait(1.2, () => { top = Math.max(top, e.pos.y); return false; }); expect(top).toBeGreaterThan(2.5); });
  test('방벽꾼은 정면 근접을 막지만 묶으면 뚫린다', () => { const e = foe('bulwark', 1.8); e.yaw = Math.PI; s.w.combat.iframe = 9; s.input.press('attack'); s.run(0.4); expect(e.hp).toBe(e.maxHp); e.applyBind(6); s.input.press('attack'); s.run(0.6); expect(e.hp).toBeLessThan(e.maxHp); });
  test('테더 사격 세 번이면 묶인다', () => { const e = foe('brawler', 9); s.w.combat.iframe = 9; for (let i = 0; i < 3; i++) { s.input.press('tether'); s.run(0.28); } expect(e.state).toBe('bound'); });
  test('상자를 끌어다 던져 피해를 준다', () => { s.w.physics.spawnProp(V(O.x + 3, 1, O.z)); s.run(0.3); const e = foe('brawler', 11); s.w.combat.iframe = 9; s.input.press('pull'); wait(2, () => e.hp < e.maxHp); expect(e.hp).toBeLessThan(e.maxHp - 20); s.w.physics.clearProps(); });
  test('필살기는 집중 50을 쓰고 큰 피해를 준다', () => { const e = foe('bulwark', 2); s.w.profile.focus = 60; s.input.press('finisher'); s.run(1.4); expect(s.w.profile.focus).toBeLessThan(40); expect(e.hp).toBeLessThan(e.maxHp * 0.4); });
});
describe('방어', () => {
  test('가만히 있으면 맞는다', () => { foe('brawler', 2); const hp = s.w.profile.hp.doha; wait(8, () => s.w.profile.hp.doha < hp - 5); expect(s.w.profile.hp.doha).toBeLessThan(hp - 5); });
  test('타이밍에 맞춘 패링은 피해 없이 적을 기절시킨다', () => { const e = foe('brawler', 2), hp = s.w.profile.hp.doha; const ok = wait(8, () => { if (e.state === 'windup' && e.threat < 0.02) s.input.press('parry'); return e.stunT > 1.5; }); expect(ok).toBe(true); expect(s.w.profile.hp.doha).toBeGreaterThanOrEqual(hp - 0.01); });
  test('완벽 회피는 피해가 없고 시간이 느려진다', () => { const e = foe('brawler', 2), hp = s.w.profile.hp.doha; const ok = wait(8, () => { if (e.state === 'windup' && e.threat < 0.15) s.input.press('dodge'); return s.w.combat.slowmo > 0; }); expect(ok).toBe(true); s.run(0.5); expect(s.w.profile.hp.doha).toBeGreaterThanOrEqual(hp - 0.01); expect(s.w.profile.focus).toBeGreaterThanOrEqual(14); });
  test('동시 공격 인원이 난이도 제한을 넘지 않는다', () => { for (let i = 0; i < 5; i++) foe('brawler', Math.cos(i) * 5, Math.sin(i) * 5); s.w.invulnerable = true; let mx = 0; s.run(12, () => { mx = Math.max(mx, s.w.enemies.filter((e) => e.token).length); }); s.w.invulnerable = false; expect(mx).toBeGreaterThan(0); expect(mx).toBeLessThanOrEqual(2); });
  test('난이도가 받는 피해를 바꾼다', () => { const hit = (d: any) => { settingsStore.setState({ difficulty: d }); s.w.healHero(999); s.w.combat.iframe = 0; const a = s.w.profile.hp.doha; s.w.combat.hurtHero(20, null, false); return a - s.w.profile.hp.doha; }; const easy = hit('story'), hard = hit('hard'); expect(hard).toBeGreaterThan(easy * 3); });
  test('쓰러지면 부활한다', () => { s.w.combat.hurtHero(9999, null, true); expect(s.w.hero.fsm.state).toBe('down'); s.run(3.2); expect(s.w.profile.hp.doha).toBeGreaterThan(50); expect(s.w.hero.fsm.state).not.toBe('down'); });
});
describe('능력과 전환', () => {
  for (const hero of ['doha', 'raon'] as const) for (let i = 0; i < 4; i++) test(`${ABILITIES[hero][i].name}: 피해와 재사용 대기`, () => { s.w.forceHero(hero); const e = [foe('bulwark', 3), foe('brawler', 4, 1.5), foe('brawler', 4, -1.5)]; s.w.combat.iframe = 9; s.run(0.05); s.input.press(`ab${i + 1}` as any); s.run(2.4); expect(e.some((x) => x.hp < x.maxHp)).toBe(true); expect(s.w.abilities.cd[ABILITIES[hero][i].id]).toBeGreaterThan(0); });
  test('과중력은 피해를 키우고 시간이 지나면 끝난다', () => { s.input.press('ab4'); s.run(0.1); expect(s.w.combat.surge).toBeGreaterThan(5); s.run(11); expect(s.w.combat.surge).toBe(0); });
  test('은신 중에는 경계하던 적이 추적을 멈춘다', () => { s.w.forceHero('raon'); const e = foe('brawler', 9); s.run(0.3); s.input.press('gadget'); s.run(0.6); expect(s.w.combat.cloak).toBeGreaterThan(0); expect(e.state).toBe('patrol'); });
  test('도구 세 가지가 모두 작동한다', () => { for (const g of ['net', 'lift', 'pulse'] as const) { s.w.clearEnemies(); s.w.combat.gadget = g; const n = s.w.combat.gadgets[g], e = foe('brawler', 6); s.input.press('gadget'); s.run(0.5); expect(s.w.combat.gadgets[g]).toBe(n - 1); expect(e.helpless).toBe(true); } });
  test('교대해도 각자의 체력과 진행이 보존된다', () => { const p = s.w.profile; p.hp.doha = 77; p.focus = 40; s.w.switchCd = 0; s.input.press('switchHero'); s.run(0.05); expect(p.hero).toBe('raon'); expect(p.focus).toBeCloseTo(40, 0); p.hp.raon = 50; s.w.switchCd = 0; s.input.press('switchHero'); s.run(0.02); expect(p.hero).toBe('doha'); expect(p.hp.doha).toBeCloseTo(77, 0); });
});
