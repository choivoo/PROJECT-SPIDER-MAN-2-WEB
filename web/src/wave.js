// 파도 표면. 블렌더판 WaveField 와 같은 함수이며, 결과가 같은지 tests/ 에서 확인합니다.
//   q = (x - curl) / 파도높이 : 말리는 지점에서의 거리,  s : 0 = 골, 1 = 마루
//   좌표: X = 진행 방향, -Y = 해변 쪽, Z = 위
import data from './shapes.json' with { type: 'json' };

export const Q0 = -14, Q1 = 26, NQ = 1000;
const CTRL = 17, CH = 6;                         // 채널: y, z, 거품, 빛남, 울퉁불퉁, 그늘
const FACE_T0 = 3.9, FACE_T1 = 9.2;

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  const n = xs.length - 1;
  if (x >= xs[n]) return ys[n];
  let i = 0;
  while (x > xs[i + 1]) i++;
  return ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]);
}

export class WaveField {
  constructor(gridS = 112) {
    this.gridS = gridS;
    const K = data.keys.length, kq = data.keys.map(k => k[1]);
    const key = data.keys.map(([n]) => {
      const a = new Float64Array(CTRL * CH);
      for (let c = 0; c < CTRL; c++) {
        a[c * CH] = -data.shapes[n][c][0];
        a[c * CH + 1] = data.shapes[n][c][1];
        a[c * CH + 2] = data.foam[n][c];
        a[c * CH + 3] = data.glow[n][c];
        a[c * CH + 4] = data.rough[n][c];
        a[c * CH + 5] = data.shade[n][c];
      }
      return a;
    });
    // 비균일 간격 중앙차분 기울기 (numpy.gradient 와 동일)
    const slope = key.map((_, i) => {
      const a = new Float64Array(CTRL * CH);
      if (i === 0 || i === K - 1) return a;
      const h0 = kq[i] - kq[i - 1], h1 = kq[i + 1] - kq[i];
      for (let j = 0; j < a.length; j++)
        a[j] = (h0 * h0 * key[i + 1][j] + (h1 * h1 - h0 * h0) * key[i][j] - h1 * h1 * key[i - 1][j]) / (h0 * h1 * (h0 + h1));
      return a;
    });
    const ctrl = new Float64Array(NQ * CTRL * CH);
    for (let r = 0; r < NQ; r++) {
      const q = clamp(Q0 + (Q1 - Q0) * r / (NQ - 1), kq[0], kq[K - 1]);
      let i = 0;
      while (i < K - 2 && q >= kq[i + 1]) i++;
      const d = kq[i + 1] - kq[i], t = (q - kq[i]) / d, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = (t3 - 2 * t2 + t) * d, c = 3 * t2 - 2 * t3, e = (t3 - t2) * d;
      for (let j = 0; j < CTRL * CH; j++) {
        let v = a * key[i][j] + b * slope[i][j] + c * key[i + 1][j] + e * slope[i + 1][j];
        if (j % CH >= 2) v = clamp(v);
        ctrl[r * CTRL * CH + j] = v;
      }
    }
    // 단면 방향 정점 배치: 파도 면과 립에 몰아주기
    const dt = [0, 2, 3, 4, 5, 8, 9, 11, 12, 14, 16], dw = [2, 3, 5, 8, 11, 12, 16, 16, 9, 4, 2];
    const N = 2000, fine = [], cum = [];
    let acc = 0;
    for (let i = 0; i < N; i++) { const f = 16 * i / (N - 1); fine.push(f); cum.push(acc += interp(f, dt, dw)); }
    const c0 = cum[0], c1 = cum[N - 1];
    for (let i = 0; i < N; i++) cum[i] = (cum[i] - c0) / (c1 - c0);
    this.ts = new Float64Array(gridS);
    for (let i = 0; i < gridS; i++) this.ts[i] = interp(i / (gridS - 1), cum, fine);

    this.table = new Float32Array(NQ * gridS * CH);
    this.arc = new Float32Array(NQ * gridS);     // 단면을 따라간 거리 (물결 무늬용)
    for (let k = 0; k < gridS; k++) {
      const i = Math.min(Math.floor(this.ts[k]), CTRL - 2), f = this.ts[k] - i;
      const w = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
      for (let r = 0; r < NQ; r++) for (let c = 0; c < CH; c++) {
        let v = 0;
        for (let m = 0; m < 4; m++) v += w[m] * ctrl[(r * CTRL + clamp(i + m - 1, 0, CTRL - 1)) * CH + c];
        this.table[(r * gridS + k) * CH + c] = v;
      }
    }
    for (let r = 0; r < NQ; r++) for (let k = 1; k < gridS; k++) {
      const a = (r * gridS + k - 1) * CH, b = a + CH, T = this.table;
      this.arc[r * gridS + k] = this.arc[r * gridS + k - 1] + Math.hypot(T[b] - T[a], T[b + 1] - T[a + 1]);
    }
    this._grid = Array.from({ length: gridS }, (_, i) => i);
    this._tsArr = Array.from(this.ts);
    this._buildSmax();
  }

