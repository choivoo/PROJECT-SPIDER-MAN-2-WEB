import { describe, expect, test } from 'vitest';
import { GameLoop, FIXED_DT } from '../../core/GameLoop';
import { EventBus } from '../../core/EventBus';
import { newProfile, sanitizeProfile } from '../../core/profile';
import { SaveManager } from '../../save/SaveManager';
import { TetherSwingController } from '../../traversal/TetherSwingController';
import { stepGlide } from '../../traversal/GlideModel';
import { computeMods, SKILLS } from '../../combat/skills';
import { buildClips } from '../../animation/clips';
import { BONES, buildBody, type BodyStyle } from '../../characters/HumanoidBuilder';
import { MOVE } from '../../traversal/config';
import { V } from '../../core/math';

describe('게임 루프', () => {
  test('긴 프레임에도 물리 스텝이 폭주하지 않는다', () => { let n = 0; const l = new GameLoop(() => n++, () => {}, () => {}); l.advance(3); expect(n).toBe(5); l.advance(0); expect(n).toBeLessThanOrEqual(6); });
  test('20fps 와 120fps 에서 1초 동안 같은 스텝 수', () => { const run = (f: number) => { let n = 0; const l = new GameLoop(() => n++, () => {}, () => {}); for (let i = 0; i < f; i++) l.advance(1 / f); return n; }; expect(Math.abs(run(20) - run(120))).toBeLessThanOrEqual(1); });
  test('이벤트 구독 해제', () => { const b = new EventBus(); let n = 0; const off = b.on('shake', () => n++); b.emit('shake', { amount: 1 }); off(); b.emit('shake', { amount: 1 }); expect(n).toBe(1); });
});
describe('스윙 물리', () => {
  const make = () => { const c = new TetherSwingController(), b = { pos: V(0, 60, 0), vel: V() }; c.active = true; c.pivot.set(0, 80, 25); c.length = c.targetLength = c.pivot.distanceTo(b.pos); return { c, b }; };
  test('보조 없는 진자는 10초 뒤에도 에너지 손실이 12% 미만이다', () => { const { c, b } = make(), E = () => 0.5 * b.vel.lengthSq() + MOVE.gravity * b.pos.y, e0 = E(); for (let i = 0; i < 600; i++) b.pos.add(c.step(b, V(), FIXED_DT, 0)); expect(Math.abs(E() - e0) / (MOVE.gravity * 20)).toBeLessThan(0.12); });
  test('로프 길이를 절대 넘지 않는다', () => { const { c, b } = make(); b.vel.set(30, 10, 40); for (let i = 0; i < 600; i++) { b.pos.add(c.step(b, V(0, 0, 1), FIXED_DT)); expect(b.pos.distanceTo(c.pivot)).toBeLessThan(c.length + 0.01); } });
  test('진자는 최저점에서 가장 빠르다', () => { const { c, b } = make(); let vm = 0, low = 0; for (let i = 0; i < 200; i++) { b.pos.add(c.step(b, V(), FIXED_DT, 0)); if (b.vel.length() > vm) { vm = b.vel.length(); low = b.pos.y; } } expect(low).toBeLessThan(80 - c.length + 1.5); });
  test('해제해도 속도가 유지된다', () => { const { c, b } = make(); b.vel.set(0, 8, 30); const v = b.vel.length(); c.release(b, false); expect(b.vel.length()).toBeGreaterThanOrEqual(v); });
  test('앵커 연결 시 지면 여유 높이를 지키는 길이로 줄인다', () => { const c = new TetherSwingController(), b = { pos: V(0, 10, 0), vel: V(0, 0, 20) }; c.attach(V(15, 50, 20), b, V(0, 0, 1), 1, 0); expect(c.pivot.y - c.targetLength).toBeGreaterThanOrEqual(3); expect(Math.abs(c.pivot.x)).toBeLessThan(15); });
});
describe('활공', () => {
  test('중립 활공은 전진하며 완만하게 내려간다', () => { const v = V(0, 0, 20); let z = 0, y = 0; for (let i = 0; i < 1200; i++) { stepGlide(v, { turn: 0, pitch: 0, updraft: 0 }, FIXED_DT); z += v.z / 60; y += v.y / 60; } expect(y).toBeLessThan(0); expect(z / -y).toBeGreaterThan(2.5); });
  test('기수를 숙이면 더 빠르다', () => { const run = (p: number) => { const v = V(0, 0, 20); for (let i = 0; i < 300; i++) stepGlide(v, { turn: 0, pitch: p, updraft: 0 }, FIXED_DT); return v.length(); }; expect(run(1)).toBeGreaterThan(run(0) + 5); });
});
describe('저장', () => {
  const mem = () => { const m = new Map<string, unknown>(); return { m, b: { name: 't', get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: unknown) => { m.set(k, structuredClone(v)); } } }; };
  test('저장 후 그대로 복원된다', async () => { const s = await SaveManager.open(mem().b), p = newProfile(); p.level = 5; p.skills.c1 = true; p.checkpoint = { id: 'm2', step: 3 }; p.pos = [1, 2, 3]; expect(await s.save('slot1', p)).toBe(true); const q = await s.load('slot1'); expect({ ...q, savedAt: 0 }).toEqual({ ...p, savedAt: 0 }); });
  test('본 저장이 깨지면 백업에서 복구한다', async () => { const { m, b } = mem(), s = await SaveManager.open(b), p = newProfile(); p.level = 2; await s.save('auto', p); p.level = 3; await s.save('auto', p); m.set('auto', { junk: 1 }); expect((await s.load('auto'))?.level).toBe(2); });
  test('비정상 값은 기본값으로 바로잡는다', () => { const r = sanitizeProfile({ version: 1, hero: 'raon', pos: [NaN, 0, 0], level: 'x', hp: null }); expect(r?.pos).toEqual(newProfile().pos); expect(r?.level).toBe(1); expect(sanitizeProfile(null)).toBeNull(); expect(sanitizeProfile({ version: 9 })).toBeNull(); });
});
describe('데이터', () => {
  test('기술은 해당 히어로에게만 적용된다', () => { const own = { d1: true, c4: true }; expect(computeMods(own, 'doha').ability).toBe(1.25); expect(computeMods(own, 'raon').ability).toBe(1); expect(computeMods(own, 'raon').maxHp).toBe(30); for (const s of SKILLS) if (s.req) expect(SKILLS.some((r) => r.id === s.req && r.tree === s.tree)).toBe(true); });
  test('두 히어로의 클립은 이름이 같고 동작은 다르다', () => { const a = buildClips('doha'), b = buildClips('raon'); for (const n of ['idle', 'run', 'swingDownL', 'swingUpR', 'jump', 'glide', 'crawl', 'dodge']) { expect(a.has(n) && b.has(n)).toBe(true); a.get(n)!.tracks.forEach((t) => expect([...t.values].every(Number.isFinite)).toBe(true)); } expect([...a.get('idle')!.tracks[0].values]).not.toEqual([...b.get('idle')!.tracks[0].values]); });
  test('모든 캐릭터 메시의 스킨 가중치와 좌표가 유효하다', () => { for (const s of ['doha', 'raon', 'brawler', 'gunner', 'bulwark', 'dasher', 'mender', 'boss', 'civilian'] as BodyStyle[]) { const g = buildBody(s, 1.1), w = g.getAttribute('skinWeight'), ix = g.getAttribute('skinIndex'); expect([...(g.getAttribute('position').array as Float32Array)].every(Number.isFinite)).toBe(true); for (let i = 0; i < w.count; i++) { expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 3); expect(ix.getX(i)).toBeLessThan(BONES.length); } } });
});
