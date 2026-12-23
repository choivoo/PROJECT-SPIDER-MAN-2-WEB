import { Color, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import * as TSL from 'three/tsl';
// TSL 노드 그래프는 깊은 제네릭 추론이 비용만 크므로 이 파일에서만 느슨하게 다룬다.
const T = TSL as any;
const { Fn, uniform, float, vec2, vec3, mix, step, smoothstep, fract, floor, abs, max, min, attribute, positionGeometry, normalGeometry, positionWorld, normalWorld, cameraPosition, reflect, normalize, dot, clamp, sin, pow, length, fwidth, mx_noise_float, mx_fractal_noise_float, vertexColor, time, exp } = T;

/** 하늘·조명 시스템이 매 프레임 갱신하고 모든 재질이 공유하는 유니폼 */
export const env = {
  zenith: uniform(new Color(0x3f74a8)), horizon: uniform(new Color(0xd9c9a8)), sun: uniform(new Color(0xffe0b0)), sunDir: uniform(new Vector3(0.4, 0.6, 0.3)),
  night: uniform(0), wet: uniform(0), cloud: uniform(0.35), fogDensity: uniform(0.0011), fogColor: uniform(new Color(0xd9c9a8)), wind: uniform(0),
};
const hash2 = Fn(([p]: any) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));

/** 방향 → 하늘색. 유리·물·젖은 도로가 같은 함수로 반사해 실시간 시간 변화가 그대로 비친다. */
export const skyAt = Fn(([dir]: any) => {
  const h = clamp(dir.y, -0.1, 1);
  const base = mix(env.horizon, env.zenith, pow(smoothstep(-0.05, 0.75, h), 0.65));
  const s = max(dot(dir, env.sunDir), 0);
  return base.add(env.sun.mul(pow(s, 8).mul(0.18).add(pow(s, 90).mul(0.55))));
});
export const fogNode = () => T.fog(env.fogColor, T.densityFogFactor(env.fogDensity));

/** 도로 격자를 따라 놓인 가로등 불빛을 위치만으로 계산한다 (실제 광원 0개). */
const lampGlow = Fn(([p]: any) => {
  const g = (a: any, b: any) => { // a: 도로를 가로지르는 축, b: 도로를 따라가는 축
    const across = abs(abs(fract(a.add(850).div(100)).sub(0.5).mul(100)).sub(10));
    const along = abs(fract(b.add(800).div(25)).sub(0.5).mul(25));
    return exp(across.mul(across).add(along.mul(along)).mul(-0.022));
  };
  return max(g(p.x, p.z), g(p.z, p.x)).mul(exp(max(p.y, 0).mul(-0.16))).mul(env.night);
});
const LAMP = vec3(1.0, 0.72, 0.4);

