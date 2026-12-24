// 누리결 — 결정론적 월드 생성 (한국 산수: 화강암 봉우리, 계곡, 적송·단풍 숲)
import { CS, H, SEA, AREA, VOL, B, WATER0 } from './defs.js';

let P = new Uint8Array(512), seed = 1;
export function setSeed(s) {
  seed = s | 0; let a = s >>> 0 || 1; const r = () => (a = Math.imul(a ^ a >>> 15, a | 1), a ^= a + Math.imul(a ^ a >>> 7, a | 61), (a ^ a >>> 14) >>> 0);
  const p = [...Array(256).keys()]; a = (s * 2654435761) >>> 0 || 7;
  for (let i = 255; i > 0; i--) { const j = r() % (i + 1);[p[i], p[j]] = [p[j], p[i]]; a = (a + 0x6D2B79F5) >>> 0; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}
export function hash(x, y, z = 0) { // 0..1
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 - 1640531) + Math.imul(seed, 974711) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
const G2 = new Float32Array(32); for (let i = 0; i < 16; i++) { G2[i * 2] = Math.cos(i * Math.PI / 8 + .2) * 1.5; G2[i * 2 + 1] = Math.sin(i * Math.PI / 8 + .2) * 1.5; }
export function n2(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, i = X & 255, j = Y & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = (P[P[i] + j] & 15) * 2, b = (P[P[i + 1] + j] & 15) * 2, c = (P[P[i] + j + 1] & 15) * 2, d = (P[P[i + 1] + j + 1] & 15) * 2;
  const p = G2[a] * fx + G2[a + 1] * fy, q = G2[b] * (fx - 1) + G2[b + 1] * fy, r = G2[c] * fx + G2[c + 1] * (fy - 1), s = G2[d] * (fx - 1) + G2[d + 1] * (fy - 1);
  const m = p + (q - p) * u; return m + (r + (s - r) * u - m) * v;
}
const g3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h == 12 || h == 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
export function n3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, i = X & 255, j = Y & 255, k = Z & 255;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), A = P[i] + j, C = P[i + 1] + j, l = (a, b, t) => a + (b - a) * t;
  const AA = P[A & 255] + k, AB = P[A + 1 & 255] + k, BA = P[C & 255] + k, BB = P[C + 1 & 255] + k;
  return l(l(l(g3(P[AA], fx, fy, fz), g3(P[BA], fx - 1, fy, fz), u), l(g3(P[AB], fx, fy - 1, fz), g3(P[BB], fx - 1, fy - 1, fz), u), v),
    l(l(g3(P[AA + 1], fx, fy, fz - 1), g3(P[BA + 1], fx - 1, fy, fz - 1), u), l(g3(P[AB + 1], fx, fy - 1, fz - 1), g3(P[BB + 1], fx - 1, fy - 1, fz - 1), u), v), w);
}
const fbm = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * n2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; };
const ridged = (x, y, o) => { let s = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(n2(x, y)) * 1.5; n = n < 0 ? 0 : n * n; s += n * a * w; w = n; x = x * 2.1 + 5.2; y = y * 2.1 + 1.3; a *= .5; } return s; };
const ss = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

