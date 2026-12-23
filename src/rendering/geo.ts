import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three/webgpu';

/** 여러 도형을 정점색/발광과 함께 하나로 합치는 소형 빌더. white=true 인 부분은 인스턴스 색을 그대로 받는다. */
export class PropBuilder {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private g: number[] = []; private i: number[] = [];
  add(geo: BufferGeometry, color: number, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], glow = 0) {
    const m = new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale));
    geo.applyMatrix4(m);
    const base = this.p.length / 3, P = geo.getAttribute('position'), N = geo.getAttribute('normal'), c = new Color(color);
    for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); this.c.push(c.r, c.g, c.b); this.g.push(glow); }
    const ix = geo.index; if (ix) for (let k = 0; k < ix.count; k++) this.i.push(base + ix.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    geo.dispose(); return this;
  }
  box(w: number, h: number, d: number, color: number, pos: [number, number, number], rot?: [number, number, number], glow = 0) { return this.add(new BoxGeometry(w, h, d), color, pos, rot, undefined, glow); }
  cyl(a: number, b: number, h: number, color: number, pos: [number, number, number], rot?: [number, number, number], n = 10, glow = 0) { return this.add(new CylinderGeometry(a, b, h, n), color, pos, rot, undefined, glow); }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('glow', new BufferAttribute(new Float32Array(this.g), 1)); g.setIndex(this.i);
    return g;
  }
}
const W = 0xffffff;
function gable() {
  const v = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [0, 1, -0.5], [0, 1, 0.5]], f = [[3, 2, 5], [1, 0, 4], [0, 3, 5], [0, 5, 4], [2, 1, 4], [2, 4, 5]], p: number[] = [];
  f.forEach((t) => t.forEach((k) => p.push(...v[k])));
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); return new PropBuilder().add(g, W, [0, 0, 0]).build();
}
function tree() {
  const b = new PropBuilder().cyl(0.16, 0.3, 3.2, 0x6b5138, [0, 1.6, 0], [0, 0, 0], 7).cyl(0.08, 0.14, 1.8, 0x6b5138, [0.5, 3.4, 0.1], [0, 0, -0.6], 5);
  for (const [x, y, z, s] of [[0, 5, 0, 1.75], [1.2, 4.3, 0.4, 1.25], [-1.1, 4.5, -0.5, 1.3], [0.2, 4.2, -1.2, 1.15], [-0.3, 4.1, 1.2, 1.2], [0.3, 6.1, 0.2, 1.15]]) {
    const g = new IcosahedronGeometry(s, 2), P = g.getAttribute('position'); const v = new Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 + 0.13 * Math.sin(v.x * 5.1 + y) * Math.cos(v.y * 4.3 + x) + 0.08 * Math.sin(v.z * 8); v.multiplyScalar(k); P.setXYZ(i, v.x, v.y * 0.82, v.z); }
    g.computeVertexNormals(); b.add(g, W, [x, y, z]);
  }
  return b.build();
}
export const detailGeometry: Record<string, () => BufferGeometry> = {
  ac: () => new PropBuilder().box(2.2, 1.3, 1.7, W, [0, 0.75, 0]).box(2.3, 0.12, 1.8, 0x777777, [0, 1.42, 0]).cyl(0.55, 0.55, 0.14, 0x333333, [0, 1.52, 0], undefined, 14).box(2, 0.12, 0.12, 0x444444, [0, 0.06, 0.6]).box(2, 0.12, 0.12, 0x444444, [0, 0.06, -0.6]).build(),
  tank: () => { const b = new PropBuilder().cyl(1.7, 1.7, 2.6, W, [0, 2.7, 0], undefined, 16).add(new ConeGeometry(1.85, 0.9, 16), 0x55504a, [0, 4.45, 0]); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.cyl(0.09, 0.09, 1.5, 0x3a3a3a, [x, 0.75, z], undefined, 5); for (const y of [1.9, 2.7, 3.5]) b.cyl(1.73, 1.73, 0.07, 0x3a3a3a, [0, y, 0], undefined, 16); return b.build(); },
  antenna: () => new PropBuilder().cyl(0.05, 0.14, 1, W, [0, 0.5, 0], undefined, 6).box(1.2, 0.012, 0.06, W, [0, 0.62, 0]).box(0.8, 0.012, 0.06, W, [0, 0.78, 0]).add(new SphereGeometry(0.16, 8, 6), 0xff5030, [0, 1, 0], undefined, [1, 0.08, 1], 1).build(),
  vent: () => new PropBuilder().cyl(0.4, 0.4, 1.2, W, [0, 0.6, 0]).add(new SphereGeometry(0.55, 10, 6), 0x8a8f90, [0, 1.35, 0], undefined, [1, 0.7, 1]).build(),
  lamp: () => new PropBuilder().cyl(0.07, 0.12, 6.4, 0x2f3b3d, [0, 3.2, 0], undefined, 7).cyl(0.18, 0.22, 0.5, 0x2f3b3d, [0, 0.25, 0], undefined, 8).box(1.9, 0.09, 0.12, 0x2f3b3d, [0.95, 6.35, 0], [0, 0, 0.05]).box(0.75, 0.1, 0.26, 0xffd9a0, [1.8, 6.32, 0], undefined, 1).build(),
  tree, pine: () => { const b = new PropBuilder().cyl(0.12, 0.24, 2, 0x5a4532, [0, 1, 0], undefined, 6); [[2, 1.7, 2.4], [3.4, 1.35, 2.2], [4.7, 0.95, 2]].forEach(([y, r, h]) => b.add(new ConeGeometry(r, h, 9), W, [0, y, 0])); return b.build(); },
  bench: () => new PropBuilder().box(1.9, 0.08, 0.5, 0x9a6b42, [0, 0.48, 0]).box(1.9, 0.4, 0.07, 0x9a6b42, [0, 0.8, -0.25], [-0.15, 0, 0]).box(0.08, 0.48, 0.45, 0x2f3b3d, [-0.75, 0.24, 0]).box(0.08, 0.48, 0.45, 0x2f3b3d, [0.75, 0.24, 0]).build(),
  planter: () => { const b = new PropBuilder().box(1.7, 0.6, 0.9, 0x8f8779, [0, 0.3, 0]); for (let i = 0; i < 5; i++) b.add(new IcosahedronGeometry(0.34, 1), [0x5d7f3e, 0x78954a, 0xc26a4a][i % 3], [-0.6 + i * 0.3, 0.75, (i % 2) * 0.2 - 0.1]); return b.build(); },
  // 문자 대신 추상 도형으로 된 네온 간판
  sign: () => new PropBuilder().box(1, 1, 0.5, 0x1d2326, [0, 0, 0]).box(0.9, 0.08, 0.1, W, [0, 0.42, 0.28], undefined, 1).box(0.9, 0.08, 0.1, W, [0, -0.42, 0.28], undefined, 1).cyl(0.2, 0.2, 0.1, W, [-0.22, 0.05, 0.28], [Math.PI / 2, 0, 0], 20, 1).box(0.34, 0.09, 0.1, W, [0.22, 0.16, 0.28], undefined, 1).box(0.34, 0.09, 0.1, W, [0.22, 0, 0.28], undefined, 1).box(0.2, 0.09, 0.1, W, [0.15, -0.16, 0.28], undefined, 1).build(),
  gable, cable: () => new PropBuilder().cyl(1, 1, 1, W, [0, 0, 0], undefined, 5).build(),
  dome: () => new PropBuilder().add(new SphereGeometry(0.5, 20, 8, 0, 6.2832, 0, 1.5708), W, [0, 0, 0], undefined, [1, 2, 1]).build(),
};
export function carGeometry(kind: 'car' | 'van' | 'bus') {
  const b = new PropBuilder(), L = kind === 'bus' ? 9.5 : kind === 'van' ? 5.2 : 4.4, w = kind === 'bus' ? 2.5 : 1.85, dark = 0x1a2024;
  if (kind === 'car') b.box(w, 0.55, L, W, [0, 0.62, 0]).box(w * 0.94, 0.16, L * 0.96, W, [0, 0.95, 0]).box(w * 0.8, 0.5, L * 0.5, dark, [0, 1.24, -0.2]).box(w * 0.74, 0.08, L * 0.4, W, [0, 1.52, -0.2]);
  else { const h = kind === 'bus' ? 2.6 : 1.7; b.box(w, h, L, W, [0, 0.45 + h / 2, 0]).box(w * 1.01, h * 0.34, L * 0.92, dark, [0, 0.45 + h * 0.66, 0.1]).box(w * 0.9, h * 0.4, 0.06, dark, [0, 0.45 + h * 0.63, L / 2]); if (kind === 'bus') b.box(w * 1.02, 0.18, L, 0xf0a45a, [0, 1.3, 0]); }
  for (const s of [-1, 1]) { for (const z of [L * 0.31, -L * 0.31]) { b.cyl(0.36, 0.36, 0.24, 0x15181a, [s * (w / 2 - 0.08), 0.36, z], [0, 0, Math.PI / 2], 12); b.cyl(0.18, 0.18, 0.26, 0x9aa0a4, [s * (w / 2 - 0.08), 0.36, z], [0, 0, Math.PI / 2], 8); } b.box(0.4, 0.14, 0.06, 0xfff0cc, [s * w * 0.34, 0.72, L / 2 + 0.01], undefined, 1); b.box(0.4, 0.12, 0.06, 0xd02818, [s * w * 0.34, 0.78, -L / 2 - 0.01], undefined, 0.8); }
  return b.build();
}
