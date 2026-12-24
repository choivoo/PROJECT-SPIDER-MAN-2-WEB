// The heroine: state machine, movement, combat rules, and the bigger composed effects her moves call.
import * as THREE from 'three';
import { Rig, NCH, CH, mix, pose, sample } from './rig.js';
import { M, STAND, READY, DEEP } from './moves.js';
import { Umbrella, TIP } from './umbrella.js';
import { RED, WHITE, PALE, GOLD, VIOLET } from './vfx.js';
import { D2R, clamp, damp, lerp, rand, smooth, wrap, G } from './util.js';
import { may, stateOf, side } from './combat.js';
import { CAST } from './cast.js';

const RUN = 5.6, SPRINT = 8.2, GRAV = 24, _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const FN = { ThumbProximal: 1, IndexProximal: 1, MiddleProximal: 1, RingProximal: 1, LittleProximal: 1, IndexIntermediate: 1, MiddleIntermediate: 1, RingIntermediate: 1, LittleIntermediate: 1, IndexDistal: .8, MiddleDistal: .8, RingDistal: .8, LittleDistal: .8 };

export class Player {
  constructor(game, vrm, { remote = false, id = 'me', who = 'soe' } = {}) {
    this.who = who; const D = this.def = CAST[who]; this.M = D.M; this.pow = 1; this.g = game; this.vrm = vrm; this.remote = remote; this.id = id; this.pos = new THREE.Vector3(0, 0, -7); this.vel = new THREE.Vector3(); this.yaw = 0; this.root = new THREE.Group(); game.scene.add(this.root); this.root.add(vrm.scene); vrm.scene.rotation.y = 0;
    const H = vrm.humanoid, bones = {}; for (const n of ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', ...['left', 'right'].flatMap(s => ['Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot'].map(b => s + b))]) { const b = H.getNormalizedBoneNode(n); if (b) bones[n] = b; }
    const fing = []; for (const s of ['left', 'right']) for (const k in FN) { const b = H.getNormalizedBoneNode(s + k.replace('ThumbProximal', 'ThumbProximal')); if (b) fing.push([b, s === 'left' ? 1 : -1, k, FN[k]]); } let last = -1;
    this.rig = new Rig(bones, { fingers: (grip, flip) => { if (Math.abs(grip - last) < .02) return; last = grip; for (const [b, sg, k, w] of fing) { const c = sg < 0 ? 1.32 : lerp(.34, 1.30, grip); if (k === 'ThumbProximal') b.rotation.set(.1, -sg * .55 * (flip ? 1 : 1), 0); else b.rotation.set(0, 0, sg * -c * w * (flip ? -1 : 1) * -1 * -1); } } });
    if (this.rig.flip) vrm.scene.rotation.y = Math.PI;
    this.umb = D.weapon ? D.weapon(this) : new Umbrella(remote ? 0x7a48ff : 0xff2438); this.root.add(this.umb.g); if (this.umb.off) this.root.add(this.umb.off);
    this.cur = new Float32Array(READY); this.from = new Float32Array(READY); this.out = new Float32Array(NCH); this.blend = 1; this.blendT = 0; this.phase = 0; this.sp = 0;
    this.look = new THREE.Vector3(); this.reset();
  }
  get state() { return stateOf(this.name ?? '', this.clip, this.dead, this.air); }
  can(act) { return may(act, this.state, this.clip, this.t); }
  reset() { this.maxHp = this.maxHp0 ?? this.def.hp; this.hp = this.maxHp; this.airN = 0; this.airD = 1; this.guardT = 9; this.rip = 0; this.hang = 0; this.dashN = 0; this.gauge = 0; this.energy = this.g.mode === 'practice' ? 100 : 35; this.deep = 0; this.cdE = 0; this.stam = 100; this.clip = null; this.t = 0; this.buf = null; this.bufT = 0; this.inv = 0; this.perfect = 0; this.lastAtk = 9; this.next = null; this.held = 0; this.vis = 1; this.air = false; this.vy = 0; this.combo = 0; this.comboT = 0; this.afterPull = 0; this.dead = false; this.thrown = 0; this.pos.y = 0; this.floor = 0; this.want = null; this.wantM = 0; this.sp = 0; this.gazeAt = null; this.vel.set(0, 0, 0); this.alt = 0; this.stats = { dmg: 0, parry: 0, dodge: 0, hits: 0, max: 0 }; }
  // ---- space helpers used by the moves
  at(x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return new THREE.Vector3(this.pos.x + x * c + z * s, this.pos.y + y, this.pos.z - x * s + z * c); }
  dir(x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return new THREE.Vector3(x * c + z * s, y, -x * s + z * c); }
  tip() { return this.umb.g.localToWorld(_v.set(0, TIP, 0)).clone(); }
  head() { return this.at(this.rig.W.head.x, this.rig.W.head.y + .08, this.rig.W.head.z + .14); }
  slash(o) { return this.g.vfx.slash(this, { ...o, col: !o.col ? this.col : o.col === WHITE ? this.pale : o.col }); }
  get glow() { return this.who === 'soe' ? 0xff3040 : this.def.tint; }
  get pale() { return this.who === 'soe' ? WHITE : PALE; }
  // petals in the colour of whoever sheds them
  petals(p, n, sp, o = {}) { const c = this.col.c; this.g.vfx.feathers(p, n, sp, this.who === 'soe' ? o : { ...o, red: .6, c: c.map(v => v * 1.3), k: this.col.h }); }
  kick(k) { if (!this.remote) this.g.camc.shake(k); }
  get col() { return this.remote && this.who === 'soe' ? VIOLET : this.def.col; }
  play(name, o = {}) {
    const c = this.M[name]; if (!c) return; this.name = name; this.clip = c; this.t = o.t ?? 0; this.evI = 0; this.sdI = 0; this.next = c.next ?? null; this.setFrom(o.fade ?? .07); if (!c.loop || o.fresh) this.held = 0; this.uid = (this.uid ?? 0) + 1;
    if (o.yaw !== undefined) this.yaw = o.yaw; if (!this.remote && !o.silent) this.g.net?.act({ a: name, y: +this.yaw.toFixed(3), p: this.pos.toArray().map(v => +v.toFixed(2)) });
  }
  setFrom(d) { this.from.set(this.out); for (const k of ['turn', 'spin']) { const i = CH[k][0]; this.from[i] = k === 'spin' ? this.from[i] % 360 : wrap(this.from[i] * D2R) / D2R; } this.blendT = 0; this.blend = d; }
  stop() { this.setFrom(.16); this.clip = null; this.name = null; this.lastAtk = 0; }
  // ---- input -> actions.  Called every frame for the local player only
  control(dt, inp, cam) {
    const mx = inp.mx, my = inp.my, m = Math.min(1, Math.hypot(mx, my)), a = m > .12 ? Math.atan2(-mx, my) + cam.yaw : null; this.want = a; this.wantM = m;
    if (inp.pressed.heavy) this.push('heavy'); if (inp.pressed.attack) this.push('attack'); if (inp.pressed.dash) this.push('dash'); if (inp.pressed.e) this.push('e'); if (inp.pressed.r) this.push('r'); if (inp.pressed.jump) this.push('jump'); this.atkHeld = inp.down.attack ? (this.atkHeld ?? 0) + dt : 0;
    this.bufT -= dt; if (this.bufT <= 0) this.buf = null; const M = this.M, c = this.clip, t = this.t, free = !c || t >= c.cancel || (c.cancel === 0 && !c.hold), b = this.buf;
    if (this.dead) return; if (this.g.climb?.control(this, inp, a, m)) return;
    // the umbrella opens for as long as the guard button is held.  The first moment of it is the perfect guard
    if (inp.down.guard && this.name !== 'guard' && this.name !== 'guardHit' && !this.air && this.can('guard') && !b) { this.guardT = 0; return this.begin('guard'); }
    if (this.name === 'guard' || this.name === 'guardHit') { this.guardT += dt; if (!inp.down.guard && t > .10 && !b) return this.stop(); }
    // the heavy grows out of a held attack button
    if (this.atkHeld > .26 && !this.heavyDone && !this.air && (!c || (/^[bd]\d/.test(this.name) && t > .22))) { this.heavyDone = true; if (this.deep > 0) { if (this.afterPull > 0) return this.begin('engraveIn'); return this.begin('whirl'); } return this.begin('heavy'); }
    if (!inp.down.attack) this.heavyDone = false;
    if (this.name === 'whirl' && (!inp.down.attack || this.held > 3.2)) { if (this.t > .1) return this.begin('d4'); }
    if (this.name === 'engrave') { this.held += dt; if ((this.held > c.minHold && !inp.down.attack) || this.held > c.maxHold) { const h = this.held; this.begin('engraveOut'); this.held = h; } return; }
    if (!b) return; const act = (k, o) => { this.buf = null; this.begin(k, o); };
    if (b === 'r' && this.energy >= 100 && !this.deep && !this.air && this.can('r')) { this.energy = 0; return act('r'); }
    if (b === 'dash' && this.can('dash') && this.name !== 'engraveIn' && this.stam >= 22) {
      if (this.air) { if (this.airD < 1) return; this.airD--; this.stam -= 22; this.stamWait = .5; this.dashYaw = a ?? this.yaw; this.hang = .22; this.vy = 0; return act('airDash', { yaw: this.dashYaw }); }
      if (this.name === 'down') { this.stam -= 22; this.stamWait = .5; this.dashYaw = a ?? this.yaw + Math.PI; return act('roll', { yaw: a === null ? this.yaw : a }); }
      this.stam -= 28; this.stamWait = .5; const back = a === null; const y = back ? this.yaw : a; this.dashYaw = back ? this.yaw + Math.PI : a; return act(back ? 'dashB' : 'dash', { yaw: y }); }
    if (b === 'e' && !this.air && this.can('e')) {
      if (this.gauge >= 100 && (this.def.deep ? this.deep > 0 : M.e2)) { this.gauge = 0; return act(this.def.deep ? 'pull' : 'e2'); }
      if (this.cdE <= 0) { this.cdE = this.maxE; return act('e'); } }
    if (b === 'jump' && (this.can('jump') || this.name === 'fall' && this.g.t - (this.edgeT ?? -9) < .16) && (free || this.air || this.state === 'guard')) { this.edgeT = -9; this.vy = 9.2; this.air = true; this.airN = 0; this.airD = 1; if (a !== null) this.yaw = a; return act('jump'); }
    if (b === 'heavy') {
      if (this.air) { if (this.name !== 'plunge' && this.pos.y - this.floor > .5) { this.vy = -24; act('plunge'); } return; }
      if (/^[bd]\d$/.test(this.name) && t > .16 && M.launch) return act('launch'); if (!free && this.state !== 'guard') return;
      return act(this.deep > 0 ? (this.afterPull > 0 ? 'engraveIn' : 'whirl') : 'heavy'); }
    if (b === 'attack') {
      if (this.air) { if (this.name === 'plunge' || this.pos.y - this.floor <= .5) return; if (this.airN < 3 && M.a1) { if (!free && this.name !== 'jump' && this.name !== 'airDash' && !(this.name === 'launch' && t > .30)) return; this.airN++; this.vy = Math.max(this.vy, 0) * .4; return act('a' + this.airN); } if (!free) return; this.vy = -22; return act('plunge'); }
      if (this.rip > 0 && t > .06) { this.rip = 0; return act('counter'); }
      if (this.deep > 0 && this.afterPull > 0 && this.name === 'pull' && t > 1.2) return act('engraveIn');
      if (this.perfect > 0 && c?.dash && t > .06) { this.perfect = 0; return act('counter'); }
      if (c?.dash && t > .10) return act('dashAtk'); if (!free) return;
      const D = this.deep > 0, n = (c?.next ?? (this.lastAtk < .55 ? this.nx : null)); let k = D ? 'd1' : 'b1'; if (n && n[0] === (D ? 'd' : 'b')) k = n; act(k); }
  }
  push(k) { this.buf = k; this.bufT = k === 'attack' ? .32 : .26; }
  get maxE() { return (this.def.cdE ?? 7) * (this.cdr ?? 1); }
  begin(k, o = {}) {
    const c = this.M[k], T = this.g.target(this.pos); if (!c.dash && !c.cine && T) { // attacks turn towards the enemy, or the stick if it is far away
      const dx = T.x - this.pos.x, dz = T.z - this.pos.z, d = Math.hypot(dx, dz); if (d < 9.5) o.yaw = Math.atan2(dx, dz); else if (this.want !== null && this.want !== undefined) o.yaw = this.want; }
    if (c.next) this.nx = c.next; this.play(k, { fade: c.dash ? .05 : /^e$|parry/.test(k) ? .05 : .08, ...o }); if (c.dash) { this.inv = k === 'roll' ? .5 : .30; this.g.onDash(this); } if (k === 'r') this.g.onUlt(this);
  }
  hit(o) { if (this.remote) return; this.g.playerHit(this, o); }
  // o.un: cannot be blocked, only dodged or answered with the E parry
  hurt(dmg, from, kind, o = {}) {
    if (this.dead || this.g.over) return 'no'; const c = this.clip, dx = from.x - this.pos.x, dz = from.z - this.pos.z, sd = side(this.yaw, dx, dz);
    if (this.state === 'guard' && !this.remote && (sd !== 'B' || kind === 'big')) {
      this.yaw = Math.atan2(dx, dz); if (this.guardT < .20) { this.play('deflect'); this.guardT = 9; this.inv = .35; this.rip = .95; this.stam = Math.min(100, this.stam + 24); this.gauge = Math.min(100, this.gauge + 14); this.energy = Math.min(100, this.energy + 8); this.stats.parry++; this.g.onGuard(this, true); return 'parry'; }
      const cost = kind === 'big' || o.un ? 60 : 24 + dmg / 90; if (!o.un && this.stam > cost) { this.stam -= cost; this.stamWait = .9; dmg = Math.round(dmg * .14 * this.def_); this.hp = Math.max(1, this.hp - dmg); this.play('guardHit', { fade: .03 }); this.g.onGuard(this, false, dmg); return 'guard'; }
      this.stam = 0; this.stamWait = 1.4; dmg = Math.round(dmg * .6 * this.def_); this.hp = Math.max(1, this.hp - dmg); this.play('gbreak', { fade: .04 }); this.g.onHurt(this, dmg); this.g.onCrush(this); return 'hit'; }
    if (c?.parry && this.t >= c.parry[0] && this.t <= c.parry[1]) { this.yaw = Math.atan2(from.x - this.pos.x, from.z - this.pos.z); this.play('parry'); this.cdE = 1.5; this.gauge = Math.min(100, this.gauge + 25); this.energy = Math.min(100, this.energy + 18); this.stats.parry++; this.g.onParry(this); return 'parry'; }
    if (c?.invul) return 'inv'; if (this.inv > 0) { if (c?.dash && !this.perfect && this.t < .24) { this.perfect = 1.1; this.stats.dodge++; this.g.onPerfect(this); } return 'dodge'; }
    const red = (this.deep > 0 ? .75 : 1) * this.def_; dmg = Math.round(dmg * red); if (this.shield > 0) { const q = Math.min(this.shield, dmg); this.shield -= q; dmg -= q; if (!dmg) { this.g.onGuard(this, false, 0); return 'guard'; } } this.hp = Math.max(0, this.hp - dmg); this.g.onHurt(this, dmg); this.combo = 0;
    if (this.hp <= 0) { this.dead = true; this.deep = 0; this.air = false; this.play('dead'); this.g.onDead(this); return 'dead'; }
    if (!c?.hyper || kind === 'big') { const big = kind === 'big' || this.air; if (big || sd === 'F') this.yaw = Math.atan2(dx, dz); this.air = false; this.pos.y = this.floor; this.play(big ? 'down' : { F: 'hit', B: 'hitB', L: 'hitL', R: 'hitR' }[sd]); this.inv = big ? 1.6 : .5; } return 'hit';
  }
  get def_() { return this.armor ?? 1; }
  update(dt) {
    const g = this.g, c = this.clip; this.lastAtk += dt; this.cdE = Math.max(0, this.cdE - dt); this.inv = Math.max(0, this.inv - dt); this.perfect = Math.max(0, this.perfect - dt); this.rip = Math.max(0, this.rip - dt); this.hang = Math.max(0, this.hang - dt); this.afterPull = Math.max(0, this.afterPull - dt); this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    if ((this.stamWait = (this.stamWait ?? 0) - dt) <= 0) this.stam = Math.min(100, this.stam + 38 * dt); if (this.deep > 0 && !(c?.invul)) { this.deep -= dt; if (this.deep <= 0) this.endDeep(); }
    let P = null; const S = Math.sin, K = Math.cos;
    if (c) {
      const t0 = this.t; this.t += dt; let t = this.t;
      while (c.ev && this.evI < c.ev.length && c.ev[this.evI][0] <= t) c.ev[this.evI++][1](this); if (this.clip !== c) return this.update(0);
      while (c.snd && this.sdI < c.snd.length && c.snd[this.sdI][0] <= t) g.audio.play(c.snd[this.sdI++][1], this.pos, this.remote);
      if (c.mv) for (const [a, b, d, sd] of c.mv) if (t > a && t0 < b) { let k = (Math.min(t, b) - Math.max(t0, a)) / (b - a); if (d > 0 && !this.remote) { const T = g.target(this.pos); if (T && d > .5) { const dd = Math.hypot(T.x - this.pos.x, T.z - this.pos.z) - 1.35; k *= clamp(dd / Math.max(.6, d * .5)); } } this.pos.x += S(this.yaw) * d * k; this.pos.z += K(this.yaw) * d * k; }
      if (c.dash) { const f = clamp(1 - t / .30), sp = (c.dash === 2 ? 20 : 17) * f * (2 - f) * .75; this.pos.x += S(this.dashYaw ?? this.yaw) * sp * dt; this.pos.z += K(this.dashYaw ?? this.yaw) * sp * dt; }
      if (c.move && !this.remote && this.want !== null) { this.pos.x += S(this.want) * c.move * dt; this.pos.z += K(this.want) * c.move * dt; }
      if (c.thr) this.thrown = t > c.thr[0] && t < c.thr[1] ? 1 : 0;
      if (this.name === 'whirl') this.held += dt;
      if (!this.remote && !c.dash && c.cancel < 9 && t > c.cancel + .06 && !c.loop && this.want !== null && this.want !== undefined && !this.air && !this.buf) { this.lastAtk = 0; this.stop(); }
      else if (t >= c.len) { if (c.loop) { this.t = t - c.len; this.evI = 0; this.sdI = 0; } else if (c.then) { const h = this.held; if (!this.remote) { this.play(c.then, { fade: .05, fresh: 1 }); } else this.t = c.len; } else if (c.stay) this.t = c.len; else { const fin = this.name; this.lastAtk = 0; if (this.air) this.play('fall', { silent: 1 }); else this.stop(); this.after(fin); } }
      if (this.clip) P = sample(this.clip, this.t, this.cur);
      if (this.name === 'pull' && t > 1.2) this.afterPull = Math.max(this.afterPull, 1.4);
    }
    // ground movement
    if (!this.remote) {
      const walk = !this.clip || (this.air && this.name !== 'plunge') || this.name === 'land'; let tv = 0; if (walk && this.want !== null && this.want !== undefined && !this.dead) { tv = (this.sprint ? SPRINT : RUN) * smooth(.1, .8, this.wantM); const dy = wrap(this.want - this.yaw); this.yaw += dy * (1 - Math.exp(-dt * (this.air ? 4 : 13))); if (this.name === 'land' && this.t > .06) this.stop(); }
      this.sp = damp(this.sp, tv, tv > this.sp ? 9 : 14, dt); if (walk) { this.pos.x += S(this.yaw) * this.sp * dt; this.pos.z += K(this.yaw) * this.sp * dt; } else this.sp *= Math.exp(-dt * 6);
      if (this.air) { if (this.clip?.air && this.t < this.clip.air) this.hang = .05; if (this.hang > 0) this.vy = damp(this.vy, -.4, 14, dt); else this.vy -= GRAV * dt * (this.name === 'plunge' ? 1.6 : this.name === 'glide' ? .12 : 1); if (this.name === 'glide') this.vy = Math.max(this.vy, -2.1); this.pos.y += this.vy * dt; if (this.name === 'jump' && this.vy < 0) this.play('fall', { fade: .2 }); if (this.vy <= 0 && this.pos.y <= this.floor) { this.fell = this.vy; this.pos.y = this.floor; this.air = false; this.airN = 0; this.airD = 1; this.g.onLand?.(this, this.fell); if (this.dead) ; else if (this.name === 'plunge') this.begin('plungeEnd'); else this.play('land', { fade: .05 }); g.audio.play('step', this.pos); } }
      const fl = g.confine(this.pos, .32, .6); if (!this.air && this.pos.y > fl + .5 && !this.clip?.lifted && !this.dead) { this.air = true; this.vy = 0; this.edgeT = this.g.t; this.floor = fl; if (!this.clip || !this.clip.hyper) this.play('fall', { fade: .15 }); } else { this.floor = fl; if (!this.air) this.pos.y = Math.abs(fl - this.pos.y) < .02 ? fl : damp(this.pos.y, fl, 18, dt); }
    }
    if (!P) { P = this.loco(dt); }
    // cross-fade
    if (this.blendT < this.blend) { this.blendT += dt; const f = clamp(this.blendT / this.blend); mix(this.from, P, f * f * (3 - 2 * f), this.out); } else this.out.set(P);
    this.apply(dt);
  }
  after(n) { if (n === 'r') this.def.afterR?.(this); if (n === 'r' && this.def.deep) { this.deep = 16; this.gauge = Math.min(100, this.gauge + 30); this.g.onDeep(this, true); } if (n === 'engraveOut') this.endDeep(); }
  endDeep() { this.deep = 0; this.g.onDeep(this, false); }
  loco(dt) {
    const o = this.cur, s = this.sp, T = this.g.target(this.pos), near = T && T.distanceTo(this.pos) < 13, D_ = this.def, base = this.deep > 0 ? DEEP : near ? D_.ready ?? READY : D_.stand ?? STAND, t = G.time.value + (this.remote ? 1 : 0); o.set(base); const br = Math.sin(t * 2.1);
    o[CH.hp[0] + 1] += br * .006; o[CH.s[0]] += br * 1.2; o[CH.rh[0] + 1] += br * .006; o[CH.lh[0] + 1] += br * .008; if (this.deep > 0) o[CH.spin[0]] = (t * 40) % 360;
    const k = clamp(s / RUN); if (k > .02) {
      const spr = smooth(RUN, SPRINT, s); this.phase += dt * lerp(2.1, lerp(2.75, 3.1, spr), k) * Math.PI * 2 * .5 * 1.05; const ph = this.phase, D = this.deep > 0, st = lerp(.26, lerp(.52, .66, spr), k), R = this.run ??= new Float32Array(NCH); R.set(base); const set = (n, ...v) => v.forEach((x, i) => R[CH[n][0] + i] = x);
      const foot = p => { p = ((p % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); const f = p / (2 * Math.PI); if (f < .42) { const q = f / .42; return [lerp(st, -st, q), Math.sin(q * Math.PI) * -.0, lerp(-16, 38, smooth(.35, 1, q))]; } const q = (f - .42) / .58; return [lerp(-st, st, smooth(0, 1, q)), Math.sin(q * Math.PI) * lerp(.16, .30, k) * (1 - .3 * q), lerp(62, -16, smooth(.1, .9, q))]; };
      const A = foot(ph), B = foot(ph + Math.PI), sw = Math.cos(ph); set('rf', .03, A[1], A[0] * .9 - .04, -4, A[2]); set('lf', -.03, B[1], B[0] * .9 - .04, 4, B[2]);
      set('hp', 0, -.075 - .035 * k + .035 * Math.abs(Math.sin(ph + .5)), .05 * k); set('hr', lerp(6, 15 + 6 * spr, k), sw * 13, sw * -3); set('s', 7 + spr * 5, sw * -24, sw * 3); set('hd', 4, 0, 0);
      if (D_.run) D_.run(set, sw, k, spr); else if (D) { set('rh', -.15, -.18, .20); set('w', -.18, .66, -.73); set('lh', .27, -.27 + .04 * Math.abs(sw), sw * -.22 + .04); }
      else { set('rh', -.30, -.33 + .03 * Math.abs(sw), -.10 + sw * .16); set('w', -.22, -.20, -.95); set('lh', .24, -.25 + .06 * Math.abs(sw), -sw * .28 + .06); }
      const f = smooth(.02, .35, k); mix(o, R, f, o); const stp = Math.floor(ph / Math.PI + .1); if (stp !== this.stp && k > .4) { this.stp = stp; this.g.audio.play('step', this.pos, this.remote); }
    } else this.phase = 0; return o;
  }
  apply(dt) {
    const o = this.out, u = this.umb, T = this.g.target(this.pos); // eyes and head follow the enemy
    this.rig.lookQ = null; if (T && !this.clip?.cine && !this.dead) { const a = clamp(wrap(Math.atan2(T.x - this.pos.x, T.z - this.pos.z) - this.yaw), -1.1, 1.1), d = T.distanceTo(this.pos); if (d < 16) this.rig.lookQ = _q.setFromEuler(new THREE.Euler(clamp(-(1.9 - 1.35 - this.pos.y - o[CH.lift[0]]) / Math.max(d, 1), -.5, .7), a, 0, 'YXZ')); }
    this.rig.solve(o); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.visible = this.vis > 0;
    const w = this.rig.weapon; if (this.thrown) { const z = this.clip.thr[2], f = smooth(0, .12, this.t - this.clip.thr[0]) * (1 - smooth(-.10, 0, this.t - this.clip.thr[1])); u.g.position.lerpVectors(w.p, _v.set(0, 1.2 + .5 * f, z), f); u.g.quaternion.slerpQuaternions(w.q, _q.identity(), f); u.set(1.1, this.t * 34); u.heat.value = 2.4; }
    else { u.g.position.copy(w.p); u.g.quaternion.copy(w.q); u.set(o[CH.open[0]], o[CH.spin[0]] * D2R); const h = (this.clip && !this.clip.dash && !['hit', 'hitB', 'hitL', 'hitR', 'gbreak', 'down', 'roll', 'dead', 'land', 'jump', 'fall', 'glide'].includes(this.name) ? 1 : 0) + (this.deep > 0 ? .55 : 0); u.heat.value = damp(u.heat.value, h, 10, dt); } u.pose?.(this, dt);
  }
  // after the camera is known, once per rendered frame
  late(dt) { const T = this.gazeAt ?? (this.clip?.cine || this.dead ? null : this.g.target(this.pos)); this.vrm.look.update(dt, this, this.g.cam, this.g.world.sun, T ? _v.copy(T).setY(T.y + (this.gazeAt ? 0 : 1.5)) : null); this.vrm.update(this.g.lite && this.remote ? 0 : Math.min(dt, 1 / 30)); }

  // follow-through image left by a dash that read the blow
  after_(n = 4) { const f = this.g.vfx, c = this.col; for (let i = 0; i < n; i++) { const p = this.at(0, 1, -i * .5); f.shard(p.clone().setY(p.y - 1), p.clone().setY(p.y + .8), .7 - i * .1, .5 + i * .06, i % 2 ? c : this.pale, { ink: 1 }); } }
  // ---- composed effects
  ghost(d) { this.vis = 0; this.ghostT = d; setTimeout(() => this.vis = 1, d * 1000); }
  boom(p, k = 1) { const f = this.g.vfx, c = this.col; f.crack(p, 3.3 * k, 3.2, c); const g0 = this.floor, U = y => p.clone().setY(g0 + y); f.ring(U(.07), 4.4 * k, .5, c); f.ring(U(.1), 2.8 * k, .35, this.pale); f.flare(U(.9), 7 * k, .34, c, .9); f.beam(U(0), 1.5 * k, 6 * k, .45, c); if (this.def.boomFx) this.def.boomFx(this, U, k); else f.feathers(U(.4), 26 * k, 11 * k); f.sparks(U(.3), 44 * k, 13 * k, { up: 1.4, ...this.def.spark }); f.smoke(U(.3), 9 * k, 4 * k); for (let i = 0; i < 5 * k; i++) { const a = rand(6.28), r = rand(2, 4.4) * k; f.bolt(U(.25), new THREE.Vector3(p.x + Math.sin(a) * r, g0 + rand(.1, 1.7), p.z + Math.cos(a) * r), 1.4 * k, .42, c); } this.g.world.burst(U(1), .8 * k, this.glow); this.g.post.wave(U(.6), this.g.cam, k); this.kick(.5 * k); }
  // E: the umbrella flowers into a storm of petals
  bloom(k = 1) { const f = this.g.vfx, c = this.col, o = this.at(0, 1.15, 1.0), R = this; f.saw(o, 2.1 * k, .5, { ...c, k: .6 }, 0, this.yaw); f.ring(o, 3.4 * k, .42, WHITE, [Math.PI / 2, this.yaw]); f.ring(o, 4.6 * k, .6, c, [Math.PI / 2, this.yaw]);
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + rand(.2), r = rand(2.2, 3.7) * k, x = Math.cos(a), y = Math.sin(a); f.shard(this.at(x * .5, 1.15 + y * .5, 1.1), this.at(x * r, Math.max(.1, 1.15 + y * r), rand(1.6, 3.6)), rand(.5, 1.0) * k, rand(.34, .6), i % 4 ? c : WHITE, { ink: .9 }); }
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1; f.bolt(this.at(s * .4, 1.1, 1), this.at(s * rand(3, 5.5), rand(.2, 3), rand(.5, 5)), 1.8, rand(.4, .65), c); } this.slash({ r: 3.6 * k, w: .5, a0: -150, a1: 150, rot: [0, 0, 8], c: [0, 1.1, .6], dur: .55 });
    f.feathers(o, 46 * k, 13 * k); f.sparks(o, 60 * k, 14 * k, { dir: this.dir(0, .2, 1), spread: .9 }); f.flare(o, 9 * k, .36, c, .8); f.crack(this.at(0, 0, 1.6), 3.4 * k, 2.6, c); this.g.world.burst(o, 1, this.glow); this.g.post.wave(o, this.g.cam, 1.6 * k, .5, .8); if (!this.remote) { this.g.post.blur(.16); this.g.post.caT = .02; this.g.stop(.06); } this.kick(.55 * k); }
  // broad angular cuts, "<" and ">" in the air
  angle(s, k = 1) { const f = this.g.vfx, c = this.col; const j = () => rand(-.25, .25) * k; f.shard(this.at(s * 2.3 * k + j(), 2.1 * k + j(), .1), this.at(-s * .5 + j(), .8, 2.6 * k), .8 * k, .38, c); f.shard(this.at(-s * .6 + j(), .7, 2.5 * k), this.at(s * 1.6 * k, .15, .2), .55 * k, .36, WHITE, { ink: 1 }); this.slash({ r: 2.3 * k, w: .5, a0: s * 95, a1: -s * 120, rot: [-8, 0, s * 38], c: [0, 1.25, .4], dur: .46, ink: 1 }); this.slash({ r: 2.6 * k, w: .3, a0: -s * 60, a1: s * 130, rot: [4, 0, -s * 24], c: [0, 1.0, .4], dur: .42, col: WHITE, ink: 1 }); this.slash({ r: 2.9 * k, w: .36, a0: s * 140, a1: -s * 140, rot: [6, 0, s * 15], c: [0, 1.15, .2], dur: .5 }); f.feathers(this.at(0, 1.1, 1.2), 12 * k, 8); f.sparks(this.at(0, 1.1, 1.4), 18 * k, 9); f.ring(this.at(0, .06, .3), 3 * k, .45, c); }
  ultCut(i) { const f = this.g.vfx, c = this.col, r = [[0, 0, 34], [0, 0, -28], [0, 0, 6]][i]; this.slash({ r: 4.6 + i, w: .5, a0: i % 2 ? -160 : 160, a1: i % 2 ? 160 : -160, rot: r, c: [0, 1.3, .2], dur: .8, col: i === 1 ? WHITE : undefined, ink: 1 }); f.shard(this.at(i % 2 ? 7 : -7, 1 + i, 3 + i), this.at(i % 2 ? -7 : 7, 3 - i, 4 + i), 1.6, .6, i === 1 ? WHITE : c, { ink: 1 }); f.feathers(this.at(0, 1.2, 1), 24, 12); if (!this.remote) this.g.post.caT = .03; this.kick(.35); }
  ultBlast() { const f = this.g.vfx, p = this.at(0, .05, 2.4); if (!this.remote) { this.g.post.invT = .16; this.g.post.blur(.3); } this.boom(p, 1.7); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; f.shard(this.at(0, .6, 2.4), new THREE.Vector3(p.x + Math.sin(a) * 9, rand(.2, 4), p.z + Math.cos(a) * 9), 1.1, .75, i % 3 ? this.col : WHITE, { ink: 1 }); } }
  suck(c) { const f = this.g.vfx; for (let i = 0; i < 9 * f.density; i++) { const a = rand(6.28), r = rand(3.5, 6.5), p = new THREE.Vector3(c.x + Math.sin(a) * r, rand(.1, 3), c.z + Math.cos(a) * r); f.part(p, new THREE.Vector3(Math.cos(a) * 9, 0, -Math.sin(a) * 9), { ty: i % 3 ? 1 : 0, s: rand(.07, .17), life: .5, g: 0, d: 3, pull: c, c: i % 3 === 1 ? [1.6, .05, .1] : i % 3 ? [.01, .005, .01] : [3, .5, .5] }); } f.bolt(c, new THREE.Vector3(c.x + rand(-5, 5), rand(0, 3), c.z + rand(-5, 5)), 1.4, .25, this.col); this.slash({ r: rand(2.4, 4.4), w: .3, a0: 170, a1: -170, rot: [rand(-20, 20), rand(360), rand(-20, 20)], c: [0, 1.2, 4.4], dur: .4 }); this.g.world.burst(c, .35, this.glow); this.kick(.08); }
  drill() { const f = this.g.vfx, T = this.g.target(this.pos), c = this.at(0, 1.55, 1.05); if (T && !this.remote) { const d = Math.hypot(T.x - this.pos.x, T.z - this.pos.z) - 1.05; this.pos.x += (T.x - this.pos.x) * .3 * Math.sign(d) * Math.min(1, Math.abs(d)); this.pos.z += (T.z - this.pos.z) * .3 * Math.sign(d) * Math.min(1, Math.abs(d)); } const e = f.saw(c, 1.9 + this.held * .35, .16, this.col, -1.0, this.yaw); e.m.rotation.order = 'YXZ'; f.sparks(c, 16, 11, { up: 1.2 }); f.feathers(c, 8, 9); f.shard(c, this.at(rand(-4, 4), rand(.1, 3.4), rand(-1, 5)), rand(.4, .8), .3, Math.random() < .3 ? WHITE : this.col, { ink: 1 }); f.bolt(c, this.at(rand(-3.5, 3.5), .05, rand(-1, 4.5)), 1.6, .3, this.col); if (Math.random() < .4) f.ring(this.at(0, .06, 1), 3.6, .35, this.col); this.g.world.burst(c, .5, this.glow); this.hit({ r: 4.5, arc: 360, dmg: 760, post: 4, ang: rand(-90, 90) }); this.kick(.16); }
  finale() { const f = this.g.vfx, p = this.at(0, .05, 1.0), k = 1.4 + (this.held ?? 0) * .22; this.boom(p, k); f.crack(p, 7.5, 5, this.col); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + rand(.2), r = rand(5, 9); f.bolt(p.clone().setY(.12), new THREE.Vector3(p.x + Math.sin(a) * r, .1, p.z + Math.cos(a) * r), 2.2, rand(.6, 1.1), this.col); if (i % 2) f.shard(p.clone().setY(.4), new THREE.Vector3(p.x + Math.sin(a) * 6, rand(1, 5), p.z + Math.cos(a) * 6), 1.2, .7, i % 4 === 1 ? WHITE : this.col, { ink: 1 }); } if (!this.remote) { this.g.post.flash(.55, 0xffd5d8); this.g.post.blur(.34); this.g.stop(.12); } this.kick(1); }
  parryFx() { const f = this.g.vfx, p = this.at(0, 1.1, .9); f.dome(this.at(0, .1, .2), 1.9, .8, this.col); f.slash(this, { r: 2.5, w: .34, a0: -150, a1: 150, rot: [0, 0, 62], c: [0, 1.1, .8], dur: .6, col: GOLD, ink: 0 }); f.flare(p, 7, .32, GOLD, .9); f.ring(p, 3, .45, GOLD, 'cam'); f.sparks(p, 60, 12, { c: [3, 1.7, .5], h: [3, 3, 2.2] }); this.g.world.burst(p, .9, 0xffc060); }
}
