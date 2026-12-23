import { Bone, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, Skeleton, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { Palette } from './heroes';

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'uaL', 'laL', 'haL', 'shR', 'uaR', 'laR', 'haR', 'ulL', 'llL', 'ftL', 'ulR', 'llR', 'ftR'] as const;
export type BoneName = (typeof BONES)[number];
const PARENT: Record<BoneName, BoneName | null> = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', shL: 'chest', uaL: 'shL', laL: 'uaL', haL: 'laL', shR: 'chest', uaR: 'shR', laR: 'uaR', haR: 'laR', ulL: 'hips', llL: 'ulL', ftL: 'llL', ulR: 'hips', llR: 'ulR', ftR: 'llR' };
export type BodyStyle = 'doha' | 'raon' | 'brawler' | 'gunner' | 'bulwark' | 'dasher' | 'mender' | 'boss' | 'civilian';
export const HIP_Y = 0.95;
const BIND_ARM = 50 * Math.PI / 180;

function offsets(b: number): Record<BoneName, [number, number, number]> {
  const s = 0.13 * (0.35 + 0.65 * b), l = 0.095 * (0.6 + 0.4 * b);
  return { hips: [0, HIP_Y, 0], spine: [0, 0.12, 0], chest: [0, 0.17, 0], neck: [0, 0.25, 0], head: [0, 0.09, 0.01], shL: [0.05, 0.19, 0], uaL: [s, 0, 0], laL: [0, -0.28, 0], haL: [0, -0.25, 0], shR: [-0.05, 0.19, 0], uaR: [-s, 0, 0], laR: [0, -0.28, 0], haR: [0, -0.25, 0], ulL: [l, -0.03, 0], llL: [0, -0.42, 0], ftL: [0, -0.42, 0], ulR: [-l, -0.03, 0], llR: [0, -0.42, 0], ftR: [0, -0.42, 0] };
}

/** 바인드 포즈(팔 50도 벌림)의 새 스켈레톤을 만든다. */
export function buildSkeleton(bulk = 1): { root: Bone; bones: Record<BoneName, Bone>; skeleton: Skeleton } {
  const o = offsets(bulk), bones = {} as Record<BoneName, Bone>;
  for (const n of BONES) { const b = new Bone(); b.name = n; b.position.set(...o[n]); bones[n] = b; const p = PARENT[n]; if (p) bones[p].add(b); }
  bones.uaL.rotation.z = BIND_ARM; bones.uaR.rotation.z = -BIND_ARM;
  bones.hips.updateMatrixWorld(true);
  return { root: bones.hips, bones, skeleton: new Skeleton(BONES.map((n) => bones[n])) };
}

type Zone = number | ((angle: number, y: number) => number);
interface Ring { y: number; rx: number; rz: number; x?: number; z?: number; sq?: number }
type Weights = (y: number) => [BoneName, number][];

/** 링 단면을 이어 붙인 유기적 형태와 강체 부품을 한 메시로 합친다. */
class MeshBuilder {
  pos: number[] = []; idx: number[] = []; zone: number[] = []; si: number[] = []; sw: number[] = []; nrm: number[] = [];
  constructor(readonly mats: Record<BoneName, Matrix4>, readonly bulk: number, readonly radial: number) {}

