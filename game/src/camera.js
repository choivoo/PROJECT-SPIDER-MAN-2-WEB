import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrap, rand } from './util.js';
export class CamCtl {
  constructor(game, cam) { this.g = game; this.c = cam; this.yaw = 0; this.pit = .13; this.dist = 4.7; this.want = 4.7; this.f = new THREE.Vector3(0, 1.2, -7); this.sh = 0; this.lock = true; this.idle = 9; this.fov = 50; this.t = 0; this.pos = new THREE.Vector3(); this.cine = null; }
  shake(k) { this.sh = Math.min(1.1, Math.max(this.sh, k)); }
  snap() { this.yaw = this.g.me.yaw; this.f.copy(this.g.me.pos).y += 1.2; }
  update(dt, inp) {
    const g = this.g, p = g.me, c = this.c; this.t += dt; const used = Math.abs(inp.lx) + Math.abs(inp.ly) > 1e-4; this.idle = used ? 0 : this.idle + dt; this.yaw -= inp.lx; this.pit = clamp(this.pit + inp.ly, -.18, 1.15); this.want = clamp(this.want + inp.zoom * .5, 3.4, 8.5);
    const T = g.target(p.pos), wide = c.aspect < 1 ? 1.35 : 1; let D = this.want * wide, F = 50 * (c.aspect < 1 ? 1.25 : 1);
    if (T && this.lock) { const d = Math.hypot(T.x - p.pos.x, T.z - p.pos.z); if (d < 22) { const a = Math.atan2(T.x - p.pos.x, T.z - p.pos.z), off = wrap(a - this.yaw), k = smooth(.5, 1.6, this.idle) * (d > 2 ? 1 : .3); if (Math.abs(off) > .30) this.yaw += (off - Math.sign(off) * .30) * (1 - Math.exp(-dt * 2.6 * k)); if (this.idle > 1.6) this.pit = damp(this.pit, .13, .8, dt); D += clamp((d - 4) * .16, 0, 1.4); } }
    const n = p.name; if (p.clip) { if (/^d\d|whirl/.test(n)) { D -= .7; } if (/pull|engrave/.test(n)) D += 1.5; if (n === 'parry') { D -= .5; F -= 6; } if (n === 'dash' || n === 'dashAtk') F += 5; if (n === 'win') { D = 3.1; F = 40; this.pit = damp(this.pit, .06, 2, dt); this.yaw += dt * .35; } if (n === 'dead') { D = 3.6; this.yaw += dt * .15; } }
    const lift = p.pos.y + (p.out[35] ?? 0) * .55, tx = p.pos.x, tz = p.pos.z; const k = 1 - Math.exp(-dt * 11); this.f.x += (tx - this.f.x) * k; this.f.z += (tz - this.f.z) * k; this.f.y = damp(this.f.y, 1.22 + lift * .75, 8, dt); this.dist = damp(this.dist, D, 5, dt); this.fov = damp(this.fov, F, 7, dt);
    const cp = Math.cos(this.pit), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const side = -.32; this.pos.set(this.f.x - fx * cp * this.dist + fz * side, Math.max(.22, this.f.y + .18 + Math.sin(this.pit) * this.dist), this.f.z - fz * cp * this.dist - fx * side); c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.f.x + fz * side * .6 + fx * .6, this.f.y + .12, this.f.z - fx * side * .6 + fz * .6);
    if (n === 'r') this.ult(p); else if (n === 'intro') this.intro(p);
    this.sh *= Math.exp(-dt * 6.5); if (this.sh > .004) { const s = this.sh * this.sh * .55 + this.sh * .05, t = this.t * 38; c.position.x += Math.sin(t * 1.1) * s * .35; c.position.y += Math.sin(t * 1.37 + 1) * s * .35; c.rotation.z += Math.sin(t * .93) * s * .10; } if (Math.abs(c.fov - this.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  place(p, a, b, fov, roll = 0) { this.c.position.copy(p.at(...a)); this.c.lookAt(p.at(...b)); this.c.rotateZ(roll); this.fov = fov; this.c.fov = fov; this.c.updateProjectionMatrix(); }
  // top view of the glowing canopy -> eyes in shadow -> the cut -> back to play
  ult(p) { const t = p.t; if (t < 1.18) { const f = t / 1.18; this.place(p, [.01, 7.2 - 2.6 * f, .25], [0, 1.6, .24], 38, 1.2 + f * 1.1); } else if (t < 1.93) { const f = (t - 1.18) / .75, h = p.head(), l = p.at(.46 - .12 * f, 1.36 + .02 * f, 1.12 - .26 * f); this.c.position.copy(l); this.c.lookAt(h.x, h.y - .02, h.z); this.c.rotateZ(.14 - .1 * f); this.fov = this.c.fov = 26; this.c.updateProjectionMatrix(); } else if (t < 2.92) { const f = smooth(1.93, 2.9, t); this.place(p, [-2.0 - 1.4 * f, .55 + .5 * f, 4.4 + 2.2 * f], [0, 1.15, .7], 54, -.14 + .10 * f); } else { const f = smooth(2.92, 3.5, t); const e = p.at(lerp(2.2, .3, f), lerp(.7, 2.0, f), lerp(3.6, -4.6, f)); this.place(p, [lerp(2.5, .6, f), lerp(.55, 1.6, f), lerp(1.3, -4.4, f)], [0, 1.45, .2], lerp(44, 50, f), .06 * (1 - f)); this.yaw = p.yaw; } }
  intro(p) { const t = p.t; if (t < 1.75) { const f = t / 1.75; this.place(p, [1.6 - 2.4 * f, .7 + .5 * f, 5.4 - 1.0 * f], [0, 1.1, 0], 44, .05); } this.yaw = p.yaw; }
}
