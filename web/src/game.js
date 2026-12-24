// 게임 규칙. 화면과 무관한 순수 로직이며 블렌더판 Game 과 같은 물리입니다.
import { clamp, lerp, damp, interp } from './wave.js';

export const WAVE_HEIGHTS = [15, 20, 25, 32, 40, 50, 62, 76, 90];
export const LEVEL_DISTANCE = 450;
export const START_HEARTS = 3;
const G = 9.81, TAU = Math.PI * 2;
const OBSTACLES = ['buoy', 'log', 'shark'];
const RADIUS = { ring: 2.3, buoy: 1.5, log: 1.9, shark: 2.0 };
const NAMES = { buoy: '부표', log: '통나무', shark: '상어' };

export class Game {
  constructor(field, best = 0, random = Math.random) {
    this.field = field; this.best = best; this.random = random;
    this.mode = 'title';                         // title -> play -> wipeout -> over
    this.reset();
  }

  reset() {
    Object.assign(this, {
      t: 0, modeT: 0, level: 0, height: WAVE_HEIGHTS[0], x: 0, curl: -2.6 * WAVE_HEIGHTS[0],
      s: .62, th: 0, v: 1.05, air: false, h: 0, vh: 0, spin: 0, spinRate: 0, airT: 0,
      energy: .6, hearts: START_HEARTS, inv: 0, score: 0, rings: 0, combo: 0, comboT: 0, bestCombo: 0,
      tube: false, tubeT: 0, tubeBest: 0, rushIn: 20, rushT: 0, shake: 0, things: [], nextX: 90,
      message: null, events: [], record: false, newBest: false, boosting: false, cause: '',
    });
  }

  get q() { return (this.x - this.curl) / this.height; }
  get curlSpeed() { return 1.5 * Math.sqrt(G * this.height) * (1 + .015 * this.level) * (this.rushT > 0 ? 1.17 : 1); }
  get scale() { return 1.35 + this.height / 60; }
  get multiplier() { const q = this.q; return this.tube ? 5 : q < 2 ? 3 : q < 3.6 ? 2 : 1; }
  get speedKmh() { return this.v * this.curlSpeed * 3.6; }

  // 화면 표시용 이벤트: emit('pop', {...}) 등
  emit(type, info = {}) { this.events.push({ type, ...info }); }
  say(text, tone = '') { this.emit('say', { text, tone }); }
  pop(text) { this.emit('pop', { text }); }

  start() { this.reset(); this.mode = 'play'; this.emit('start'); }

  // input: { steer: -1..1, boost, brake, spin: -1..1, jump }
  step(dt, input) {
    this.t += dt; this.modeT += dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    if (this.mode === 'title') { this._ride(dt, autopilot(this)); this.hearts = START_HEARTS; }
    else if (this.mode === 'play') { this._ride(dt, input); this._progress(dt); }
    else this._tumble(dt);
  }

