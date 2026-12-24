import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrap, rand } from './util.js';
export class CamCtl {
  constructor(game, cam) { this.g = game; this.c = cam; this.yaw = 0; this.pit = .13; this.dist = 4.7; this.want = 4.7; this.f = new THREE.Vector3(0, 1.2, -7); this.sh = 0; this.lock = true; this.idle = 9; this.fov = 50; this.t = 0; this.pos = new THREE.Vector3(); this.cine = null; }
  shake(k) { this.sh = Math.min(1.1, Math.max(this.sh, k)); }
  // short push of the lens: + closer, - wider
  punch(k) { this.pu = Math.abs(k) > Math.abs(this.pu ?? 0) ? k : this.pu; }
  snap() { this.yaw = this.g.me.yaw; this.by = this.g.me.pos.y; this.f.copy(this.g.me.pos).y += 1.2; }
  update(dt, inp) {
    const g = this.g, p = g.me, c = this.c; this.t += dt; const used = Math.abs(inp.lx) + Math.abs(inp.ly) > 1e-4; this.idle = used ? 0 : this.idle + dt; this.yaw -= inp.lx; this.pit = clamp(this.pit + inp.ly, -.18, 1.15); this.want = clamp(this.want + inp.zoom * .5, 3.4, 8.5);
    const T = g.target(p.pos), wide = c.aspect < 1 ? 1.35 : 1; let D = this.want * wide, F = 50 * (c.aspect < 1 ? 1.25 : 1);
    if (T && this.lock) { const d = Math.hypot(T.x - p.pos.x, T.z - p.pos.z); if (d < 22) { const a = Math.atan2(T.x - p.pos.x, T.z - p.pos.z), off = wrap(a - this.yaw), k = smooth(.5, 1.6, this.idle) * (d > 2 ? 1 : .3); if (Math.abs(off) > .30) this.yaw += (off - Math.sign(off) * .30) * (1 - Math.exp(-dt * 2.6 * k)); if (this.idle > 1.6) this.pit = damp(this.pit, .13, .8, dt); D += clamp((d - 4) * .16, 0, 1.4); } }
    // a crowd or a very large enemy pulls the camera back; enemies behind it pull it further
    if (g.mode === 'story' || g.boss) { let n = 0, big = 0; for (const f of g.foes) if (!f.dead && f.root.visible && f.aware !== false && f.pos.distanceTo(p.pos) < 11) { n++; big = Math.max(big, f.k ?? 1); } this.crowd = damp(this.crowd ?? 0, clamp((n - 1) * .32, 0, 1.3) + clamp((big - 1) * 1.1, 0, 3.4), 1.6, dt); D += this.crowd; }
    this.pu = damp(this.pu ?? 0, 0, 7, dt); F -= this.pu;
    const n = p.name; if (p.clip) { if (/^d\d|whirl/.test(n)) { D -= .7; } if (/pull|engrave/.test(n)) D += 1.5; if (n === 'parry') { D -= .5; F -= 6; } if (n === 'dash' || n === 'dashAtk' || n === 'airDash') F += 5; if (n === 'guard') { D -= .5; F -= 3; } if (n === 'glide') { D += 1.4; F += 4; } if (p.air && /^a\d/.test(n)) D += .5; if (n === 'win') { D = 3.1; F = 40; this.pit = damp(this.pit, .06, 2, dt); this.yaw += dt * .35; } if (n === 'dead') { D = 3.6; this.yaw += dt * .15; } }
    if (g.shot) return g.shot(dt); const lift = p.pos.y + (p.out[35] ?? 0) * .55, tx = p.pos.x, tz = p.pos.z; const k = 1 - Math.exp(-dt * 11); this.f.x += (tx - this.f.x) * k; this.f.z += (tz - this.f.z) * k; { const y = p.pos.y; this.by ??= y; if (!p.air || Math.abs(y - this.by) > 2.4) this.by = damp(this.by, y, 9, dt); } this.f.y = damp(this.f.y, 1.22 + this.by + (lift - this.by) * .75, 10, dt); this.dist = damp(this.dist, D, 5, dt); this.fov = damp(this.fov, F, 7, dt);
    this.fov = Math.max(20, this.fov); const cp = Math.cos(this.pit), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const side = -.32; this.pos.set(this.f.x - fx * cp * this.dist + fz * side, Math.max(p.floor + .22, this.f.y + .18 + Math.sin(this.pit) * this.dist), this.f.z - fz * cp * this.dist - fx * side); const W = g.town; if (W?.on) { const o = this.o_ ??= new THREE.Vector3(); o.set(this.f.x, this.f.y + .15, this.f.z); const H = W.roof?.(o); if (H) this.pos.y = Math.min(this.pos.y, H); if (W.ground) this.pos.y = Math.max(this.pos.y, W.ground(this.pos.x, this.pos.z) + .35); const s = W.sight(o, this.pos); this.wk = s < (this.wk ?? 1) ? s : damp(this.wk ?? 1, s, 5, dt); if (this.wk < .999) this.pos.lerpVectors(o, this.pos, Math.max(.16, this.wk * .94)); } c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.f.x + fz * side * .6 + fx * .6, this.f.y + .12, this.f.z - fx * side * .6 + fz * .6);
    if (n === 'r') this.ult(p); else if (n === 'intro') this.intro(p);
    this.sh *= Math.exp(-dt * 6.5); if (this.sh > .004) { const s = this.sh * this.sh * .55 + this.sh * .05, t = this.t * 38; c.position.x += Math.sin(t * 1.1) * s * .35; c.position.y += Math.sin(t * 1.37 + 1) * s * .35; c.rotation.z += Math.sin(t * .93) * s * .10; } if (Math.abs(c.fov - this.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  place(p, a, b, fov, roll = 0) { this.c.position.copy(p.at(...a)); this.c.lookAt(p.at(...b)); this.c.rotateZ(roll); this.fov = fov; this.c.fov = fov; this.c.updateProjectionMatrix(); }
  // the ultimate is a pure function of its clip time, so nothing is left behind when it is cut short.  Each character brings the shots: [until, from, to, lookFrom, lookTo, fov, fov2, roll, roll2], 'H' in a point means relative to the head
  ult(p) { const t = p.t, L = p.def.ult ?? ULT; let i = 0, a = 0; while (i < L.length - 1 && t >= L[i][0]) a = L[i++][0]; const s = L[i], q = clamp((t - a) / (s[0] - a)), f = q * q * (3 - 2 * q) * .7 + q * .3, P = v => { const h = v[3] === 'H'; if (!h) return p.at(v[0], v[1], v[2]); const w = p.head(), o = p.at(0, 0, 0); return p.at(v[0], v[1], v[2]).add(w).sub(o); }, A = P(s[1]).lerp(P(s[2]), f), B = P(s[3]).lerp(P(s[4] ?? s[3]), f); const g = this.g; if (g.town?.on) { const k = g.town.sight(B, A); if (k < 1) A.lerpVectors(B, A, Math.max(.2, k * .94)); } A.y = Math.max(p.floor + .15, A.y); this.c.position.copy(A); this.c.up.set(0, 1, 0); this.c.lookAt(B); this.c.rotateZ(lerp(s[7] ?? 0, s[8] ?? s[7] ?? 0, f)); this.fov = this.c.fov = lerp(s[5], s[6] ?? s[5], f) * (this.c.aspect < 1 ? 1.35 : 1); this.c.updateProjectionMatrix(); this.yaw = p.yaw; this.pit = .13; }
  intro(p) { const t = p.t; if (t < 1.75) { const f = t / 1.75; this.place(p, [1.6 - 2.4 * f, .7 + .5 * f, 5.4 - 1.0 * f], [0, 1.1, 0], 44, .05); } this.yaw = p.yaw; }
}

export const ULT = [
  [.70, [.30, -.02, .62, 'H'], [.10, .01, .50, 'H'], [0, .02, 0, 'H'], [0, .02, 0, 'H'], 26, 24, .10, 0],
  [1.36, [-1.1, .25, 2.2], [-.7, .35, 2.7], [0, 1.4, 0], [0, 1.75, 0], 52, 50, -.12, -.04],
  [2.30, [3.6, 5.8, 3.4], [-4.2, 6.4, 2.2], [0, 1.6, 0], [0, 1.4, 0], 44, 50, .5, -.1],
  [2.96, [.62, .02, .98, 'H'], [.44, 0, .78, 'H'], [0, -.01, 0, 'H'], [0, -.01, 0, 'H'], 27, 25, .10, .03],
  [3.92, [-2.2, .55, 4.6], [-3.7, 1.1, 7.2], [0, 1.15, .7], [0, 1.2, .9], 54, 58, -.14, -.04],
  [4.55, [2.4, .8, 1.6], [.3, 1.7, -4.6], [0, 1.45, .2], [0, 1.4, .4], 44, 50, .06, 0],
];