/** 창문·층·코니스·상점가를 월드 치수로 그리는 외벽 재질. 인스턴스 하나가 건물 하나다. */
export function facadeMaterial(cylinder: boolean) {
  const m = new MeshStandardNodeMaterial();
  const dims = attribute('iDim', 'vec4'), sc = attribute('iStyle', 'vec4');
  const style = T.varying(sc.x), tint = T.varying(sc.yzw), size = T.varying(dims), seed = T.round(T.varying(dims.w));
  const lp = T.varying(positionGeometry), ln = T.varying(normalGeometry);
  const side = step(abs(ln.y), 0.5);
  const angle = T.atan(lp.x, lp.z);
  const u = cylinder ? angle.mul(size.x).mul(0.5) : mix(lp.x.mul(size.x), lp.z.mul(size.z), step(0.5, abs(ln.x)));
  const wid = cylinder ? size.x.mul(3.1416) : mix(size.x, size.z, step(0.5, abs(ln.x)));
  const v = lp.y.add(0.5).mul(size.y);
  const is = (n: number) => step(abs(style.sub(n)), 0.5);
  const glass = is(0), concrete = is(1), brick = is(2), indus = is(3), stone = is(4), metal = is(5), flat = is(6);
  const hasWin = clamp(glass.add(concrete).add(brick).add(stone).add(indus), 0, 1);
  const cw = glass.mul(2.2).add(concrete.mul(3.4)).add(brick.mul(2.7)).add(stone.mul(2.4)).add(indus.mul(5.5)).add(metal.add(flat).mul(4));
  const ch = float(3.5).add(indus.mul(1.7)).sub(brick.mul(0.3));
  // 폭에 맞춰 칸 수를 정수로 맞춘다
  const n = max(floor(wid.div(cw).add(0.5)), 1), cu = u.add(wid.mul(0.5)).div(wid).mul(n), cv = v.div(ch);
  const id = vec2(floor(cu), floor(cv)), f = vec2(fract(cu), fract(cv));
  const ww = glass.mul(0.46).add(concrete.mul(0.33)).add(brick.mul(0.24)).add(stone.mul(0.27)).add(indus.mul(0.4)), wh = glass.mul(0.43).add(concrete.mul(0.27)).add(brick.mul(0.29)).add(stone.mul(0.34)).add(indus.mul(0.16));
  const aa = clamp(fwidth(cu).add(fwidth(cv)), 0.001, 1), d = max(abs(f.x.sub(0.5)).sub(ww), abs(f.y.sub(0.52)).sub(wh));
  const sharp = smoothstep(aa.mul(0.6), aa.mul(-0.6), d);
  const far = smoothstep(0.35, 0.9, aa);
  const cover = ww.mul(wh).mul(4);
  const win = mix(sharp, cover, far).mul(side).mul(hasWin);
  const rnd = hash2(id.add(seed.mul(0.37))), rnd2 = hash2(id.mul(1.7).add(seed.mul(0.11)));
  const floorLit = hash2(vec2(id.y, seed)).mul(0.35);
  const lit = step(float(0.88).sub(floorLit), rnd).mul(env.night);
  // 벽 마감
  const grime = mx_noise_float(vec3(u.mul(0.12), v.mul(0.05), seed)).mul(0.09).add(1);
  const course = brick.mul(smoothstep(0.42, 0.5, abs(fract(v.mul(3.2)).sub(0.5))).mul(0.12)).mul(smoothstep(0.4, 0.05, aa));
  const corr = indus.add(metal.mul(0.5)).mul(sin(u.mul(9)).mul(0.08)).mul(smoothstep(0.3, 0.02, aa));
  const slab = smoothstep(0.045, 0.02, abs(f.y.sub(0.02))).mul(concrete.add(stone).mul(0.16)).mul(smoothstep(0.5, 0.1, aa));
  const pilaster = stone.mul(smoothstep(0.12, 0.06, min(f.x, float(1).sub(f.x)))).mul(0.12);
  let wall = tint.mul(grime).mul(float(1).sub(course).add(corr).add(slab).add(pilaster));
  wall = wall.mul(mix(0.72, 1, smoothstep(0, 5, v))); // 바닥 근처 때
  // 상점가
  const shop = step(v, 4.2).mul(step(20, size.y)).mul(side).mul(clamp(glass.add(concrete).add(brick).add(stone), 0, 1));
  const shopWin = shop.mul(step(0.7, v)).mul(step(v, 3.3)).mul(step(0.08, fract(cu.mul(0.5)))).mul(step(abs(lp.y), 0.5));
  const awning = shop.mul(step(3.3, v)), sh = hash2(vec2(floor(cu.mul(0.5)), seed));
  const awn = mix(vec3(0.75, 0.32, 0.2), mix(vec3(0.16, 0.42, 0.42), vec3(0.85, 0.66, 0.3), step(0.66, sh)), step(0.33, sh)).mul(mix(0.75, 1.1, step(0.5, fract(cu.mul(3)))));
  // 유리
  const view = normalize(positionWorld.sub(cameraPosition)), rdir = reflect(view, normalWorld);
  const fres = pow(float(1).sub(clamp(dot(view.negate(), normalWorld), 0, 1)), 3);
  const refl = skyAt(vec3(rdir.x, abs(rdir.y).add(0.04), rdir.z).normalize());
  const room = mix(vec3(0.035, 0.05, 0.06), tint.mul(0.3), glass).mul(rnd2.mul(0.6).add(0.7));
  const g = clamp(win.add(shopWin), 0, 1).mul(float(1).sub(awning));
  const top = step(0.5, ln.y);
  const roofC = mix(vec3(0.34, 0.33, 0.31), tint, flat.add(metal)).mul(mx_noise_float(positionWorld.mul(0.35)).mul(0.12).add(1));
  let col = mix(wall, room, g); col = mix(col, awn, awning); col = mix(col, roofC, top);
  m.colorNode = col;
  m.roughnessNode = mix(mix(0.9, 0.55, metal), 0.16, g);
  m.metalnessNode = metal.mul(0.35);
  const warm = mix(vec3(1.0, 0.74, 0.42), mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.62), step(0.4, rnd2)), step(0.45, rnd2));
  const litAmt = mix(lit, float(0.26).mul(env.night), far);
  const night = warm.mul(win.mul(litAmt).mul(0.95).mul(rnd2.mul(0.7).add(0.5)).add(shopWin.mul(env.night).mul(1.1)));
  m.emissiveNode = refl.mul(g).mul(fres.mul(0.75).add(0.1).add(glass.mul(0.2))).mul(float(1).sub(litAmt.mul(win).mul(0.7))).add(night).add(LAMP.mul(col).mul(lampGlow(positionWorld)).mul(1.4));
  return m;
}

