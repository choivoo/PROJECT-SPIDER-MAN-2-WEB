// 최소 행렬/벡터 도구 (열 우선 mat4)
export const M4 = {
  id: () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b, o = new Float32Array(16)) { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fy, as, n, f) { const m = new Float32Array(16), t = 1 / Math.tan(fy / 2); m[0] = t / as; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; },
  ortho(r, n, f) { const m = M4.id(); m[0] = m[5] = 1 / r; m[10] = -2 / (f - n); m[14] = -(f + n) / (f - n); return m; },
  trs(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) { // Ry * Rx * Rz * S
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll), m = new Float32Array(16);
    m[0] = (cy * cz + sy * sx * sz) * s; m[1] = cx * sz * s; m[2] = (-sy * cz + cy * sx * sz) * s; m[4] = (-cy * sz + sy * sx * cz) * s; m[5] = cx * cz * s; m[6] = (sy * sz + cy * sx * cz) * s; m[8] = sy * cx * s; m[9] = -sx * s; m[10] = cy * cx * s; m[12] = x; m[13] = y; m[14] = z; m[15] = 1; return m;
  },
  axis(ax, ay, az, a, x = 0, y = 0, z = 0) { const c = Math.cos(a), s = Math.sin(a), t = 1 - c, m = new Float32Array(16); m[0] = t * ax * ax + c; m[1] = t * ax * ay + s * az; m[2] = t * ax * az - s * ay; m[4] = t * ax * ay - s * az; m[5] = t * ay * ay + c; m[6] = t * ay * az + s * ax; m[8] = t * ax * az + s * ay; m[9] = t * ay * az - s * ax; m[10] = t * az * az + c; m[12] = x; m[13] = y; m[14] = z; m[15] = 1; return m; },
  inv(m, o = new Float32Array(16)) {
    const a = m, b0 = a[0] * a[5] - a[1] * a[4], b1 = a[0] * a[6] - a[2] * a[4], b2 = a[0] * a[7] - a[3] * a[4], b3 = a[1] * a[6] - a[2] * a[5], b4 = a[1] * a[7] - a[3] * a[5], b5 = a[2] * a[7] - a[3] * a[6], b6 = a[8] * a[13] - a[9] * a[12], b7 = a[8] * a[14] - a[10] * a[12], b8 = a[8] * a[15] - a[11] * a[12], b9 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b0 * b11 - b1 * b10 + b2 * b9 + b3 * b8 - b4 * b7 + b5 * b6);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b9) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b9) * d; o[2] = (a[13] * b5 - a[14] * b4 + a[15] * b3) * d; o[3] = (a[10] * b4 - a[9] * b5 - a[11] * b3) * d;
    o[4] = (a[6] * b8 - a[4] * b11 - a[7] * b7) * d; o[5] = (a[0] * b11 - a[2] * b8 + a[3] * b7) * d; o[6] = (a[14] * b2 - a[12] * b5 - a[15] * b1) * d; o[7] = (a[8] * b5 - a[10] * b2 + a[11] * b1) * d;
    o[8] = (a[4] * b10 - a[5] * b8 + a[7] * b6) * d; o[9] = (a[1] * b8 - a[0] * b10 - a[3] * b6) * d; o[10] = (a[12] * b4 - a[13] * b2 + a[15] * b0) * d; o[11] = (a[9] * b2 - a[8] * b4 - a[11] * b0) * d;
    o[12] = (a[5] * b7 - a[4] * b9 - a[6] * b6) * d; o[13] = (a[0] * b9 - a[1] * b7 + a[2] * b6) * d; o[14] = (a[13] * b1 - a[12] * b3 - a[14] * b0) * d; o[15] = (a[8] * b3 - a[9] * b1 + a[10] * b0) * d; return o;
  },
};
export const planes = m => { const P = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) P.push([m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]]); return P; };
export const boxIn = (P, x0, y0, z0, x1, y1, z1) => { for (const p of P) if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < 0) return false; return true; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
