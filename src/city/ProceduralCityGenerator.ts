import { makeRng, pick, range, type Rng } from '../core/math';
import { GRID, STYLE, blockCoord, districtAt, roadCoord, type CityData, type Detail, type DetailKind, type District, type Solid } from './types';

interface Lot { x: number; z: number; w: number; d: number }

const PAL = {
  glass: [0x35566b, 0x4a6a72, 0x2f4858, 0x5b7480, 0x6b6f7d],
  concrete: [0xb9b2a4, 0xa6a49c, 0xc7bca8, 0x8f938f, 0xd0c8ba],
  brick: [0x9a5642, 0xb06a4c, 0x7d4a3e, 0xc08a62, 0xa8745a, 0xd2b48c],
  stone: [0xcfc4ae, 0xbfb6a4, 0xd9d0bd, 0xa79f90],
  industrial: [0x6f7f80, 0x8a7a63, 0x5d6b74, 0x94705a],
  roof: [0x8c3f30, 0x3f5560, 0x5a4a42, 0x2f5a55],
  container: [0xc7502e, 0x2f7f83, 0xd9a032, 0x5a6b78, 0x8a4a6b],
  neon: [0xff7a3c, 0x3ce0c8, 0xb06bff, 0xffd24a, 0xff4f86],
};

/** 시드 하나로 항구 도시 전체(충돌체·소품·바람길)를 결정적으로 만든다. */
export class ProceduralCityGenerator {
  private r: Rng;
  private solids: Solid[] = [];
  private details: Detail[] = [];
  private out: CityData;

  constructor(readonly seed = 7319) {
    this.r = makeRng(seed);
    this.out = { seed, solids: this.solids, details: this.details, slabs: [], winds: [], roofs: new Map() };
  }

  generate(): CityData {
    this.ground();
    for (let j = 0; j < GRID.n; j++) for (let i = 0; i < GRID.n; i++) this.block(i, j, districtAt(i, j));
    this.bridges();
    this.lamps();
    this.harborCranes();
    this.out.winds.push(
      { x: roadCoord(7), z: roadCoord(12), r: 13, top: 260 }, { x: roadCoord(4), z: roadCoord(8), r: 12, top: 190 },
      { x: roadCoord(11), z: roadCoord(3), r: 12, top: 170 }, { x: roadCoord(12), z: roadCoord(11), r: 12, top: 210 },
    );
    return this.out;
  }

  private solid(x: number, y0: number, z: number, w: number, h: number, d: number, style: number, color: number, extra: Partial<Solid> = {}) {
    const s: Solid = { shape: 'box', x, y: y0 + h / 2, z, w, h, d, style, color, seed: Math.floor(this.r() * 997), anchor: true, ...extra };
    this.solids.push(s);
    return s;
  }
  private detail(kind: DetailKind, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, color = 0xffffff, rot = 0, rx = 0) {
    this.details.push({ kind, x, y, z, rot, sx, sy, sz, color, rx });
  }