  loft(frame: Matrix4, rings: Ring[], weights: Weights, zone: Zone, radial = this.radial) {
    const base = this.pos.length / 3, v = new Vector3(), n = rings.length;
    for (const r of rings) {
      const w = weights(r.y);
      for (let i = 0; i < radial; i++) {
        const a = i / radial * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), e = r.sq ?? 1;
        const sx = Math.sign(s) * Math.pow(Math.abs(s), e), cz = Math.sign(c) * Math.pow(Math.abs(c), e);
        v.set((r.x ?? 0) + sx * r.rx, r.y, (r.z ?? 0) + cz * r.rz).applyMatrix4(frame);
        this.pos.push(v.x, v.y, v.z);
        this.zone.push(typeof zone === 'number' ? zone : zone(Math.atan2(s, c), r.y));
        this.weight(w);
      }
    }
    const down = rings[0].y > rings[n - 1].y, start = this.idx.length;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < radial; i++) {
      const a = base + j * radial + i, b = base + j * radial + (i + 1) % radial, c = a + radial, d = b + radial;
      if (down) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c);
    }
    this.normals(base, start);
  }
  private weight(w: [BoneName, number][]) {
    const t = w.reduce((a, b) => a + b[1], 0);
    for (let k = 0; k < 4; k++) { this.si.push(w[k] ? BONES.indexOf(w[k][0]) : 0); this.sw.push(w[k] ? w[k][1] / t : 0); }
  }
  private normals(base: number, start: number) {
    const count = this.pos.length / 3 - base, acc = new Float32Array(count * 3), a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let i = start; i < this.idx.length; i += 3) {
      const [x, y, z] = [this.idx[i], this.idx[i + 1], this.idx[i + 2]];
      a.fromArray(this.pos, x * 3); b.fromArray(this.pos, y * 3).sub(a); c.fromArray(this.pos, z * 3).sub(a); b.cross(c);
      for (const k of [x, y, z]) { const q = (k - base) * 3; acc[q] += b.x; acc[q + 1] += b.y; acc[q + 2] += b.z; }
    }
    for (let i = 0; i < count; i++) { a.fromArray(acc, i * 3).normalize(); this.nrm.push(a.x, a.y, a.z); }
  }
  /** 뼈 하나에 고정된 단단한 부품 */
  part(g: BufferGeometry, bone: BoneName, zone: Zone, p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1) {
    const sc = typeof s === 'number' ? [s, s, s] : s;
    const m = new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(...sc)).premultiply(this.mats[bone]);
    const q = g.clone().applyMatrix4(m), base = this.pos.length / 3, P = q.getAttribute('position'), N = q.getAttribute('normal');
    for (let i = 0; i < P.count; i++) {
      this.pos.push(P.getX(i), P.getY(i), P.getZ(i)); this.nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      this.zone.push(typeof zone === 'number' ? zone : zone(0, P.getY(i))); this.weight([[bone, 1]]);
    }
    const ix = q.index; if (ix) for (let i = 0; i < ix.count; i++) this.idx.push(base + ix.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    q.dispose();
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.sw), 4));
    g.setIndex(this.idx); g.userData.zones = Uint8Array.from(this.zone);
    g.computeBoundingSphere(); g.boundingSphere!.radius *= 2;
    return g;
  }
}

/** 구역 번호를 실제 색·발광 속성으로 굽는다. 슈트를 바꾸면 이것만 다시 호출한다. */
export function paint(g: BufferGeometry, pal: Palette | number[]) {
  const z = g.userData.zones as Uint8Array, col = new Float32Array(z.length * 3), glow = new Float32Array(z.length);
  const cs = pal.map((c) => new Color(c));
  for (let i = 0; i < z.length; i++) { cs[z[i]].toArray(col, i * 3); glow[i] = z[i] === 6 ? 1 : 0; }
  g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('glow', new BufferAttribute(glow, 1));
}

