// 누리결 — 워커: 청크 생성, 빛 전파, 메싱
import { CS, H, SEA, AREA, VOL, B, BLOCKS, KIND, OPAQUE, LAYER, LAYER_INFO, WATER0, WATERF, isWater, waterH } from './defs.js';
import { setSeed, genChunk, farMap, findSpawn, hash } from './gen.js';

const R = 48, R2 = R * R, RV = R2 * H, reg = new Uint8Array(RV), sky = new Uint8Array(RV), warm = new Uint8Array(RV), cool = new Uint8Array(RV);
const ri = (x, y, z) => y * R2 + z * R + x;
const at = (x, y, z) => y < 0 ? B.BEDROCK : y >= H ? 0 : reg[y * R2 + z * R + x];
const TOPL = new Uint8Array(256), SIDEL = new Uint8Array(256), BOTL = new Uint8Array(256), NAT = new Uint8Array(256), LOSS = new Uint8Array(256), LW = new Uint8Array(256), LC = new Uint8Array(256), TINT = new Uint8Array(256);
for (const d of BLOCKS) if (d) { if (d.t) { TOPL[d.id] = d.t[0]; SIDEL[d.id] = d.t[1]; BOTL[d.id] = d.t[2]; } NAT[d.id] = d.id >= 1 && d.id <= 13 ? 1 : 0; TINT[d.id] = d.tint; LOSS[d.id] = d.kind == 1 ? 255 : d.kind == 4 ? 2 : d.kind == 7 ? 2 : 1; if (d.light) { LW[d.id] = d.light[0]; LC[d.id] = d.light[1]; } }
LOSS[0] = 1;

// ---------------------------------------------------------------- 빛
const Q = new Int32Array(1 << 21);
function flood(L, n) {
  let h = 0; const M = Q.length - 1;
  while (h != n) {
    const i = Q[h]; h = h + 1 & M; const l = L[i]; if (l < 2) continue; const x = i % R, z = (i / R | 0) % R, y = i / R2 | 0;
    for (let k = 0; k < 6; k++) {
      let j; if (k == 0) { if (x == R - 1) continue; j = i + 1; } else if (k == 1) { if (!x) continue; j = i - 1; } else if (k == 2) { if (z == R - 1) continue; j = i + R; } else if (k == 3) { if (!z) continue; j = i - R; } else if (k == 4) { if (y == H - 1) continue; j = i + R2; } else { if (!y) continue; j = i - R2; }
      const s = LOSS[reg[j]]; if (s == 255) continue; const v = l - s; if (v > L[j]) { L[j] = v; Q[n] = j; n = n + 1 & M; }
    }
  }
}
const topY = new Int16Array(R2);
function light() {
  sky.fill(0); warm.fill(0); cool.fill(0); let n = 0;
  for (let c = 0; c < R2; c++) { let y = H - 1; for (; y >= 0; y--) { const b = reg[y * R2 + c]; if (b && LOSS[b] != 1) break; sky[y * R2 + c] = 15; } topY[c] = y + 1; }
  for (let z = 0; z < R; z++) for (let x = 0; x < R; x++) {
    const c = z * R + x, t = topY[c]; let m = t; if (x) m = Math.max(m, topY[c - 1]); if (x < R - 1) m = Math.max(m, topY[c + 1]); if (z) m = Math.max(m, topY[c - R]); if (z < R - 1) m = Math.max(m, topY[c + R]);
    for (let y = t; y <= Math.min(m, H - 1); y++) Q[n++] = y * R2 + c;
  }
  flood(sky, n); n = 0; let m = 0;
  for (let i = 0; i < RV; i++) { const b = reg[i]; if (LW[b]) { warm[i] = LW[b]; Q[n++] = i; } }
  if (n) flood(warm, n);
  for (let i = 0; i < RV; i++) { const b = reg[i]; if (LC[b]) { cool[i] = LC[b]; Q[m++] = i; } }
  if (m) flood(cool, m);
}