  _ride(dt, input) {
    const { steer, boost, brake, spin, jump } = input;
    const vc = this.curlSpeed;
    let q = this.q;
    const smax = this.field.smax(q);
    const pocket = interp(q, [-1, .2, 1.2, 3, 6, 10], [.86, .98, 1.1, 1.0, .74, .45]);
    const zone = Math.max(.35, 1 - ((this.s - .62) / .62) ** 2);
    this.boosting = false;

    if (!this.air) {
      this.th += (.95 * steer - this.th) * damp(5, dt);
      const steep = .35 + .65 * Math.sin(Math.PI * clamp(this.s * .85 + .08));
      const pump = .72 + .80 * Math.min(1, 1.6 * Math.abs(Math.sin(this.th)));       // 오르내려야 속도가 붙는다
      let acc = (.58 - .006 * this.level) * pocket * zone * pump - .85 * steep * Math.sin(this.th) - .56 * this.v ** 2;
      if (boost && this.energy > .02) {
        acc += .62; this.energy = Math.max(0, this.energy - .34 * dt); this.boosting = true;
      } else this.energy = Math.min(1, this.energy + (this.tube ? .09 : .03) * dt);
      if (brake) acc -= .75;
      this.v = clamp(this.v + acc * dt, .5, 1.75);
      this.s += (this.v * Math.sin(this.th) * .62 + .02 * steep) * dt;

      if (this.s > smax - .015) {
        if (smax > .93 && this.th > .4 && this.v > .72) this._launch(11.5 + 5 * this.v, true);    // 립을 박차고 에어
        else this.th = Math.min(this.th, 0);
        this.s = Math.min(this.s, smax - .015);
      }
      if (this.s < .03) { this.s = .03; this.th = Math.max(this.th, 0); }
      if (jump && !this.air) this._launch(9 + 2 * this.v);
    } else {
      this.airT += dt;
      if (Math.abs(spin) > .25) this.spinRate = 6.6 * spin;
      else {                                                         // 손을 떼면 바른 자세로
        const goal = Math.round(this.spin / TAU) * TAU;
        this.spinRate = clamp((goal - this.spin) * 7, -7, 7);
      }
      this.spin += this.spinRate * dt;
      this.vh -= G * 1.35 * dt;
      this.h += this.vh * dt * this.scale / 1.6;
      this.th += (.5 * steer - this.th) * damp(2, dt);
      this.s += ((.6 - this.s) * .55 + .16 * Math.sin(this.th)) * dt;
      this.s = clamp(this.s, .06, smax - .02);
      if (this.h <= 0 && this.vh < 0) this._land();
    }

    this.x += this.v * vc * Math.cos(this.th * .4) * dt;
    this.curl = Math.max(this.curl + vc * dt, this.x - 9 * this.height);

    q = this.q;
    const was = this.tube;
    this.tube = !this.air && q > -.8 && q < 1.05 && this.s < .9;
    if (this.tube) {
      this.tubeT += dt;
      this.tubeBest = Math.max(this.tubeBest, this.tubeT);
      if (this.tubeT > .35 && this.tubeT - dt <= .35) { this.say('배럴!! 점수 5배', 'gold'); this.emit('tube'); }
    } else if (was) {
      if (this.tubeT > 1 && this.mode === 'play') {
        const bonus = Math.floor(this.tubeT * 400);
        this.score += bonus; this.pop(`배럴 탈출 +${bonus.toLocaleString()}`);
      }
      this.tubeT = 0;
    }
    this.shake = Math.max(this.shake, clamp((1.6 - q) / 2.4) * .55);
    this._things(dt);
  }

  _launch(power, lip = false) {
    this.air = true; this.airT = 0; this.spin = 0; this.h = .05; this.vh = power;
    this.emit('jump', { lip });
  }

  _land() {
    this.air = false; this.h = 0; this.vh = 0;
    const turns = Math.round(this.spin / TAU), off = Math.abs(this.spin - turns * TAU), n = Math.abs(turns);
    this.spin = 0;
    this.emit('land');
    if (off > 1.15) {
      this.v = Math.max(.55, this.v * .62); this.combo = 0; this.shake = .8;
      this.pop('착지 실패!');
      return;
    }
    this.v = Math.min(1.6, this.v + .14 + .1 * n);
    if (this.mode === 'play' && (n || this.airT > 1.4)) {
      const pts = (Math.floor(this.airT * 150) + n * 600) * this.multiplier;
      this.score += pts;
      this.pop(`${n ? `${n * 360}° 스핀` : '에어'} +${pts.toLocaleString()}`);
      this.energy = Math.min(1, this.energy + .2 * n);
    }
  }

  _progress(dt) {
    this.score += this.v * this.curlSpeed * dt * this.multiplier;
    this.inv = Math.max(0, this.inv - dt);
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;

    const level = Math.min(Math.floor(this.x / LEVEL_DISTANCE), WAVE_HEIGHTS.length - 1);
    if (level > this.level) {
      this.level = level;
      const m = WAVE_HEIGHTS[level];
      this.say(`파도 ${m}m!  아파트 ${Math.round(m / 2.8)}층 높이`);
      this.emit('level');
      this.shake = 1;
    }
    const target = WAVE_HEIGHTS[this.level];
    if (this.height < target) {
      const q = this.q;                                              // 커지는 동안 거리 비율 유지
      this.height = Math.min(target, this.height + Math.max(1, target * .09) * dt);
      this.curl = this.x - q * this.height;
    }
    if (this.height > 26.21 && !this.record) { this.record = true; this.say('실제 세계 기록 26.2m 돌파!', 'gold'); }

    this.rushT = Math.max(0, this.rushT - dt);
    const before = this.rushIn;
    this.rushIn -= dt;
    if (before > 2 && this.rushIn <= 2) { this.say('파도가 덮쳐온다! 부스트!', 'warn'); this.emit('warn'); }
    if (this.rushIn <= 0) { this.rushT = 5; this.rushIn = lerp(20, 28, this.random()); this.shake = 1; }
    if (this.q < -.8) this.wipeout('파도에 삼켜졌습니다');
  }