const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);
const cyl = (a: number, b: number, h: number, n = 14) => new CylinderGeometry(a, b, h, n);
const mix = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildBody(style: BodyStyle, bulk = 1, detail = 1): BufferGeometry {
  const { bones } = buildSkeleton(bulk);
  const mats = {} as Record<BoneName, Matrix4>; for (const n of BONES) mats[n] = bones[n].matrixWorld.clone();
  const R = Math.max(8, Math.round(24 * detail)), b = new MeshBuilder(mats, bulk, R), I = new Matrix4(), k = bulk;
  const hero = style === 'doha' || style === 'raon', slim = style === 'raon' ? 0.92 : 1;

  // ── 몸통 ──
  const torsoW: Weights = (y) => { const s = mix(y, 0.98, 1.1), c = mix(y, 1.14, 1.28), n = mix(y, 1.44, 1.52); return ([['hips', 1 - s], ['spine', s * (1 - c)], ['chest', c * (1 - n)], ['neck', n]] as [BoneName, number][]).filter((w) => w[1] > 0.001); };
  const torsoZone: Zone = style === 'doha' ? (a, y) => (y > 1.47 ? 3 : y < 0.97 ? 3 : Math.abs(a) < 0.42 ? 1 : Math.abs(a) > 2.75 && y > 1.1 ? 1 : 0)
    : style === 'raon' ? (a, y) => (y > 1.47 ? 3 : y < 0.96 ? 3 : y < 1.1 ? 3 : a > 0.25 && a < 1.2 ? 1 : Math.abs(a) < 0.25 ? 3 : 0)
    : (a, y) => (y > 1.48 ? 4 : y < 0.98 ? 1 : Math.abs(a) < 0.6 && y > 1.05 ? 3 : 0);
  b.loft(I, [
    { y: 0.85, rx: 0.06, rz: 0.06 }, { y: 0.88, rx: 0.13, rz: 0.098 }, { y: 0.94, rx: 0.16, rz: 0.115 }, { y: 0.965, rx: 0.162, rz: 0.116 }, { y: 0.975, rx: 0.16, rz: 0.115 }, { y: 1.04, rx: 0.142, rz: 0.102 },
    { y: 1.095, rx: 0.143, rz: 0.1 }, { y: 1.105, rx: 0.146, rz: 0.102 }, { y: 1.18, rx: 0.166, rz: 0.113, z: 0.004 }, { y: 1.26, rx: 0.187, rz: 0.126, z: 0.01 }, { y: 1.33, rx: 0.194, rz: 0.13, z: 0.012 },
    { y: 1.39, rx: 0.182, rz: 0.115, z: 0.002 }, { y: 1.43, rx: 0.145, rz: 0.095, z: -0.006 }, { y: 1.465, rx: 0.085, rz: 0.075, z: -0.008 }, { y: 1.485, rx: 0.064, rz: 0.064 }, { y: 1.56, rx: 0.056, rz: 0.06, z: 0.006 },
  ].map((r) => ({ ...r, rx: r.rx * (r.y < 1.46 ? k * slim : 1 + (k - 1) * 0.4), rz: r.rz * (0.4 + 0.6 * k), sq: r.y > 1 && r.y < 1.44 ? 0.88 : 1 })), torsoW, torsoZone);

  // ── 머리 ──
  const headW: Weights = (y) => (y < 1.56 ? [['neck', 0.5], ['head', 0.5]] : [['head', 1]]);
  const hooded = style === 'dasher', headZone: Zone = (a, y) => (hooded ? (Math.abs(a) < 0.75 && y < 1.75 && y > 1.62 ? 4 : 1) : Math.abs(a) < 1.35 && y < 1.755 ? 4 : y < 1.62 ? 4 : 5);
  b.loft(I, [
    { y: 1.535, rx: 0.02, rz: 0.03, z: 0.035 }, { y: 1.55, rx: 0.043, rz: 0.058, z: 0.036 }, { y: 1.575, rx: 0.058, rz: 0.077, z: 0.026 }, { y: 1.61, rx: 0.067, rz: 0.09, z: 0.016 }, { y: 1.65, rx: 0.074, rz: 0.097, z: 0.01 },
    { y: 1.69, rx: 0.078, rz: 0.1, z: 0.005 }, { y: 1.73, rx: 0.078, rz: 0.099, z: 0.001 }, { y: 1.765, rx: 0.071, rz: 0.09, z: -0.003 }, { y: 1.795, rx: 0.052, rz: 0.068, z: -0.005 }, { y: 1.815, rx: 0.028, rz: 0.038, z: -0.005 }, { y: 1.82, rx: 0.001, rz: 0.001, z: -0.005 },
  ].map((r) => (hooded ? { ...r, rx: r.rx * 1.14, rz: r.rz * 1.12 } : r)), headW, headZone);
  b.part(new ConeGeometry(0.014, 0.045, 6), 'head', 4, [0, 0.03, 0.1], [-0.25, 0, 0]);
  for (const s of [-1, 1]) b.part(new SphereGeometry(0.02, 8, 6), 'head', 4, [s * 0.078, 0.035, 0], [0, 0, 0], [0.5, 1.2, 0.8]);

  // ── 팔다리 ──
  for (const S of ['L', 'R'] as const) {
    const sg = S === 'L' ? 1 : -1, ua = `ua${S}` as BoneName, la = `la${S}` as BoneName, ha = `ha${S}` as BoneName, sh = `sh${S}` as BoneName, ul = `ul${S}` as BoneName, ll = `ll${S}` as BoneName, ft = `ft${S}` as BoneName;
    const armW: Weights = (y) => { const t = mix(-y, -0.05, 0.05), e = mix(-y, 0.23, 0.33), h = mix(-y, 0.515, 0.55); return ([[sh, 1 - t], [ua, t * (1 - e)], [la, e * (1 - h)], [ha, h]] as [BoneName, number][]).filter((w) => w[1] > 0.001); };
    const sleeve = style === 'doha' ? (y: number) => (y > -0.05 ? 1 : y > -0.3 ? 0 : y > -0.33 ? 2 : 3) : style === 'raon' ? (y: number) => (S === 'L' ? (y > -0.2 ? 1 : y > -0.24 ? 2 : 3) : y > -0.42 ? 0 : 3) : (y: number) => (y > -0.18 ? 0 : y > -0.5 ? (style === 'bulwark' || style === 'boss' ? 1 : 4) : 3);
    const am = 0.55 + 0.45 * k;
    b.loft(mats[ua], [
      { y: 0.085, rx: 0.012, rz: 0.012 }, { y: 0.072, rx: 0.048, rz: 0.048 }, { y: 0.045, rx: 0.068, rz: 0.069 }, { y: 0, rx: 0.075, rz: 0.077 }, { y: -0.045, rx: 0.071, rz: 0.073 }, { y: -0.055, rx: 0.069, rz: 0.071 }, { y: -0.11, rx: 0.06, rz: 0.064 }, { y: -0.18, rx: 0.056, rz: 0.06 }, { y: -0.21, rx: 0.053, rz: 0.057 }, { y: -0.245, rx: 0.049, rz: 0.053 },
      { y: -0.28, rx: 0.046, rz: 0.05 }, { y: -0.305, rx: 0.047, rz: 0.051 }, { y: -0.335, rx: 0.05, rz: 0.053 }, { y: -0.38, rx: 0.049, rz: 0.05 }, { y: -0.415, rx: 0.045, rz: 0.046 }, { y: -0.425, rx: 0.044, rz: 0.045 }, { y: -0.47, rx: 0.038, rz: 0.04 }, { y: -0.52, rx: 0.033, rz: 0.037 },
      { y: -0.55, rx: 0.031, rz: 0.043 }, { y: -0.59, rx: 0.034, rz: 0.052 }, { y: -0.625, rx: 0.036, rz: 0.05, z: 0.003 }, { y: -0.655, rx: 0.034, rz: 0.043, z: 0.005 }, { y: -0.675, rx: 0.022, rz: 0.028, z: 0.005 }, { y: -0.68, rx: 0.001, rz: 0.001, z: 0.005 },
    ].map((r) => ({ ...r, rx: r.rx * am * slim, rz: r.rz * am * slim })), armW, (_a, y) => sleeve(y));
    b.part(new SphereGeometry(0.017, 8, 6), ha, 3, [-sg * 0.018, -0.065, 0.045], [0.5, 0, 0], [1, 2.1, 1]); // 엄지
    if (hero) { // 손목 테더 발사기
      b.part(cyl(0.046, 0.05, 0.075, 16), la, 3, [0, -0.19, 0]); b.part(cyl(0.05, 0.05, 0.012, 16), la, 6, [0, -0.17, 0]); b.part(box(0.03, 0.08, 0.03), la, 2, [sg * 0.045, -0.19, 0]);
    }
    const legW: Weights = (y) => { const h = mix(-y, -0.02, 0.09), n = mix(-y, 0.36, 0.48); return ([['hips', 1 - h], [ul, h * (1 - n)], [ll, n]] as [BoneName, number][]).filter((w) => w[1] > 0.001); };
    const lm = 0.6 + 0.4 * k, legZone = style === 'doha' ? (y: number) => (y > -0.36 ? 3 : y > -0.48 ? 1 : y > -0.6 ? 3 : 0) : style === 'raon' ? (y: number) => (y > -0.5 ? 3 : y > -0.54 ? 2 : 1) : (y: number) => (y > -0.55 ? 1 : 3);
    b.loft(mats[ul], [
      { y: 0.06, rx: 0.062, rz: 0.08 }, { y: 0.02, rx: 0.084, rz: 0.102 }, { y: -0.05, rx: 0.09, rz: 0.108 }, { y: -0.13, rx: 0.086, rz: 0.101 }, { y: -0.22, rx: 0.076, rz: 0.089, z: 0.003 }, { y: -0.31, rx: 0.064, rz: 0.075, z: 0.005 }, { y: -0.355, rx: 0.06, rz: 0.07, z: 0.006 }, { y: -0.365, rx: 0.06, rz: 0.07, z: 0.006 },
      { y: -0.42, rx: 0.055, rz: 0.064, z: 0.005 }, { y: -0.475, rx: 0.053, rz: 0.06, z: -0.003 }, { y: -0.485, rx: 0.053, rz: 0.06, z: -0.004 }, { y: -0.53, rx: 0.054, rz: 0.062, z: -0.01 }, { y: -0.545, rx: 0.053, rz: 0.061, z: -0.01 }, { y: -0.595, rx: 0.049, rz: 0.057, z: -0.011 }, { y: -0.605, rx: hero ? 0.056 : 0.049, rz: hero ? 0.063 : 0.056, z: -0.011 }, { y: -0.7, rx: hero ? 0.047 : 0.04, rz: hero ? 0.054 : 0.047, z: -0.008 }, { y: -0.79, rx: 0.042, rz: 0.05, z: -0.004 }, { y: -0.83, rx: 0.042, rz: 0.05 },
    ].map((r) => ({ ...r, rx: r.rx * lm * slim, rz: r.rz * lm * slim })), legW, (_a, y) => legZone(y));
    const ff = mats[ft].clone().multiply(new Matrix4().makeRotationX(-Math.PI / 2)), fz = style === 'raon' ? 1 : style === 'doha' ? 0 : 3;
    b.loft(ff, ([[0.078, 0.02, 0.025], [0.068, 0.036, 0.042], [0.03, 0.043, 0.052], [-0.02, 0.043, 0.048], [-0.08, 0.047, 0.036], [-0.13, 0.047, 0.029], [-0.165, 0.036, 0.023], [-0.182, 0.012, 0.012]] as number[][]).map(([y, rx, rz]) => ({ y, rx: rx * lm, rz, z: -0.068 + rz, sq: 0.8 })), () => [[ft, 1]], fz);
    b.loft(ff, ([[0.082, 0.02], [0.074, 0.042], [0.03, 0.048], [-0.02, 0.046], [-0.09, 0.052], [-0.14, 0.05], [-0.175, 0.036], [-0.19, 0.01]] as number[][]).map(([y, rx]) => ({ y, rx: rx * lm, rz: 0.012, z: -0.066, sq: 0.6 })), () => [[ft, 1]], style === 'raon' ? 6 : 3); // 밑창
  }
  dress(b, style, k);
  return b.geometry();
}

