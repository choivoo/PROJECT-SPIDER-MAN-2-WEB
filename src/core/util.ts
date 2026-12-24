export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 프레임레이트에 독립적인 감쇠 보간 */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrapAng = (a: number) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOut = (t: number) => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOutBack = (t: number) => { t = clamp(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };

export class Rng {
  private s: number;
  constructor(seed = (Math.random() * 1e9) | 0) { this.s = seed | 0; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
  shuffle<T>(arr: T[]): T[] { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
}
export const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

export const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');
export const pad = (n: number, w: number) => String(Math.floor(n)).padStart(w, '0');

/** 점과 선분 사이 거리 제곱 */
export function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay; const l = dx * dx + dy * dy;
  const t = l > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l) : 0;
  const ex = px - (ax + dx * t), ey = py - (ay + dy * t); return ex * ex + ey * ey;
}

/** 제너레이터 기반 스크립트: 숫자를 yield 하면 그만큼 대기, 함수를 yield 하면 참이 될 때까지 대기 */
export type Wait = number | (() => boolean);
export type Script = Generator<Wait, void, unknown>;
export class Co {
  private wait: Wait = 0; done = false;
  constructor(private g: Script) {}
  update(dt: number) {
    if (this.done) return;
    if (typeof this.wait === 'function') { if (!this.wait()) return; this.wait = 0; }
    else this.wait -= dt;
    let guard = 0;
    while (typeof this.wait === 'number' && this.wait <= 0 && guard++ < 500) {
      const r = this.g.next();
      if (r.done) { this.done = true; return; }
      if (typeof r.value === 'function') { if (r.value()) this.wait = 0; else { this.wait = r.value; return; } }
      else this.wait += r.value;
    }
  }
}