// ---------------------------------------------------------------- 성장 버퍼
class Buf {
  constructor(n) { this.u8 = new Uint8Array(n); this.view(); this.n = 0; }
  view() { this.i16 = new Int16Array(this.u8.buffer); this.u16 = new Uint16Array(this.u8.buffer); this.i8 = new Int8Array(this.u8.buffer); this.f32 = new Float32Array(this.u8.buffer); }
  need(k) { if (this.n + k > this.u8.length) { const o = this.u8; this.u8 = new Uint8Array(o.length * 2); this.u8.set(o); this.view(); } }
  take() { const r = this.u8.slice(0, this.n).buffer; this.n = 0; return r; }
}
const T = new Buf(1 << 19), W = new Buf(1 << 17), F = new Buf(1 << 20), A = new Buf(1 << 16), G = new Buf(1 << 14), S = new Buf(1 << 14);

// 면 정의: 법선, u축, v축 (u×v = n)
const FACES = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
const CR = [[0, 0], [1, 0], [1, 1], [0, 1]], cs = new Float32Array(4), cw = new Float32Array(4), cc = new Float32Array(4), ca = new Float32Array(4), cb = new Float32Array(4);
const occ = b => OPAQUE[b] ? 1 : KIND[b] == 4 ? .35 : 0;

function cubes(x0, x1, z0, z1, ymax) {
  for (let y = 0; y <= ymax; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const b = reg[ri(x, y, z)]; if (!OPAQUE[b]) continue;
    for (let f = 0; f < 6; f++) {
      const [n, u, v] = FACES[f], nx = x + n[0], ny = y + n[1], nz = z + n[2]; if (ny < 0) continue; const nb = at(nx, ny, nz); if (OPAQUE[nb]) continue;
      const lay = f == 2 ? TOPL[b] : f == 3 ? BOTL[b] : SIDEL[b], nat = NAT[b]; let lay2 = lay, edge = 0;
      const o0 = OPAQUE[at(x - v[0], y - v[1], z - v[2])], o1 = OPAQUE[at(x + u[0], y + u[1], z + u[2])], o2 = OPAQUE[at(x + v[0], y + v[1], z + v[2])], o3 = OPAQUE[at(x - u[0], y - u[1], z - u[2])];
      if (!o0) edge |= 1; if (!o1) edge |= 2; if (!o2) edge |= 4; if (!o3) edge |= 8;
      // 경계 블렌딩용 두 번째 재질: 같은 평면 이웃 중 다른 자연 재질
      if (nat) for (let du = -1; du < 2 && lay2 == lay; du++) for (let dv = -1; dv < 2; dv++) { if (!du && !dv) continue; const c = at(x + u[0] * du + v[0] * dv, y + u[1] * du + v[1] * dv, z + u[2] * du + v[2] * dv); if (!NAT[c]) continue; if (OPAQUE[at(nx + u[0] * du + v[0] * dv, ny + u[1] * du + v[1] * dv, nz + u[2] * du + v[2] * dv)]) continue; const l = f == 2 ? TOPL[c] : f == 3 ? BOTL[c] : SIDEL[c]; if (l != lay) { lay2 = l; break; } }
      for (let c = 0; c < 4; c++) {
        const du = CR[c][0] ? 1 : -1, dv = CR[c][1] ? 1 : -1, a1 = ri(nx + u[0] * du, ny + u[1] * du, nz + u[2] * du), a2 = ri(nx + v[0] * dv, ny + v[1] * dv, nz + v[2] * dv), a3 = ri(nx + u[0] * du + v[0] * dv, ny + u[1] * du + v[1] * dv, nz + u[2] * du + v[2] * dv), a0 = ri(nx, ny, nz);
        const b1 = reg[a1] | 0, b2 = reg[a2] | 0, b3 = reg[a3] | 0, s1 = OPAQUE[b1], s2 = OPAQUE[b2]; let k = 1, s = sky[a0], w = warm[a0], q = cool[a0];
        if (!s1) { s += sky[a1] || 0; w += warm[a1] || 0; q += cool[a1] || 0; k++; } if (!s2) { s += sky[a2] || 0; w += warm[a2] || 0; q += cool[a2] || 0; k++; } if (!OPAQUE[b3] && !(s1 && s2)) { s += sky[a3] || 0; w += warm[a3] || 0; q += cool[a3] || 0; k++; }
        cs[c] = s / k; cw[c] = w / k; cc[c] = q / k; const e1 = occ(b1), e2 = occ(b2); ca[c] = 1 - Math.min(3, e1 + e2 + Math.max(occ(b3), e1 * e2)) * .22;
        if (lay2 != lay) { let m = 0, t = 0; for (let i = 0; i < 4; i++) { const p = i & 1 ? du : 0, r = i & 2 ? dv : 0, d = at(x + u[0] * p + v[0] * r, y + u[1] * p + v[1] * r, z + u[2] * p + v[2] * r); if (!OPAQUE[d]) continue; t++; if ((f == 2 ? TOPL[d] : f == 3 ? BOTL[d] : SIDEL[d]) == lay2) m++; } cb[c] = t ? m / t : 0; } else cb[c] = 0;
      }
      const sub = isWater(nb) ? 1 : 0, flip = ca[0] + ca[2] < ca[1] + ca[3] ? 1 : 0; T.need(64); const q = T.u8;
      for (let i = 0; i < 4; i++) {
        const c = i + flip & 3, U = CR[c][0], V = CR[c][1]; let p = T.n; T.n += 16; const px = x - 16 + (n[0] > 0 ? 1 : 0) + (u[0] > 0 ? U : u[0] < 0 ? 1 - U : 0) + (v[0] > 0 ? V : v[0] < 0 ? 1 - V : 0), py = y + (n[1] > 0 ? 1 : 0) + (u[1] > 0 ? U : 0) + (v[1] > 0 ? V : 0), pz = z - 16 + (n[2] > 0 ? 1 : 0) + (u[2] > 0 ? U : u[2] < 0 ? 1 - U : 0) + (v[2] > 0 ? V : v[2] < 0 ? 1 - V : 0);
        q[p] = px; q[p + 1] = py; q[p + 2] = pz; q[p + 3] = f | c << 3 | sub << 5 | TINT[b] << 6; q[p + 4] = lay; q[p + 5] = lay2; q[p + 6] = cb[c] * 255; q[p + 7] = edge; q[p + 8] = cs[c] * 17; q[p + 9] = cw[c] * 17; q[p + 10] = cc[c] * 17; q[p + 11] = ca[c] * 255; q[p + 12] = BLOCKS[b].grassy && f != 2 && f != 3 && o2 == 0 ? (b == B.FOREST ? 2 : 1) + (BLOCKS[at(x + n[0], y - 1, z + n[2])]?.grassy ? 2 : 0) : 0; q[p + 13] = BLOCKS[b].emis ? 255 : b == B.CRYSTAL ? 128 : 0; q[p + 14] = b; q[p + 15] = 0;
      }
    }
  }
}

