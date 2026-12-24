// How 채운 looks on screen: face-only shading, skin and rim tones, the lighter mesh for play distance, gaze, blinking and lip movement.
import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { clamp, damp, rand, wrap } from './util.js'; import { CAST } from './cast.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _y = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const patch = (m, key, f) => { const old = m.onBeforeCompile, k0 = m.customProgramCacheKey; m.onBeforeCompile = function (s, r) { old?.call(this, s, r); f(s); }; m.customProgramCacheKey = function () { return k0.call(this) + key; }; };
const SKIN = /Face_Skin|Face_Mouth|Skin_Body/, HAIR = /^(Hair|HairCap|Fringe|HairFront)/;
// Korean syllable -> mouth shape of its vowel
const VOW = ['aa', 'ee', 'aa', 'ee', 'oh', 'ee', 'oh', 'ee', 'oh', 'aa', 'ee', 'ee', 'oh', 'ou', 'oh', 'ee', 'ih', 'ou', 'ou', 'ih', 'ih'];
export const mouthOf = ch => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? VOW[Math.floor(c % 588 / 28)] : null; };

export class Look {
  constructor(gltf, alt, who = 'chae') {
    const rim = new THREE.Color(CAST[who].tint);
    const v = this.vrm = gltf.userData.vrm; this.u = { uHI: { value: new THREE.Matrix4() }, uL: { value: new THREE.Vector3(0, .5, 1) } }; this.lods = []; this.far = false; this.gaze = new THREE.Object3D(); this.gz = new THREE.Vector3(0, 1.4, 5); this.sac = new THREE.Vector3(); this.sacT = 1; this.blink = 2; this.ex = {}; this.mood = null; this.say = null; v.lookAt && (v.lookAt.target = this.gaze);
    const wait = [], hold = new Set(); v.scene.traverse(o => { if (o.isMesh && o.geometry.userData.lod !== undefined) { hold.add(o.geometry); wait.push(gltf.parser.getDependency('accessor', o.geometry.userData.lod).then(a => this.lods.push([o.geometry, o.geometry.index, a]))); } }); this.ready = Promise.all(wait);
    v.scene.traverse(o => { if (o.isMesh && !hold.has(o.geometry)) { const p = o.parent, w = new THREE.Group(); w.add(o); VRMUtils.removeUnnecessaryVertices(w); p.add(o); } });
    v.scene.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; const L = [].concat(o.material); o.castShadow = !L.every(m => m.transparent); if (L.some(m => /Face_/.test(m.name))) o.receiveShadow = false;
      for (const m of L) { if (alt && m.color) m.color.multiply(new THREE.Color(.80, .72, 1)); if (!m.isMToonMaterial || m.lk) continue; m.lk = 1; m.giEqualizationFactor = .9; const n = m.name;
        if (/Face_(Eye|Brow|High)/.test(n)) patch(m, 'eye', h => { h.fragmentShader = h.fragmentShader.replace(/texture2D\( map, (\w+) \)/g, 'texture2D( map, $1, -1.6 )'); }); /* crisper eyes at a distance */
        if (m.isOutline) continue;
        if (SKIN.test(n)) this.skin(m, /Face_/.test(n)); else if (/^(Fringe|HairFront)/.test(n)) m.parametricRimColorFactor.set(0, 0, 0); else if (HAIR.test(n)) { if (who === 'chae') m.parametricRimColorFactor.set(.66, .22, .34); else m.parametricRimColorFactor.copy(rim).multiplyScalar(.55); m.parametricRimFresnelPowerFactor = 4.2; m.rimLightingMixFactor = .7; } else if (/^(Cloth|Corsage|Acc)/.test(n)) { m.parametricRimColorFactor.set(.30, .20, .27); m.parametricRimFresnelPowerFactor = 3.6; m.rimLightingMixFactor = .7; } } });
  }
  // the scene light is pink: skin gets its pale tone back.  The face ignores its own bumps and is lit by one clean edge that travels with the light's angle.
  skin(m, face) {
    patch(m, face ? 'face2' : 'skin2', h => {
      h.fragmentShader = h.fragmentShader.replace('material.diffuseColor = diffuseColor.rgb;', 'diffuseColor.rgb = pow( diffuseColor.rgb, vec3( 1.0, .93, .90 ) ) * vec3( 1.02, 1.17, 1.25 ); material.diffuseColor = diffuseColor.rgb;').replace('material.shadeColor = shadeColorFactor;', 'material.shadeColor = vec3( 1.0, .815, .80 );');
      if (!face) return; Object.assign(h.uniforms, this.u);
      h.vertexShader = h.vertexShader.replace('void main() {', 'varying vec3 vHp;varying vec3 vHn;uniform mat4 uHI;\nvoid main() {').replace(/}\s*$/, 'mat4 iv=inverse(viewMatrix);vHp=(uHI*(iv*vec4(-vViewPosition,1.))).xyz;vHn=mat3(uHI)*(mat3(iv)*vNormal);}');
      h.fragmentShader = h.fragmentShader.replace('uniform vec3 litFactor;', `uniform vec3 litFactor;varying vec3 vHp;varying vec3 vHn;uniform vec3 uL;
        float faceLit(){vec2 l=normalize(uL.xz+vec2(1e-4));float an=acos(clamp(l.y,-1.,1.)),x=vHp.x*sign(l.x)/.066;float y=(vHp.y-.055)/.07;float th=(an-1.62)*1.45+.20*y*y-.10*sin(y*2.6);
          float lit=smoothstep(-.045,.045,x-th);lit*=smoothstep(-.60,-.50,normalize(vHn).y);return lit;}`).replace(/float shading = getShading\( dotNL, shadow, material\.shadingShift \);/g, 'float shading = faceLit();');
    });
  }
  setFar(v) { if (v === this.far) return; this.far = v; for (const [g, a, b] of this.lods) g.index = v ? b : a; }
  speak(text, sec) { this.say = text ? { t: 0, sec, s: [...text].map(mouthOf) } : null; }
  // p: the player; T: point to look at or null
  update(dt, p, cam, sun, T) {
    const W = p.rig.W.head, hq = _q.copy(_y.setFromAxisAngle(Y, p.yaw)).multiply(p.rig.Q.head); this.u.uHI.value.copy(_m.compose(p.at(W.x, W.y, W.z), hq, ONE)).invert(); this.u.uL.value.copy(sun.position).sub(sun.target.position).normalize().applyQuaternion(hq.clone().invert());
    const H = p.at(W.x, W.y + .07, W.z); this.setFar(H.distanceTo(cam.position) > (p.g.q > 1 ? 5.6 : 2.4));
    this.sacT -= dt; if (this.sacT < 0) { this.sacT = rand(.7, 2.6); this.sac.set(rand(-.10, .10), rand(-.05, .05), 0); } const F = _p.set(0, 0, 1).applyQuaternion(hq); let g; if (T) { const d = T.clone().sub(H), a = Math.abs(wrap(Math.atan2(d.x, d.z) - Math.atan2(F.x, F.z))); g = a < 1.15 ? T.clone() : null; } g ??= H.clone().addScaledVector(F, 4); g.x += this.sac.x; g.y += this.sac.y; const k = 1 - Math.exp(-dt * 16); this.gz.lerp(g, k); this.gaze.position.copy(this.gz); this.gaze.updateMatrixWorld();
    const E = this.vrm.expressionManager; if (!E) return; this.blink -= dt; let b = this.blink < .15 ? Math.sin((.15 - Math.max(0, this.blink)) / .15 * Math.PI) : 0; if (this.blink < 0) this.blink = Math.random() < .16 ? .24 : rand(2, 5.5);
    const n = p.name, c = p.clip, f = { angry: c && !['win', 'dead', 'land', 'jump', 'fall', 'talk'].includes(n) && !c.calm ? .7 : 0, sad: n === 'dead' ? 1 : 0, relaxed: n === 'win' ? .8 : 0, happy: 0, Surprised: 0, aa: ['hit', 'down'].includes(n) && p.t < .3 ? .7 : c?.ev && !c.cine && !c.calm ? .22 : 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    if (this.mood) { f.angry = 0; for (const e in this.mood) f[e] = this.mood[e]; } if (n === 'dead' && p.t > 1.2) b = 1; if (n === 'r' && p.t < .42) b = 1; if (this.mood?.blink) b = Math.max(b, this.mood.blink); if (this.say) { const s = this.say, i = Math.floor((s.t += dt) / s.sec * s.s.length); if (i >= s.s.length) this.say = null; else { const q = s.t / s.sec * s.s.length % 1; f.aa = 0; if (s.s[i]) f[s.s[i]] = (.30 + .34 * Math.sin(q * Math.PI)) * (s.s[i] === 'aa' ? .8 : .95); } }
    for (const e in f) { const v = damp(this.ex[e] ?? 0, f[e], /aa|ih|ou|ee|oh/.test(e) ? 26 : 9, dt); if (Math.abs(v - (this.ex[e] ?? 0)) > 1e-4 || v > .002) { this.ex[e] = v; E.setValue(e, v); } } E.setValue('blink', b * (1 - (this.ex.happy ?? 0)));
  }
}
