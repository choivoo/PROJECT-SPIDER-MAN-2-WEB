import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Quaternion, Vector3, BoxGeometry, SphereGeometry, CylinderGeometry } from 'three/webgpu';
import { GRID, districtAtPos, roadCoord } from '../city/types';
import { carGeometry, PropBuilder } from '../rendering/geo';
import { propMaterial } from '../rendering/shaders';
import { damp, makeRng } from '../core/math';

const WIN = 300, up = new Vector3(0, 1, 0);
interface Car { axis: 0 | 1; dir: 1 | -1; lane: number; u: number; road: number; v: number; max: number; kind: number; slot: number; hop: number }
interface Ped { axis: 0 | 1; side: number; off: number; u: number; road: number; v: number; phase: number; dir: 1 | -1; flee: number }

/** 플레이어를 중심으로 한 창 안에서만 교통과 보행자를 시뮬레이션한다. 도시 어디서나 밀도가 일정하다. */
export class StreetLife {
  readonly group = new Group(); private cars: Car[] = []; private peds: Ped[] = []; private carMesh: InstancedMesh[] = []; private pedMesh: InstancedMesh[] = []; private t = 0;
  constructor(cars: number, peds: number) {
    const r = makeRng(99), cols = [0xe9e4d8, 0x2f3a40, 0xb4492f, 0x3f7f86, 0xd9a032, 0x7c878c, 0x556b4a, 0x9c5b6b], mat = propMaterial({ glowNight: true }), counts = [0, 0, 0];
    for (let i = 0; i < cars; i++) { const k = r() < 0.76 ? 0 : r() < 0.7 ? 1 : 2; this.cars.push({ axis: r() < 0.5 ? 0 : 1, dir: r() < 0.5 ? 1 : -1, lane: r() < 0.5 ? 2.8 : 7.6, u: (r() - 0.5) * WIN * 2, road: Math.floor(r() * 6) - 3, v: 8, max: 9 + r() * 5, kind: k, slot: counts[k]++, hop: 0 }); }
    (['car', 'van', 'bus'] as const).forEach((k, n) => { const m = new InstancedMesh(carGeometry(k), mat, Math.max(1, counts[n])); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); for (let i = 0; i < counts[n]; i++) m.setColorAt(i, new Color(n === 2 ? 0x3f7f86 : cols[Math.floor(r() * cols.length)])); this.carMesh.push(m); this.group.add(m); });
    for (let i = 0; i < peds; i++) this.peds.push({ axis: r() < 0.5 ? 0 : 1, side: r() < 0.5 ? 1 : -1, off: 12.8 + r() * 1.6, u: (r() - 0.5) * 220, road: Math.floor(r() * 4) - 2, v: 1.1 + r() * 0.7, phase: r() * 6, dir: r() < 0.5 ? 1 : -1, flee: 0 });
    const W = 0xffffff, skin = [0xd9a47e, 0x9a6244, 0xe8bd98];
    const torso = new PropBuilder().add(new CylinderGeometry(0.15, 0.17, 0.62, 10), W, [0, 1.16, 0], undefined, [1.15, 1, 0.75]).add(new SphereGeometry(0.15, 10, 6), W, [0, 1.44, 0], undefined, [1.3, 0.55, 0.85]).add(new SphereGeometry(0.105, 10, 8), skin[0], [0, 1.66, 0.01], undefined, [0.88, 1.15, 1]).add(new SphereGeometry(0.115, 10, 6, 0, 6.283, 0, 1.7), 0x2a201a, [0, 1.69, -0.015], undefined, [0.9, 1, 1]).add(new CylinderGeometry(0.045, 0.05, 0.12, 6), skin[0], [0, 1.52, 0]).build();
    const limb = (l: number, w: number, c: number, tip: number) => new PropBuilder().add(new CylinderGeometry(w, w * 0.72, l, 7), c, [0, -l / 2, 0]).add(new BoxGeometry(w * 1.7, w * 1.4, w * 3), tip, [0, -l, w * 0.6]).build();
    const pm = propMaterial(), leg = limb(0.84, 0.075, 0x39424a, 0x241f1c), arm = limb(0.56, 0.048, W, skin[0]);
    for (const [g, n] of [[torso, 1], [leg, 2], [arm, 2]] as const) { const m = new InstancedMesh(g, pm, Math.max(1, peds * n)); m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); for (let i = 0; i < peds * n; i++) m.setColorAt(i, new Color([0xb8644a, 0x4a7c80, 0xd8b45a, 0x8a94a0, 0x6a5a86, 0xe0d6c4, 0x4f6b46][Math.floor(i / n) % 7])); this.pedMesh.push(m); this.group.add(m); }
  }
  setDensity(k: number) { this.carMesh.forEach((m) => (m.visible = k > 0)); this.dens = k; } private dens = 1;
  update(dt: number, p: Vector3, arena: Vector3 | null) {
    this.t += dt; const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), v = new Vector3(), zero = new Matrix4().makeScale(0, 0, 0);
    const wrap = (u: number, c: number, w: number) => ((((u - c + w) % (2 * w)) + 2 * w) % (2 * w)) - w + c; // 플레이어 주위 ±w 로 접는다
    const green = Math.floor(this.t / 9) % 2, lanes = new Map<string, Car[]>();
    for (const c of this.cars) { const k = `${c.axis}${c.dir}${c.lane}${c.road}`; (lanes.get(k) ?? lanes.set(k, []).get(k)!).push(c); }
    this.cars.forEach((c, i) => {
      const along = c.axis ? p.x : p.z, across = c.axis ? p.z : p.x; const ri = Math.round((across + 800) / 100) + c.road, a = roadCoord(ri) + (c.axis ? 1 : -1) * c.dir * c.lane;
      const toCross = ((c.dir > 0 ? 100 - ((c.u + 800) % 100 + 100) % 100 : ((c.u + 800) % 100 + 100) % 100) + 100 - 17) % 100; let want = c.max;
      if (green !== c.axis && toCross < 16 && toCross > 0.5) want = 0;
      for (const o of lanes.get(`${c.axis}${c.dir}${c.lane}${c.road}`)!) if (o !== c) { const g = (o.u - c.u) * c.dir; if (g > 0 && g < 11) want = Math.min(want, g < 8 ? 0 : o.v); }
      const x = c.axis ? c.u : a, z = c.axis ? a : c.u; const near = Math.hypot(x - p.x, z - p.z) < 7 && p.y < 3; if (near) want = 0;
      c.v = damp(c.v, want, want < c.v ? 4 : 1.2, dt); c.u = wrap(c.u + c.v * c.dir * dt, along, WIN);
      const off = Math.abs(x) > 815 || Math.abs(z) > 815 || ri < 0 || ri > GRID.n || i > this.cars.length * this.dens || (arena && Math.hypot(x - arena.x, z - arena.z) < 40) || (c.axis === 1 && districtAtPos(x, z) === 'river' && Math.abs(a + 250) < 36);
      this.carMesh[c.kind].setMatrixAt(c.slot, off ? zero : m.compose(v.set(x, 0, z), q.setFromAxisAngle(up, c.axis ? c.dir * Math.PI / 2 : c.dir > 0 ? 0 : Math.PI), s.setScalar(1)));
    });
    for (const cm of this.carMesh) cm.instanceMatrix.needsUpdate = true;
    const hip = new Matrix4(), lq = new Quaternion(), ax = new Vector3(1, 0, 0);
    this.peds.forEach((d, i) => {
      const along = d.axis ? p.x : p.z, across = d.axis ? p.z : p.x, ri = Math.round((across + 800) / 100) + d.road, a = roadCoord(ri) + d.side * d.off, x = d.axis ? d.u : a, z = d.axis ? a : d.u;
      const danger = arena && Math.hypot(x - arena.x, z - arena.z) < 45; if (danger) { d.flee = 3; const sg = Math.sign(d.u - (d.axis ? arena!.x : arena!.z)) || 1; d.dir = sg as 1 | -1; } d.flee = Math.max(0, d.flee - dt);
      const sp = d.v * (d.flee > 0 ? 3.4 : 1), road = Math.abs(((d.u + 850) % 100 + 100) % 100 - 50) < 11.5; d.u = wrap(d.u + sp * d.dir * dt, along, 110); d.phase += sp * dt * 3.6;
      const off = ri < 0 || ri > GRID.n || Math.abs(x) > 795 || Math.abs(z) > 795 || Math.abs(z + 250) < 40 || i > this.peds.length * this.dens;
      if (off) { this.pedMesh[0].setMatrixAt(i, zero); for (const k of [0, 1]) { this.pedMesh[1].setMatrixAt(i * 2 + k, zero); this.pedMesh[2].setMatrixAt(i * 2 + k, zero); } return; }
      const y = (road ? 0 : GRID.slabH) + Math.abs(Math.sin(d.phase)) * 0.03; q.setFromAxisAngle(up, d.axis ? d.dir * Math.PI / 2 : d.dir > 0 ? 0 : Math.PI); m.compose(v.set(x, y, z), q, s.setScalar(0.94 + (i % 5) * 0.03)); this.pedMesh[0].setMatrixAt(i, m);
      for (const k of [0, 1]) { const sg = k ? 1 : -1, sw = Math.sin(d.phase + k * Math.PI) * (d.flee > 0 ? 0.95 : 0.5); hip.compose(v.set(sg * 0.085, 0.88, 0), lq.setFromAxisAngle(ax, sw), s.setScalar(1)).premultiply(m); this.pedMesh[1].setMatrixAt(i * 2 + k, hip); hip.compose(v.set(sg * 0.215, 1.44, 0), lq.setFromAxisAngle(ax, -sw * 0.8), s.setScalar(1)).premultiply(m); this.pedMesh[2].setMatrixAt(i * 2 + k, hip); }
    });
    for (const pm of this.pedMesh) pm.instanceMatrix.needsUpdate = true;
  }
}