// 일반 정점(20B): pos i16*3(1/200 m), layer u16 | normal i8*3, wind i8 | uv u16*2 (1/4096) | sky, warm, ao, tint
function vert(M, x, y, z, lay, nx, ny, nz, wind, u, v, s, w, ao, tint) {
  const p = M.n; M.n += 20; const h = p >> 1; M.i16[h] = Math.round(x * 200); M.i16[h + 1] = Math.round(y * 200); M.i16[h + 2] = Math.round(z * 200); M.u16[h + 3] = lay;
  M.i8[p + 8] = nx * 127; M.i8[p + 9] = ny * 127; M.i8[p + 10] = nz * 127; M.i8[p + 11] = wind * 127; M.u16[h + 6] = Math.min(65535, Math.max(0, u * 4096)); M.u16[h + 7] = Math.min(65535, Math.max(0, v * 4096)); M.u8[p + 16] = s; M.u8[p + 17] = w; M.u8[p + 18] = ao * 255; M.u8[p + 19] = tint;
}
const isLog = b => b >= B.TRUNK_OAK && b <= B.BRANCH_MAPLE, isTrunk = b => b >= B.TRUNK_OAK && b < B.BRANCH_OAK, SEG = 9, ca9 = [], sa9 = []; for (let i = 0; i <= SEG; i++) { ca9.push(Math.cos(i / SEG * 2 * Math.PI)); sa9.push(Math.sin(i / SEG * 2 * Math.PI)); }
// 두 점 사이 껍질 원통(4정점 사각형 단위)
function limb(p, q, r0, r1, lay, tint, s, w, ao0, ao1, v0) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); d[0] /= L; d[1] /= L; d[2] /= L; let a = Math.abs(d[1]) > .5 ? [1, 0, 0] : [0, 1, 0]; const k = a[0] * d[0] + a[1] * d[1]; a = [a[0] - d[0] * k, a[1] - d[1] * k, a[2] - d[2] * k]; const l = Math.hypot(...a); a[0] /= l; a[1] /= l; a[2] /= l; const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
  const ts = LAYER_INFO[lay][0], ru = Math.max(1, Math.round(2 * Math.PI * Math.max(r0, r1) / ts)), vb = v0 / ts % 1, vt = vb + L / ts; W.need(80 * SEG);
  for (let i = 0; i < SEG; i++) for (const [j, e] of [[i, 0], [i, 1], [i + 1, 1], [i + 1, 0]]) { const nx = a[0] * ca9[j] + b[0] * sa9[j], ny = a[1] * ca9[j] + b[1] * sa9[j], nz = a[2] * ca9[j] + b[2] * sa9[j], c = e ? q : p, r = e ? r1 : r0; vert(W, c[0] + nx * r, c[1] + ny * r, c[2] + nz * r, lay, nx, ny, nz, 0, j / SEG * ru, e ? vt : vb, s, w, e ? ao1 : ao0, tint); }
}
function capDisc(p, n, r, tint, s, w) { // 잘린 면(나이테)
  W.need(80 * 4); for (let i = 0; i < 4; i++) { const st = [0, 2, 4, 6].map(x => x), a = i * 2.25, ps = [[0, 0], [ca9[Math.floor(a) % 9], sa9[Math.floor(a) % 9]], [ca9[Math.floor(a + 1) % 9], sa9[Math.floor(a + 1) % 9]], [ca9[Math.floor(a + 2.25) % 9], sa9[Math.floor(a + 2.25) % 9]]]; if (n < 0) ps.reverse(); for (const [c, d] of [ps[0], ps[3], ps[2], ps[1]]) vert(W, p[0] + c * r, p[1], p[2] - d * r, LAYER.rings, 0, n, 0, 0, .5 + c * .43, .5 + d * .43, s, w, 1, tint); }
}
function logs(x0, x1, z0, z1, ymax) {
  const C = (x, y, z) => [x - 16 + .5, y + .5, z - 16 + .5];
  for (let y = 1; y <= ymax; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const b = reg[ri(x, y, z)]; if (!isLog(b)) continue; const D = BLOCKS[b], i = ri(x, y, z), s = Math.max(sky[i], sky[i + R2] | 0) * 17, w = warm[i] * 17, lay = SIDEL[b], p = C(x, y, z), tr = isTrunk(b), same = c => isLog(c) && BLOCKS[c].sp == D.sp; let r = D.r; const below = at(x, y - 1, z);
    if (tr) {
      if (OPAQUE[below]) { const base = [p[0], y - .05, p[2]]; limb(base, [p[0], y + .22, p[2]], r * 1.75, r * 1.16, lay, D.tint, s, w, .35, .75, y); limb([p[0], y + .22, p[2]], p, r * 1.16, r, lay, D.tint, s, w, .75, .95, y + .27); }
      else if (!same(below)) { let any = 0; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) if (same(at(x + a, y - 1, z + c))) any = 1; if (!any) { const q = [p[0], y, p[2]]; limb(q, p, r, r, lay, D.tint, s, w, 1, 1, y); capDisc(q, -1, r, D.tint, s, w); } }
    }
    let linked = 0; const link = (dx, dy, dz) => { const c = at(x + dx, y + dy, z + dz); if (!same(c)) return 0; const rr = BLOCKS[c].r, t2 = isTrunk(c), q = C(x + dx, y + dy, z + dz), ra = tr && !t2 ? Math.min(r, rr * 1.5) : r, rb = !tr && t2 ? Math.min(rr, r * 1.5) : rr; limb(p, q, ra, rb, lay, D.tint, s, w, .95, .95, y + .5); return 1; };
    if (link(0, 1, 0)) linked = 1; else for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) if ((a || c) && link(a, 1, c)) linked = 1;
    if (!tr) { link(1, 0, 0); link(0, 0, 1); link(1, 0, 1); link(1, 0, -1); } else { if (!isTrunk(at(x + 1, y, z))) link(1, 0, 0); if (!isTrunk(at(x, y, z + 1))) link(0, 0, 1); }
    if (!linked && tr) { const lf = KIND[at(x, y + 1, z)] == 4, q = [p[0], y + 1, p[2]]; limb(p, q, r, lf ? r * .35 : r * .97, lay, D.tint, s, w, .95, .95, y + .5); if (!lf) capDisc(q, 1, r * .97, D.tint, s, w); }
  }
}