/** 도로: 차선·횡단보도·정지선·맨홀·젖은 반사 */
export function roadMaterial() {
  const m = new MeshStandardNodeMaterial();
  const p = positionWorld, ax = fract(p.x.add(850).div(100)).sub(0.5).mul(100), az = fract(p.z.add(850).div(100)).sub(0.5).mul(100);
  const onZ = step(abs(ax), 11), onX = step(abs(az), 11), cross = onZ.mul(onX);
  const aa = clamp(fwidth(p.x).add(fwidth(p.z)), 0.01, 3), fade = smoothstep(1.2, 0.15, aa);
  const line = (d: any, w: number) => smoothstep(float(w).add(aa), float(w).sub(aa.mul(0.5)), d);
  const marks = (a: any, b: any) => {
    const ab = abs(b), center = line(abs(abs(a).sub(0.22)), 0.07), dash = line(abs(abs(a).sub(5.3)), 0.07).mul(step(0.45, fract(b.div(6)))), edge = line(abs(abs(a).sub(10.3)), 0.06);
    const body = step(17, ab), zebra = step(12.2, ab).mul(step(ab, 15.4)).mul(step(0.5, fract(a.div(1.3)))).mul(step(abs(a), 10)), stop = line(abs(ab.sub(16.5)), 0.22).mul(step(abs(a), 10.3));
    return { white: dash.add(edge).mul(body).add(zebra).add(stop), yellow: center.mul(body) };
  };
  const mz = marks(ax, az), mx = marks(az, ax), nc = float(1).sub(cross);
  const white = mz.white.mul(onZ).add(mx.white.mul(onX)).mul(nc).mul(fade), yellow = mz.yellow.mul(onZ).add(mx.yellow.mul(onX)).mul(nc).mul(fade);
  const grain = mx_noise_float(p.mul(1.9)).mul(0.08).add(mx_noise_float(p.mul(0.09)).mul(0.14)).add(1);
  const crack = smoothstep(0.012, 0, abs(mx_noise_float(p.mul(0.5)))).mul(smoothstep(0.1, 0.4, mx_noise_float(p.mul(0.06)))).mul(0.2).mul(fade);
  const base = vec3(0.115, 0.118, 0.125).mul(grain).mul(float(1).sub(crack));
  const wear = mx_noise_float(p.mul(0.8)).mul(0.35).add(0.75);
  let col = mix(base, vec3(0.74, 0.73, 0.69), clamp(white, 0, 1).mul(wear)); col = mix(col, vec3(0.8, 0.56, 0.14), clamp(yellow, 0, 1).mul(wear));
  const puddle = smoothstep(0.05, 0.35, mx_noise_float(p.mul(0.13))).mul(env.wet);
  m.colorNode = col.mul(float(1).sub(env.wet.mul(0.35)));
  m.roughnessNode = mix(mix(0.92, 0.5, env.wet), 0.08, puddle);
  const view = normalize(p.sub(cameraPosition)), r = reflect(view, vec3(0, 1, 0)), fres = pow(float(1).sub(clamp(view.y.negate(), 0, 1)), 4);
  m.emissiveNode = skyAt(r).mul(fres.mul(0.7).add(0.04)).mul(puddle.mul(0.85).add(env.wet.mul(0.15))).add(LAMP.mul(col.add(env.wet.mul(0.05))).mul(lampGlow(p)).mul(2.6));
  return m;
}

