// 게임 상태를 화면으로. 블렌더판 View 와 같은 역할이며 Z 가 위쪽입니다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WaveField, clamp, lerp, smooth, damp } from './wave.js';
import { SUN_DIR, TILE, waterMaterials, skyMaterial, sprayMaterial, trailMaterial, noiseTextures, shapeTextures, addHaze } from './shaders.js';

const G = 9.81, TAU = Math.PI * 2, TRAIL = 70;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 0, 1), AXIS_X = V(1, 0, 0), AXIS_Y = V(0, 1, 0);
const COUNTS = { ring: 50, buoy: 12, log: 12, shark: 12 };
const VIEW_WIDE = [-.74, -.98, .12, .95, .42, .2], VIEW_WIDE_PHONE = [-.74, -.98, .12, 1.12, .42, .22];
const VIEW_TALL = [-1.2, -.62, .42, 1.6, .22, -.12];
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
const uni = (a, b) => a + (b - a) * Math.random();

export class View {
  constructor(canvas, { mobile = false, calm = false } = {}) {
    this.mobile = mobile;
    this.calm = calm;                                               // 움직임 줄이기: 화면 흔들림 없음
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.CustomToneMapping;
    r.toneMappingExposure = 1.19;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, .3, 9000);
    this.camera.up.set(0, 0, 1);
    this.lens = 24;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.75 : 2);
    this.ratio = this.maxRatio;
    this.gridX = mobile ? 160 : 240;
    this.field = new WaveField(mobile ? 84 : 112);
    this._buildWater();
    this._buildSpray(mobile ? 700 : 1400);
    this._buildTrail();
    this._m = new THREE.Matrix4(); this._m2 = new THREE.Matrix4();
    this._p = Array.from({ length: 5 }, () => [0, 0, 0]);
    this.reset();
  }

  async load(url) {
    const { scene } = await new GLTFLoader().loadAsync(url);
    const get = name => scene.getObjectByName(name);
    const env = new THREE.Scene();
    env.add(this.sky.clone());
    const pm = new THREE.PMREMGenerator(this.renderer);
    const keep = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.environment = pm.fromScene(env, 0, .1, 9000).texture;
    this.renderer.toneMapping = keep;
    pm.dispose();
    this.scene.environmentIntensity = .75;
    const sun = new THREE.DirectionalLight(new THREE.Color(1, .76, .54), 5.0);
    sun.position.copy(SUN_DIR);
    this.scene.add(sun, new THREE.HemisphereLight(0x9fb6d8, 0x2b6a66, .8));

    this.board = get('board');
    this.surfer = get('surfer');
    this.board.add(this.surfer);
    this.board.matrixAutoUpdate = false;
    this.surfer.position.set(0, 0, 0);
    this.scene.add(this.board);

    this.pool = {};
    for (const [kind, n] of Object.entries(COUNTS)) {
      const src = get(kind), parts = [];
      src.traverse(o => { if (o.isMesh) parts.push(o); });
      this.pool[kind] = parts.map(o => {
        const im = new THREE.InstancedMesh(o.geometry, o.material, n);
        im.frustumCulled = false;
        if (kind === 'ring') { o.material.emissive.set(0xff9a10); o.material.emissiveIntensity = .55; }
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(im);
        return im;
      });
    }
    this.islands = [[2300, -900, 330], [2900, 650, 480], [1500, -1900, 260], [-2600, -1500, 420]].map(([dx, dy, size], i) => {
      const o = get(`island${i + 1}`);
      o.traverse(m => { if (m.isMesh) { m.material = addHaze(m.material.clone(), 200, 4200, .85); m.material.envMapIntensity = .5; } });
      o.scale.setScalar(size);
      this.scene.add(o);
      return { o, dx, dy };
    });
  }

  _buildWater() {
    const aniso = Math.min(this.mobile ? 4 : 8, this.renderer.capabilities.getMaxAnisotropy());
    const { noise, ripple } = noiseTextures(aniso), [tA, tB] = shapeTextures(this.field);
    const u = this.u = {
      tA: { value: tA }, tB: { value: tB }, uNoise: { value: noise }, uRipple: { value: ripple },
      uH: { value: 15 }, uCurl: { value: 0 }, uX0: { value: 0 }, uT: { value: 0 }, uRows: { value: this.field.gridS },
      uFlow: { value: new THREE.Vector2() }, uScale: { value: 1.6 },
      uSurfer: { value: [V(), V(), V(), V()] }, uShade: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    };
    const mats = waterMaterials(u), nx = this.gridX, ns = this.field.gridS;
    // 열 간격: 말리는 지점과 서퍼 근처는 촘촘하게
    const xs = [-1, -.62, .30, .62, 1], ys = [-13, -3.4, 5, 10, 25], raw = [];
    for (let i = 0; i < nx; i++) {
      const t = -1 + 2 * i / (nx - 1);
      let k = 0;
      while (k < 3 && t > xs[k + 1]) k++;
      raw.push(ys[k] + (ys[k + 1] - ys[k]) * (t - xs[k]) / (xs[k + 1] - xs[k]));
    }
    const cols = raw.map((v, i) => (i < 4 || i >= nx - 4 ? v : raw.slice(i - 4, i + 5).reduce((a, b) => a + b) / 9));
    const pos = new Float32Array(nx * ns * 3), idx = new Uint16Array((nx - 1) * (ns - 1) * 6);
    let k = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ns; j++) {
      pos[(i * ns + j) * 3] = cols[i]; pos[(i * ns + j) * 3 + 1] = j;
      if (i < nx - 1 && j < ns - 1) {
        const a = i * ns + j, b = a + ns;
        idx.set([a, b, b + 1, a, b + 1, a + 1], k); k += 6;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const wave = new THREE.Mesh(geo, mats.wave), ocean = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000, 8, 8), mats.ocean);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), skyMaterial(u.uNoise));
    this.sky.renderOrder = 1;                                       // 물에 가려진 하늘은 그리지 않도록 마지막에
    for (const m of [wave, ocean, this.sky]) { m.frustumCulled = false; this.scene.add(m); }
    this.flowPhase = 0;
  }

  _buildSpray(n) {
    this.sp = { n, next: 0, pos: new Float32Array(n * 3), vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n).fill(1), size: new Float32Array(n) };
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.sp.iPos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.sp.iData = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.sp.iPos); geo.setAttribute('iData', this.sp.iData);
    geo.instanceCount = n;
    const m = new THREE.Mesh(geo, sprayMaterial());
    m.frustumCulled = false; m.renderOrder = 3;
    this.scene.add(m);
  }

  _buildTrail() {
    const geo = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < TRAIL - 1; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; idx.push(a, a + 3, a + 4, a, a + 4, a + 1); }
    for (const [name, k] of [['position', 3], ['fade', 1], ['flow', 2]])
      geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(TRAIL * 3 * k), k).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    this.trailMesh = new THREE.Mesh(geo, trailMaterial(this.u.uNoise));
    this.trailMesh.frustumCulled = false; this.trailMesh.renderOrder = 2;
    this.scene.add(this.trailMesh);
  }

  reset(keepCamera = false) {
    this.trail = [];
    this.sp.life.fill(0);
    this.lean = 0; this.crouch = 1;
    this.pos = this.pos || V(); this.nrm = V(0, 0, 1); this.fwd = V(1, 0, 0);
    if (!keepCamera) { this.camPos = null; this.camMode = this.camMode || 0; }
  }

  resize(w, h) {
    this.aspect = w / h;
    this.size = [w, h];
    this.camera.aspect = this.aspect;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
  }

  // 느린 기기에서는 해상도를 낮춰 프레임을 지킵니다. 두 번 낮춰도 빨라지지 않으면
  // 원인이 그래픽이 아니라 절전 모드의 30프레임 제한 같은 것이므로 원래 화질로 되돌립니다.
  adapt(ms) {
    if (this.locked || ms < 21) return;
    const a = this.tries || (this.tries = []);
    a.push(ms);
    if (a.length === 3 && ms > a[0] * .92) { this.ratio = this.maxRatio; this.locked = true; }
    else if (this.ratio > .75) this.ratio = Math.max(.75, this.ratio * .85);
    else return;
    this.resize(...this.size);
  }

  // 표면 위의 위치, 진행 방향, 법선
  frame(g, x, s, heading = 0, probe = 1.2) {
    const p = this._p, ds = probe / (1.35 * g.height), F = this.field;
    F.surface(g, x, s, p[0]); F.surface(g, x + probe, s, p[1]); F.surface(g, x - probe, s, p[2]);
    F.surface(g, x, Math.min(s + ds, 1.02), p[3]); F.surface(g, x, s - ds, p[4]);
    const tx = V(p[1][0] - p[2][0], p[1][1] - p[2][1], p[1][2] - p[2][2]).normalize();
    const ts = V(p[3][0] - p[4][0], p[3][1] - p[4][1], p[3][2] - p[4][2]).normalize();
    const nrm = V().crossVectors(tx, ts).normalize();
    const fwd = tx.multiplyScalar(Math.cos(heading)).addScaledVector(ts, Math.sin(heading)).normalize();
    return { pos: V(p[0][0] - g.x, p[0][1], p[0][2]), fwd, nrm };
  }

  basis(pos, fwd, up, scale, out) {
    const side = V().crossVectors(up, fwd).normalize(), u = V().crossVectors(fwd, side).normalize();
    return out.makeBasis(fwd, side, u).scale(V(scale, scale, scale)).setPosition(pos);
  }

  update(g, dt) {
    const u = this.u, H = g.height;
    this.flowPhase = (this.flowPhase + .55 * Math.sqrt(G * H) * dt) % TILE;
    u.uH.value = H; u.uCurl.value = g.curl - g.x; u.uX0.value = g.x; u.uT.value = g.t; u.uScale.value = g.scale;
    u.uFlow.value.set(g.x % TILE, this.flowPhase);
    this._surfer(g, dt);
    this._things(g);
    this._trail(g, dt);
    this._camera(g, dt);
    this._spray(g, dt);
    for (const { o, dx, dy } of this.islands) o.position.set((((dx - g.x * .22 + 3000) % 6500) + 6500) % 6500 - 3000, dy, -12);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  _surfer(g, dt) {
    const { pos, fwd, nrm } = this.frame(g, g.x, g.s, g.th), k = g.scale, down = g.mode === 'wipeout' || g.mode === 'over';
    if (g.air && !down) nrm.lerp(V(0, -.25, 1).normalize(), clamp(g.airT * 2.5) * .75).normalize();
    this.pos.copy(pos).addScaledVector(nrm, .05 * k).add(V(0, -.55 * g.h, .85 * g.h));
    this.nrm = nrm; this.fwd = fwd;
    const stand = nrm.clone().lerp(V(0, -.2, 1).normalize(), .25);
    const m = this.basis(this.pos, fwd, stand, k, this.board.matrix), r = this._m2;
    this.lean += ((g.air ? 0 : -g.th * .35) - this.lean) * damp(6, dt);
    const want = g.tube || g.boosting ? .72 : g.air ? .84 : 1;
    this.crouch += (want - this.crouch) * damp(7, dt);
    if (down) m.multiply(r.makeRotationAxis(AXIS_X, g.spin * 1.3)).multiply(r.makeRotationAxis(AXIS_Y, g.spin));
    else m.multiply(r.makeRotationAxis(UP, g.spin)).multiply(r.makeRotationAxis(AXIS_X, this.lean));
    this.board.visible = down || !(g.inv > 0 && Math.floor(g.t * 12) % 2);
    this.surfer.scale.set(1, 1, this.crouch);
    const S = this.u.uSurfer.value;
    S[0].set(1.35, 0, .1).applyMatrix4(m); S[1].set(-1.35, 0, .1).applyMatrix4(m);
    S[2].set(0, 0, .3).applyMatrix4(m); S[3].set(.15, 0, 1.55 * this.crouch).applyMatrix4(m);
  }

  _things(g) {
    const used = { ring: 0, buoy: 0, log: 0, shark: 0 }, k = g.scale / 1.6, m = this._m, r = this._m2, near = [];
    for (const o of g.things) {
      if (!o.alive || used[o.kind] >= COUNTS[o.kind]) continue;
      const { pos, fwd, nrm } = this.frame(g, o.x, o.s), up = nrm.clone().lerp(UP, .35).normalize();
      if (o.kind === 'ring') {
        pos.addScaledVector(nrm, 1.35 * k);
        this.basis(pos, fwd, up, 1.25 * k, m).multiply(r.makeRotationAxis(UP, g.t * 2.4 + o.x * .1));
      } else if (o.kind === 'shark') {
        this.basis(pos.addScaledVector(nrm, -.1), fwd.negate(), up, 1.25 * k, m).multiply(r.makeRotationAxis(UP, .5 * Math.cos(g.t * 1.1 + o.phase)));
      } else this.basis(pos, fwd, up, 1.15 * k, m).multiply(r.makeRotationAxis(AXIS_X, .12 * Math.sin(g.t * 2 + o.phase)));
      for (const im of this.pool[o.kind]) im.setMatrixAt(used[o.kind], m);
      used[o.kind]++;
      if (pos.x > -20) near.push([Math.abs(pos.x), pos, o.kind === 'ring' ? -1.25 * k : (o.kind === 'log' ? 1.0 : .9) * k]);
    }
    for (const kind in used) for (const im of this.pool[kind]) { im.count = used[kind]; im.instanceMatrix.needsUpdate = true; }
    near.sort((a, b) => a[0] - b[0]);
    this.u.uShade.value.forEach((v, i) => (near[i] ? v.set(near[i][1].x, near[i][1].y, near[i][1].z, near[i][2]) : v.set(0, 0, 0, 0)));
  }

  _trail(g, dt) {
    for (const p of this.trail) { p[2] += dt; p[1] = Math.min(p[1] + .012 * dt, .97); }
    if (!g.air && (g.mode === 'play' || g.mode === 'title')) {
      if (!this.trail.length || g.x - this.trail.at(-1)[0] > .9) this.trail.push([g.x, g.s, 0]);
    } else if (g.air) this.trail.length = 0;
    this.trail = this.trail.filter(p => p[2] < 1.9).slice(-(TRAIL - 1));
    const pts = [...this.trail, [g.x, g.s, this.trail.length ? 0 : 9]], pad = TRAIL - pts.length;
    const at = this.trailMesh.geometry.attributes, P = at.position.array, F = at.fade.array, W = at.flow.array, o = [0, 0, 0];
    for (let i = 0; i < TRAIL; i++) {
      const p = pts[Math.max(0, i - pad)], ds = (.34 + 1.1 * clamp(p[2], 0, 2)) * g.scale / 1.6 / (1.35 * g.height);
      const fade = i < pad ? 0 : clamp(1 - p[2] / 1.8);
      for (let j = 0; j < 3; j++) {
        const n = i * 3 + j;
        this.field.surface(g, p[0], clamp(p[1] + (j - 1) * ds), o);
        P[n * 3] = o[0] - g.x; P[n * 3 + 1] = o[1] - .12; P[n * 3 + 2] = o[2] + .12;
        F[n] = j === 1 ? fade : 0;
        W[n * 2] = o[0] % TILE; W[n * 2 + 1] = p[1] * 1.35 * g.height + (j - 1) * ds * 1.35 * g.height;
      }
    }
    at.position.needsUpdate = at.fade.needsUpdate = at.flow.needsUpdate = true;
  }

  _camera(g, dt) {
    const H = g.height, k = g.scale, p = this.pos, tall = 1 - smooth(.75, 1.35, this.aspect);   // tall: 세로 화면이면 1
    let want, look;
    if (g.mode === 'title') {
      const a = g.modeT * .1, d = (1.05 * H + 8) * (1 + .35 * tall);
      want = V(d * (.85 + .25 * Math.sin(a)), -d * 1.05, .22 * H + 2);
      look = V(-.45 * H * (1 + .5 * tall), 0, H * (.45 + .1 * tall));
    } else if (g.mode === 'wipeout' || g.mode === 'over') {
      want = p.clone().add(V(.9 * H + 8, -(1.15 * H + 8), .28 * H + 3));
      look = p.clone().add(V(-.3 * H, 0, .32 * H));
    } else if (this.camMode === 1) {                                 // 해변에서 본 전경
      const d = (.62 * H + 12) * (1 + .3 * tall);
      want = p.clone().add(V(.55 * d, -d, .10 * d));
      look = p.clone().add(V(-.10 * H, 0, .16 * H));
    } else {                                                         // 뒤에서 추적, 배럴 안에서는 터널 속으로
      const q = g.q, inside = 1 - smooth(lerp(.7, .2, tall), lerp(1.9, 1.1, tall), q), d = 7.5 * k + .10 * H;
      // [카메라 위치, 바라보는 곳]. 세로 화면은 좌우가 좁으므로 더 뒤로 돌아가 앞을 길게 봅니다
      const wide = this.mobile ? VIEW_WIDE_PHONE : VIEW_WIDE, [cx, cy, cz, lx, ly, lz] = wide.map((v, i) => lerp(v, VIEW_TALL[i], tall) * d);
      const chase = p.clone().add(V(cx, cy, cz));
      // 세로 화면에서 말리는 곳에 가까워지면 물마루가 서퍼를 가리지 않게 카메라를 낮춥니다
      chase.z = lerp(chase.z, Math.min(chase.z, .5 * H + k), tall * (1 - smooth(1.8, 2.8, q)));
      const back = Math.min(.5 * H, 9 + .12 * H, Math.max(3.5 * k, (q + .85) * .75 * H));
      const tube = V(p.x - back, lerp(p.y, -.62 * H, .55), Math.max(p.z + 1.2 * k, .34 * H));
      want = chase.lerp(tube, inside);
      look = p.clone().add(V(lx, ly, lz))
        .lerp(p.clone().add(V(4 * k + .2 * H * tall, -.03 * H, .09 * H)), inside);
    }
    want.z = Math.max(want.z, 1.6 + .02 * H);
    if (!this.camPos) { this.camPos = want.clone(); this.camLook = look.clone(); }
    this.camPos.lerp(want, damp(4.5, dt));
    this.camLook.lerp(look, damp(6, dt));
    const c = this.camera, sh = this.calm ? 0 : g.shake * (.05 + .004 * H);
    c.position.copy(this.camPos).add(V(Math.sin(g.t * 37), Math.sin(g.t * 43 + 1), Math.sin(g.t * 51 + 2)).multiplyScalar(sh));
    c.lookAt(this.camLook);
    const lens = this.calm ? 24 : 24 - 5 * clamp(g.v - 1) - (g.boosting ? 3 : 0);
    this.lens += (lens - this.lens) * damp(3, dt);
    // 세로 화면에서는 좌우가 너무 좁아지지 않게 세로 화각을 넓힙니다
    const vf = 2 * Math.atan(10.125 / this.lens), half = Math.tan(.44) * 24 / this.lens;
    c.fov = Math.min(84, Math.max(vf, 2 * Math.atan(half / this.aspect)) * 180 / Math.PI);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  emit(x, y, z, vx, vy, vz, size, life) {
    const s = this.sp, i = s.next;
    s.next = (i + 1) % s.n;
    s.pos[i * 3] = x + this.moved; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z;
    s.vel[i * 3] = vx; s.vel[i * 3 + 1] = vy; s.vel[i * 3 + 2] = vz;
    s.size[i] = size; s.life[i] = s.max[i] = life;
  }

  // 화면 원점이 서퍼를 따라가므로, 떠 있는 물방울은 서퍼가 움직인 만큼 뒤로 밀어 줍니다
  _spray(g, dt) {
    const s = this.sp, H = g.height, root = Math.sqrt(G * H), rate = s.n / 1400 * dt * 60, o = this._o || (this._o = [0, 0, 0, 0, 0, 0]);
    const count = n => Math.floor(n * rate + Math.random()), curl = g.curl - g.x;
    const moved = this.moved = this.lastX === undefined ? 0 : g.x - this.lastX;
    this.lastX = g.x;
    if (Math.abs(moved) > 200) s.life.fill(0);
    for (let n = count(9); n--;) {                                   // 립이 떨어져 폭발하는 곳
      const q = uni(-2.8, -.5);
      this.emit(curl + q * H, -uni(1.4, 2.9) * H, uni(0, .25) * H, (.35 + .25 * gauss()) * root, (-.25 + .25 * gauss()) * root, uni(.25, 1) * root, uni(.05, .17) * H, uni(.9, 2.2));
    }
    for (let n = count(6); n--;) {                                   // 바람에 날리는 마루의 물보라
      const q = uni(-.4, 5.5) * uni(.4, 1);
      this.field.sample(q, 1, H, o);
      this.emit(curl + q * H, o[0] + .05 * H, o[1] + .02 * H, .06 * gauss() * root, uni(.15, .55) * root, uni(.05, .3) * root, uni(.02, .07) * H, uni(.7, 1.6));
    }
    const hit = g.events.some(e => e.type === 'land' || e.type === 'hit'), k = g.scale, riding = g.mode === 'play' || g.mode === 'title';
    let n = riding ? (hit ? 60 : g.air ? 0 : count(2 + 5 * Math.abs(g.th) + (g.boosting ? 4 : 0))) : g.mode === 'wipeout' ? count(10) : 0;
    const bx = this.pos.x - this.fwd.x * k, by = this.pos.y - this.fwd.y * k, bz = this.pos.z - this.fwd.z * k;
    const sx = this.nrm.x * 3.2 - this.fwd.x * 2, sy = this.nrm.y * 3.2 - this.fwd.y * 2 + 1.5 * g.th, sz = this.nrm.z * 3.2 + 1.2 - this.fwd.z * 2 + 2.5 * g.th;
    while (n-- > 0) {                                                // 보드가 튀기는 물
      const a = uni(.3, 1.5), j = .22 * k;
      this.emit(bx + gauss() * j, by + gauss() * j, bz + gauss() * j, sx * a + 1.4 * gauss() + g.v * g.curlSpeed * .55, sy * a + 1.4 * gauss(), sz * a + 1.4 * gauss(), uni(.1, .42) * k, uni(.3, .85));
    }
    const drag = 1 - .5 * dt, P = s.iPos.array, D = s.iData.array;
    for (let i = 0; i < s.n; i++) {
      if (s.life[i] <= 0) { D[i * 2 + 1] = 0; continue; }
      s.life[i] -= dt;
      const a = i * 3, age = Math.max(0, s.life[i] / s.max[i]);
      s.vel[a + 2] -= 6.5 * dt;
      for (let c = 0; c < 3; c++) { s.vel[a + c] *= drag; s.pos[a + c] += s.vel[a + c] * dt; }
      s.pos[a] -= moved;
      P[a] = s.pos[a]; P[a + 1] = s.pos[a + 1]; P[a + 2] = s.pos[a + 2];
      D[i * 2] = s.size[i] * (1.7 - .9 * age);
      D[i * 2 + 1] = clamp(age * 1.4) * .62;
    }
    s.iPos.needsUpdate = s.iData.needsUpdate = true;
  }
}