const RANK = 5;
function card(x, y, z, sz, n, layer, wind, s, w, ao, tint, rx, ry) { // 임의 방향 카드
  const ct = Math.cos(rx), st = Math.sin(rx), cp = Math.cos(ry), sp = Math.sin(ry), ux = ct * sz, uy = 0, uz = -st * sz, vx = st * sp * sz, vy = cp * sz, vz = ct * sp * sz; F.need(80);
  for (const [a, b] of CR) { const p = a - .5, q = b - .5, X = x + ux * p + vx * q, Y = y + vy * q + uy, Z = z + uz * p + vz * q; const m = .55, l = Math.hypot(n[0] + ux * p * m, n[1] + vy * q * m, n[2] + uz * p * m) || 1; vert(F, X, Y, Z, layer, (n[0] + ux * p * m) / l, (n[1] + vy * q * m) / l, (n[2] + uz * p * m) / l, wind, a, 1 - b, s, w, ao, tint); }
}
function foliage(x0, x1, z0, z1, ymax) {
  const cells = []; // 식물 먼저(항상 그림)
  for (let y = 1; y <= ymax; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const i = ri(x, y, z), b = reg[i], k = KIND[b]; if (k == 4) cells.push(i);
    else if (k == 5) {
      const h = hash(x * 31 + z, y, z), s = sky[i] * 17, w = warm[i] * 17, X = x - 15.5 + (h - .5) * .4, Z = z - 15.5 + (hash(z, y, x) - .5) * .4;
      if (b == B.STONES) { stones(X, y, Z, h, s, w); continue; }
      const fol = BLOCKS[b].fol, hh = fol == 5 ? 1.35 + h * .55 : fol == 4 ? .95 + h * .35 : .62 + h * .25, ww = fol == 5 ? 1.3 : fol == 4 ? 1.25 : .75; F.need(80 * 3);
      for (let c = 0; c < 3; c++) { const a = h * 6.28 + c * 1.047, cx = Math.cos(a) * ww / 2, cz = Math.sin(a) * ww / 2, lean = fol == 4 ? .28 : .08, lx = -Math.sin(a) * lean, lz = Math.cos(a) * lean; for (const [p, q] of CR) vert(F, X + cx * (p * 2 - 1) + lx * q, y + hh * q - .02, Z + cz * (p * 2 - 1) + lz * q, fol, (p - .5) * cx * .8, .92, (p - .5) * cz * .8, q * (fol == 5 ? 1 : .6), p, 1 - q, s, w, .55 + .45 * q, h * 255); }
    }
  }
  const plants = F.n / 80 | 0; let shown = [];
  for (const i of cells) {
    const x = i % R, z = (i / R | 0) % R, y = i / R2 | 0; let nx = 0, ny = .001, nz = 0, op = 0;
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) { const q = x + a < 0 || z + d < 0 || x + a >= R || z + d >= R ? 0 : at(x + a, y + c, z + d); if (KIND[q] != 4 && !OPAQUE[q]) { nx += a; ny += c; nz += d; if (Math.abs(a) + Math.abs(c) + Math.abs(d) == 1) op++; } }
    if (!op) continue; const l = Math.hypot(nx, ny, nz) || 1; shown.push([x, y, z, nx / l, ny / l, nz / l, op, i]);
  }
  for (let r = 0; r < RANK; r++) for (const [x, y, z, nx, ny, nz, op, i] of shown) {
    const h = hash(x + r * 57, y, z), h2 = hash(z, x + r * 91, y), h3 = hash(y, z, x + r * 13), sp = BLOCKS[reg[i]].sp, o = r ? .42 : .15, s = Math.max(sky[i], 1) * 17, w = warm[i] * 17, flat = sp == 2;
    card(x - 15.5 + (h - .5) * o * 2 + nx * .16, y + .5 + (h2 - .5) * o * (flat ? 1 : 2) + ny * .14, z - 15.5 + (h3 - .5) * o * 2 + nz * .16, (sp == 1 ? 1.35 : 1.62) + h2 * .3, [nx, ny + .25, nz], BLOCKS[reg[i]].fol, .5, s, w, Math.min(1, .52 + .10 * op + Math.max(0, ny) * .22), h * 255, h * 6.283, flat ? -1.1 + (h3 - .5) * 1.1 : (h2 - .5) * 2.6);
  }
  return { plants, leaves: shown.length };
}
// 돌멩이: 변형한 정이십면체
const g = 1.618, IV = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(v => v.map(c => c / 1.902)), IF = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
function stones(X, y, Z, h, s, w) {
  const n = 2 + (h * 4 | 0); for (let k = 0; k < n; k++) {
    const q = hash(k, (h * 1e5) | 0, 3), a = k * 2.4 + h * 6, d = k ? .18 + .16 * q : 0, r = k ? .06 + .08 * q : .14 + .15 * q, cx = X + Math.cos(a) * d, cz = Z + Math.sin(a) * d, P = IV.map((v, i) => { const m = r * (.8 + .4 * hash(i, k, (h * 999) | 0)); return [v[0] * m * 1.15, v[1] * m * .68, v[2] * m]; }), lay = h > .5 ? LAYER.granite : LAYER.mossrock; W.need(80 * 20);
    for (const f of IF) { const vs = [f[0], f[1], f[2], f[2]]; for (const i of vs) { const p = P[i], l = Math.hypot(p[0], p[1] * 2, p[2]); vert(W, cx + p[0], y + r * .38 + p[1], cz + p[2], lay, p[0] / l, p[1] * 2 / l, p[2] / l, 0, .5 + (p[0] + p[1] * .5) * .5 + q, .5 + (p[2] + p[1] * .5) * .5 + q, s, w, .45 + .55 * Math.min(1, Math.max(0, p[1] / r + .7)), 0); } }
  }
}