/** 보도블록/잔디 */
export function slabMaterial(grass: boolean) {
  const m = new MeshStandardNodeMaterial(); const p = positionWorld;
  const aa = clamp(fwidth(p.x).add(fwidth(p.z)), 0.001, 1), fade = smoothstep(0.6, 0.08, aa);
  if (grass) {
    const n = mx_noise_float(p.mul(0.16)).mul(0.5).add(0.5), n2 = mx_noise_float(p.mul(3.1)).mul(0.14).add(1);
    const cx = abs(fract(p.x.add(800).div(100)).sub(0.5).mul(100)), cz = abs(fract(p.z.add(800).div(100)).sub(0.5).mul(100));
    const path = smoothstep(3.6, 3.1, min(cx, cz).add(mx_noise_float(p.mul(0.4)).mul(0.3)));
    m.colorNode = mix(mix(vec3(0.16, 0.24, 0.08), vec3(0.3, 0.36, 0.13), n).mul(n2), vec3(0.52, 0.44, 0.33).mul(n2), path);
  } else {
    const g = max(smoothstep(0.46, 0.49, abs(fract(p.x.div(1.6)).sub(0.5))), smoothstep(0.46, 0.49, abs(fract(p.z.div(1.6)).sub(0.5)))).mul(fade);
    const cell = hash2(floor(p.xz.div(1.6)));
    m.colorNode = vec3(0.46, 0.44, 0.4).mul(cell.mul(0.12).add(0.94)).mul(float(1).sub(g.mul(0.28))).mul(mx_noise_float(p.mul(0.25)).mul(0.12).add(1)).mul(float(1).sub(env.wet.mul(0.3)));
  }
  m.roughnessNode = mix(0.95, 0.45, env.wet);
  m.emissiveNode = LAMP.mul(m.colorNode as any).mul(lampGlow(p)).mul(1.7);
  return m;
}

export function waterMaterial() {
  const m = new MeshBasicNodeMaterial(); const p = positionWorld, t = time;
  const w = (s: number, v: number) => mx_noise_float(vec3(p.x.mul(s).add(t.mul(v)), p.z.mul(s).sub(t.mul(v * 0.7)), t.mul(0.35)));
  const dist = length(p.sub(cameraPosition)), calm = smoothstep(900, 40, dist).mul(0.85).add(0.15);
  const a = w(0.09, 0.05).add(w(0.31, 0.2).mul(0.5)), b = w(0.08, -0.06).add(w(0.36, 0.16).mul(0.5));
  const n = normalize(vec3(a.mul(0.17).mul(calm), 1, b.mul(0.17).mul(calm)));
  const view = normalize(p.sub(cameraPosition)), r = reflect(view, n), f = pow(float(1).sub(clamp(dot(view.negate(), n), 0, 1)), 4).mul(0.9).add(0.06);
  const deep = mix(vec3(0.03, 0.15, 0.17), vec3(0.006, 0.02, 0.035), env.night), foam = smoothstep(0.55, 0.8, a.add(b)).mul(0.12);
  const sp = pow(max(dot(r, env.sunDir), 0), 220).mul(3);
  m.colorNode = mix(deep, skyAt(vec3(r.x, abs(r.y), r.z)), f).add(env.sun.mul(sp)).add(foam.mul(float(1).sub(env.night)));
  return m;
}

