import { Color, DirectionalLight, HemisphereLight, InstancedMesh, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Matrix4, SphereGeometry, Vector3, type Scene } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { damp, lerp, smooth } from '../core/math';
import { env, fogNode, skyMaterial } from './shaders';
const T = TSL as any;

interface Key { h: number; zen: number; hor: number; sun: number; int: number; amb: number; night: number }
const KEYS: Key[] = [
  { h: 0, zen: 0x0a1626, hor: 0x24364a, sun: 0x8fb0d8, int: 1.0, amb: 1.0, night: 1 }, { h: 5, zen: 0x14253a, hor: 0x54505e, sun: 0x9fb4d0, int: 0.8, amb: 0.9, night: 1 },
  { h: 6.6, zen: 0x4a78a0, hor: 0xf0b88a, sun: 0xffb878, int: 2.0, amb: 0.9, night: 0.35 }, { h: 9, zen: 0x3f7fb8, hor: 0xcfdcdc, sun: 0xfff0d8, int: 3.3, amb: 1.25, night: 0 },
  { h: 15, zen: 0x3d78ac, hor: 0xdcd8c4, sun: 0xffecc8, int: 3.3, amb: 1.2, night: 0 }, { h: 17.4, zen: 0x466f98, hor: 0xf2bc84, sun: 0xffc07a, int: 2.8, amb: 1.0, night: 0.1 },
  { h: 18.9, zen: 0x2f4568, hor: 0xe88a5c, sun: 0xff8a50, int: 1.4, amb: 0.75, night: 0.65 }, { h: 20.2, zen: 0x121f36, hor: 0x3c4660, sun: 0x8fa8d0, int: 0.9, amb: 0.95, night: 1 }, { h: 24, zen: 0x0a1626, hor: 0x24364a, sun: 0x8fb0d8, int: 1.0, amb: 1.0, night: 1 },
];
export type Weather = 'clear' | 'rain' | 'fog';

/** 시간·날씨 → 하늘, 태양광, 안개, 젖음, 비 */
export class SkySystem {
  readonly sun = new DirectionalLight(0xffffff, 3);
  readonly hemi = new HemisphereLight(0xffffff, 0x6a5f50, 1);
  weather: Weather = 'clear'; private next = 180; private dome: Mesh; private rain: InstancedMesh; private rainAmt = T.uniform(0); private center = T.uniform(new Vector3());
  shadowRange = 90;
  constructor(scene: Scene) {
    this.dome = new Mesh(new SphereGeometry(3500, 32, 16), skyMaterial()); this.dome.frustumCulled = false; this.dome.renderOrder = -1;
    scene.add(this.dome, this.sun, this.sun.target, this.hemi); (scene as any).fogNode = fogNode();
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.35;
    // 카메라 주위를 감싸 도는 빗줄기 (정점 셰이더에서만 움직인다)
    const n = 1400, m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: 2 }), id = T.float(T.instanceIndex), r = (k: number) => T.fract(T.sin(id.mul(k)).mul(43758.5));
    const cell = T.vec3(r(12.9).mul(44), r(78.2).mul(26).sub(T.time.mul(r(3.7).mul(6).add(24))), r(37.7).mul(44)), size = T.vec3(44, 26, 44);
    const base = T.mod(cell.sub(this.center), size).sub(size.mul(0.5)).add(this.center);
    m.positionNode = T.vec3(T.positionGeometry.x.mul(0.014), T.positionGeometry.y.mul(0.75), 0).add(base).add(T.vec3(T.positionGeometry.y.mul(0.06), 0, 0));
    m.colorNode = T.vec3(0.75, 0.82, 0.88); m.opacityNode = this.rainAmt.mul(0.34);
    this.rain = new InstancedMesh(new PlaneGeometry(1, 1), m, n); for (let i = 0; i < n; i++) this.rain.setMatrixAt(i, new Matrix4()); this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
  }
  setShadow(size: number) { this.sun.castShadow = size > 0; if (!size) return; const s = this.sun.shadow; s.mapSize.set(size, size); const c = s.camera, r = this.shadowRange; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 700; c.updateProjectionMatrix(); s.map?.dispose(); s.map = null; }
  update(hour: number, dt: number, focus: Vector3, eye: Vector3, forced: 'auto' | Weather) {
    if (forced !== 'auto') this.weather = forced; else if ((this.next -= dt) < 0) { this.next = 120 + Math.random() * 200; const r = Math.random(); this.weather = r < 0.62 ? 'clear' : r < 0.85 ? 'rain' : 'fog'; }
    let i = 0; while (i < KEYS.length - 2 && hour >= KEYS[i + 1].h) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = smooth(a.h, b.h, hour), mix = (x: number, y: number) => new Color(x).lerp(new Color(y), t);
    const rainy = this.weather === 'rain' ? 1 : 0, foggy = this.weather === 'fog' ? 1 : 0, k = (x: number, y: number) => (dt > 0 ? damp(x, y, 0.5, dt) : y);
    env.wet.value = k(env.wet.value, rainy); env.cloud.value = k(env.cloud.value, rainy ? 1 : foggy ? 0.7 : 0.32); env.wind.value += dt * (rainy ? 2 : 1);
    const dull = env.wet.value * 0.75 + foggy * 0.2, grey = new Color(0x8b959b).multiplyScalar(lerp(1, 0.18, lerp(a.night, b.night, t)));
    env.zenith.value.copy(mix(a.zen, b.zen)).lerp(grey, dull); env.horizon.value.copy(mix(a.hor, b.hor)).lerp(grey, dull * 0.85); env.sun.value.copy(mix(a.sun, b.sun)).multiplyScalar(1 - dull * 0.8); env.fogColor.value.copy(env.horizon.value).lerp(env.zenith.value, 0.22);
    env.night.value = Math.min(1, lerp(a.night, b.night, t) + env.wet.value * 0.25);
    env.fogDensity.value = k(env.fogDensity.value, rainy ? 0.0024 : foggy ? 0.0062 : 0.00105);
    const day = hour > 5.6 && hour < 19.6, ang = day ? ((hour - 5.6) / 14) * Math.PI : ((hour < 6 ? hour + 24 : hour) - 19.6) / 10 * Math.PI;
    const dir = env.sunDir.value.set(Math.cos(ang) * 0.85, Math.max(0.12, Math.sin(ang) * 0.9), 0.42).normalize();
    this.sun.color.copy(mix(a.sun, b.sun)); this.sun.intensity = lerp(a.int, b.int, t) * (1 - dull * 0.72);
    this.hemi.color.copy(env.zenith.value).lerp(new Color(0xffffff), 0.35); this.hemi.groundColor.copy(env.horizon.value).multiplyScalar(0.5); this.hemi.intensity = lerp(a.amb, b.amb, t) * 2.0;
    // 그림자 텍셀 단위로 맞춰 떨림을 막는다
    const s = this.shadowRange * 2 / (this.sun.shadow.mapSize.x || 1024), fx = Math.round(focus.x / s) * s, fz = Math.round(focus.z / s) * s, fy = Math.round(focus.y / 4) * 4;
    this.sun.target.position.set(fx, fy, fz); this.sun.position.set(fx, fy, fz).addScaledVector(dir, 330);
    this.dome.position.copy(eye); this.center.value.copy(eye); this.rainAmt.value = env.wet.value; this.rain.visible = env.wet.value > 0.05;
  }
}
