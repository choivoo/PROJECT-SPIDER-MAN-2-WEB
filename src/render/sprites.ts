import * as THREE from 'three';
import { clamp, TAU } from '../core/util';

/** 아틀라스 셀 번호 (8x8, 셀당 128px). 방향성 있는 스프라이트는 +x 를 향한다. */
export const K = {
  ORB: 0, RICE: 1, NEEDLE: 2, STAR: 3, BIG: 4, RING: 5, VULCAN: 6, WAVE: 7,
  PLASMA: 8, GLOW: 9, SPARK: 10, PUFF1: 11, PUFF2: 12, FLAME: 13, PROP: 14, KUNAI: 15,
  HEX: 16, LASER: 17, SHARD: 18, RETICLE: 19, BAR: 20, SQUARE: 21, MISSILE: 22, CROSS: 23,
  I_P: 24, I_B: 25, I_H: 26, I_S: 27, I_1: 28, I_C: 29, RAIN: 30, DISC: 31,
} as const;
export const CELL_FILL = .62; // 탄 실루엣이 셀 반폭에서 차지하는 비율

type Px = [core: number, body: number, glow: number, alpha: number];
const s = (d: number, soft = .04) => clamp(.5 - d / soft); // d<0 이면 내부
const gauss = (d: number, w: number) => Math.exp(-(d * d) / (w * w));
const capsule = (x: number, y: number, hl: number, r: number) => Math.hypot(Math.max(Math.abs(x) - hl, 0), y) - r;
const F = CELL_FILL;
/** 부호 거리 함수로 "밝은 심지 + 색 테두리 + 어두운 외곽선 + 후광" 구조의 탄을 만든다 */
const shell = (d: number, thick: number): Px => [s(d + thick, .05), s(d, .03), d > 0 ? gauss(d - .06, .13) * .42 * (1 - s(d - .08)) : 0, s(d - .085, .05)];

function noise2(x: number, y: number) {
  const h = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return (h(ix, iy) * (1 - ux) + h(ix + 1, iy) * ux) * (1 - uy) + (h(ix, iy + 1) * (1 - ux) + h(ix + 1, iy + 1) * ux) * uy;
}
const fbm = (x: number, y: number) => noise2(x, y) * .5 + noise2(x * 2.1 + 7, y * 2.1) * .28 + noise2(x * 4.3, y * 4.3 + 3) * .15 + noise2(x * 8.7, y * 8.7) * .07;

