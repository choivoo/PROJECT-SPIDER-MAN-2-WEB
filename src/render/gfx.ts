import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { clamp, damp, rnd } from '../core/util';
import { makeAtlas, makeGlyphs, Particles, SpriteBatch } from './sprites';
import { ModelBatches } from './batch';

export const W = 18, H = 30; // 전투 평면 크기 (논리 단위)
export type Quality = 'min' | 'low' | 'mid' | 'high';
/** 화질 단계. min 은 그래픽 가속이 없는 기기를 위한 자동 전용 단계 */
const TIER: Record<Quality, { dpr: number; px: number; msaa: number; bloom: number; shift: number; fx: number }> = {
  min: { dpr: 1, px: .24e6, msaa: 0, bloom: 3, shift: 2, fx: .3 }, low: { dpr: 1, px: .75e6, msaa: 0, bloom: 4, shift: 2, fx: .45 }, mid: { dpr: 1.5, px: 1.6e6, msaa: 2, bloom: 5, shift: 1, fx: .75 }, high: { dpr: 2, px: 3.2e6, msaa: 4, bloom: 5, shift: 1, fx: 1 },
};

const V = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const DOWN = `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th;
void main(){ vec3 c = texture2D(t, vUv).rgb * 4.; c += texture2D(t, vUv + px*vec2(-1.,-1.)).rgb + texture2D(t, vUv + px*vec2(1.,-1.)).rgb + texture2D(t, vUv + px*vec2(-1.,1.)).rgb + texture2D(t, vUv + px).rgb; c /= 8.; c = min(c, vec3(6.));
 if (th > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th, th + .9, l); } gl_FragColor = vec4(c, 1.); }`;
const UP = `varying vec2 vUv; uniform sampler2D t; uniform sampler2D base; uniform vec2 px; uniform float k;
void main(){ vec3 c = texture2D(t, vUv + px*vec2(-1.,0.)).rgb + texture2D(t, vUv + px*vec2(1.,0.)).rgb + texture2D(t, vUv + px*vec2(0.,1.)).rgb + texture2D(t, vUv + px*vec2(0.,-1.)).rgb;
 c = c * 2. + texture2D(t, vUv + px*vec2(-1.,1.)*.5).rgb + texture2D(t, vUv + px*vec2(1.,1.)*.5).rgb + texture2D(t, vUv + px*vec2(1.,-1.)*.5).rgb + texture2D(t, vUv + px*vec2(-1.,-1.)*.5).rgb;
 gl_FragColor = vec4(texture2D(base, vUv).rgb + c / 12. * k, 1.); }`;
const COMP = `varying vec2 vUv; uniform sampler2D t; uniform sampler2D tb; uniform float bloom, asp, ab, warp, vig, scan, time, desat, fade, invert; uniform vec4 shock[4]; uniform vec4 hole; uniform vec4 flash; uniform vec3 grade; uniform vec2 res;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
void main(){ vec2 u = vUv; vec2 a = vec2(asp, 1.);
 for (int i = 0; i < 4; i++) { vec4 s = shock[i]; if (s.w > 0.) { vec2 d = (u - s.xy) * a; float r = length(d); float e = (r - s.z) / .06; u -= d / max(r, .001) / a * exp(-e*e) * s.w; } }
 float dark = 1.;
 if (hole.w > 0.) { vec2 d = (u - hole.xy) * a; float r = length(d) + 1e-4; float k = hole.z * hole.z / r; u -= d / r / a * k * hole.w; dark = mix(1., smoothstep(hole.z * .82, hole.z * 1.02, r), clamp(hole.w * 1.5, 0., 1.)); }
 vec2 c = u - .5; vec3 col;
 if (warp > .002) { col = vec3(0.); for (int i = 0; i < 6; i++) { float f = 1. - warp * float(i) / 6. * .28; col += texture2D(t, .5 + c * f).rgb; } col /= 6.; }
 else if (ab > .0002) { col = vec3(texture2D(t, u + c * ab).r, texture2D(t, u).g, texture2D(t, u - c * ab).b); }
 else col = texture2D(t, u).rgb;
 col += texture2D(tb, u).rgb * bloom; col *= dark;
 float l = dot(col, vec3(.3, .55, .15)); col = mix(col, vec3(l) * vec3(.85, 1., 1.15), desat);
 col = aces(col * grade); col = mix(col, 1. - col, invert);
 col *= 1. - vig * dot(c, c) * 1.6;
 col = mix(col, flash.rgb, flash.a); col = pow(col, vec3(1./2.2));
 if (scan > 0.) { float ln = sin(vUv.y * res.y * 1.5708) * .5 + .5; col *= 1. - scan * .28 * ln; float m = mod(floor(vUv.x * res.x), 3.); col *= 1. + scan * .1 * vec3(m == 0. ? 1. : -.5, m == 1. ? 1. : -.5, m == 2. ? 1. : -.5); }
 float n = fract(sin(dot(vUv * res + fract(time) * 61., vec2(12.9898, 78.233))) * 43758.5453); col += (n - .5) * .022;
 gl_FragColor = vec4(col * fade, 1.); }`;

