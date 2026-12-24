import * as THREE from 'three';

type V3 = [number, number, number];
export interface St { y: number; w: number; h: number; z?: number; b?: number; n?: number; x?: number }
export interface Sec { x: number; f: number; b: number; z?: number; t: number }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** 절차적 하드서페이스 모델러. 기수는 +y, 위쪽은 +z */
export class GB {
  private P: number[] = []; private N: number[] = []; private C: number[] = []; private M: number[] = []; private col = new THREE.Color(0x888888); private g = 0; private p = 0;
  /** 색 c, 발광 g(0~2), 도색영역 p(0/1) */
  m(c: number, g = 0, p = 0) { this.col.set(c); this.g = g; this.p = p; return this; }
  private v(a: V3, n: V3) { this.P.push(...a); this.N.push(...n); this.C.push(this.col.r, this.col.g, this.col.b); this.M.push(this.g, this.p); }
  tri(a: V3, b: V3, c: V3, na?: V3, nb?: V3, nc?: V3) { const n = na ?? norm(cross(sub(b, a), sub(c, a))); this.v(a, n); this.v(b, nb ?? n); this.v(c, nc ?? n); return this; }
  quad(a: V3, b: V3, c: V3, d: V3, ref?: V3) {
    if (ref) { const n = cross(sub(c, a), sub(d, b)); const m: V3 = [(a[0] + c[0]) / 2 - ref[0], (a[1] + c[1]) / 2 - ref[1], (a[2] + c[2]) / 2 - ref[2]]; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { const t = b; b = d; d = t; } }
    this.tri(a, b, c); this.tri(a, c, d); return this;
  }
  add(geo: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], sc: V3 | number = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo; const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc)); g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) this.v([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]); return this;
  }
  box(w: number, l: number, d: number, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) { return this.add(new THREE.BoxGeometry(w, l, d), at, rot); }
  /** y축 원기둥 (앞쪽 반경, 뒤쪽 반경) */
  cyl(rf: number, rb: number, l: number, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 12) { return this.add(new THREE.CylinderGeometry(rf, rb, l, seg), at, rot); }
  ball(rx: number, ry: number, rz: number, at: V3 = [0, 0, 0], seg = 14) { return this.add(new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 1)), at, [0, 0, 0], [rx, ry, rz]); }
  ring(r: number, tube: number, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 28, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(r, tube, 6, seg, arc), at, rot); }
  crystal(rx: number, ry: number, rz: number, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) { return this.add(new THREE.OctahedronGeometry(1, 0), at, rot, [rx, ry, rz]); }
  /** 단면을 이어 만드는 유선형 동체 */
  loft(st: St[], seg = 16) {
    const R = st.length; const p: V3[][] = st.map(s => { const n = s.n ?? 2; return Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); const e = 2 / n; return [(s.x ?? 0) + s.w * Math.sign(c) * Math.pow(Math.abs(c), e), s.y, (s.z ?? 0) + (q > 0 ? s.h : s.b ?? s.h) * Math.sign(q) * Math.pow(Math.abs(q), e)] as V3; }); });
    const nn = p.map((row, r) => row.map((_, i) => { const a = p[Math.max(r - 1, 0)][i], b = p[Math.min(r + 1, R - 1)][i], c = row[(i + seg - 1) % seg], d = row[(i + 1) % seg]; const t1 = sub(b, a), t2 = sub(d, c); let n = cross(t2, t1); if (Math.hypot(...n) < 1e-7) n = [0, r === 0 ? st[0].y - st[1].y : st[R - 1].y - st[R - 2].y, 0]; n = norm(n); const o: V3 = [row[i][0] - (st[r].x ?? 0), 0, row[i][2] - (st[r].z ?? 0)]; return n[0] * o[0] + n[2] * o[2] < 0 ? ([-n[0], -n[1], -n[2]] as V3) : n; }));
    for (let r = 0; r < R - 1; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; const down = st[r + 1].y < st[r].y; const a = p[r][i], b = p[r][j], c = p[r + 1][j], d = p[r + 1][i], na = nn[r][i], nb = nn[r][j], nc = nn[r + 1][j], nd = nn[r + 1][i]; if (!down) { this.tri(a, c, b, na, nc, nb); this.tri(a, d, c, na, nd, nc); } else { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); } }
    for (const r of [0, R - 1]) if (st[r].w > .01) { const c: V3 = [st[r].x ?? 0, st[r].y, st[r].z ?? 0]; const o = st[r === 0 ? 1 : R - 2].y; const f = st[r].y > o; for (let i = 0; i < seg; i++) { const a = p[r][i], b = p[r][(i + 1) % seg]; f ? this.tri(c, b, a) : this.tri(c, a, b); } }
    return this;
  }
  /** 익형 단면 날개. 구획별로 앞전 f, 뒷전 b, 높이 z, 두께 t */
  wing(s: Sec[]) {
    const pt = (q: Sec): V3[] => { const c = q.f - q.b, z = q.z ?? 0; return [[q.x, q.f, z], [q.x, q.f - c * .3, z + q.t], [q.x, q.b, z], [q.x, q.f - c * .3, z - q.t * .7]]; };
    for (let i = 0; i < s.length - 1; i++) { const a = pt(s[i]), b = pt(s[i + 1]); const ref: V3 = [(s[i].x + s[i + 1].x) / 2, (a[0][1] + a[2][1] + b[0][1] + b[2][1]) / 4, ((s[i].z ?? 0) + (s[i + 1].z ?? 0)) / 2]; for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; this.quad(a[k], b[k], b[l], a[l], ref); } }
    for (const e of [0, s.length - 1]) { const a = pt(s[e]); const o = s[e === 0 ? 1 : s.length - 2]; this.quad(a[0], a[1], a[2], a[3], [o.x, a[2][1], o.z ?? 0]); }
    return this;
  }
  /** 날개 일부 구간에 덧씌우는 띠/발광선 */
  band(s: Sec[], x0: number, x1: number, inf = .012, f0 = 0, f1 = 1) {
    const at = (x: number): Sec => { let i = 0; while (i < s.length - 2 && x > s[i + 1].x) i++; const a = s[i], b = s[i + 1], t = (x - a.x) / (b.x - a.x || 1); const L = (p: number, q: number) => p + (q - p) * t; const f = L(a.f, b.f), k = L(a.b, b.b); return { x, f: f - (f - k) * f0 + (f0 ? 0 : inf), b: f - (f - k) * f1 - (f1 === 1 ? inf : 0), z: L(a.z ?? 0, b.z ?? 0), t: L(a.t, b.t) + inf }; };
    const xs = [x0, ...s.map(q => q.x).filter(x => x > x0 + .01 && x < x1 - .01), x1]; return this.wing(xs.map(at));
  }
  /** 다각형 외곽선을 두께 있는 장갑판으로 (모서리 베벨) */
  plate(pts: [number, number][], z0: number, z1: number, bev = .05) {
    let ar = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; ar += p[0] * q[1] - q[0] * p[1]; }); const P = ar < 0 ? [...pts].reverse() : pts; const n = P.length;
    const inset = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]]; const l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1; const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2]; const mx = n1[0] + n2[0], my = n1[1] + n2[1]; const k = bev / Math.max(.35, (mx * mx + my * my) / 2); return [p[0] + mx * k, p[1] + my * k] as [number, number]; });
    const T = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []); const zb = Math.max(z0, z1 - bev);
    for (const t of T) { let [a, b, c] = t; const cr = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]); if (cr < 0) [b, c] = [c, b]; this.tri([...inset[a], z1] as V3, [...inset[b], z1] as V3, [...inset[c], z1] as V3); this.tri([...P[a], z0] as V3, [...P[c], z0] as V3, [...P[b], z0] as V3); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad([...P[i], z0] as V3, [...P[j], z0] as V3, [...P[j], zb] as V3, [...P[i], zb] as V3); this.quad([...P[i], zb] as V3, [...P[j], zb] as V3, [...inset[j], z1] as V3, [...inset[i], z1] as V3); }
    return this;
  }
  /** fn 이 만든 형상을 좌우 대칭 복제 */
  mirror(fn: (g: this) => void) {
    const s = this.P.length / 3; fn(this); const e = this.P.length / 3;
    for (let i = s; i < e; i += 3) for (const k of [i, i + 2, i + 1]) { this.P.push(-this.P[k * 3], this.P[k * 3 + 1], this.P[k * 3 + 2]); this.N.push(-this.N[k * 3], this.N[k * 3 + 1], this.N[k * 3 + 2]); this.C.push(this.C[k * 3], this.C[k * 3 + 1], this.C[k * 3 + 2]); this.M.push(this.M[k * 2], this.M[k * 2 + 1]); }
    return this;
  }
  /** x 부호를 뒤집은 결과만 남긴다 (좌/우 파츠 생성) */
  flipX() { for (let i = 0; i < this.P.length / 3; i += 3) { for (const A of [this.P, this.N, this.C]) for (let c = 0; c < 3; c++) { const t = A[(i + 1) * 3 + c]; A[(i + 1) * 3 + c] = A[(i + 2) * 3 + c]; A[(i + 2) * 3 + c] = t; } for (let c = 0; c < 2; c++) { const t = this.M[(i + 1) * 2 + c]; this.M[(i + 1) * 2 + c] = this.M[(i + 2) * 2 + c]; this.M[(i + 2) * 2 + c] = t; } } for (let i = 0; i < this.P.length; i += 3) { this.P[i] *= -1; this.N[i] *= -1; } return this; }
  build(scale = 1) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.N), 3)); g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(this.C), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.M), 2)); if (scale !== 1) g.scale(scale, scale, scale); return g;
  }
}
