// Weapons of the six.  They share one interface: g, set(open, spin), heat, and pose(player, dt) when it does not simply sit in the right hand.
import * as THREE from 'three';
import { clamp, damp, grayable, smooth, wrap } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), _a = V(), _b = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const metal = (c, r = .32, m = .9) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r }), lit = (c, k = 1) => new THREE.MeshStandardMaterial({ color: 0x101010, emissive: c, emissiveIntensity: k, roughness: .4 });
class Arm {
  constructor(tint) { this.g = new THREE.Group(); this.heat = { value: 0 }; this.glow = [lit(tint, 1.2)]; this.tint = tint; }
  add(geo, m, p = [0, 0, 0], r = [0, 0, 0], to = this.g) { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = true; to.add(o); return o; }
  set(open) { this.open = open; const h = this.heat.value; for (const m of this.glow) m.emissiveIntensity = 1.1 + h * 2.6; }
}
const blade = (pts, d, bev = .006) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: bev, bevelThickness: d * .6, bevelSegments: 1 }); g.translate(0, 0, -d / 2); return g; };

// Chaewoon: a lance with a key's teeth.  Its wards lie along the haft and swing out into a round lock
const _e = new THREE.Euler(), _s = V(1, 1, 1);
export class KeyLance extends Arm {
  constructor(tint = 0xff4f86) {
    super(tint); const co = metal(0xd98a5a, .28), te = metal(0x1f5f60, .38, .6), iv = metal(0xf1e4d4, .42, .35), G = this.glow[0]; this.n = 9;
    this.add(new THREE.CylinderGeometry(.012, .014, 1.62, 8), te, [0, .11, 0]); for (const y of [-.66, -.30, .20, .62]) this.add(new THREE.TorusGeometry(.017, .006, 6, 12), co, [0, y, 0], [Math.PI / 2, 0, 0]); this.add(new THREE.CylinderGeometry(.0175, .0175, .24, 8), iv, [0, -.02, 0]);
    // bow of the key at the back end, blade and two teeth at the front
    this.add(new THREE.TorusGeometry(.070, .011, 8, 26), co, [0, -.785, 0]); this.add(new THREE.TorusGeometry(.043, .005, 6, 22), G, [0, -.785, 0]); this.add(new THREE.OctahedronGeometry(.018), G, [0, -.785, 0]);
    this.add(blade([[-.020, .90], [.020, .90], [.030, 1.02], [0, 1.26], [-.030, 1.02]], .014, .005), iv); this.add(blade([[.012, .94], [.112, .94], [.112, .985], [.074, .985], [.074, 1.005], [.012, 1.005]], .018, .004), co); this.add(blade([[.012, .80], [.090, .80], [.090, .84], [.056, .84], [.056, .865], [.012, .865]], .018, .004), co); this.add(blade([[.022, .955], [.100, .955], [.100, .968], [.022, .968]], .022, .001), G);
    // the lock: wards folded along the haft that spread like a fan into a wheel standing on its edge, with rings and a keyhole of light
    const wd = blade([[-.030, .10], [.030, .10], [.060, .22], [.150, .40], [.120, .47], [.030, .50], [-.030, .50], [-.120, .47], [-.150, .40], [-.060, .22]], .010, .004).rotateX(Math.PI / 2), wl = blade([[-.006, .16], [.006, .16], [.016, .34], [.052, .41], [-.052, .41], [-.016, .34]], .018, .001).rotateX(Math.PI / 2); this.wards = new THREE.InstancedMesh(wd, te, this.n); this.lines = new THREE.InstancedMesh(wl, G, this.n);
    const F = this.fc = new THREE.Group(), L = this.lk = new THREE.Group(); F.position.y = .36; L.rotation.x = Math.PI / 2; L.position.z = .045; F.add(L); this.g.add(F); for (const m of [this.wards, this.lines]) { m.frustumCulled = false; m.castShadow = m === this.wards; L.add(m); }
    const R = this.rings = new THREE.Group(); L.add(R); this.add(new THREE.TorusGeometry(.52, .015, 6, 54), co, [0, 0, 0], [Math.PI / 2, 0, 0], R); this.r3 = new THREE.Group(); R.add(this.r3); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832; this.add(new THREE.BoxGeometry(.05, .03, .07), co, [Math.sin(a) * .555, 0, Math.cos(a) * .555], [0, a, 0], this.r3); }
    this.add(new THREE.CylinderGeometry(.135, .135, .035, 24), iv, [0, .01, 0], [0, 0, 0], R); this.add(new THREE.TorusGeometry(.135, .010, 6, 30), co, [0, .028, 0], [Math.PI / 2, 0, 0], R); this.add(new THREE.CylinderGeometry(.038, .038, .012, 16), G, [0, .032, -.030], [0, 0, 0], R); this.add(blade([[-.016, 0], [.016, 0], [.034, .088], [-.034, .088]], .012, .001), G, [0, .032, -.022], [Math.PI / 2, 0, 0], R); this.ang = 0; this.set(0, 0);
  }
  set(open, spin) { super.set(open); const o = clamp(open, 0, 1.2), k = smooth(0, 1, o); this.rings.visible = o > .05; this.rings.scale.setScalar(Math.max(.02, o)); this.r3.rotation.y = spin; for (let i = 0; i < this.n; i++) { const f = (i - (this.n - 1) / 2) / this.n, a = f * 6.2832 * k + spin * k * .5; _q.setFromEuler(_e.set(0, a, 0)); _m.compose(_a.set(0, (i % 2) * .008 - .012 * (1 - k), .22 * (1 - k)), _q, _s.set(.22 + .86 * k, 1, .85 + .15 * o)); this.wards.setMatrixAt(i, _m); this.lines.setMatrixAt(i, _m); } this.wards.instanceMatrix.needsUpdate = this.lines.instanceMatrix.needsUpdate = true; }
  // the lance stays in its target while it is thrown
  pose(p, dt) { const c = p.clip, th = p.name === 'e2' && c.fly(p.t) && p.keyAt; _a.set(0, .05, 1).applyQuaternion(_q.copy(this.g.quaternion).invert()); let x = _a.x, z = _a.z; if (Math.hypot(x, z) < .4) { _a.set(1, 0, 0).applyQuaternion(_q); x = _a.x; z = _a.z; } this.ang += wrap(Math.atan2(x, z) - this.ang) * (1 - Math.exp(-dt * 16)); this.fc.rotation.y = this.ang; if (!th) return; const q = p.root.worldToLocal(_a.copy(p.keyAt)); this.g.position.set(q.x, q.y + 1.05 - .35 * smooth(.8, .96, p.t), q.z); this.g.quaternion.setFromEuler(_e.set(Math.PI, p.t * 7, 0)); this.set(1.15, p.t * 9); }
}
// Yurian: a clock the size of a shield that floats by itself
export class Clock extends Arm {
  constructor() {
    super(0x49e6ff); const br = metal(0xd2a860, .3), dk = metal(0x1b2444, .4, .6), G = this.glow[0], g = this.d = new THREE.Group(); this.g.add(g);
    this.add(new THREE.TorusGeometry(.36, .022, 8, 48), br, [0, 0, 0], [0, 0, 0], g); this.add(new THREE.TorusGeometry(.29, .008, 6, 40), G, [0, 0, 0], [0, 0, 0], g); this.add(new THREE.TorusGeometry(.13, .007, 6, 28), br, [0, 0, 0], [0, 0, 0], g);
    const tk = new THREE.InstancedMesh(new THREE.BoxGeometry(.012, .055, .012), G, 12), th = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .045, .03), br, 24); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; _m.makeRotationZ(-a).setPosition(Math.sin(a) * .385, Math.cos(a) * .385, 0); th.setMatrixAt(i, _m); if (i < 12) { const b = i / 12 * 6.2832; _m.makeRotationZ(-b).setPosition(Math.sin(b) * .245, Math.cos(b) * .245, 0); tk.setMatrixAt(i, _m); } } this.ring = new THREE.Group(); this.ring.add(th); g.add(this.ring, tk);
    this.h1 = this.add(blade([[-.010, -.05], [.010, -.05], [.016, .18], [0, .32], [-.016, .18]], .006), dk, [0, 0, .014], [0, 0, 0], g); this.h2 = this.add(blade([[-.012, -.04], [.012, -.04], [.020, .12], [0, .20], [-.020, .12]], .006), br, [0, 0, .026], [0, 0, 0], g); this.add(new THREE.SphereGeometry(.024, 12, 8), G, [0, 0, .03], [0, 0, 0], g);
    this.gl = this.add(new THREE.CircleGeometry(.29, 32), new THREE.MeshBasicMaterial({ color: 0x1aa8d0, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }), [0, 0, 0], [0, 0, 0], g); this.gl.castShadow = false; this.at = V(-.44, 1.4, -.3); this.s = .8; this.a = 0; this.e = new THREE.Euler();
  }
  pose(p, dt) {
    const n = p.name ?? '', R = p.rig.W.rightHand, t = p.g.t ?? 0; let q = [0, 0, 0], s = .8, w = _a.set(-.46, 1.42 + Math.sin(t * 1.7) * .04, -.30), k = 9; q[1] = -.35;
    if (n === 'guard' || n === 'guardHit' || n === 'deflect') { w.set(0, 1.12, .62); s = 1.55; k = 22; q[1] = 0; } else if (n === 'r') { const u = p.t; w.set(0, u < .9 ? 1.5 : 2.7, u < .9 ? -.5 : -.45); s = u < .9 ? 1 : 2.9; q[1] = 0; k = 7; } else if (n === 'glide' || n === 'plunge') { w.set(0, -.05, .05); s = 1.5; q = [-Math.PI / 2, 0, 0]; k = 16; } else if (p.clip?.fly) { const f = p.clip.fly(p.t, p); if (f) { w.set(...f.at); s = f.s ?? 1.1; q = f.q ?? [0, 0, 0]; k = f.k ?? 20; } } else if (p.clip?.ev && !p.clip.dash && !p.clip.calm) { w.copy(R).add(_b.set(.02, .02, .34)); s = .95; k = 24; q[1] = 0; }
    const f = 1 - Math.exp(-dt * k); this.at.lerp(w, f); this.s += (s - this.s) * f; this.g.position.copy(this.at); this.d.scale.setScalar(this.s); this.g.quaternion.slerp(_q.setFromEuler(this.e.set(...q)), f); this.a += dt * (.5 + this.heat.value * 7) * (n === 'e2' ? -4 : 1); this.h1.rotation.z = -this.a; this.h2.rotation.z = -this.a / 7; this.ring.rotation.z = this.a * .12;
  }
}
// Ria: two short curved blades of living wood and glass
export class Twin extends Arm {
  constructor() {
    super(0x56ff9a); const bark = metal(0x5a3d24, .8, .1), gold = metal(0xd8bb72, .35), steel = metal(0xdff5e6, .22, .7), one = to => { this.add(blade([[-.010, .06], [.022, .06], [.046, .22], [.052, .40], [.030, .58], [-.030, .74], [-.004, .50], [.002, .30], [-.006, .16]], .008), steel, [0, 0, 0], [0, 0, 0], to); this.add(blade([[.026, .08], [.050, .22], [.057, .40], [.034, .59], [-.030, .745], [.022, .56], [.044, .40], [.038, .22]], .012, .003), this.glow[0], [0, 0, 0], [0, 0, 0], to); this.add(new THREE.CylinderGeometry(.012, .014, .17, 7), bark, [0, -.01, 0], [0, 0, 0], to); this.add(new THREE.TorusGeometry(.026, .008, 6, 12), gold, [0, .07, 0], [Math.PI / 2, 0, 0], to); this.add(new THREE.SphereGeometry(.016, 8, 6), this.glow[0], [0, -.10, 0], [0, 0, 0], to); for (const s of [-1, 1]) { const l = this.add(new THREE.SphereGeometry(.03, 6, 4), metal(0x3f8a55, .7, .05), [s * .035, .075, 0], [0, 0, -s * 1.0], to); l.scale.set(.5, 1.5, .18); } }; one(this.g); one(this.off = new THREE.Group()); this.d = V(0, 0, 1);
  }
  pose(p, dt) { const W = p.rig.W, f = _a.copy(W.leftHand).sub(W.leftLowerArm).normalize(), w = p.rig.weapon.d; _b.set(-w.x, w.y, w.z); const k = p.clip?.dual ?? .55; _b.multiplyScalar(k).addScaledVector(f, 1 - k * .7); if (_b.lengthSq() < .02) _b.copy(f); this.d.lerp(_b.normalize(), 1 - Math.exp(-dt * 26)).normalize(); this.off.position.copy(W.leftHand).addScaledVector(f, .07); this.off.quaternion.setFromUnitVectors(Y, this.d); }
}
// Kaela: a slab of deep-sea iron with a lit core
export class Great extends Arm {
  constructor() {
    super(0x35b8ff); const st = metal(0x8fa6b8, .30), dk = metal(0x20384c, .45, .7), lt = metal(0xd8e6f0, .2), G = this.glow[0]; this.add(blade([[-.075, .16], [.075, .16], [.098, .34], [.086, .95], [.110, 1.10], [.02, 1.46], [-.06, 1.22], [-.090, 1.0], [-.082, .34]], .026, .010), dk); this.add(blade([[.050, .20], [.078, .20], [.100, .34], [.089, .95], [.112, 1.10], [.022, 1.47], [.06, 1.10], [.056, .95], [.066, .34]], .034, .004), lt); this.add(blade([[-.016, .22], [.016, .22], [.012, 1.0], [0, 1.14], [-.012, 1.0]], .040, .002), G);
    for (let i = 0; i < 3; i++) this.add(new THREE.TorusGeometry(.030, .007, 6, 6), G, [-.012, .42 + i * .22, 0]); this.add(new THREE.CylinderGeometry(.017, .019, .42, 8), dk, [0, -.07, 0]); this.add(blade([[-.20, .10], [-.13, .16], [.13, .16], [.20, .10], [.11, .11], [0, .06], [-.11, .11]], .05, .008), st); this.add(new THREE.OctahedronGeometry(.036), G, [0, .135, .04]); this.add(new THREE.OctahedronGeometry(.032), st, [0, -.31, 0]);
  }
}
// Theon: two power gauntlets with a piston that fires on impact
export class Fists extends Arm {
  constructor() {
    super(0xffc62a); const w = metal(0xe8ecf0, .35, .55), dk = metal(0x2a313d, .4), or = metal(0xe88a1c, .4, .5), G = this.glow[0]; this.pist = []; const one = (to, s) => { this.add(new THREE.CylinderGeometry(.066, .052, .20, 10), w, [0, -.13, 0], [0, 0, 0], to); this.add(new THREE.TorusGeometry(.062, .012, 6, 18), or, [0, -.05, 0], [Math.PI / 2, 0, 0], to); this.add(new THREE.TorusGeometry(.056, .010, 6, 18), G, [0, -.20, 0], [Math.PI / 2, 0, 0], to); this.add(new THREE.BoxGeometry(.125, .13, .115), dk, [0, .035, 0], [0, 0, 0], to); const f = new THREE.Group(); to.add(f); this.add(new THREE.BoxGeometry(.138, .052, .128), w, [0, .115, 0], [0, 0, 0], f); for (let i = 0; i < 4; i++) this.add(new THREE.ConeGeometry(.015, .035, 4), or, [-.048 + i * .032, .155, 0], [0, 0, 0], f); this.add(new THREE.BoxGeometry(.10, .012, .135), G, [0, .092, 0], [0, 0, 0], f); for (const x of [-1, 1]) this.add(new THREE.CylinderGeometry(.014, .014, .16, 7), or, [x * .068, -.07, -.035], [0, 0, 0], to); this.pist.push(f); }; one(this.g, 1); one(this.off = new THREE.Group(), -1);
  }
  pose(p, dt) { const W = p.rig.W; for (const [s, o] of [['right', this.g], ['left', this.off]]) { const f = _a.copy(W[s + 'Hand']).sub(W[s + 'LowerArm']).normalize(); o.position.copy(W[s + 'Hand']).addScaledVector(f, .035); o.quaternion.setFromUnitVectors(Y, f); } const k = clamp(this.open ?? 0); for (const f of this.pist) f.position.y = damp(f.position.y, k * .07, 30, dt); }
}
// Serein: a staff that carries a small broken sun
export class Staff extends Arm {
  constructor() {
    super(0xffe08a); const go = metal(0xe6c674, .28), wh = metal(0xf4f0ff, .3, .3), G = this.glow[0]; this.add(new THREE.CylinderGeometry(.011, .013, 1.50, 8), wh, [0, .14, 0]); for (const y of [-.58, -.2, .24, .84]) this.add(new THREE.TorusGeometry(.016, .006, 6, 12), go, [0, y, 0], [Math.PI / 2, 0, 0]); this.add(new THREE.ConeGeometry(.016, .10, 6), go, [0, -.66, 0], [Math.PI, 0, 0]);
    const h = this.h = new THREE.Group(); h.position.y = 1.08; this.g.add(h); this.c = this.add(new THREE.OctahedronGeometry(.062), G, [0, 0, 0], [0, 0, 0], h); this.c.scale.y = 1.7; for (const [a, l] of [[.5, 2.2], [3.4, 2.4]]) this.add(new THREE.TorusGeometry(.145, .009, 6, 24, l), go, [0, 0, 0], [0, 0, a], h); this.sh = []; for (let i = 0; i < 6; i++) { const o = this.add(new THREE.OctahedronGeometry(.020), i % 2 ? G : wh, [0, 0, 0], [0, 0, 0], h); o.scale.y = 2.2; this.sh.push(o); }
  }
  set(open, spin) { super.set(open); const t = performance.now() / 1000, r = .19 + clamp(open) * .16; this.c.rotation.y = t * 1.4 + spin; this.sh.forEach((o, i) => { const a = i / 6 * 6.2832 + t * .9 + spin * .5; o.position.set(Math.cos(a) * r, Math.sin(t * 2 + i) * .02, Math.sin(a) * r); }); }
}
for (const C of [KeyLance, Clock, Twin, Great, Fists, Staff]) { const s = C.prototype; s.init = function () { const seen = new Set(); for (const r of [this.g, this.off]) r?.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && !seen.has(o.material)) { seen.add(o.material); grayable(o.material, .6); } }); return this; }; }