// 지형 높이. o 에 부가정보(산지 정도, 강 거리)를 담는다.
export const info = { m: 0, r: 0, sp: 0 };
let coarse = false; // 먼 지형은 가는 바위기둥을 생략(뾰족한 삼각뿔 방지)
export function height(x, z) {
  const wx = x + 38 * n2(x / 210, z / 210 + 40), wz = z + 38 * n2(x / 210 + 90, z / 210);
  const c = fbm(wx / 820 + 3, wz / 820, 3) * 1.6;
  const m = ss(-.12, .42, n2(wx / 640 + 9.3, wz / 640 + 2.1) + .35 * n2(wx / 230, wz / 230 + 7) + .12);
  let h = 55 + c * 9 + fbm(x / 130, z / 130, 4) * 11;
  if (m > 0) h += m * (Math.pow(ridged(wx / 300, wz / 300, 5), 1.25) * 118 - 6);
  // 층리: 산지에서 계단형 암벽
  const tk = m * .72 * ss(60, 74, h), th = 11, t = h / th + .35 * n2(x / 60, z / 60), f = Math.floor(t);
  h = mix(h, (f + ss(.35, .78, t - f)) * th - .35 * n2(x / 60, z / 60) * th, tk);
  // 기암 봉우리(보로노이 기둥)
  let sp = 0;
  if (m > .35 && !coarse) {
    const S = 25, X = Math.floor(x / S), Z = Math.floor(z / S);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const q = hash(X + i, Z + j, 5); if (q > .34) continue;
      const px = (X + i + .2 + .6 * hash(X + i, Z + j, 6)) * S, pz = (Z + j + .2 + .6 * hash(X + i, Z + j, 7)) * S, rr = 4 + 5 * hash(X + i, Z + j, 8);
      const d = Math.hypot(x - px, z - pz) + 2.2 * n2(x / 6, z / 6); sp = Math.max(sp, ss(rr * 1.5, rr * .72, d) * (12 + 26 * hash(X + i, Z + j, 9)));
    }
    sp *= ss(.35, .6, m) * ss(58, 72, h); h += sp;
  }
  // 강: 노이즈 영점선을 따라 수면 아래로 깎아 계곡을 만든다
  const r = Math.abs(n2(wx / 480 + 33, wz / 480 - 7) + .12 * n2(wx / 120, wz / 120)), gorge = mix(.045, .19, ss(-.35, .3, n2(x / 190 + 4, z / 190)));
  const bed = 43.2 + 2.2 * n2(x / 22, z / 22), k = ss(.016, gorge, r); h = mix(bed, h, k < .5 ? k * k * 2 : 1 - (1 - k) * (1 - k) * 2);
  info.m = m; info.r = r; info.sp = sp; return h > H - 14 ? H - 14 : h;
}
const forest = (x, z) => ss(-.18, .30, fbm(x / 95 + 50, z / 95, 3));
const autumn = (x, z) => ss(-.05, .25, n2(x / 260 - 30, z / 260 + 12) + .3 * n2(x / 60, z / 60));

// 높이맵 → 표면 블록
function surface(x, z, h, slope, m) {
  const n = n2(x / 17, z / 17), n5 = n2(x / 5.3 + 9, z / 5.3);
  if (h < SEA + 1.3) return h < SEA - 6 && n > .25 ? B.CLAY : n + n5 * .4 > -.12 ? B.GRAVEL : B.SAND;
  if (h > 116 + n * 8 && slope < 2.4) return B.SNOW;
  if (slope > 1.45 + n5 * .5) return n2(x / 90 + 20, z / 90) > .32 ? B.BASALT : h < 72 && n > -.25 ? B.MOSS : B.GRANITE;
  if (h > 92 + n * 12) return n5 > .1 ? B.GRASS : B.GRANITE;
  const f = forest(x, z); if (f > .55 + n5 * .25) return B.FOREST;
  if (n2(x / 44 + 70, z / 44) > .66 && slope < 1) return B.CLAY;
  return B.GRASS;
}