const CELLS: Record<number, (x: number, y: number) => Px> = {
  [K.ORB]: (x, y) => shell(Math.hypot(x, y) - F, .3),
  [K.RICE]: (x, y) => shell((Math.hypot(x / F, y / (F * .52)) - 1) * F * .55, .15),
  [K.NEEDLE]: (x, y) => shell(capsule(x, y * (1 + .7 * Math.max(0, x)), F - .13, .15), .08),
  [K.STAR]: (x, y) => { const a = Math.atan2(y, x), r = Math.hypot(x, y); const k = TAU / 5; const m = Math.abs(((a % k) + k) % k - k / 2); return shell((r - F * (1.02 - m * .9)) * .8, .2); },
  [K.BIG]: (x, y) => { const r = Math.hypot(x, y); const p = shell(r - F, .1); const swirl = .5 + .5 * Math.sin(Math.atan2(y, x) * 3 + r * 14); const inner = s(r - F * .55, .1); return [inner, p[1] * (.45 + .55 * swirl), p[2] * 1.3, p[3]]; },
  [K.RING]: (x, y) => { const d = Math.abs(Math.hypot(x, y) - .82); return [gauss(d, .025), gauss(d, .06), gauss(d, .1), 0]; },
  [K.VULCAN]: (x, y) => { const d = capsule(x, y, F, .1); return [s(d + .05, .06) * (x > -.4 ? 1 : .6), s(d, .05), gauss(Math.max(d, 0), .14) * .7, 0]; },
  [K.WAVE]: (x, y) => { const r = Math.hypot(x + .55, y); const a = Math.abs(Math.atan2(y, x + .55)); const w = .15 * clamp(1 - a / 1.05); const d = Math.abs(r - 1.05) - w; return [s(d + w * .55, .06), s(d, .05) * (w > .003 ? 1 : 0), gauss(Math.max(d, 0), .12) * clamp(1 - a / 1.1), 0]; },
  [K.PLASMA]: (x, y) => { const r = Math.hypot(x, y); return [gauss(r, .26), gauss(r, .42), gauss(r, .6) * clamp((1 - r) * 4), 0]; },
  [K.GLOW]: (x, y) => { const r = Math.hypot(x, y); return [0, 0, Math.pow(clamp(1 - r), 2.2), 0]; },
  [K.SPARK]: (x, y) => { const w = .16 * clamp((x + 1) * .5); const v = gauss(y, w + .01) * clamp((1 - Math.abs(x)) * 2.4) * clamp((x + 1) * .6); return [v * v * .9, v, v * .4, 0]; },
  [K.PUFF1]: (x, y) => { const r = Math.hypot(x, y); const n = fbm(x * 2.4 + 5, y * 2.4 + 9); return [n, clamp((1 - r) * 1.7) * (.35 + n * 1.1), clamp((1 - r * 1.05) * 1.5), 0]; },
  [K.PUFF2]: (x, y) => { const r = Math.hypot(x, y); const n = fbm(x * 3.3 + 21, y * 3.3 + 2); return [n, clamp((1 - r) * 1.7) * (.25 + n * 1.3), clamp((1 - r * 1.05) * 1.5), 0]; },
  [K.FLAME]: (x, y) => { const t = (x + 1) / 2; const w = .42 * Math.pow(t, .7) * (t > .86 ? Math.sqrt(clamp((1 - t) / .14)) : 1) + .01; const v = gauss(y, w); const l = clamp(t * 1.2); return [gauss(y, w * .45) * l * l, v * l, v * l * .5, 0]; },
  [K.PROP]: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); const k = TAU / 3; const f = (((a % k) + k) % k) / k; const blade = Math.pow(f, 5) * s(r - .9, .06) * clamp(r * 3); const rim = gauss(Math.abs(r - .88), .03); return [blade * .35, blade * .7 + rim * .7, blade * .3 + rim * .5, blade * .12]; },
  [K.KUNAI]: (x, y) => shell((Math.abs(x) * .62 + Math.abs(y) * 1.5 - F * .62) * .62, .1),
  [K.HEX]: (x, y) => { const h = (px: number, py: number) => Math.max(Math.abs(px) * .866 + Math.abs(py) * .5, Math.abs(py)); const d = h(x, y); const e = gauss(Math.abs(d - .84), .03); let gx = x * 4.2, gy = y * 4.2 / .866; const row = Math.round(gy); gx -= (row & 1) * .5; gx -= Math.round(gx); gy -= row; const c = gauss(Math.abs(h(gy * .866, gx) - .46), .05) * s(d - .84, .02); return [e * .6, e + c * .35, (e + c) * .3 + s(d - .84, .02) * Math.pow(d, 3) * .5, 0]; },
  [K.LASER]: (_x, y) => { const v = Math.abs(y); return [gauss(v, .2), gauss(v, .42), gauss(v, .62) * clamp((1 - v) * 5) * .6, 0]; },
  [K.SHARD]: (x, y) => { const d = Math.max(y * .8 - x * .5 - .3, -y - .4, x * .9 + y * .3 - .5); return [s(d + .25, .2) * .5, s(d, .05), 0, s(d, .05) * .9]; },
  [K.RETICLE]: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); const q = Math.abs(Math.sin(a * 2)); const v = gauss(Math.abs(r - .72), .035) * (q > .45 ? 1 : 0) + (gauss(y, .025) * (Math.abs(x) > .6 && Math.abs(x) < .96 ? 1 : 0) + gauss(x, .025) * (Math.abs(y) > .6 && Math.abs(y) < .96 ? 1 : 0)); return [v * .5, v, v * .4, 0]; },
  [K.BAR]: (x, y) => { const sk = x - y * .35; const d = Math.max(Math.abs(sk) - .62, Math.abs(y) - .34); const inn = Math.max(Math.abs(sk) - .48, Math.abs(y) - .2); return [s(Math.abs(inn) - .02, .04) * .5 + clamp(y * 1.6) * s(inn, .03) * .5, s(d, .03) * (.7 + y * .5), gauss(Math.max(d, 0), .14) * .5, s(d - .06, .03)]; },
  [K.SQUARE]: (x, y) => { const d = Math.max(Math.abs(x), Math.abs(y)) - .7; return [0, s(d, .04), 0, s(d, .04)]; },
  [K.MISSILE]: (x, y) => { const body = capsule(x - .05, y, .4, .13); const fin = Math.max(Math.abs(x + .42) - .14, Math.abs(y) - .3 + (x + .42) * .5); const d = Math.min(body, fin); return [s(Math.max(body + .05, -(x - .2)), .05), s(d, .04), gauss(Math.max(d, 0), .1) * .3, s(d - .05, .04)]; },
  [K.CROSS]: (x, y) => { const v = gauss(y, .03 + .05 * clamp(1 - Math.abs(x) * 1.4)) * clamp(1 - Math.abs(x)) + gauss(x, .03 + .05 * clamp(1 - Math.abs(y) * 1.4)) * clamp(1 - Math.abs(y)); return [v * v, v, gauss(Math.hypot(x, y), .4) * .4, 0]; },
  [K.RAIN]: (x, y) => { const v = gauss(y, .1) * clamp((1 - Math.abs(x)) * 2); return [v * .2, v, 0, 0]; },
  [K.DISC]: (x, y) => { const d = Math.hypot(x, y) - .9; return [0, 0, gauss(Math.abs(d), .08) * .3, s(d, .04)]; },
};
const ITEMS: [number, string][] = [[K.I_P, 'P'], [K.I_B, 'B'], [K.I_H, 'H'], [K.I_S, 'S'], [K.I_1, '1'], [K.I_C, 'C']];