// 물/유리: pos f32*3 | flow.xz i8 u8 packed, fall, foam | sky, warm, cool, kind → 20B
function water(ymax) {
  const hAt = (x, y, z) => { const b = at(x, y, z); if (!isWater(b)) return -1; return isWater(at(x, y + 1, z)) ? 1 : waterH(b); };
  const corner = (x, y, z) => { let s = 0, n = 0, m = 0; for (let a = -1; a < 1; a++) for (let c = -1; c < 1; c++) { const h = hAt(x + a, y, z + c); if (h == 1) return 1; if (h >= 0) { const k = h > .87 ? 8 : 1; s += h * k; n += k; } else if (!OPAQUE[at(x + a, y, z + c)]) m++; } return n ? Math.max(.06, (s / n) * (1 - (n < 8 ? m * .08 : 0))) : .5; };
  const V = (x, y, z, fx, fz, fall, foam, s, w, c, kind) => { const p = A.n; A.n += 20; A.f32[p >> 2] = x; A.f32[(p >> 2) + 1] = y; A.f32[(p >> 2) + 2] = z; A.u8[p + 12] = fx * 127 + 128; A.u8[p + 13] = fz * 127 + 128; A.u8[p + 14] = fall; A.u8[p + 15] = foam; A.u8[p + 16] = s; A.u8[p + 17] = w; A.u8[p + 18] = c; A.u8[p + 19] = kind; };
  for (let y = 0; y <= ymax; y++) for (let z = 16; z < 32; z++) for (let x = 16; x < 32; x++) {
    const i = ri(x, y, z), b = reg[i];
    if (KIND[b] == 6) { const X = x - 16, Z = z - 16; for (let f = 0; f < 6; f++) { const [n, u, v] = FACES[f], nb = at(x + n[0], y + n[1], z + n[2]); if (OPAQUE[nb] || KIND[nb] == 6) continue; A.need(80); const j = ri(x + n[0], y + n[1], z + n[2]); for (const [U, Q_] of CR) { const g = (k, a) => (n[k] > 0 ? 1 : 0) + (u[k] > 0 ? U : u[k] < 0 ? 1 - U : 0) + (v[k] > 0 ? Q_ : v[k] < 0 ? 1 - Q_ : 0); V(X + g(0), y + g(1), Z + g(2), n[0], n[2], 0, 0, sky[j] * 17, warm[j] * 17, U * 255, 10 + f * 20 + (Q_ ? 1 : 0)); } } continue; }
    if (!isWater(b)) continue; const up = at(x, y + 1, z), top = !isWater(up) && !(OPAQUE[up] && waterH(b) >= 1), X = x - 16, Z = z - 16; let h00, h10, h11, h01; const full = isWater(up); if (full) h00 = h10 = h11 = h01 = 1; else { h00 = corner(x, y, z); h10 = corner(x + 1, y, z); h11 = corner(x + 1, y, z + 1); h01 = corner(x, y, z + 1); }
    const s = Math.max(sky[i], y < H - 1 ? sky[i + R2] : 15) * 17, w = Math.max(warm[i], warm[i + R2] | 0) * 17, c = cool[i] * 17; let fx = 0, fz = 0; const h = hAt(x, y, z); if (b != WATER0) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nb = at(x + dx, y, z + dz); let q = hAt(x + dx, y, z + dz); if (q < 0) q = OPAQUE[nb] ? h : isWater(at(x + dx, y - 1, z + dz)) || !OPAQUE[at(x + dx, y - 1, z + dz)] ? -.6 : 0; fx += dx * (h - q); fz += dz * (h - q); } const fl = Math.hypot(fx, fz); if (fl > 1) { fx /= fl; fz /= fl; }
    // 폭포 옆면이 닿는 수면은 거품
    const foamAt = (px, pz) => { let m = 0; for (let a = -1; a < 1; a++) for (let d = -1; d < 1; d++) { const qx = px + a, qz = pz + d, q = at(qx, y, qz), u2 = at(qx, y + 1, qz); if (u2 == WATERF || u2 > WATER0 && isWater(u2) || q == WATERF) m += .5; else if (q > WATER0 && isWater(q)) m += .16; } return Math.min(1, m) * 255; };
    if (top) { A.need(80); const e = b == WATERF ? 160 : 0; V(X, y + h00, Z, fx, fz, e, foamAt(x, z), s, w, c, 0); V(X, y + h01, Z + 1, fx, fz, e, foamAt(x, z + 1), s, w, c, 0); V(X + 1, y + h11, Z + 1, fx, fz, e, foamAt(x + 1, z + 1), s, w, c, 0); V(X + 1, y + h10, Z, fx, fz, e, foamAt(x + 1, z), s, w, c, 0); }
    const side = (dx, dz, ax, az, bx, bz, ha, hb) => { const nb = at(x + dx, y, z + dz); if (isWater(nb) || OPAQUE[nb]) return; const op = q => isWater(q) || OPAQUE[q] ? 0 : 255, tx = bx - ax, tz = bz - az, ea = op(at(x - tx, y, z - tz)), eb = op(at(x + tx, y, z + tz)); A.need(80); const j = ri(x + dx, y, z + dz), s2 = Math.max(s, sky[j] * 17), fall = b == WATER0 ? 90 : 255; V(X + ax, y, Z + az, dx, dz, fall, ea, s2, w, c, 1); V(X + bx, y, Z + bz, dx, dz, fall, eb, s2, w, c, 1); V(X + bx, y + hb, Z + bz, dx, dz, fall, eb, s2, w, c, 1); V(X + ax, y + ha, Z + az, dx, dz, fall, ea, s2, w, c, 1); };
    side(1, 0, 1, 1, 1, 0, h11, h10); side(-1, 0, 0, 0, 0, 1, h00, h01); side(0, 1, 0, 1, 1, 1, h01, h11); side(0, -1, 1, 0, 0, 0, h10, h00);
  }
}
function grassList(ymax) { // 잔디 다발 위치: x,y,z,type | sky,warm,rand,edge
  for (let z = 16; z < 32; z++) for (let x = 16; x < 32; x++) for (let y = ymax; y > 0; y--) {
    const b = reg[ri(x, y, z)]; if (b != B.GRASS && b != B.FOREST) continue; const u = reg[ri(x, y + 1, z)]; if (OPAQUE[u] || isWater(u) || isTrunk(u)) continue; const i = ri(x, y + 1, z), h = hash(x, y, z); if (b == B.FOREST && h > .30) continue; let e = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(x + dx, y, z + dz); if (q != B.GRASS) e++; }
    G.need(8); const p = G.n; G.n += 8; const q = G.u8; q[p] = x - 16; q[p + 1] = y + 1; q[p + 2] = z - 16; q[p + 3] = b == B.FOREST ? 1 : 0; q[p + 4] = sky[i] * 17; q[p + 5] = warm[i] * 17; q[p + 6] = h * 255; q[p + 7] = e;
  }
}