function dress(b: MeshBuilder, style: BodyStyle, k: number) {
  const chestW: Weights = () => [['chest', 1]];
  const I = new Matrix4();
  const belt = (zone: number) => b.loft(I, [{ y: 0.945, rx: 0.168 * k, rz: 0.122 * k }, { y: 0.95, rx: 0.176 * k, rz: 0.13 * k }, { y: 0.985, rx: 0.172 * k, rz: 0.127 * k }, { y: 0.99, rx: 0.16 * k, rz: 0.115 * k }], () => [['hips', 0.8], ['spine', 0.2]], zone);
  if (style === 'doha') {
    // 목 가리개(스카프 매듭), 재킷 밑단, 고글, 등짐 날개팩, 공구 주머니
    b.loft(I, [{ y: 1.425, rx: 0.115, rz: 0.105 }, { y: 1.445, rx: 0.125, rz: 0.118, z: 0.006 }, { y: 1.485, rx: 0.105, rz: 0.108, z: 0.012 }, { y: 1.52, rx: 0.09, rz: 0.1, z: 0.02 }, { y: 1.53, rx: 0.06, rz: 0.07, z: 0.015 }], () => [['chest', 0.5], ['neck', 0.5]], 2);
    b.loft(I, [{ y: 1.02, rx: 0.155, rz: 0.115 }, { y: 0.97, rx: 0.18, rz: 0.135 }, { y: 0.89, rx: 0.195, rz: 0.15, z: -0.006 }, { y: 0.875, rx: 0.19, rz: 0.146, z: -0.006 }], () => [['hips', 0.85], ['spine', 0.15]], (_a, y) => (y < 0.9 ? 1 : 0));
    belt(3);
    for (const s of [-1, 1]) {
      b.part(cyl(0.031, 0.033, 0.03, 18), 'head', 3, [s * 0.034, 0.052, 0.098], [Math.PI / 2, 0, -s * 0.25]); b.part(cyl(0.024, 0.024, 0.034, 18), 'head', 6, [s * 0.034, 0.052, 0.1], [Math.PI / 2, 0, -s * 0.25]);
      b.part(box(0.05, 0.075, 0.05), 'hips', 1, [s * 0.185, -0.05, 0.02], [0, 0, s * 0.12]);
      b.part(new SphereGeometry(0.09, 14, 8, 0, 6.283, 0, 1.3), s > 0 ? 'uaL' : 'uaR', 1, [s * 0.006, 0.006, 0], [0, 0, s * 0.2], [1, 0.95, 1.02]);
    }
    b.loft(I, [{ y: 1.678, rx: 0.081, rz: 0.104, z: 0.004 }, { y: 1.68, rx: 0.086, rz: 0.108, z: 0.004 }, { y: 1.7, rx: 0.086, rz: 0.108, z: 0.004 }, { y: 1.702, rx: 0.081, rz: 0.104, z: 0.003 }], () => [['head', 1]], 3);
    const spikes = [[0, 0.17, 0.05, -0.5], [0.04, 0.165, 0.02, -0.2], [-0.045, 0.165, 0.01, -0.3], [0.02, 0.17, -0.04, 0.4], [-0.03, 0.16, -0.05, 0.5], [0.055, 0.14, -0.03, 0.2], [-0.058, 0.14, -0.02, 0.2], [0, 0.13, -0.085, 1.1], [0.035, 0.1, -0.09, 1.4], [-0.035, 0.1, -0.09, 1.4], [0.03, 0.15, 0.07, -0.9], [-0.025, 0.15, 0.075, -1]];
    for (const [x, y, z, r] of spikes) b.part(new ConeGeometry(0.036, 0.085, 7), 'head', 5, [x, y, z], [-r, 0, -x * 9]);
    b.part(box(0.24, 0.28, 0.07), 'chest', 3, [0, 0.03, -0.155]); b.part(box(0.08, 0.24, 0.05), 'chest', 1, [0.075, 0.03, -0.19], [0, 0, 0.1]); b.part(box(0.08, 0.24, 0.05), 'chest', 1, [-0.075, 0.03, -0.19], [0, 0, -0.1]); b.part(box(0.02, 0.18, 0.02), 'chest', 6, [0, 0.03, -0.195]);
    // 가슴의 추(plumb bob) 문장
    b.part(new ConeGeometry(0.03, 0.07, 4), 'chest', 6, [0, 0.03, 0.142], [Math.PI, 0.785, 0], [1, 1, 0.35]); b.part(box(0.008, 0.06, 0.01), 'chest', 6, [0, 0.09, 0.138]);
  } else if (style === 'raon') {
    b.loft(I, [{ y: 1.43, rx: 0.12, rz: 0.1, z: -0.006 }, { y: 1.475, rx: 0.115, rz: 0.108, z: -0.012 }, { y: 1.52, rx: 0.108, rz: 0.108, z: -0.016 }, { y: 1.515, rx: 0.09, rz: 0.092, z: -0.012 }, { y: 1.46, rx: 0.08, rz: 0.08 }], () => [['chest', 0.6], ['neck', 0.4]], (_a, y) => (y > 1.51 ? 2 : 0));
    b.loft(I, [{ y: 1.16, rx: 0.156, rz: 0.115 }, { y: 1.12, rx: 0.17, rz: 0.128 }, { y: 1.09, rx: 0.168, rz: 0.127 }, { y: 1.085, rx: 0.15, rz: 0.11 }], () => [['spine', 0.6], ['chest', 0.4]], 2);
    belt(2);
    // 반원 바이저와 헤드폰
    const visor = new CylinderGeometry(0.1, 0.097, 0.042, 20, 1, true, -1.25, 2.5), inner = new CylinderGeometry(0.104, 0.102, 0.012, 20, 1, true, -1.35, 2.7);
    b.part(visor, 'head', 6, [0, 0.055, 0.012], [0, 0, 0], [0.84, 1, 1.02]); b.part(inner, 'head', 3, [0, 0.08, 0.012], [0, 0, 0], [0.84, 1, 1.02]);
    for (const s of [-1, 1]) { b.part(cyl(0.043, 0.043, 0.032, 18), 'head', 1, [s * 0.088, 0.045, -0.004], [0, 0, Math.PI / 2]); b.part(new TorusGeometry(0.028, 0.006, 6, 18), 'head', 6, [s * 0.106, 0.045, -0.004], [0, Math.PI / 2, 0]); }
    b.part(new TorusGeometry(0.094, 0.01, 8, 22, Math.PI), 'head', 1, [0, 0.055, -0.004]);
    // 뒤로 묶어 올린 곱슬머리
    for (let i = 0; i < 26; i++) { const a = i * 2.399, r = 0.055 * Math.sqrt(i / 26); b.part(new SphereGeometry(0.03, 7, 5), 'head', 5, [Math.cos(a) * r * 1.2, 0.165 + 0.02 * Math.cos(i), -0.035 + Math.sin(a) * r * 1.3]); }
    for (let i = 0; i < 9; i++) b.part(new SphereGeometry(0.032, 7, 5), 'head', 5, [Math.cos(i * 0.7) * 0.035, 0.12 + Math.sin(i * 0.7) * 0.035, -0.11 - (i % 3) * 0.015]);
    // 가슴의 음파 문장: 길이가 다른 막대
    [0.03, 0.06, 0.1, 0.05, 0.08, 0.035].forEach((h, i) => b.part(box(0.01, h, 0.012), 'chest', 6, [-0.05 + i * 0.02, 0.05, 0.142 - Math.abs(i - 2.5) * 0.004]));
    b.part(box(0.17, 0.2, 0.05), 'chest', 3, [0, 0.05, -0.142]); b.part(cyl(0.05, 0.05, 0.02, 18), 'chest', 6, [0, 0.07, -0.168], [Math.PI / 2, 0, 0]); b.part(cyl(0.035, 0.035, 0.03, 18), 'chest', 2, [0, 0.07, -0.168], [Math.PI / 2, 0, 0]);
  } else if (style === 'civilian') {
    b.part(new SphereGeometry(0.095, 12, 8, 0, 6.283, 0, 1.6), 'head', 5, [0, 0.08, -0.012]);
  } else {
    belt(3);
    if (style !== 'dasher') { // 안전모
      b.part(new SphereGeometry(0.108, 16, 8, 0, 6.283, 0, 1.45), 'head', 2, [0, 0.09, -0.002], [0, 0, 0], [0.95, 0.95, 1.08]); b.part(cyl(0.125, 0.128, 0.012, 20), 'head', 2, [0, 0.1, 0.018], [0.06, 0, 0], [0.9, 1, 1.12]);
    } else { b.part(box(0.15, 0.05, 0.03), 'head', 3, [0, -0.005, 0.1]); for (const s of ['haL', 'haR'] as const) { b.part(cyl(0.014, 0.018, 0.5, 8), s, 3, [0, -0.09, 0.16], [Math.PI / 2, 0, 0]); b.part(cyl(0.02, 0.02, 0.09, 8), s, 6, [0, -0.09, 0.4], [Math.PI / 2, 0, 0]); } }
    // 방진 마스크와 눈빛
    b.part(new SphereGeometry(0.045, 10, 8), 'head', 3, [0, -0.012, 0.088], [0, 0, 0], [1.1, 0.9, 0.8]); for (const s of [-1, 1]) { b.part(cyl(0.022, 0.022, 0.03, 10), 'head', 2, [s * 0.045, -0.02, 0.095], [Math.PI / 2, 0, -s * 0.5]); b.part(box(0.03, 0.012, 0.01), 'head', 6, [s * 0.032, 0.052, 0.103]); }
    b.loft(I, [{ y: 1.12, rx: 0.165 * k, rz: 0.125 * k }, { y: 1.13, rx: 0.18 * k, rz: 0.138 * k }, { y: 1.36, rx: 0.21 * k, rz: 0.15 * k }, { y: 1.4, rx: 0.18 * k, rz: 0.13 * k }], chestW, (a, y) => (y < 1.2 && y > 1.12 ? 2 : Math.abs(a) < 0.12 ? 3 : 1));
    if (style === 'gunner') { b.part(box(0.06, 0.09, 0.34), 'haR', 3, [0, -0.09, 0.16]); b.part(cyl(0.022, 0.022, 0.16, 10), 'haR', 2, [0, -0.08, 0.38], [Math.PI / 2, 0, 0]); b.part(cyl(0.045, 0.045, 0.16, 12), 'haR', 1, [0, -0.16, 0.12]); b.part(box(0.012, 0.012, 0.1), 'haR', 6, [0.034, -0.07, 0.2]); }
    if (style === 'mender') { b.part(box(0.28, 0.34, 0.16), 'chest', 1, [0, 0.03, -0.21]); for (const s of [-1, 1]) { b.part(cyl(0.045, 0.045, 0.3, 12), 'chest', 6, [s * 0.09, 0.05, -0.31]); b.part(cyl(0.006, 0.006, 0.4, 5), 'chest', 3, [s * 0.12, 0.35, -0.2]); } b.part(box(0.05, 0.07, 0.24), 'haR', 1, [0, -0.09, 0.12]); }
    if (style === 'bulwark') { b.part(box(0.62, 1.05, 0.05), 'laL', 1, [0.1, -0.12, 0.17], [0, 0.25, 0]); b.part(box(0.5, 0.08, 0.07), 'laL', 2, [0.1, 0.12, 0.18], [0, 0.25, 0]); b.part(box(0.5, 0.08, 0.07), 'laL', 2, [0.1, -0.36, 0.18], [0, 0.25, 0]); }
    if (style === 'bulwark' || style === 'boss') for (const s of [-1, 1]) { const u = s > 0 ? 'uaL' : 'uaR'; b.part(new SphereGeometry(0.13, 14, 8, 0, 6.283, 0, 1.4), u, 2, [s * 0.01, 0.02, 0], [0, 0, s * 0.3]); }
    if (style === 'boss') {
      // 유압 외골격: 등 구동부, 팔 피스톤, 오른손의 강철 집게 망치, 왼팔 윈치
      b.part(box(0.5, 0.46, 0.24), 'chest', 0, [0, 0.06, -0.3]); b.part(box(0.4, 0.1, 0.26), 'chest', 3, [0, 0.32, -0.3]); for (const s of [-1, 1]) { b.part(cyl(0.05, 0.06, 0.5, 12), 'chest', 3, [s * 0.17, 0.42, -0.34], [-0.25, 0, -s * 0.15]); b.part(cyl(0.052, 0.052, 0.03, 12), 'chest', 6, [s * 0.205, 0.66, -0.4], [-0.25, 0, -s * 0.15]); }
      for (const s of ['L', 'R'] as const) { const g = s === 'L' ? 1 : -1; b.part(cyl(0.035, 0.035, 0.3, 10), `ua${s}`, 3, [g * 0.1, -0.13, 0]); b.part(cyl(0.02, 0.02, 0.26, 8), `la${s}`, 1, [g * 0.095, -0.1, 0]); b.part(cyl(0.085, 0.1, 0.2, 14), `la${s}`, 0, [0, -0.16, 0]); b.part(box(0.07, 0.36, 0.1), `ul${s}`, 0, [g * 0.12, -0.2, 0]); b.part(box(0.07, 0.34, 0.1), `ll${s}`, 0, [g * 0.09, -0.18, 0]); b.part(box(0.17, 0.08, 0.3), `ft${s}`, 1, [0, -0.02, 0.05]); }
      b.part(cyl(0.035, 0.035, 0.75, 10), 'haR', 3, [0, -0.1, 0.22], [Math.PI / 2, 0, 0]); b.part(box(0.28, 0.42, 0.26), 'haR', 2, [0, -0.1, 0.66]); b.part(box(0.3, 0.06, 0.28), 'haR', 6, [0, -0.1, 0.66]); b.part(box(0.2, 0.5, 0.12), 'haR', 1, [0, -0.1, 0.66]);
      b.part(cyl(0.12, 0.12, 0.14, 16), 'laL', 2, [0.1, -0.1, 0], [0, 0, Math.PI / 2]); b.part(cyl(0.04, 0.05, 0.05, 12), 'head', 6, [0, 0.14, 0.11], [Math.PI / 2, 0, 0]);
    }
  }
}