// ---------------------------------------------------------------- 나무
const TC = 5; // 후보 격자
function treeAt(gx, gz) {
  const x = Math.floor((gx + .1 + .8 * hash(gx, gz, 21)) * TC), z = Math.floor((gz + .1 + .8 * hash(gx, gz, 22)) * TC), r = hash(gx, gz, 23);
  const f = forest(x, z), h0 = height(x, z), m = info.m, sp = info.sp; if (h0 < SEA + 2.2 || h0 > 128) return null;
  const s = Math.max(Math.abs(height(x + 1, z) - h0), Math.abs(height(x, z + 1) - h0), Math.abs(height(x - 1, z) - h0), Math.abs(height(x, z - 1) - h0));
  const rocky = s > 1.3 || sp > 4 || h0 > 88; let den = mix(.045, .62, f); if (rocky) den = .20; if (s > 2.6 || (n2(x / 44 + 70, z / 44) > .56)) return null;
  if (h0 > 104) den *= ss(126, 104, h0); if (r > den) return null;
  const au = autumn(x, z), k = hash(gx, gz, 24); let t;
  if (rocky) t = 2; else if (k < .18 + .2 * m) t = 2; else if (k < .30 + .5 * au) t = 3; else if (k > .84 || (h0 > 74 && k > .5)) t = 1; else t = 0;
  return { x, z, y: Math.floor(h0) + 1, t, k: hash(gx, gz, 25), s: gx * 7919 + gz * 104729, rocky };
}
// put(x,y,z,id,soft)
function growTree(T, put) {
  const { x, z, y, t } = T; let q = 0; const R = () => hash(T.s, q++, 31), TR = B.TRUNK_OAK + t, BR = B.BRANCH_OAK + t, LF = B.LEAF_OAK + t;
  const blob = (cx, cy, cz, rx, ry, rz) => {
    for (let i = Math.floor(cx - rx); i <= cx + rx + 1; i++) for (let j = Math.floor(cy - ry); j <= cy + ry + 1; j++) for (let k = Math.floor(cz - rz); k <= cz + rz + 1; k++) {
      const a = (i - cx) / rx, b = (j - cy) / ry, c = (k - cz) / rz, d = a * a + b * b + c * c; if (d < 1 && (d < .62 || hash(i + 7 * x, j, k + 3 * z) < .72)) put(i, j, k, LF, 1);
    }
  };
  const limb = (x0, y0, z0, x1, y1, z1, id) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) | 0; for (let i = 1; i <= n; i++) put(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), Math.round(z0 + (z1 - z0) * i / n), id, 0); };
  if (t == 0) { // 참나무: 넓은 수관
    const h = 6 + (R() * 4 | 0); for (let i = 0; i < h; i++) put(x, y + i, z, TR, 0);
    blob(x, y + h + .3, z, 3.1, 2.4, 3.1); const n = 3 + (R() * 2 | 0), a0 = R() * 6.28;
    for (let i = 0; i < n; i++) { const a = a0 + i * 6.28 / n + R() * .5, l = 2 + R() * 1.3, by = y + h - 3 + (R() * 2 | 0), ex = x + Math.cos(a) * l, ez = z + Math.sin(a) * l; limb(x, by, z, ex, by + 2, ez, BR); blob(ex, by + 2.6, ez, 2.2, 1.7, 2.2); }
  } else if (t == 1) { // 자작나무: 가늘고 높은 수관
    const h = 9 + (R() * 4 | 0); for (let i = 0; i < h; i++) put(x, y + i, z, TR, 0);
    for (let i = 4; i < h + 2; i += 2) { const w = 1.15 + 1.25 * Math.sin((i - 3) / (h - 1) * 3.0), ox = (R() - .5) * 1.4, oz = (R() - .5) * 1.4; blob(x + ox, y + i, z + oz, w + .3, 1.5, w + .3); }
  } else if (t == 2) { // 적송: 휘어진 줄기, 층층이 납작한 솔잎
    const h = (T.rocky ? 5 : 9) + (R() * (T.rocky ? 4 : 6) | 0), a = R() * 6.28, bend = R() * 2.4; let cx = x, cz = z; const pts = [];
    for (let i = 0; i < h; i++) { const b = bend * Math.sin(i / h * 2.6), nx = Math.round(x + Math.cos(a) * b), nz = Math.round(z + Math.sin(a) * b); cx = nx; cz = nz; put(cx, y + i, cz, TR, 0); pts.push([cx, y + i, cz]); }
    blob(cx, y + h + .4, cz, 2.9, 1.25, 2.9); const n = 3 + (R() * 3 | 0), a0 = R() * 6.28;
    for (let i = 0; i < n; i++) { const p = pts[Math.max(2, h - 2 - i)], b = a0 + i * 2.4, l = 2.2 + R() * 1.7, ex = p[0] + Math.cos(b) * l, ez = p[2] + Math.sin(b) * l, ey = p[1] + (R() > .5 ? 1 : 0); limb(p[0], p[1], p[2], ex, ey, ez, BR); blob(ex, ey + .7, ez, 2.1, 1.0, 2.1); }
  } else { // 단풍나무: 여러 갈래
    const h = 4 + (R() * 3 | 0); for (let i = 0; i < h; i++) put(x, y + i, z, TR, 0);
    const n = 4, a0 = R() * 6.28; blob(x, y + h + 1.4, z, 2.6, 2, 2.6); for (let i = 0; i < n; i++) { const a = a0 + i * 1.57 + R() * .4, l = 2.2 + R() * 1.2, ex = x + Math.cos(a) * l, ez = z + Math.sin(a) * l; limb(x, y + h - 2, z, ex, y + h, ez, BR); blob(ex, y + h + .5, ez, 2.1, 1.5, 2.1); }
  }
}