  _things(dt) {
    const ahead = this.x + 8 * this.height + 160;
    while (this.nextX < ahead) this._spawn();
    const k = this.scale / 1.6, face = 1.35 * this.height;
    this.things = this.things.filter(o => (o.x - this.curl) / this.height >= -.6 && o.x >= this.x - 60);
    for (const o of this.things) {
      if (o.amp) o.s = clamp(o.s0 + o.amp * Math.sin(this.t * 1.1 + o.phase), .06, .92);
      if (!o.alive) continue;
      const r = RADIUS[o.kind] * k;
      if (Math.abs(o.x - this.x) > r + 1 || Math.abs(o.s - this.s) * face > r) continue;
      if (o.kind === 'ring') {
        if (this.h < 4.5 * k) { o.alive = false; this._collect(); }
      } else if (this.h < 1.7 * k && this.inv <= 0 && this.mode === 'play') { o.alive = false; this._hit(o); }
    }
  }

  _add(kind, x, s, amp = 0) {
    this.things.push({ kind, x, s, s0: s, amp, phase: this.random() * TAU, alive: true });
  }

  _spawn() {
    const R = this.random, u = (a, b) => lerp(a, b, R());
    const gap = this.curlSpeed * lerp(1.55, .85, clamp(this.level / 7)), x = this.nextX;
    if (R() < .46) {                                                 // 물결 모양 링 줄
      const n = 5 + Math.floor(R() * 4), mid = u(.35, .65), amp = u(.12, .26), ph = R() * TAU, step = this.curlSpeed * .32;
      for (let i = 0; i < n; i++) this._add('ring', x + i * step, clamp(mid + amp * Math.sin(ph + i * .6), .1, .88));
      this.nextX = x + n * step + gap * .6;
    } else {
      const kind = OBSTACLES[Math.floor(R() * 3)], s = u(.12, .85);
      this._add(kind, x, s, kind === 'shark' ? u(.12, .28) : 0);
      if (R() < .12 * this.level) this._add(R() < .5 ? 'buoy' : 'log', x + 3, (s + u(.35, .6)) % .85 + .05);
      this.nextX = x + gap;
    }
    this.nextX += u(0, gap * .35);
  }

  _collect() {
    if (this.mode !== 'play') return;
    this.rings++; this.combo++; this.comboT = 2.2;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const pts = 50 * Math.min(this.combo, 10) * this.multiplier;
    this.score += pts;
    this.energy = Math.min(1, this.energy + .07);
    this.emit('ring', { combo: this.combo });
    if (this.combo % 5 === 0) this.pop(`콤보 x${this.combo}  +${pts.toLocaleString()}`);
  }

  _hit(o) {
    this.hearts--; this.inv = 2; this.combo = 0; this.shake = 1;
    this.v = Math.max(.6, this.v * .72);
    this.emit('hit');
    this.pop(`${NAMES[o.kind]} 충돌!`);
    if (this.hearts <= 0) this.wipeout(`${NAMES[o.kind]}에 부딪혀 넘어졌습니다`);
  }

  wipeout(cause) {
    this.mode = 'wipeout'; this.modeT = 0; this.cause = cause;
    this.newBest = this.score > this.best;
    this.best = Math.max(this.best, Math.floor(this.score));
    this.shake = 1.5; this.tube = false; this.vh = 7; this.air = true; this.boosting = false;
    this.emit('wipeout');
  }

  _tumble(dt) {                                                      // 파도가 서퍼를 집어삼키는 슬로모션
    const d = dt * .45;
    this.curl += this.curlSpeed * d;
    this.x += this.curlSpeed * .55 * d * Math.max(0, 1 - this.modeT * .3);
    this.spin += 7 * d;
    this.vh -= G * d;
    this.h = Math.max(-1.5, this.h + this.vh * d);
    this.s = Math.max(.12, this.s - .1 * d);
    this.shake = Math.max(this.shake, .5 * clamp(1 - this.modeT / 3));
    if (this.mode === 'wipeout' && this.modeT > 2.2) { this.mode = 'over'; this.emit('over'); }
  }
}

// 타이틀 화면 시연용 자동 플레이
export function autopilot(g) {
  let goal = .55 + .27 * Math.sin(g.t * 1.5);
  for (const o of g.things)
    if (o.kind !== 'ring' && o.alive && o.x > g.x && o.x - g.x < g.curlSpeed * 1.3 && Math.abs(o.s - g.s) < .22)
      goal = o.s > .5 ? o.s - .32 : o.s + .32;
  return { steer: goal > g.s + .05 ? 1 : goal < g.s - .05 ? -1 : 0, boost: g.q < 1.5, brake: g.q > 3.4, spin: 0, jump: false };
}