function meshChunk(m) {
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const s = m.n[j * 3 + i]; for (let y = 0; y < H; y++) for (let z = 0; z < 16; z++) { const o = y * R2 + (j * 16 + z) * R + i * 16; if (s) { const k = y * AREA + z * 16; for (let x = 0; x < 16; x++) reg[o + x] = s[k + x]; } else for (let x = 0; x < 16; x++) reg[o + x] = 0; } }
  let ymax = H - 1; out: for (; ymax > 0; ymax--) for (let z = 16; z < 32; z++) for (let x = 16; x < 32; x++) if (reg[ri(x, ymax, z)]) break out; ymax = Math.min(H - 2, ymax);
  light(); cubes(16, 32, 16, 32, ymax); logs(16, 32, 16, 32, ymax); const fi = foliage(16, 32, 16, 32, ymax); water(ymax); grassList(ymax);
  let ymin = H; for (let i = 1; i < T.n; i += 16) if (T.u8[i] < ymin) ymin = T.u8[i];
  // 발광 블록 위치(입자용)
  const lights = []; for (let y = 1; y <= ymax; y++) for (let z = 16; z < 32; z++) for (let x = 16; x < 32; x++) if (reg[ri(x, y, z)] == B.LANTERN) lights.push(x - 16, y, z - 16);
  const r = { type: 'mesh', key: m.key, ver: m.ver, T: T.take(), W: W.take(), F: F.take(), A: A.take(), G: G.take(), fi, ymin, ymax: ymax + 2, lights };
  postMessage(r, [r.T, r.W, r.F, r.A, r.G]);
}
function meshTree(m) { // 쓰러지는 나무: cells [x,y,z,id...] 기준점 (0,0,0) = 밑동
  reg.fill(0); let ym = 0; for (let i = 0; i < m.cells.length; i += 4) { const x = m.cells[i] + 24, y = m.cells[i + 1] + 1, z = m.cells[i + 2] + 24; if (x < 1 || z < 1 || x > 46 || z > 46 || y >= H - 2) continue; reg[ri(x, y, z)] = m.cells[i + 3]; ym = Math.max(ym, y); }
  sky.fill(m.sky); warm.fill(0); cool.fill(0); logs(1, 47, 1, 47, ym); const fi = foliage(1, 47, 1, 47, ym); const r = { type: 'tree', id: m.id, W: W.take(), F: F.take(), fi }; postMessage(r, [r.W, r.F]);
}
globalThis.onmessage = e => {
  const m = e.data;
  if (m.type == 'seed') { setSeed(m.seed); if (m.spawn) postMessage({ type: 'spawn', p: findSpawn() }); }
  else if (m.type == 'gen') { const c = genChunk(m.x, m.z); postMessage({ type: 'gen', key: m.key, x: m.x, z: m.z, D: c.D, springs: c.springs }, [c.D.buffer]); }
  else if (m.type == 'mesh') meshChunk(m);
  else if (m.type == 'tree') meshTree(m);
  else if (m.type == 'far') { const f = farMap(m.x, m.z, m.size, m.step); postMessage({ type: 'far', level: m.level, x: m.x, z: m.z, size: m.size, step: m.step, h: f.h, c: f.c }, [f.h.buffer, f.c.buffer]); }
};