// ---------------------------------------------------------------- 청크
export function genChunk(cx, cz) {
  const D = new Uint8Array(VOL), X0 = cx * CS, Z0 = cz * CS, W = CS + 2, hm = new Float32Array(W * W), im = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { hm[j * W + i] = height(X0 + i - 1, Z0 + j - 1); im[j * W + i] = info.m; }
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const k = (z + 1) * W + x + 1, h = hm[k], wx = X0 + x, wz = Z0 + z, s = Math.max(Math.abs(hm[k + 1] - h), Math.abs(hm[k - 1] - h), Math.abs(hm[k + W] - h), Math.abs(hm[k - W] - h));
    const top = Math.floor(h), sb = surface(wx, wz, h, s, im[k]), o = z * CS + x, rock = n2(wx / 90 + 20, wz / 90) > .32 ? B.BASALT : B.GRANITE, soilD = s > 1.05 ? 0 : 2 + (hash(wx, wz, 3) * 2 | 0);
    const wet = h < SEA + 3;
    for (let y = 0; y <= top; y++) {
      let b = rock; const d = top - y;
      if (y < 2) b = B.BEDROCK; else if (d == 0) b = sb; else if (d <= soilD && sb != B.GRANITE && sb != B.MOSS && sb != B.BASALT) b = sb == B.GRASS || sb == B.FOREST ? B.SOIL : sb; else if (d < 4 && (sb == B.MOSS || (s > 1.05 && h < 84 && sb != B.CLAY && sb != B.SAND && sb != B.GRAVEL))) b = B.MOSS;
      if (b == rock && y > 2) {
        if (n3(wx / 9, y / 9, wz / 9 + 77) > .56) b = B.IRON; else if (n3(wx / 23 + 50, y / 23, wz / 23) > .52) b = B.MOSS;
      }
      // 동굴: 두 노이즈 등치면의 교선을 따라가는 굴
      if (y > 3 && (!wet || d > 7) && b != B.BEDROCK) { const a = n3(wx / 34, y / 22, wz / 34); if (a < .085 && a > -.085) { const c = n3(wx / 34 + 100, y / 22, wz / 34 + 100); if (c < .085 && c > -.085) { D[y * AREA + o] = 0; continue; } } }
      D[y * AREA + o] = b;
    }
    for (let y = top + 1; y <= SEA; y++) D[y * AREA + o] = WATER0;
    // 식생
    if (top > SEA && top < H - 3 && D[top * AREA + o] == sb) {
      const r = hash(wx, wz, 41), at = (top + 1) * AREA + o, me = n2(wx / 30 - 12, wz / 30);
      if (sb == B.GRASS) { if (me > .44 && r < .34) D[at] = B.REED; else if (r < .012) D[at] = B.DAISY; else if (me < -.28 && r < .16) D[at] = r < .11 ? B.COSMOS : B.DAISY; else if (r > .985) D[at] = B.STONES; else if (r > .955) D[at] = B.FERN; }
      else if (sb == B.FOREST) { if (r < .10) D[at] = B.FERN; else if (r > .982) D[at] = B.STONES; } else if (sb == B.GRAVEL && h > SEA + .3) { if (r < .12) D[at] = B.STONES; else if (r > .95) D[at] = B.REED; }
      else if (sb == B.SAND && r > .97) D[at] = B.REED;
    }
  }
  // 동굴 벽의 수정
  for (let y = 5; y < 70; y++) for (let z = 1; z < CS - 1; z++) for (let x = 1; x < CS - 1; x++) {
    const i = y * AREA + z * CS + x; if (D[i] != B.GRANITE && D[i] != B.BASALT || (D[i - 1] && D[i + 1] && D[i - CS] && D[i + CS] && D[i + AREA] && D[i - AREA])) continue;
    if (D[i + AREA] == WATER0) continue; const wx = X0 + x, wz = Z0 + z, tt = hm[(z + 1) * W + x + 1]; if (y < tt - 6 && n3(wx / 14, y / 14, wz / 14 - 60) > .30 && hash(wx, y, wz) < .34) D[i] = B.CRYSTAL;
  }
  const put = (x, y, z, id, soft) => { x -= X0; z -= Z0; if (x < 0 || z < 0 || x >= CS || z >= CS || y < 1 || y >= H) return; const i = y * AREA + z * CS + x, c = D[i]; if (soft ? c == 0 || c >= B.FERN && c <= B.STONES : c == 0 || c >= B.LEAF_OAK && c <= B.STONES) D[i] = id; };
  // 이끼 바위
  const g0 = Math.floor((X0 - 4) / 13), g1 = Math.floor((X0 + 19) / 13), g2 = Math.floor((Z0 - 4) / 13), g3_ = Math.floor((Z0 + 19) / 13);
  for (let i = g0; i <= g1; i++) for (let j = g2; j <= g3_; j++) if (hash(i, j, 51) < .22) {
    const bx = Math.floor((i + hash(i, j, 52)) * 13), bz = Math.floor((j + hash(i, j, 53)) * 13), bh = Math.floor(height(bx, bz)), r = 1.1 + 1.3 * hash(i, j, 54); if (bh < SEA - 3 || bh > 90) continue;
    for (let x = -3; x < 4; x++) for (let y = -2; y < 4; y++) for (let z = -3; z < 4; z++) if (x * x + z * z + y * y * 1.5 < r * r + hash(bx + x, y, bz + z) * .8) { const lx = bx + x - X0, lz = bz + z - Z0, yy = bh + y; if (lx >= 0 && lz >= 0 && lx < CS && lz < CS) D[yy * AREA + lz * CS + lx] = B.MOSS; }
  }
  const t0 = Math.floor((X0 - 7) / TC), t1 = Math.floor((X0 + CS + 7) / TC), t2 = Math.floor((Z0 - 7) / TC), t3 = Math.floor((Z0 + CS + 7) / TC);
  for (let i = t0; i <= t1; i++) for (let j = t2; j <= t3; j++) { const T = treeAt(i, j); if (T) growTree(T, put); }
  // 폭포 수원: 강에 맞닿은 절벽 위
  const springs = [];
  for (let n = 0; n < 5; n++) {
    const x = 2 + (hash(cx, cz, 60 + n) * 12 | 0), z = 2 + (hash(cx, cz, 70 + n) * 12 | 0), h = hm[(z + 1) * W + x + 1]; if (h < SEA + 9 || h > 108) continue;
    let hit = null; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = height(X0 + x + dx, Z0 + z + dz); if (h - a < 4) continue; for (let d = 2; d < 8; d++) if (height(X0 + x + dx * d, Z0 + z + dz * d) < SEA - .5) { hit = [dx, dz]; break; } if (hit) break; }
    if (!hit) continue; const y = Math.floor(h);
    for (let w = -1; w < 2; w++) { const px = x + hit[1] * w, pz = z + hit[0] * w; const i = y * AREA + pz * CS + px; if (px >= 0 && pz >= 0 && px < CS && pz < CS && D[i] && D[i] < 20) { D[i] = WATER0; for (let u = 1; u < 4; u++) if (D[i + u * AREA] < 20) D[i + u * AREA] = 0; springs.push(i); } }
    break;
  }
  return { D, springs };
}

