import { BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3, Euler, type BufferGeometry, type Material } from 'three/webgpu';
import { GRID, type CityData, type Detail, type Solid } from '../city/types';
import { detailGeometry } from './geo';
import { facadeMaterial, propMaterial, roadMaterial, slabMaterial, waterMaterial } from './shaders';

const CHUNK = 200;
const RANGE: Partial<Record<Detail['kind'], number>> = { bench: 130, planter: 150, vent: 190, ac: 260, lamp: 240, tree: 420, pine: 420, sign: 500, tank: 520, antenna: 650 };

/** 도시 데이터를 인스턴스 메시로 옮긴다. 건물은 청크 단위 컬링, 소품은 거리별로 숨긴다. */
export class CityView {
  readonly group = new Group();
  detailScale = 1;
  private chunks: { mesh: InstancedMesh; x: number; z: number; range: number }[] = [];
  constructor(city: CityData) {
    this.buildings(city.solids.filter((s) => !s.hidden));
    this.details(city.details);
    const e = GRID.half + 30, rz = -250, hw = GRID.block / 2, road = roadMaterial();
    const plane = (w: number, d: number, x: number, y: number, z: number, m: Material) => { const p = new Mesh(new PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; this.group.add(p); return p; };
    plane(e * 2, rz - hw + e, 0, 0, (-e + rz - hw) / 2, road); plane(e * 2, e - rz - hw, 0, 0, (e + rz + hw) / 2, road);
    plane(9000, 9000, 0, GRID.waterY, 0, waterMaterial()).receiveShadow = false;
    for (let i = 0; i <= GRID.n; i++) plane(GRID.road - 1.2, GRID.block + 1, -GRID.half + i * GRID.pitch, 0.02, rz, road);
    // 호안 옹벽
    const quay = new CityBoxes([[0, -5, rz - hw - 0.5, e * 2, 10, 1], [0, -5, rz + hw + 0.5, e * 2, 10, 1], [0, -5, e, e * 2, 10, 1], [0, -5, -e, e * 2, 10, 1], [e, -5, (-e + rz - hw) / 2, 1, 10, rz - hw + e], [-e, -5, (-e + rz - hw) / 2, 1, 10, rz - hw + e], [e, -5, (e + rz + hw) / 2, 1, 10, e - rz - hw], [-e, -5, (e + rz + hw) / 2, 1, 10, e - rz - hw]]);
    this.group.add(quay.mesh);
    for (const grass of [false, true]) {
      const list = city.slabs.filter((s) => s.grass === grass), m = new InstancedMesh(new BoxGeometry(1, 1, 1), slabMaterial(grass), list.length), q = new Quaternion();
      list.forEach((s, i) => m.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, GRID.slabH / 2, s.z), q, new Vector3(s.w, GRID.slabH, s.d))));
      m.receiveShadow = true; m.frustumCulled = false; this.group.add(m);
    }
  }
  private buildings(solids: Solid[]) {
    const mats = { box: facadeMaterial(false), cyl: facadeMaterial(true) }, map = new Map<string, Solid[]>();
    for (const s of solids) { const k = `${s.shape}|${Math.floor(s.x / 400)}|${Math.floor(s.z / 400)}`; (map.get(k) ?? map.set(k, []).get(k)!).push(s); }
    for (const [k, list] of map) {
      const shape = k.startsWith('cyl') ? 'cyl' : 'box', g: BufferGeometry = shape === 'cyl' ? new CylinderGeometry(0.5, 0.5, 1, 28) : new BoxGeometry(1, 1, 1);
      const dim = new Float32Array(list.length * 4), st = new Float32Array(list.length * 4), m = new InstancedMesh(g, mats[shape], list.length), c = new Color(), q = new Quaternion();
      list.forEach((s, i) => {
        m.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, s.y, s.z), q.setFromEuler(new Euler(0, s.rot ?? 0, 0)), new Vector3(s.w, s.h, s.d)));
        dim.set([s.w, s.h, s.d, s.seed], i * 4); c.set(s.color); st.set([s.style, c.r, c.g, c.b], i * 4);
      });
      g.setAttribute('iDim', new InstancedBufferAttribute(dim, 4)); g.setAttribute('iStyle', new InstancedBufferAttribute(st, 4));
      m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m);
    }
  }
  private details(list: Detail[]) {
    const map = new Map<string, Detail[]>(), geos: Record<string, BufferGeometry> = {}, night = propMaterial({ glowNight: true }), leaf = propMaterial({ sway: true });
    for (const d of list) { const k = `${d.kind}|${Math.floor(d.x / CHUNK)}|${Math.floor(d.z / CHUNK)}`; (map.get(k) ?? map.set(k, []).get(k)!).push(d); }
    const c = new Color(), q = new Quaternion();
    for (const [k, ds] of map) {
      const kind = k.split('|')[0] as Detail['kind'], g = (geos[kind] ??= detailGeometry[kind]()), m = new InstancedMesh(g, kind === 'tree' || kind === 'pine' ? leaf : night, ds.length);
      ds.forEach((d, i) => { m.setMatrixAt(i, new Matrix4().compose(new Vector3(d.x, d.y, d.z), q.setFromEuler(new Euler(d.rx ?? 0, d.rot, 0)), new Vector3(d.sx, d.sy, d.sz))); m.setColorAt(i, c.set(d.color)); });
      m.castShadow = kind !== 'cable' && kind !== 'bench'; m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m);
      const [, a, b] = k.split('|').map(Number); this.chunks.push({ mesh: m, x: (a + 0.5) * CHUNK, z: (b + 0.5) * CHUNK, range: (RANGE[kind] ?? 2000) + CHUNK * 0.7 });
    }
  }
  update(p: Vector3) { for (const c of this.chunks) c.mesh.visible = Math.hypot(c.x - p.x, c.z - p.z) < c.range * this.detailScale; }
}
class CityBoxes {
  mesh: InstancedMesh;
  constructor(list: number[][]) {
    const g = new BoxGeometry(1, 1, 1), n = list.length, m = (this.mesh = new InstancedMesh(g, facadeMaterial(false), n)), c = new Color(0x8f887a);
    const dim = new Float32Array(n * 4), st = new Float32Array(n * 4);
    list.forEach((b, i) => { m.setMatrixAt(i, new Matrix4().compose(new Vector3(b[0], b[1], b[2]), new Quaternion(), new Vector3(b[3], b[4], b[5]))); dim.set([b[3], b[4], b[5], i], i * 4); st.set([6, c.r, c.g, c.b], i * 4); });
    g.setAttribute('iDim', new InstancedBufferAttribute(dim, 4)); g.setAttribute('iStyle', new InstancedBufferAttribute(st, 4)); m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage);
  }
}
