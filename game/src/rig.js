// Pose = flat array of channels in "root space" (+Z forward, +X character-left, metres, degrees). The rig turns it into bone rotations with IK.
import * as THREE from 'three';
import { D2R, clamp, ease } from './util.js';

export const CH = { hp: [0, 3], hr: [3, 3], s: [6, 3], hd: [9, 3], rh: [12, 3], lh: [15, 3], rf: [18, 5], lf: [23, 5], w: [28, 3], open: [31, 1], spin: [32, 1], turn: [33, 1], grip: [34, 1], lift: [35, 1], tilt: [36, 1] };
export const NCH = 37;
export function pose(spec, base) {
  const a = base ? base.slice() : new Float32Array(NCH); if (!base) a[CH.w[0] + 1] = 1;
  for (const k in spec) { const c = CH[k]; if (!c) throw new Error('unknown channel ' + k); const v = spec[k]; if (c[1] === 1) a[c[0]] = v; else for (let i = 0; i < v.length; i++) a[c[0] + i] = v[i]; } return a;
}
export function mix(a, b, t, o) { for (let i = 0; i < NCH; i++) o[i] = a[i] + (b[i] - a[i]) * t; const i = CH.w[0]; let x = o[i], y = o[i + 1], z = o[i + 2], l = Math.hypot(x, y, z); if (l < .25) { z += .4; l = Math.hypot(x, y, z) || 1; } o[i] = x / l; o[i + 1] = y / l; o[i + 2] = z / l; return o; }

// clip: { len, keys:[[t, spec, ease?]...] }; every key inherits the channels of the one before
export function clip(base, len, keys, extra = {}) { let p = base; const K = keys.map(([t, s, e]) => (p = pose(s, p), { t, p, e: ease[e || 's'] })); return { len, K, ...extra }; }
export function sample(c, t, o) {
  const K = c.K; if (t <= K[0].t) { o.set(K[0].p); return o; } const n = K.length; if (t >= K[n - 1].t) { o.set(K[n - 1].p); return o; }
  let i = 1; while (K[i].t < t) i++; const a = K[i - 1], b = K[i]; return mix(a.p, b.p, b.e((t - a.t) / (b.t - a.t)), o);
}

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const _a = v(), _b = v(), _c = v(), _d = v(), _e = v(), _f = v(), _g = v(), m1 = new THREE.Matrix4(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), qa = q(), qb = q(), qc = q(), qd = q(), I = q();
const E = (x, y, z, o) => o.setFromEuler(eu.set(x * D2R, y * D2R, z * D2R, 'YXZ'));
// rotation that carries the rest frame (axis d0, side b0) onto (d, b)
function frame(d, b, o) { _f.copy(b).addScaledVector(d, -b.dot(d)); if (_f.lengthSq() < 1e-6) _f.set(d.y, d.z, d.x).addScaledVector(d, -(d.y * d.x + d.z * d.y + d.x * d.z)); _f.normalize(); _g.crossVectors(d, _f); return o.setFromRotationMatrix(m1.makeBasis(d, _f, _g)); }

