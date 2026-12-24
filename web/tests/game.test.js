import test from 'node:test';
import assert from 'node:assert/strict';
import fx from './fixtures.json' with { type: 'json' };
import { WaveField } from '../src/wave.js';
import { Game, autopilot } from '../src/game.js';

const field = new WaveField();
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('파도 표면이 블렌더판과 같다', () => {
  const p = [0, 0, 0];
  for (const [height, t, curl, x, s, X, Y, Z] of fx.surface) {
    field.surface({ height, t, curl }, x, s, p);
    near(p[0], X, 1e-6, 'x'); near(p[1], Y, 2e-4 * height, `y H${height}`); near(p[2], Z, 2e-4 * height, `z H${height}`);
  }
  for (const [q, v] of fx.smax) near(field.smax(q), v, q < -1 ? .01 : 1e-3, `smax ${q}`);
});

test('26초 플레이 결과가 블렌더판과 같다', () => {
  const g = new Game(field);
  g.start(); g._spawn = () => { g.nextX = 1e9; }; g.rushIn = 1e9;
  let row = 0;
  for (let i = 0; i < 60 * 26; i++) {
    const t = i / 60, keys = new Set(fx.script.filter(([a, b, k]) => a <= t && t < b && k).map(r => r[2]));
    const right = keys.has('right'), left = keys.has('left');
    g.step(1 / 60, { steer: keys.has('up') - keys.has('down'), boost: right, brake: left, spin: right - left, jump: fx.jumps.some(j => Math.abs(t - j) < 1e-6) });
    if (i % 60 === 59) {
      const [mode, ...v] = fx.run[row++];
      assert.equal(g.mode, mode, `mode @${row}s`);
      [g.x, g.curl, g.s, g.th, g.v, g.h, g.energy, g.score, g.height].forEach((a, k) => near(a, v[k], 1e-3 * (1 + Math.abs(v[k])), `값 ${k} @${row}s`));
    }
  }
});

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
function play(policy, seed, limit = 180) {
  const g = new Game(field, 0, rng(seed)); g.start();
  while (g.mode === 'play' && g.t < limit) { g.events.length = 0; g.step(1 / 60, policy(g)); assert.ok(Number.isFinite(g.x + g.s + g.v + g.score)); }
  return g;
}
const med = a => a.sort((x, y) => x - y)[a.length >> 1];

test('가만히 있으면 삼켜지고, 잘 타면 오래 간다', () => {
  const idle = { steer: 0, boost: false, brake: false, spin: 0, jump: false };
  const seeds = [1, 2, 3, 4, 5, 6, 7];
  const lazy = med(seeds.map(s => play(() => idle, s).t)), good = med(seeds.map(s => play(autopilot, s).t));
  assert.ok(lazy > 12 && lazy < 30, `방치 ${lazy}`);
  assert.ok(good > 60, `자동 플레이 ${good}`);
});

test('스핀 착지: 한 바퀴는 성공, 반 바퀴는 실패', () => {
  for (const [turn, ok] of [[Math.PI * 2, true], [Math.PI, false]]) {
    const g = new Game(field); g.start(); g._launch(10); g.spin = turn; g.airT = 1; g.v = 1; g.events.length = 0; g._land();
    assert.equal(g.events.some(e => e.type === 'pop' && e.text.includes('스핀')), ok);
    assert.equal(g.v > 1, ok);
  }
});