  // 서퍼가 올라갈 수 있는 최대 높이: 면이 뒤집히기 직전까지
  _buildSmax() {
    const n = 120, first = new Float64Array(NQ), y = new Float64Array(n), z = new Float64Array(n), o = [0, 0, 0, 0, 0, 0];
    for (let r = 0; r < NQ; r++) {
      const q = Q0 + (Q1 - Q0) * r / (NQ - 1);
      for (let i = 0; i < n; i++) { this.sample(q, i / (n - 1), 1, o, true); y[i] = o[0]; z[i] = o[1]; }
      first[r] = 1;
      for (let i = 0; i < n; i++) {
        const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1), dy = (y[b] - y[a]) / (b - a), dz = (z[b] - z[a]) / (b - a);
        if (i / (n - 1) > .25 && dy < .1 * Math.hypot(dy, dz)) { first[r] = i / (n - 1); break; }
      }
    }
    this.smaxTable = new Float64Array(NQ);
    for (let r = 0; r < NQ; r++) {
      let a = 0;
      for (let k = -12; k <= 12; k++) a += first[clamp(r + k, 0, NQ - 1)];
      this.smaxTable[r] = a / 25;
    }
  }

  smax(q) {
    const f = clamp((q - Q0) / (Q1 - Q0) * (NQ - 1), 0, NQ - 1.001), i = Math.floor(f);
    return lerp(this.smaxTable[i], this.smaxTable[i + 1], f - i);
  }

  // 결과: [y, z, 거품, 빛남, 울퉁불퉁, 그늘]. y, z 는 미터
  sample(q, s, height, out, nearestQ = false) {
    const G = this.gridS, T = this.table;
    const g = interp(FACE_T0 + (FACE_T1 - FACE_T0) * s, this._tsArr, this._grid);
    const j = clamp(Math.floor(g), 0, G - 2), fj = g - j;
    const f = clamp((q - Q0) / (Q1 - Q0) * (NQ - 1), 0, NQ - 1.001);
    const i = Math.floor(f + (nearestQ ? 1e-6 : 0)), fi = nearestQ ? 0 : f - i;
    const a = (i * G + j) * CH, b = a + G * CH;
    for (let c = 0; c < CH; c++)
      out[c] = lerp(lerp(T[a + c], T[a + CH + c], fj), lerp(T[b + c], T[b + CH + c], fj), fi);
    out[0] *= height; out[1] *= height;
    return out;
  }

  static warp(q, x, height, t) {
    const ragged = .10 * Math.sin(x * 3.1 / height + t * .7) + .06 * Math.sin(x * 7.7 / height - t * 1.1);
    return q + ragged * Math.exp(-(((q - .8) / 1.6) ** 2));
  }

  // 화면의 파도 셰이더(water.js)와 같은 식이어야 서퍼가 물 위에 정확히 올라갑니다
  surface(g, x, s, out) {
    const H = g.height, t = g.t, o = this._o || (this._o = [0, 0, 0, 0, 0, 0]);
    this.sample(WaveField.warp((x - g.curl) / H, x, H, t), s, H, o);
    const y = o[0], z = o[1], sin = Math.sin, abs = Math.abs;
    const chop = (.10 + .004 * H) * (sin(x * .21 + y * .13 + t * 1.3) + .7 * sin(x * .37 - y * .29 - t * 1.7) + .5 * sin(x * .09 + z * .33 + t * .9));
    const k = 9 / H;
    let lump = abs(sin(x * k + 1.7 * sin(z * k + t * 1.9) + t * .8)) + .6 * abs(sin(x * k * 2.1 - y * k * 1.7 + t * 2.6))
      + .4 * abs(sin(z * k * 3.3 + x * k * 1.3 - t * 3.4)) - .8;
    lump *= o[4] * H * .11;
    out[0] = x; out[1] = y + chop * .35 - lump * .6; out[2] = z + chop * .6 + lump;
    return out;
  }
}