export function skyMaterial() {
  const m = new MeshBasicNodeMaterial({ side: DoubleSide, depthWrite: false, fog: false });
  const d = normalize(positionWorld.sub(cameraPosition));
  const plane = d.xz.div(max(d.y, 0.03)), drift = env.wind.mul(0.02);
  const c = mx_fractal_noise_float(vec3(plane.x.mul(0.55).add(drift), plane.y.mul(0.8), drift.mul(0.4)), 4);
  const cover = smoothstep(float(0.42).sub(env.cloud.mul(0.8)), float(0.8).sub(env.cloud.mul(0.45)), c).mul(smoothstep(0.02, 0.2, d.y));
  const lit = mix(env.horizon.mul(1.08), env.zenith.mul(0.7), smoothstep(0.2, 0.9, c)).add(env.sun.mul(pow(max(dot(d, env.sunDir), 0), 6)).mul(0.35));
  const disc = smoothstep(0.9993, 0.9997, dot(d, env.sunDir)).mul(6);
  const cell = floor(d.mul(190)), star = step(0.9972, fract(sin(dot(cell, vec3(12.98, 78.23, 37.71))).mul(43758.5))).mul(env.night).mul(smoothstep(0.05, 0.4, d.y));
  m.colorNode = mix(skyAt(d).add(env.sun.mul(disc)).add(star.mul(0.8)), lit, cover);
  return m;
}

/** 캐릭터: 구역색 + 섬세한 직조 무늬 + 가장자리 빛 */
export function bodyMaterial() {
  const m = new MeshStandardNodeMaterial({ metalness: 0.05, roughness: 0.7 });
  const flash = uniform(0), fade = uniform(1), glowGain = uniform(1.6), glowTint = uniform(new Color(1, 1, 1));
  const lp = T.varying(positionGeometry), glow = attribute('glow', 'float');
  const weave = sin(lp.x.mul(900)).mul(sin(lp.y.mul(900))).mul(0.07).mul(smoothstep(9, 2, length(positionWorld.sub(cameraPosition))));
  const c = vertexColor(0).rgb;
  m.colorNode = c.mul(weave.add(1));
  const rim = pow(float(1).sub(clamp(dot(normalize(cameraPosition.sub(positionWorld)), normalWorld), 0, 1)), 3);
  m.emissiveNode = c.mul(glow).mul(glowGain).mul(glowTint).add(skyAt(normalWorld).mul(rim).mul(0.34)).add(vec3(1, 0.85, 0.7).mul(flash)).add(LAMP.mul(c).mul(lampGlow(positionWorld)).mul(0.9));
  m.opacityNode = fade;
  return { material: m, flash, fade, glowGain, glowTint };
}
/** 정점색 + glow 속성을 쓰는 일반 소품용 */
export function propMaterial(o: { glowNight?: boolean; sway?: boolean; double?: boolean } = {}) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.75, metalness: 0.05, ...(o.double ? { side: DoubleSide } : {}) });
  const c = vertexColor(0).rgb, glow = attribute('glow', 'float');
  m.colorNode = c;
  m.emissiveNode = c.mul(glow).mul(o.glowNight ? env.night.mul(3).add(0.08) : float(1.6)).add(LAMP.mul(c).mul(lampGlow(positionWorld)).mul(0.9));
  if (o.sway) { const p = T.positionLocal, k = max(p.y.sub(2), 0).mul(0.02); m.positionNode = p.add(vec3(sin(time.mul(1.3).add(positionWorld.x)).mul(k), 0, sin(time.mul(1.1).add(positionWorld.z)).mul(k))); }
  return m;
}