  private ground() {
    const { half, riverRow, block } = GRID, e = half + 30;
    const rz = blockCoord(riverRow), r0 = rz - block / 2, r1 = rz + block / 2;
    // Rapier 는 아주 큰 박스에서 접촉 정밀도가 떨어지므로 60m 안팎의 타일로 나눈다.
    const strip = (z0: number, z1: number) => {
      const nz = Math.round((z1 - z0) / 60), dz = (z1 - z0) / nz, nx = 28, dx = e * 2 / nx;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++)
        this.solid(-e + dx * (a + 0.5), -12, z0 + dz * (b + 0.5), dx, 12, dz, STYLE.flat, 0x33363a, { anchor: false, hidden: true });
    };
    strip(-e, r0); strip(r1, e);
  }

  private block(i: number, j: number, k: District) {
    if (k === 'river') return;
    const x = blockCoord(i), z = blockCoord(j), b = GRID.block, r = this.r;
    this.out.slabs.push({ x, z, w: b, d: b, grass: k === 'park' });
    this.solid(x, 0, z, b, GRID.slabH, b, STYLE.flat, 0, { anchor: false, hidden: true });
    if (k === 'park') return this.park(x, z);
    if (k === 'plaza') return this.plaza(x, z);
    if (k === 'harbor') return this.harbor(x, z, i, j);
    const lots: Lot[] = [];
    const conf = { downtown: [30, 5], midtown: [21, 4], residential: [13, 3.5], industrial: [34, 7] }[k] as [number, number];
    this.split({ x, z, w: b - 8, d: b - 8 }, conf[0], conf[1], lots);
    let best = 0;
    for (const l of lots) {
      const h = this.building(l, k);
      if (h > best) { best = h; this.out.roofs.set(`${i},${j}`, { x: l.x, y: h, z: l.z, w: l.w, d: l.d }); }
    }
    for (let n = 0; n < 5; n++) if (r() < 0.6) this.detail(r() < 0.5 ? 'planter' : 'bench', x - 32 + n * 16, GRID.slabH, z + (r() < 0.5 ? -37 : 37), 1);
  }

  private split(l: Lot, min: number, gap: number, out: Lot[]) {
    const r = this.r, long = Math.max(l.w, l.d);
    if (long < min * 2 + gap || (long < min * 2.6 && r() < 0.35)) { out.push(l); return; }
    const t = range(r, 0.38, 0.62);
    if (l.w >= l.d) {
      const a = (l.w - gap) * t, b = l.w - gap - a;
      this.split({ ...l, x: l.x - l.w / 2 + a / 2, w: a }, min, gap, out);
      this.split({ ...l, x: l.x + l.w / 2 - b / 2, w: b }, min, gap, out);
    } else {
      const a = (l.d - gap) * t, b = l.d - gap - a;
      this.split({ ...l, z: l.z - l.d / 2 + a / 2, d: a }, min, gap, out);
      this.split({ ...l, z: l.z + l.d / 2 - b / 2, d: b }, min, gap, out);
    }
  }

  /** 건물 하나를 만들고 최고 옥상 높이를 돌려준다. */
  private building(l: Lot, k: District): number {
    const r = this.r, y0 = GRID.slabH;
    if (k === 'residential') {
      const h = range(r, 9, 26), c = pick(r, PAL.brick);
      this.solid(l.x, y0, l.z, l.w, h, l.d, STYLE.brick, c);
      const small = Math.max(l.w, l.d) < 24;
      if (small && r() < 0.45) this.detail('gable', l.x, y0 + h, l.z, l.w + 0.6, 4, l.d + 0.6, pick(r, PAL.roof));
      else this.roof(l, y0 + h, 0.5);
      if (small) return y0 + h;
      return y0 + h;
    }
    if (k === 'industrial') {
      const h = range(r, 10, 20), c = pick(r, PAL.industrial);
      this.solid(l.x, y0, l.z, l.w, h, l.d, STYLE.industrial, c);
      if (r() < 0.55) {
        const sx = l.x + l.w * 0.3, sz = l.z + l.d * 0.3, sh = range(r, 34, 58);
        this.solid(sx, y0 + h, sz, 4, sh, 4, STYLE.metal, 0xb08a70, { shape: 'cyl' });
      }
      this.roof(l, y0 + h, 0.8);
      return y0 + h;
    }
    const down = k === 'downtown';
    const h = down ? range(r, 62, 165) * (r() < 0.12 ? 1.25 : 1) : range(r, 26, 74);
    const style = down ? pick(r, [STYLE.glass, STYLE.glass, STYLE.stone, STYLE.concrete]) : pick(r, [STYLE.concrete, STYLE.brick, STYLE.glass, STYLE.stone]);
    const pal = style === STYLE.glass ? PAL.glass : style === STYLE.brick ? PAL.brick : style === STYLE.stone ? PAL.stone : PAL.concrete;
    const c = pick(r, pal), form = r();
    const crown = (y: number, w: number, d: number) => { this.roof({ ...l, w, d }, y, 1); return y; };
    if (form < 0.3) { // 계단식 셋백
      let y = y0, w = l.w, d = l.d, left = h;
      const tiers = down ? 4 : 3;
      for (let t = 0; t < tiers; t++) {
        const th = t === tiers - 1 ? left : left * range(r, 0.35, 0.5);
        this.solid(l.x, y, l.z, w, th, d, style, c);
        this.solid(l.x, y + th, l.z, w + 0.7, 0.8, d + 0.7, STYLE.flat, 0x8d887c);
        y += th + 0.8; left -= th; w *= 0.78; d *= 0.78;
      }
      if (down && r() < 0.6) this.detail('antenna', l.x, y, l.z, 1, range(r, 14, 30), 1, 0x9aa3a8);
      return y;
    }
    if (form < 0.45 && Math.min(l.w, l.d) > 18) { // 원형 타워 + 포디움
      const p = range(r, 8, 16), dia = Math.min(l.w, l.d) * 0.82;
      this.solid(l.x, y0, l.z, l.w, p, l.d, STYLE.stone, pick(r, PAL.stone));
      this.solid(l.x, y0 + p, l.z, dia, h - p, dia, style, c, { shape: 'cyl' });
      this.solid(l.x, y0 + h, l.z, dia * 1.06, 1.2, dia * 1.06, STYLE.flat, 0xb7b0a0, { shape: 'cyl' });
      if (r() < 0.5) this.detail('dome', l.x, y0 + h + 1.2, l.z, dia * 0.7, dia * 0.4, dia * 0.7, 0x3f7f7a);
      return y0 + h + 1.2;
    }
    if (form < 0.6 && down && l.w > 30) { // 쌍둥이 타워 + 스카이브리지
      const w = l.w * 0.38;
      this.solid(l.x - l.w / 2 + w / 2, y0, l.z, w, h, l.d * 0.8, style, c);
      this.solid(l.x + l.w / 2 - w / 2, y0, l.z, w, h * 0.86, l.d * 0.8, style, c);
      this.solid(l.x, h * 0.55, l.z, l.w * 0.26, 5, 7, STYLE.glass, 0x4a6a72);
      this.solid(l.x, y0, l.z, l.w * 0.24, 6, l.d * 0.7, STYLE.stone, 0xbfb6a4);
      this.roof({ x: l.x - l.w / 2 + w / 2, z: l.z, w, d: l.d * 0.8 }, y0 + h, 1);
      return y0 + h;
    }
    if (form < 0.75) { // 슬래브 + 측면 코어
      this.solid(l.x, y0, l.z, l.w, h, l.d * 0.72, style, c);
      this.solid(l.x + l.w * 0.2, y0, l.z, l.w * 0.3, h + 5, l.d * 0.86, STYLE.concrete, pick(r, PAL.concrete));
      this.roof({ x: l.x - l.w * 0.22, z: l.z, w: l.w * 0.45, d: l.d * 0.6 }, y0 + h, 1);
      return y0 + h + 5;
    }
    this.solid(l.x, y0, l.z, l.w, h, l.d, style, c);
    // 옥상 난간 겸 처마
    this.solid(l.x, y0 + h, l.z, l.w + 1, 1, l.d + 1, STYLE.flat, 0xa59d8c);
    if (r() < 0.4) {
      const side = r() < 0.5 ? 1 : -1;
      this.detail('sign', l.x, y0 + range(r, 10, Math.max(12, h * 0.5)), l.z + side * (l.d / 2 + 0.35), Math.min(l.w * 0.5, 10), range(r, 4, 9), 0.4, pick(r, PAL.neon), side < 0 ? Math.PI : 0);
    }
    return crown(y0 + h + 1, l.w, l.d);
  }

  private roof(l: Lot, y: number, scale: number) {
    const r = this.r, n = Math.floor(range(r, 1, 4) * scale + 0.5);
    for (let a = 0; a < n; a++) {
      const x = l.x + range(r, -0.32, 0.32) * l.w, z = l.z + range(r, -0.32, 0.32) * l.d;
      const kind = pick(r, ['ac', 'ac', 'vent', 'tank', 'antenna'] as DetailKind[]);
      if (kind === 'tank' && Math.min(l.w, l.d) > 11) {
        this.detail('tank', x, y, z, 1, 1, 1, pick(r, [0x7a5a44, 0x5e6b70, 0x8c7a5c]));
        this.solid(x, y + 1.6, z, 3.4, 4, 3.4, STYLE.flat, 0, { shape: 'cyl', hidden: true });
      } else if (kind === 'antenna') this.detail('antenna', x, y, z, 0.6, range(r, 5, 11), 0.6, 0x8b9498);
      else this.detail(kind === 'tank' ? 'ac' : kind, x, y, z, range(r, 0.9, 1.6), range(r, 0.9, 1.4), range(r, 0.9, 1.6), 0x9ea4a3, r() < 0.5 ? 0 : Math.PI / 2);
    }
  }

  private park(x: number, z: number) {
    const r = this.r, y = GRID.slabH;
    for (let n = 0; n < 24; n++) {
      const px = x + range(r, -36, 36), pz = z + range(r, -36, 36);
      if (Math.abs(px - x) < 7 || Math.abs(pz - z) < 7) continue;
      const s = range(r, 0.9, 1.7);
      this.detail(r() < 0.3 ? 'pine' : 'tree', px, y, pz, s, s * range(r, 0.9, 1.25), s, pick(r, [0x5f8a45, 0x7a9a48, 0x4b7a4a, 0xc98f3e]), r() * 6);
      this.solid(px, y, pz, 0.8 * s, 6 * s, 0.8 * s, STYLE.flat, 0, { shape: 'cyl', hidden: true, anchor: false });
    }
    for (let n = 0; n < 6; n++) this.detail('bench', x - 30 + n * 12, y, z + (n % 2 ? 5 : -5), 1, 1, 1, 0xffffff, n % 2 ? 0 : Math.PI);
    // 전망 정자
    this.solid(x, y, z, 9, 0.6, 9, STYLE.stone, 0xcfc4ae, { shape: 'cyl', anchor: false });
  }

  private plaza(x: number, z: number) {
    const y = GRID.slabH;
    for (const [a, b] of [[-28, -28], [28, -28], [-28, 28], [28, 28]]) {
      this.solid(x + a, y, z + b, 3, 30, 3, STYLE.metal, 0x3a8f8a);
      this.solid(x + a, y + 30, z + b, 9, 0.8, 9, STYLE.flat, 0xf0a45a);
    }
    this.out.roofs.set(`${Math.floor((x + 800) / 100)},${Math.floor((z + 800) / 100)}`, { x, y, z, w: 50, d: 50 });
    for (let n = 0; n < 8; n++) this.detail('planter', x + Math.cos(n / 8 * 6.283) * 33, y, z + Math.sin(n / 8 * 6.283) * 33, 1.6);
  }

  private harbor(x: number, z: number, i: number, j: number) {
    const r = this.r, y = GRID.slabH;
    if (i === 12 && j === 14) { // 보스 아레나: 가장자리에만 컨테이너
      for (let n = -3; n <= 3; n++) for (const s of [-1, 1]) {
        this.solid(x + n * 10.5, y, z + s * 36, 10, 6, 3.2, STYLE.metal, pick(r, PAL.container));
        if (Math.abs(n) < 3) this.solid(x + s * 36, y, z + n * 10.5, 3.2, 6, 10, STYLE.metal, pick(r, PAL.container));
      }
      for (const [a, b] of [[-20, -20], [20, 20], [-20, 20], [20, -20]]) this.solid(x + a, y, z + b, 3, 26, 3, STYLE.metal, 0xc78a2e);
      this.out.roofs.set(`${i},${j}`, { x, y, z, w: 60, d: 60 });
      return;
    }
    if (r() < 0.45) {
      const h = range(r, 12, 20);
      this.solid(x, y, z, 58, h, 44, STYLE.industrial, pick(r, PAL.industrial));
      this.detail('gable', x, y + h, z, 59, 6, 45, pick(r, PAL.roof));
      this.out.roofs.set(`${i},${j}`, { x, y: y + h, z, w: 58, d: 44 });
      return;
    }
    let top = 0;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) {
      const n = Math.floor(range(r, 0, 4.4));
      for (let t = 0; t < n; t++) this.solid(x - 28 + a * 14, y + t * 2.9, z - 27 + b * 18, 12, 2.9, 3, STYLE.metal, pick(r, PAL.container));
      if (n * 2.9 > top) { top = n * 2.9; this.out.roofs.set(`${i},${j}`, { x: x - 28 + a * 14, y: y + top, z: z - 27 + b * 18, w: 12, d: 3 }); }
    }
  }

  private bridges() {
    const z = blockCoord(GRID.riverRow), len = GRID.block + 1;
    for (let i = 0; i <= GRID.n; i++) {
      const x = roadCoord(i);
      this.solid(x, -1.2, z, GRID.road, 1.2, len, STYLE.flat, 0x6d6f72, { anchor: false });
      for (const s of [-1, 1]) this.solid(x + s * 10.7, 0, z, 0.5, 1, len, STYLE.flat, 0xa9a395, { anchor: false });
      if (i % 4 !== 0) continue;
      for (const e of [-1, 1]) {
        for (const s of [-1, 1]) this.solid(x + s * 12.6, -8, z + e * 26, 3, 70, 3.6, STYLE.metal, 0xc9603a);
        this.solid(x, 40, z + e * 26, 22, 3, 3, STYLE.metal, 0xc9603a);
        this.solid(x, 58, z + e * 26, 22, 3, 3, STYLE.metal, 0xc9603a);
        for (const s of [-1, 1]) for (let c = 1; c <= 4; c++) for (const dir of [-1, 1]) {
          const h = 58, run = c * 9, L = Math.hypot(h, run);
          this.detail('cable', x + s * 11, h / 2, z + e * 26 + dir * run / 2, 0.14, L, 0.14, 0xe8d9c0, 0, Math.atan2(-dir * run, h));
        }
      }
    }
  }

  private lamps() {
    const { n, riverRow } = GRID;
    for (let i = 0; i <= n; i++) for (let k = 0; k < n * 4; k++) {
      const t = -800 + 12.5 + k * 25, j = Math.floor(k / 4), off = Math.abs(((t + 800) % 100) - 50) > 38;
      if (off) continue;
      const side = k % 2 ? 1 : -1;
      if (j !== riverRow) this.detail('lamp', roadCoord(i) + side * 12, GRID.slabH, t, 1, 1, 1, 0xffffff, side > 0 ? Math.PI : 0);
      this.detail('lamp', t, GRID.slabH, roadCoord(i) + side * 12, 1, 1, 1, 0xffffff, side > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  private harborCranes() {
    for (const i of [1, 4, 7, 10]) {
      const x = blockCoord(i), z = 815;
      for (const a of [-9, 9]) for (const b of [-5, 5]) this.solid(x + a, 0, z + b, 1.8, 46, 1.8, STYLE.metal, 0xe08a3c);
      this.solid(x, 46, z, 22, 3, 13, STYLE.metal, 0xe08a3c);
      this.solid(x, 49, z + 8, 4, 3, 74, STYLE.metal, 0xe08a3c);
    }
  }
}