const CS = 128, GRID = 8;
export function makeAtlas(): THREE.Texture {
  const size = CS * GRID, data = new Uint8Array(size * size * 4);
  for (const key in CELLS) {
    const idx = +key, cx = (idx % GRID) * CS, cy = Math.floor(idx / GRID) * CS, fn = CELLS[idx];
    for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
      const p = fn(((i + .5) / CS) * 2 - 1, ((j + .5) / CS) * 2 - 1), o = ((cy + j) * size + cx + i) * 4;
      const edge = idx === K.LASER ? 1 : clamp(Math.min(i, CS - 1 - i, j, CS - 1 - j) / 3);
      for (let c = 0; c < 4; c++) data[o + c] = clamp(p[c]) * 255 * edge;
    }
  }
  // 아이템 캡슐: 캔버스 글자를 마스크로 변환
  const cv = document.createElement('canvas'); cv.width = cv.height = CS; const g = cv.getContext('2d', { willReadFrequently: true })!;
  for (const [idx, ch] of ITEMS) {
    g.clearRect(0, 0, CS, CS); g.fillStyle = '#fff'; g.font = `400 ${CS * .52}px "Saira Stencil One", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, CS / 2, CS / 2 + 3);
    const im = g.getImageData(0, 0, CS, CS).data; const cx = (idx % GRID) * CS, cy = Math.floor(idx / GRID) * CS;
    for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
      const x = ((i + .5) / CS) * 2 - 1, y = ((j + .5) / CS) * 2 - 1, r = Math.max(Math.abs(x) * .866 + Math.abs(y) * .5, Math.abs(y));
      const d = r - .66, o = ((cy + j) * size + cx + i) * 4, t = im[((CS - 1 - j) * CS + i) * 4 + 3] / 255; const rim = gauss(Math.abs(d + .06), .035);
      data[o] = clamp(t + rim * .5) * 255; data[o + 1] = clamp(s(d, .03) * (.32 + rim * .7) * (1 - t)) * 255; data[o + 2] = clamp(gauss(Math.max(d, 0), .13) * .6) * (r < .96 ? 1 : 0) * 255; data[o + 3] = s(d - .03, .03) * 235;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 2; tex.needsUpdate = true;
  return tex;
}

export const GLYPHS = '0123456789+-x.%!ABCDEFGHIJKLMNOPQRSTUVWXYZ ';
export function makeGlyphs(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.font = '700 48px Galmuri11, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (let i = 0; i < GLYPHS.length; i++) { const x = (i % 8) * 64 + 32, y = Math.floor(i / 8) * 64 + 32; g.fillStyle = '#f00'; g.fillText(GLYPHS[i], x, y); }
  const im = g.getImageData(0, 0, 512, 512), out = new Uint8Array(512 * 512 * 4);
  const a = (x: number, y: number) => (x < 0 || y < 0 || x > 511 || y > 511 ? 0 : im.data[(y * 512 + x) * 4 + 3]);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const o = ((511 - y) * 512 + x) * 4; let m = 0; for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) m = Math.max(m, a(x + i, y + j)); const v = a(x, y); out[o] = v * .25; out[o + 1] = v; out[o + 3] = m; }
  const t = new THREE.DataTexture(out, 512, 512, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

const VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; uniform float uGrid; uniform float uFlip;
varying vec2 vUv; varying vec4 vCol; varying float vGlow; varying float vK;
void main(){ vK = iB.z; vec2 p = position.xy; float c = cos(iA.w), s = sin(iA.w); vec2 q = p * iB.xy; q = vec2(q.x*c - q.y*s, q.x*s + q.y*c);
  float cx = mod(iB.z, uGrid), cy = floor(iB.z / uGrid); vec2 u = (p * .5 + .5) * (1. - 2./128.) + 1./128.; if (uFlip > .5) cy = uGrid - 1. - cy;
  vUv = (vec2(cx, cy) + u) / uGrid; vCol = iC; vGlow = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(q, 0.), 1.); }`;
const FS = /* glsl */`
uniform sampler2D uTex; uniform float uFlip, uGrid; varying vec2 vUv; varying vec4 vCol; varying float vGlow; varying float vK;
void main(){ vec4 t = texture2D(uTex, vUv);
  if (uFlip < .5 && uGrid > 7.5 && (abs(vK - ${K.PUFF1}.) < .5 || abs(vK - ${K.PUFF2}.) < .5)) { float m = t.b * smoothstep(.12, .55, t.g); vec3 h = mix(vCol.rgb, vec3(1.5, 1.2, .8), smoothstep(.55, 1.1, t.g)) * m; gl_FragColor = vec4(h, m * .35) * vCol.a; return; }
  vec3 c = vCol.rgb * (t.g + t.b * vGlow) + vec3(t.r) * (.55 + .5 * vGlow) * mix(vec3(1.), vCol.rgb, .12); gl_FragColor = vec4(c, t.a) * vCol.a; }`;

export class SpriteBatch {
  mesh: THREE.Mesh; private a: Float32Array; private b: THREE.InstancedInterleavedBuffer; private geo: THREE.InstancedBufferGeometry; n = 0;
  constructor(tex: THREE.Texture, private cap: number, order: number, opt: { grid?: number; flip?: boolean; depth?: boolean } = {}) {
    this.a = new Float32Array(cap * 12); this.b = new THREE.InstancedInterleavedBuffer(this.a, 12, 1); this.b.setUsage(THREE.DynamicDrawUsage);
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.b, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.b, 4, 8));
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uTex: { value: tex }, uGrid: { value: opt.grid ?? 8 }, uFlip: { value: opt.flip ? 1 : 0 } }, transparent: true, depthTest: !!opt.depth, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  begin() { this.n = 0; }
  /** w,h 는 반폭. glow 는 후광 세기 */
  add(k: number, x: number, y: number, z: number, rot: number, w: number, h: number, r: number, g: number, b: number, a = 1, glow = 1) {
    if (this.n >= this.cap) return; const o = this.n++ * 12, d = this.a;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = rot; d[o + 4] = w; d[o + 5] = h; d[o + 6] = k; d[o + 7] = glow; d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = a;
  }
  text(str: string, x: number, y: number, z: number, size: number, c: readonly number[], a = 1) {
    const st = size * 1.05; let px = x - ((str.length - 1) * st) / 2;
    for (const ch of str) { const i = GLYPHS.indexOf(ch); if (i >= 0 && ch !== ' ') this.add(i, px, y, z, 0, size, size, c[0], c[1], c[2], a, 0); px += st; }
  }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.b.clearUpdateRanges(); this.b.addUpdateRange(0, this.n * 12); this.b.needsUpdate = true; } }
}