const mk = (fs: string, uniforms: Record<string, unknown>) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, blending: THREE.NoBlending });
interface Shock { x: number; y: number; r: number; v: number; a: number; life: number; t: number }

export class Gfx {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(34, 1, 1, 900);
  atlas: THREE.Texture; under: SpriteBatch; over: SpriteBatch; text: SpriteBatch; fx: Particles; models: ModelBatches;
  quality: Quality = 'high'; software = false; pr = 1; w = 1; h = 1; wide = false;
  private rt: THREE.WebGLRenderTarget; private downs: THREE.WebGLRenderTarget[] = []; private ups: THREE.WebGLRenderTarget[] = []; private quad = new FullScreenQuad();
  private mDown = mk(DOWN, { t: null, px: new THREE.Vector2(), th: 0 }); private mUp = mk(UP, { t: null, base: null, px: new THREE.Vector2(), k: 1 });
  mComp = mk(COMP, { t: null, tb: null, bloom: .8, asp: 1, ab: 0, warp: 0, vig: .55, scan: 0, time: 0, desat: 0, fade: 1, invert: 0, shock: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)), hole: new THREE.Vector4(0, 0, 0, 0), flash: new THREE.Vector4(1, 1, 1, 0), grade: new THREE.Vector3(1, 1, 1), res: new THREE.Vector2() });
  private shocks: Shock[] = [];
  // 카메라 연출 상태
  dist = 60; cy = 0; tilt = .36; camX = 0; camXT = 0; roll = 0; shake = 0; shakeMul = 1; warp = 0; warpT = 0; flashA = 0; flashC = new THREE.Color(1, 1, 1); ab = 0; bloom = .8; crt = 0;
  hole = { x: 0, y: 0, z: 0, r: 0, s: 0 }; desat = 0; fade = 1; fadeT = 1; invert = 0; zoom = 1; zoomT = 1; orbit = 0; orbitT = 0; viewTop = H / 2; viewBottom = -H / 2; viewHalfW = W / 2;
  grade = new THREE.Vector3(1, 1, 1);

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    const gl = this.renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.software = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    this.renderer.autoClear = true; this.renderer.info.autoReset = false; this.renderer.setClearColor(0x000000, 1);
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.atlas = makeAtlas(); this.under = new SpriteBatch(this.atlas, 3000, 20); this.fx = new Particles(this.atlas, 5000, 30); this.over = new SpriteBatch(this.atlas, 3600, 40); this.text = new SpriteBatch(makeGlyphs(), 600, 50, { grid: 8, flip: true });
    this.models = new ModelBatches(this.scene);
    this.scene.add(this.under.mesh, this.fx.mesh, this.over.mesh, this.text.mesh);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  }

  setQuality(q: Quality) { this.quality = q; this.resize(); this.fx.density = TIER[q].fx; }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight); this.w = w; this.h = h;
    const dpr = devicePixelRatio || 1, T = TIER[this.quality];
    const pr = Math.min(dpr, T.dpr, Math.sqrt(T.px / (w * h))); this.pr = pr;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    const pw = Math.max(2, Math.floor(w * pr)), ph = Math.max(2, Math.floor(h * pr));
    this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: T.msaa, depthBuffer: true });
    [...this.downs, ...this.ups].forEach(r => r.dispose()); this.downs = []; this.ups = [];
    const n = T.bloom; let bw = pw >> T.shift, bh = ph >> T.shift;
    for (let i = 0; i < n; i++) { const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.downs.push(new THREE.WebGLRenderTarget(Math.max(1, bw), Math.max(1, bh), o)); if (i < n - 1) this.ups.push(new THREE.WebGLRenderTarget(Math.max(1, bw), Math.max(1, bh), o)); bw >>= 1; bh >>= 1; }
    (this.mComp.uniforms.res.value as THREE.Vector2).set(w, h); this.mComp.uniforms.asp.value = w / h;
    this.fit();
  }

  /** 전투 영역이 화면에 꼭 들어오도록 카메라 거리와 중심을 계산 */
  fit() {
    const asp = this.w / this.h; this.wide = asp > .78; const cam = this.camera; cam.aspect = asp; cam.updateProjectionMatrix();
    const mx = this.wide ? 0 : .012, mt = this.wide ? .03 : .02, mb = this.wide ? .03 : .02; const v = new THREE.Vector3();
    const test = (d: number) => { let cy = 0, r = { l: 0, t: 0, b: 0 }; for (let i = 0; i < 6; i++) { this.place(d, cy, 0, this.tilt); const p = (x: number, y: number) => { v.set(x, y, 0).project(cam); return v; }; const t = p(0, H / 2).y, b = p(0, -H / 2).y, l = Math.abs(p(W / 2, -H / 2).x); r = { l, t, b }; const tc = asp < .5 ? .5 : .5; const want = (1 - mt + (-1 + mb)) * tc; cy += ((t + b) / 2 - want) * H / (t - b); } return { cy, ok: r.l <= 1 - mx && r.t <= 1 - mt + .001 && r.b >= -1 + mb - .001 }; };
    let lo = 20, hi = 200; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (test(m).ok) hi = m; else lo = m; }
    this.dist = hi; this.cy = test(hi).cy; this.place(this.dist, this.cy, 0, this.tilt);
    const a = this.ray(0, 1), b = this.ray(0, -1), c = this.ray(1, 0); this.viewTop = Math.min(a.y, H); this.viewBottom = b.y; this.viewHalfW = c.x;
  }
  private place(d: number, cy: number, cx: number, tilt: number, orb = 0) {
    const c = this.camera; c.position.set(cx + Math.sin(orb) * d * .5, cy - Math.sin(tilt) * d, Math.cos(tilt) * d); c.up.set(0, 1, 0); c.lookAt(cx * .55, cy, 0); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
  }
  /** NDC → z 평면 위 좌표 */
  ray(nx: number, ny: number, z = 0, out = new THREE.Vector3()) { const c = this.camera; out.set(nx, ny, .5).unproject(c).sub(c.position); const t = (z - c.position.z) / out.z; return out.multiplyScalar(t).add(c.position); }
  screenToPlane(px: number, py: number) { return this.ray((px / this.w) * 2 - 1, 1 - (py / this.h) * 2); }
  /** 임의 깊이의 점을 전투 평면 위의 논리 좌표로 투영 (지상 유닛 판정용) */
  toPlane(p: THREE.Vector3, out: { x: number; y: number }) { const c = this.camera.position; const t = c.z / (c.z - p.z); out.x = c.x + (p.x - c.x) * t; out.y = c.y + (p.y - c.y) * t; return t; }
  private pv = new THREE.Vector3();
  project(x: number, y: number, z = 0) { this.pv.set(x, y, z).project(this.camera); return { x: this.pv.x * .5 + .5, y: this.pv.y * .5 + .5 }; }
  /** 플레이 평면에서 화면 1px 이 몇 단위인지 */
  unitsPerPx() { const a = this.ray(0, 0), b = this.ray(2 / this.w, 0); return b.x - a.x; }

  addShock(x: number, y: number, a = .03, v = 1, life = .6) { if (this.shocks.length >= 4) this.shocks.shift(); this.shocks.push({ x, y, r: 0, v, a, life, t: 0 }); }
  flash(a: number, color = 0xffffff) { this.flashA = Math.max(this.flashA, a); this.flashC.set(color); }
  addShake(v: number) { this.shake = Math.min(1.6, Math.max(this.shake, v)); }

  update(dt: number, real: number) {
    this.camX = damp(this.camX, this.camXT, 4, real); this.warp = damp(this.warp, this.warpT, 5, real); this.fade = damp(this.fade, this.fadeT, 7, real); this.zoom = damp(this.zoom, this.zoomT, 3, real); this.orbit = damp(this.orbit, this.orbitT, 2.5, real);
    this.shake = Math.max(0, this.shake - real * (1.2 + this.shake * 2)); this.flashA = Math.max(0, this.flashA - real * 2.6); this.ab = damp(this.ab, 0, 5, real);
    const sh = this.shake * this.shake * this.shakeMul * .55; const sx = rnd(-sh, sh), sy = rnd(-sh, sh);
    this.place(this.dist * this.zoom, this.cy, this.camX, this.tilt + this.orbit, 0); const c = this.camera; c.position.x += sx; c.position.y += sy; c.rotateZ(this.roll + rnd(-sh, sh) * .012); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    const u = this.mComp.uniforms; u.time.value += real; const arr = u.shock.value as THREE.Vector4[]; for (const s of this.shocks) { s.t += dt; s.r = s.v * (1 - Math.pow(1 - s.t / s.life, 2)); } this.shocks = this.shocks.filter(s => s.t < s.life);
    for (let i = 0; i < 4; i++) { const s = this.shocks[i]; if (s) { const p = this.project(s.x, s.y); arr[i].set(p.x, p.y, s.r, s.a * (1 - s.t / s.life)); } else arr[i].w = 0; }
    const hv = u.hole.value as THREE.Vector4; if (this.hole.s > .001) { const p = this.project(this.hole.x, this.hole.y, this.hole.z), q = this.project(this.hole.x, this.hole.y + this.hole.r, this.hole.z); hv.set(p.x, p.y, Math.abs(q.y - p.y), this.hole.s); } else hv.w = 0;
    (u.flash.value as THREE.Vector4).set(this.flashC.r, this.flashC.g, this.flashC.b, clamp(this.flashA)); u.ab.value = this.ab; u.warp.value = this.warp; u.desat.value = this.desat; u.fade.value = this.fade; u.invert.value = this.invert; u.bloom.value = this.bloom; u.scan.value = this.crt; (u.grade.value as THREE.Vector3).copy(this.grade);
  }

  render(pre?: (r: THREE.WebGLRenderer) => void) {
    const r = this.renderer; r.info.reset(); this.fx.flush(); pre?.(r);
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera);
    const q = this.quad; let src = this.rt.texture, sw = this.rt.width, sh = this.rt.height;
    const pass = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) => { q.material = m; r.setRenderTarget(t); q.render(r); };
    this.downs.forEach((d, i) => { const u = this.mDown.uniforms; u.t.value = src; (u.px.value as THREE.Vector2).set(1 / sw, 1 / sh); u.th.value = i === 0 ? .92 : 0; pass(this.mDown, d); src = d.texture; sw = d.width; sh = d.height; });
    for (let i = this.ups.length - 1; i >= 0; i--) { const u = this.mUp.uniforms; u.t.value = src; u.base.value = this.downs[i].texture; (u.px.value as THREE.Vector2).set(1 / sw, 1 / sh); u.k.value = .95; pass(this.mUp, this.ups[i]); src = this.ups[i].texture; sw = this.ups[i].width; sh = this.ups[i].height; }
    const u = this.mComp.uniforms; u.t.value = this.rt.texture; u.tb.value = src; pass(this.mComp, null);
  }
}