// 원경 높이/색 지도
const COL = { [B.GRASS]: [62, 80, 28], [B.FOREST]: [58, 66, 30], [B.GRANITE]: [138, 129, 119], [B.MOSS]: [88, 92, 62], [B.BASALT]: [70, 70, 70], [B.SAND]: [190, 168, 134], [B.GRAVEL]: [128, 121, 112], [B.SNOW]: [240, 244, 248], [B.CLAY]: [160, 98, 62] };
export function farMap(cx, cz, n, step) {
  const h = new Float32Array(n * n), c = new Uint8Array(n * n * 4); coarse = step > 8;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = height(cx + (i - n / 2) * step, cz + (j - n / 2) * step);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = cx + (i - n / 2) * step, z = cz + (j - n / 2) * step, a = h[k], s = Math.max(Math.abs((h[k + (i < n - 1 ? 1 : 0)] || a) - a), Math.abs((h[k + (j < n - 1 ? n : 0)] ?? a) - a)) / step * 1.2;
    const sb = surface(x, z, a, s, 0); let q = COL[sb], r = q[0], g = q[1], b = q[2], tr = 0;
    if (a > SEA + 2 && a < 124 && s < 2) { const f = a > 88 ? .25 : forest(x, z), v = hash(x | 0, z | 0, 77); if (v < f * .95 + .04) { tr = 1; const au = autumn(x, z), t = hash(x | 0, z | 0, 78); if (t < au * .5) { r = 112 + 50 * v; g = 58; b = 28; } else { r = 38 + 20 * t; g = 54 + 18 * t; b = 22; } } }
    c[k * 4] = r; c[k * 4 + 1] = g; c[k * 4 + 2] = b; c[k * 4 + 3] = tr * 255;
  }
  coarse = false; return { h, c };
}
export function findSpawn() { // 물가의 평평한 땅 + 물 너머로 산이 보이는 방향 → [x, y, z, yaw]
  let best = null, bs = -1e9;
  for (let i = 0; i < 2600; i++) {
    const a = i * 2.399, d = 9 * Math.sqrt(i), x = Math.round(Math.cos(a) * d * 1.6), z = Math.round(Math.sin(a) * d * 1.6), h = height(x, z); if (h < SEA + 1.2 || h > SEA + 5) continue;
    const s = Math.abs(height(x + 3, z) - h) + Math.abs(height(x, z + 3) - h) + Math.abs(height(x - 3, z) - h) + Math.abs(height(x, z - 3) - h); if (s > 9) continue;
    if (n2(x / 30 - 12, z / 30) > .36) continue; const eye = Math.floor(h) + 3.4, fr = forest(x, z);
    for (let k = 0; k < 16; k++) {
      const yaw = k / 16 * Math.PI * 2, dx = -Math.sin(yaw), dz = -Math.cos(yaw); let w = 0, block = 0, mt = 0, near = 99;
      for (let t = 3; t < 60; t += t < 24 ? 3 : 6) { const q = height(x + dx * t, z + dz * t); if (q < SEA) { w += t < 24 ? 1 : 1.5; near = Math.min(near, t); } else if (q > eye + t * .10) block += t < 30 ? 2 : .7; }
      if (w < 3 || near > 14) continue; for (let t = 90; t < 420; t += 30) for (const o of [-.35, 0, .35]) { const c = Math.cos(o), n = Math.sin(o), q = height(x + (dx * c - dz * n) * t, z + (dx * n + dz * c) * t); mt = Math.max(mt, Math.min(.42, (q - eye) / t)); }
      const v = Math.min(w, 9) * 1.1 - block * 2.2 + mt * 22 - s * .5 - fr * 5 - d * .004; if (v > bs) { bs = v; best = [x, Math.floor(h) + 1, z, yaw]; }
    }
  }
  return best || [0, 100, 0, 0];
}