const NAMES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot'];
export class Rig {
  // bones: name -> Object3D whose rest rotation is identity.  flip: the skeleton faces -Z (VRM 0.x)
  constructor(bones, { grip = [.078, .022, 0], fingers = null } = {}) {
    this.b = {}; NAMES.forEach(n => { if (bones[n]) this.b[n] = bones[n]; }); this.fingers = fingers; const L = this.L = {}, root = bones.hips.parent; root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(), P = {};
    for (const n in this.b) P[n] = this.b[n].getWorldPosition(v()).applyMatrix4(inv); this.flip = P.leftUpperArm.x < 0; if (this.flip) for (const n in P) P[n].set(-P[n].x, P[n].y, -P[n].z);
    this.P = P; this.parent = {}; for (const n in this.b) { let o = this.b[n].parent; while (o && o !== root) { const k = Object.keys(this.b).find(k => this.b[k] === o); if (k) { this.parent[n] = k; break; } o = o.parent; } L[n] = P[n].clone().sub(this.parent[n] ? P[this.parent[n]] : v()); }
    this.Q = {}; this.W = {}; for (const n in this.b) { this.Q[n] = q(); this.W[n] = v(); }
    this.grip = new THREE.Vector3(...grip); this.weapon = { p: v(), q: q() }; this.sc = v(); this.arm = L.leftLowerArm.length() + L.leftHand.length(); this.lookQ = null;
    const f0 = (s) => { const d = L[s + 'LowerArm'].clone().normalize(); return frame(d, _a.set(0, 0, 1), q()).clone().invert(); }; this.armI = { left: f0('left'), right: f0('right') };
    this.legI = {}; for (const s of ['left', 'right']) { const up = L[s + 'LowerLeg'].clone().normalize(), lo = L[s + 'Foot'].clone().normalize(); this.legI[s] = [frame(up, _a.set(0, 0, -1), q()).clone().invert(), frame(lo, _a.set(0, 0, -1), q()).clone().invert()]; }
    this.feet0 = { left: P.leftFoot.clone(), right: P.rightFoot.clone() };
  }
  fk(n) { const p = this.parent[n]; this.W[n].copy(this.L[n]).applyQuaternion(this.Q[p]).add(this.W[p]); }
  twoBone(A, T, l1, l2, pole, E_) { // -> elbow position in E_, clamps T in place
    _a.copy(T).sub(A); let d = _a.length(); const mx = (l1 + l2) * .992, mn = Math.abs(l1 - l2) + .02; if (d > mx) { T.copy(A).addScaledVector(_a, mx / d); d = mx; } else if (d < mn) { T.copy(A).addScaledVector(_a.lengthSq() < 1e-8 ? _a.set(0, -1, 0) : _a, mn / Math.max(d, 1e-4)); d = mn; } _a.copy(T).sub(A).normalize();
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c); _b.copy(pole).addScaledVector(_a, -pole.dot(_a)); if (_b.lengthSq() < 1e-6) _b.set(0, 0, 1).addScaledVector(_a, -_a.z); _b.normalize(); return E_.copy(A).addScaledVector(_a, l1 * c).addScaledVector(_b, l1 * s);
  }
  solve(p) {
    const { Q, W, L } = this, g = (n, i = 0) => p[CH[n][0] + i]; const T = E(g('tilt'), g('turn'), 0, qd).clone();
    W.hips.copy(this.P.hips).add(_a.set(g('hp'), g('hp', 1), g('hp', 2))).applyQuaternion(E(0, g('turn'), 0, qa)); W.hips.y += g('lift'); Q.hips.copy(T).multiply(E(g('hr'), g('hr', 1), g('hr', 2), qb));
    const sq = E(g('s'), g('s', 1), g('s', 2), qa).clone(), tor = ['spine', 'chest', 'upperChest'].filter(n => this.b[n]); let k = 0; for (const n of tor) { k++; Q[n].copy(Q.hips).multiply(qb.copy(I).slerp(sq, k / tor.length)); this.fk(n); } const ch = tor[tor.length - 1];
    // the head is posed in root space, so she keeps looking at the target while the body twists
    qb.copy(T).multiply(E(g('hd'), g('hd', 1), g('hd', 2), qc)); if (this.lookQ) qb.slerp(this.lookQ, .55); const ang = qb.angleTo(Q[ch]); if (ang > 1.25) qb.slerp(Q[ch], 1 - 1.25 / ang);
    Q.neck.copy(Q[ch]).slerp(qb, .45); this.fk('neck'); Q.head.copy(qb); this.fk('head');
    // arms
    for (const s of ['left', 'right']) { Q[s + 'Shoulder'].copy(Q[ch]); this.fk(s + 'Shoulder'); this.fk(s + 'UpperArm'); } this.sc.copy(W.leftUpperArm).add(W.rightUpperArm).multiplyScalar(.5);
    const w = _d.set(g('w'), g('w', 1), g('w', 2)).normalize().applyQuaternion(T).clone(), gr = g('grip');
    for (const s of ['right', 'left']) {
      const sg = s === 'left' ? 1 : -1, tgt = _c.set(g(s === 'left' ? 'lh' : 'rh'), g(s === 'left' ? 'lh' : 'rh', 1), g(s === 'left' ? 'lh' : 'rh', 2)).applyQuaternion(T).add(this.sc).clone(); let held = 1;
      if (s === 'left') { held = gr; if (gr > 0) tgt.lerp(_a.copy(this.weapon.p).addScaledVector(w, .20).addScaledVector(this.gx || w, -.06), gr); }
      // the clavicle follows large reaches
      const A = W[s + 'UpperArm']; _a.copy(tgt).sub(A).normalize(); _b.copy(L[s + 'LowerArm']).normalize().applyQuaternion(Q[ch]); qa.setFromUnitVectors(_b, _a); qa.slerp(I, .84); Q[s + 'Shoulder'].premultiply(qa); this.fk(s + 'UpperArm');
      const pole = _e.set(sg * .55, -.75, -.55).applyQuaternion(Q[ch]).clone(), El = W[s + 'LowerArm']; this.twoBone(A, tgt, L[s + 'LowerArm'].length(), L[s + 'Hand'].length(), pole, El); W[s + 'Hand'].copy(tgt); pole.negate();
      _d.copy(El).sub(A).normalize(); frame(_d, pole, Q[s + 'UpperArm']).multiply(this.armI[s]); const fd = _d.copy(tgt).sub(El).normalize().clone(); frame(fd, pole, Q[s + 'LowerArm']).multiply(this.armI[s]);
      const H = Q[s + 'Hand']; H.copy(Q[s + 'LowerArm']);
      if (held > 0) { _a.copy(fd).addScaledVector(w, -fd.dot(w)); if (_a.lengthSq() < .06) _a.addScaledVector(_b.set(0, -1, .3).applyQuaternion(T).addScaledVector(w, -_b.dot(w)), .3); _a.normalize().multiplyScalar(sg); _b.crossVectors(w, _a); qa.setFromRotationMatrix(m1.makeBasis(_a, _b, w)); const an = qa.angleTo(H); if (an > 1.75) qa.slerp(H, 1 - 1.75 / an); H.slerp(qa, held); if (s === 'right') (this.gx ??= v()).copy(_a).multiplyScalar(sg); }
      // half of the wrist's twist belongs to the forearm
      qa.copy(Q[s + 'LowerArm']).invert().multiply(H); const tw = 2 * Math.atan2(qa.x, qa.w), t2 = Math.atan2(Math.sin(tw), Math.cos(tw)) * .55; Q[s + 'LowerArm'].multiply(qb.setFromAxisAngle(_a.set(1, 0, 0), t2));
      if (s === 'right') { this.weapon.p.set(-this.grip.x, -this.grip.y, this.grip.z).applyQuaternion(H).add(tgt); this.weapon.q.setFromUnitVectors(_a.set(0, 1, 0), w); this.weapon.d = w; }
    }
    // legs
    qc.copy(E(0, g('turn'), 0, qc));
    for (const s of ['left', 'right']) {
      const c = CH[s === 'left' ? 'lf' : 'rf'][0], A = W[s + 'UpperLeg']; this.fk(s + 'UpperLeg'); const F = W[s + 'Foot'].set(this.feet0[s].x * .75 + p[c], this.feet0[s].y + p[c + 1], this.feet0[s].z + p[c + 2]).applyQuaternion(qc); F.y += g('lift');
      E(p[c + 4], p[c + 3], 0, qa); Q[s + 'Foot'].copy(qc).multiply(qa); const pit = p[c + 4]; if (pit > 0) F.y += Math.sin(pit * D2R) * .13 * this.scaleF; // toe stays planted when the heel lifts
      const pole = _e.set((s === 'left' ? 1 : -1) * .16, 0, 1).applyAxisAngle(_a.set(0, 1, 0), p[c + 3] * D2R * .7).applyQuaternion(qc).addScaledVector(_b.set(0, 0, 1).applyQuaternion(Q.hips), .5).clone(), K = W[s + 'LowerLeg']; this.twoBone(A, F, L[s + 'LowerLeg'].length(), L[s + 'Foot'].length(), pole, K); pole.negate();
      frame(_d.copy(K).sub(A).normalize(), pole, Q[s + 'UpperLeg']).multiply(this.legI[s][0]); frame(_d.copy(F).sub(K).normalize(), pole, Q[s + 'LowerLeg']).multiply(this.legI[s][1]);
    }
    // write local rotations
    for (const n in this.b) { const pr = this.parent[n], b = this.b[n].quaternion; b.copy(pr ? qa.copy(Q[pr]).invert() : I).multiply(Q[n]); if (this.flip) { b.x = -b.x; b.z = -b.z; } }
    const h = this.b.hips.position; h.copy(W.hips); if (this.flip) { h.x = -h.x; h.z = -h.z; }
    if (this.fingers) this.fingers(gr, this.flip);
  }
  get scaleF() { return this.P.hips.y / .83; }
}
