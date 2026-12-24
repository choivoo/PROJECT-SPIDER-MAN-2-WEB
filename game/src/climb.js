// Getting about: walls that can be climbed, water that can be swum, the long glide down, and what a fall costs.
import { CH, NCH } from './rig.js'; import { clamp, damp, lerp, wrap } from './util.js'; import { WHITE } from './vfx.js';
const SOFT = { c: [.35, .6, .6], h: [.7, .95, .95], k: 0 }, UPV = 2.7, SIDE = 2.1, SWIM = 3.4, DEEP = .92;
export class Climb {
  constructor(g) { this.g = g; this.on = null; this.push = 0; g.onLand = (p, v) => this.land(p, v); }
  get wall() { return this.on; }
  // ---- called before every other control.  true: nothing else may act this frame
  control(p, inp, a, m) {
    const g = this.g, T = g.town; if (!T?.on || p.remote) { this.on = null; p.swim = false; return false; } p.want = a; p.wantM = m;
    if (this.on) return this.hang(p, inp, a, m); if (p.swim) return this.swim(p, inp, a, m);
    // the second press of the jump button in the air opens the glide; another one folds it
    if (p.air && inp.pressed.jump && p.name !== 'plunge') { if (p.name === 'glide') { p.buf = null; p.play('fall', { fade: .15 }); return false; } if (p.pos.y - p.floor > 2.2 && p.stam > 8 && (!p.clip || ['jump', 'fall', 'airDash'].includes(p.name))) { p.buf = null; p.play('glide', { fade: .15 }); p.vy = Math.max(p.vy, -1.5); g.audio.play('wind'); return true; } }
    if (p.name === 'glide') { p.stam -= 5 * g.dt_; p.stamWait = .4; if (p.stam <= 0) { p.stam = 0; p.play('fall', { fade: .15 }); } }
    if (!T.climbable || a === null || m < .5 || p.dead) { this.push = 0; return false; } const free = !p.clip || ['jump', 'fall', 'glide', 'land'].includes(p.name); if (!free) { this.push = 0; return false; }
    const w = this.face(p, a); if (!w) { this.push = 0; return false; } this.push += g.dt_; if (this.push > (p.air ? .03 : .22) && p.stam > 12) { this.grab(p, w); return true; } return false;
  }
  // the wall in front: an obstacle whose side is close and whose top is out of reach of a step
  face(p, a) {
    const T = this.g.town, sx = Math.sin(a), sz = Math.cos(a); let best = null, bd = .75; for (const s of T.near(p.pos.x, p.pos.z)) { if (s.off || s.climb === 0 || !s.climb || s.top < p.pos.y + 1.0) continue; const dx = p.pos.x - s.x, dz = p.pos.z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, ax = Math.abs(lx) - s.hw, az = Math.abs(lz) - s.hd; if (Math.max(ax, az) > bd || ax > .1 && az > .1) continue; const X = ax > az, n = X ? [Math.sign(lx), 0] : [0, Math.sign(lz)], nx = n[0] * s.c + n[1] * s.s, nz = -n[0] * s.s + n[1] * s.c; if (nx * sx + nz * sz > -.5) continue; best = { s, X, sg: X ? n[0] : n[1], nx, nz }; bd = Math.max(ax, az); } return best;
  }
  grab(p, w) { this.on = w; this.push = 0; this.t = 0; p.air = false; p.vy = 0; p.sp = 0; p.buf = null; p.stop(); p.climb = this; this.g.audio.play('step', p.pos); this.place(p); }
  place(p) { const { s, X, sg } = this.on, dx = p.pos.x - s.x, dz = p.pos.z - s.z; let lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (X) { lx = sg * (s.hw + .30); lz = clamp(lz, -s.hd + .25, s.hd - .25); } else { lz = sg * (s.hd + .30); lx = clamp(lx, -s.hw + .25, s.hw - .25); } p.pos.x = s.x + lx * s.c + lz * s.s; p.pos.z = s.z - lx * s.s + lz * s.c; }
  drop(p, vy = 0, k = 0) { const w = this.on; this.on = null; p.climb = null; p.air = true; p.vy = vy; p.airN = 0; p.airD = 1; if (k) { p.pos.x += w.nx * .3; p.pos.z += w.nz * .3; p.yaw = Math.atan2(w.nx, w.nz); } p.play(vy > 0 ? 'jump' : 'fall', { fade: .1 }); }
  hang(p, inp, a, m) {
    const g = this.g, w = this.on, dt = g.dt_; if (p.dead || p.clip) { this.on = null; p.climb = null; p.air = true; p.vy = 0; return false; } p.buf = null; p.want = null; p.wantM = 0; p.air = false; p.vy = 0; if (this.over) { this.over += dt / .42; const k = Math.min(1, this.over - 1), e = k * k * (3 - 2 * k), [x0, y0, z0, x1, y1, z1] = this.path; p.pos.set(lerp(x0, x1, clamp(e * 1.7 - .7)), lerp(y0, y1, clamp(e * 1.6)), lerp(z0, z1, clamp(e * 1.7 - .7))); p.floor = p.pos.y; if (k >= 1) { this.over = 0; this.on = null; p.climb = null; p.floor = y1; p.setFrom(.12); } return true; }
    p.yaw += wrap(Math.atan2(-w.nx, -w.nz) - p.yaw) * (1 - Math.exp(-dt * 14)); const my = clamp(inp.my, -1, 1), rel = a === null ? 0 : wrap(a - p.yaw), up = m > .15 ? (Math.abs(my) > .3 ? Math.sign(Math.cos(rel)) * Math.abs(Math.cos(rel)) : 0) : 0, sd = m > .15 ? Math.sin(rel) : 0; let v = up * UPV, h = sd * SIDE; p.stam -= (m > .15 ? 5.5 : 1.2) * dt; p.stamWait = .5; this.v = Math.hypot(v, h);
    if (inp.pressed.jump) { if (m > .3 && up < -.4 || p.stam < 14) { this.drop(p, 5.5, 1); return true; } p.stam -= 14; this.hop = .30; g.audio.play('jump', p.pos); } if (this.hop > 0) { this.hop -= dt; v = 7.2 * (up < -.3 ? 0 : 1); h *= 2.4; } if (p.stam <= 0) { p.stam = 0; g.hud.toast('손에 힘이 빠졌다'); this.drop(p); return true; } if (inp.pressed.dash) { this.drop(p, 0, 1); return true; }
    p.pos.y += v * dt; p.pos.x += Math.cos(p.yaw) * h * dt; p.pos.z -= Math.sin(p.yaw) * h * dt; this.place(p); const T = g.town, f = T.ground ? T.ground(p.pos.x, p.pos.z) : 0, low = Math.max(f, this.under(p)); p.floor = low; if (v < 0 && p.pos.y <= low + .05) { p.pos.y = low; this.on = null; p.climb = null; p.setFrom(.15); return true; }
    if (p.pos.y + 1.15 >= w.s.top) { const x = p.pos.x - w.nx * .75, z = p.pos.z - w.nz * .75, top = T.at(x, z, w.s.top + .4); if (top > w.s.top + 1) { p.pos.y = w.s.top - 1.15; return true; } this.path = [p.pos.x, p.pos.y, p.pos.z, x, Math.max(top, w.s.top), z]; this.over = 1.0001; p.setFrom(.10); g.audio.play('step', p.pos); } return true;
  }
  under(p) { const T = this.g.town; let f = -1e9; for (const s of T.near(p.pos.x, p.pos.z)) { if (s.off || s === this.on.s || s.top > p.pos.y + .3) continue; const dx = p.pos.x - s.x, dz = p.pos.z - s.z; if (Math.abs(dx * s.c - dz * s.s) < s.hw + .1 && Math.abs(dx * s.s + dz * s.c) < s.hd + .1) f = Math.max(f, s.top); } return f; }
  // ---- water
  swim(p, inp, a, m) { const g = this.g, T = g.town, dt = g.dt_; if (p.clip && !p.clip.loop) return p.dead; p.buf = null; const fast = inp.down.dash || p.wantM > .95 && inp.down.guard; this.v = m; if (m > .15) { p.stam -= (fast ? 13 : 3.6) * dt; p.stamWait = .6; } p.wantM = m * (fast ? .60 : .40); if (p.stam <= 0) { p.stam = 100; this.wash(p); } if (inp.pressed.jump && T.water - T.ground(p.pos.x, p.pos.z) < 1.5) { p.swim = false; p.air = true; p.vy = 6; p.play('jump'); } return true; }
  // too tired to swim: back to the last dry step, wet and a little hurt
  wash(p) { const g = this.g, d = this.dry; g.story.on && g.story.T.fade(1, .15); g.wait(.25, () => { if (d) p.pos.copy(d); p.swim = false; p.floor = p.pos.y; p.hp = Math.max(1, Math.round(p.hp - p.maxHp * .08)); p.stop(); g.camc.snap(); if (g.story.on) g.story.T.fade(0, .5); g.hud.toast('물가로 떠밀려 왔다'); }); }
  // after everybody has moved
  update(p, dt) {
    const T = this.g.town; if (!T?.on || T.water === undefined || p.climb) { p.swim = false; return; } const wet = !T.wet || T.wet(p.pos.x, p.pos.z), f = T.at(p.pos.x, p.pos.z, p.pos.y + .1), deep = wet && T.water - f > DEEP + .12; if (!deep) { if (p.swim) { p.swim = false; p.setFrom(.2); } if (!p.air && !p.dead && (!wet || p.pos.y > T.water - .4)) (this.dry ??= p.pos.clone()).copy(p.pos); return; }
    if (!p.swim && p.pos.y > T.water - DEEP + .15) return; if (!p.swim) { p.swim = true; p.air = false; p.vy = 0; if (p.clip && !p.dead) p.stop(); p.setFrom(.25); const q = p.at(0, 0, 0).setY(T.water); this.g.vfx.ring(q, 1.8, .6, SOFT); this.g.vfx.smoke(q, 8, 3); this.g.audio.play('splash', p.pos); } p.floor = T.water - DEEP; p.pos.y = damp(p.pos.y, p.floor + Math.sin(this.g.t * 1.6) * .05, 8, dt); if (this.v > .2 && Math.random() < dt * 6) this.g.vfx.ring(p.at(0, 0, 0).setY(T.water + .03), .8, .7, SOFT);
  }
  land(p, vy) { if (!vy || vy > -19 || p.name === 'plunge' || p.dead || p.remote) return; const d = Math.round(p.maxHp * clamp((-vy - 18) / 26, .04, .85)); p.hp = Math.max(1, p.hp - d); this.g.hud.num(p.at(0, 1.6, 0), d, 'p'); this.g.camc.shake(.5); this.g.vfx.smoke(p.at(0, .2, 0), 10, 3); this.g.audio.play('thud', p.pos); this.g.post.hurt = 1; p.play('down'); p.inv = 1; }
  // ---- how it looks
  pose(p, dt, o) {
    const S = (n, ...v) => v.forEach((x, i) => o[CH[n][0] + i] = x), t = this.ph = (this.ph ?? 0) + dt * (.8 + (this.v ?? 0) * 2.2);
    if (p.swim) { const mv = clamp(this.v ?? 0), k = Math.sin(t * 1.6), k2 = Math.cos(t * 1.6); S('hp', 0, -.02 + .16 * mv, 0); S('hr', 16 + 44 * mv, 0, 0); S('s', 6, 0, k * 4); S('hd', -14 - 34 * mv, 0, 0); S('rh', -.34 - .20 * k, .10 - .06 * k2, .46 + .16 * k2); S('lh', .34 + .20 * k, .10 - .06 * k2, .46 + .16 * k2); S('w', -.1, .3, -.95); S('rf', -.02, .16 + .08 * k, -.34 * mv - .1, -6, 50); S('lf', .02, .16 - .08 * k, -.34 * mv - .1, 6, 50); S('grip', 0); return o; }
    const c = Math.sin(t * 2.4) * clamp(this.v ?? 0), up = this.over ? clamp(this.over - 1) : 0; S('hp', c * .03, -.10 + up * .06, -.02); S('hr', -4 + up * 34, c * 6, 0); S('s', -6 + up * 26, c * 5, 0); S('hd', -22 + up * 20, 0, 0); S('rh', -.24, lerp(.40 + c * .16, -.46, up), .34); S('lh', .24, lerp(.40 - c * .16, -.46, up), .34); S('w', -.25, .10, -.96); S('rf', -.08, lerp(.34 + c * .14, .55, up), .16, -14, 34); S('lf', .08, lerp(.34 - c * .14, .05, up), .16 - up * .2, 14, 34); S('grip', 0); return o;
  }
}