/* ───────── GPU 파티클: 생성값만 올리고 궤적은 셰이더가 계산 ───────── */
const PVS = /* glsl */`
attribute vec4 iP; attribute vec4 iV; attribute vec4 iS; attribute vec4 iC; uniform float uTime;
varying vec2 vUv; varying vec4 vCol; varying float vT; varying float vK;
void main(){ float age = uTime - iV.w, life = iS.z, t = age / life; vT = t; float k = floor(iS.w), drag = fract(iS.w) * 10.; vK = k;
  if (t < 0. || t >= 1. || life <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float tr = drag > .01 ? (1. - exp(-drag * age)) / drag : age; vec3 c = iP.xyz + iV.xyz * tr; float sz = mix(iS.x, iS.y, 1. - (1. - t) * (1. - t)); vec2 p = position.xy;
  vec2 q; if (k == ${K.SPARK}. || k == ${K.RAIN}.) { vec2 d = normalize(iV.xy + vec2(1e-4)); float sp = length(iV.xy) * exp(-drag * age); vec2 l = p * vec2(sz * (1. + sp * .16), sz * .32); q = vec2(l.x*d.x - l.y*d.y, l.x*d.y + l.y*d.x); }
  else { float a = iP.w * 6.2831 + age * (iP.w - .5) * 5.; float cs = cos(a), sn = sin(a); q = vec2(p.x*cs - p.y*sn, p.x*sn + p.y*cs) * sz; }
  vUv = (vec2(mod(k, 8.), floor(k / 8.)) + (p * .5 + .5) * .984 + .008) / 8.; vCol = iC; gl_Position = projectionMatrix * viewMatrix * vec4(c + vec3(q, 0.), 1.); }`;
const PFS = /* glsl */`
uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol; varying float vT; varying float vK;
void main(){ vec4 x = texture2D(uTex, vUv);
  if (abs(vK - ${K.PUFF1}.) < .5 || abs(vK - ${K.PUFF2}.) < .5) { float er = mix(-.05, 1.05, vT * vT * .6 + vT * .4); float m = smoothstep(er, er + .3, x.g * (1.15 - vT * .3)) * x.b; float h = clamp(x.g * 1.35 - vT * 1.25 + .12, 0., 1.);
    vec3 hot = mix(vCol.rgb * .9, vec3(1.4, 1.12, .72), smoothstep(.4, .95, h)); vec3 cool = vCol.rgb * vec3(.10, .085, .10); vec3 c = mix(cool, hot * vCol.a, smoothstep(0., .4, h)); float al = m * mix(.55, .85, 1. - vT); gl_FragColor = vec4(c * m, al); return; }
  float f = (1. - vT); f = abs(vK - ${K.RING}.) < .5 ? f * f : f; vec3 c = vCol.rgb * (x.g + x.b) + vec3(x.r) * f; gl_FragColor = vec4(c, x.a) * f * vCol.a; }`;

export class Particles {
  mesh: THREE.Mesh; time = 0; private a: Float32Array; private b: THREE.InstancedInterleavedBuffer; private head = 0; private lo = 1e9; private hi = -1; density = 1;
  private mat: THREE.ShaderMaterial;
  constructor(tex: THREE.Texture, private cap: number, order: number) {
    this.a = new Float32Array(cap * 16); this.b = new THREE.InstancedInterleavedBuffer(this.a, 16, 1); this.b.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iP', 'iV', 'iS', 'iC'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.b, 4, i * 4))); g.instanceCount = cap;
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uTex: { value: tex }, uTime: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  emit(k: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, s0: number, s1: number, life: number, r: number, g: number, b: number, a = 1, drag = 0) {
    const i = this.head; this.head = (i + 1) % this.cap; const o = i * 16, d = this.a;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = Math.random(); d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = this.time;
    d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = life; d[o + 11] = k + clamp(drag / 10, 0, .99); d[o + 12] = r; d[o + 13] = g; d[o + 14] = b; d[o + 15] = a;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  count(n: number) { const v = n * this.density; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  update(dt: number) { this.time += dt; }
  flush() { this.mat.uniforms.uTime.value = this.time; if (this.hi >= 0) { this.b.clearUpdateRanges(); this.b.addUpdateRange(this.lo * 16, (this.hi - this.lo + 1) * 16); this.b.needsUpdate = true; this.lo = 1e9; this.hi = -1; } }
  clear() { this.a.fill(0); this.lo = 0; this.hi = this.cap - 1; }
}
