// The weapon: a black-and-crimson umbrella with thorned ribs that opens, closes and burns along its edge.
import * as THREE from 'three';
import { G, NOISE, grayable } from './util.js';
const N = 10, R = 12, S = 6; export const TIP = 1.02, BACK = .30;
export class Umbrella {
  constructor(tint = 0xff2438) {
    this.g = new THREE.Group(); this.open = -1; const g = this.g;
    const met = new THREE.MeshStandardMaterial({ color: 0xcfa863, metalness: .95, roughness: .32 }), blk = new THREE.MeshStandardMaterial({ color: 0x17161c, metalness: .7, roughness: .38 }), red = this.red = new THREE.MeshStandardMaterial({ color: 0x5a0a14, emissive: tint, emissiveIntensity: 1.2, roughness: .4 });
    const add = (geo, m, y = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
    add(new THREE.CylinderGeometry(.0105, .0115, TIP + BACK - .12, 8), blk, (TIP - BACK - .12) / 2);
    add(new THREE.ConeGeometry(.017, .17, 6), met, TIP + .06); add(new THREE.TorusGeometry(.021, .007, 6, 12), met, TIP - .03, Math.PI / 2); add(new THREE.TorusGeometry(.020, .006, 6, 12), met, .13, Math.PI / 2); add(new THREE.TorusGeometry(.017, .005, 6, 12), met, -.10, Math.PI / 2);
    add(new THREE.CylinderGeometry(.0155, .0155, .22, 8), red, .01);
    // crook handle with a heart-shaped lock
    const cr = new THREE.CatmullRomCurve3([[0, -.12, 0], [0, -.23, 0], [0, -.285, .012], [0, -.315, .05], [0, -.30, .092], [0, -.262, .105]].map(p => new THREE.Vector3(...p))); add(new THREE.TubeGeometry(cr, 18, .013, 8), met); add(new THREE.SphereGeometry(.019, 10, 8), met, -.258).position.z = .105;
    const h = new THREE.Shape(); h.moveTo(0, -.034); h.bezierCurveTo(-.05, .0, -.028, .036, 0, .018); h.bezierCurveTo(.028, .036, .05, 0, 0, -.034); const hg = new THREE.ExtrudeGeometry(h, { depth: .014, bevelSize: .003, bevelThickness: .003, bevelSegments: 1 }); this.heart = add(hg, met, -.35); this.heart.position.set(0, -.315, .098);
    // canopy: rows from the cap to the rim, thorn blades at the rib ends
    const nu = N * S + 1; this.nu = nu; const cnt = nu * R; this.pos = new Float32Array(cnt * 3); const uv = new Float32Array(cnt * 2), ix = []; for (let j = 0; j < R; j++) for (let i = 0; i < nu; i++) { uv[(j * nu + i) * 2] = i / S; uv[(j * nu + i) * 2 + 1] = j / (R - 1); if (j < R - 1 && i < nu - 1) { const a = j * nu + i; ix.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1); } }
    this.cg = new THREE.BufferGeometry(); this.cg.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.cg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.cg.setIndex(ix);
    this.heat = { value: 0 }; const cm = this.cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .34, metalness: .35, side: THREE.DoubleSide, envMapIntensity: 1.1 });
    cm.onBeforeCompile = s => { s.uniforms.uHeat = this.heat; s.uniforms.uT = G.time; s.uniforms.uTint = { value: new THREE.Color(tint) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;uniform float uHeat,uT;uniform vec3 uTint;' + NOISE).replace('#include <map_fragment>', `float rib=abs(fract(vU.x+.5)-.5);float ribL=1.-smoothstep(.012,.034,rib);float rim=smoothstep(.90,.93,vU.y);float vine=smoothstep(.030,.0,abs(rib-.23-.13*sin(vU.y*19.+floor(vU.x)*2.)))*smoothstep(.25,.4,vU.y)*(1.-smoothstep(.86,.90,vU.y));
        vec3 silk=gl_FrontFacing?mix(vec3(.012,.012,.024),vec3(.035,.040,.085),vU.y*vU.y):mix(vec3(.10,.006,.014),vec3(.30,.014,.030),vU.y);silk=mix(silk,vec3(.24,.012,.026),rim);silk=mix(silk,vec3(.44,.30,.13),ribL*.8);silk=mix(silk,vec3(.32,.02,.04),vine*(gl_FrontFacing?.8:.2));diffuseColor.rgb=silk;`)
        .replace('#include <emissivemap_fragment>', 'float fl=.5+.5*vn(vec2(vU.x*3.,vU.y*5.-uT*5.));totalEmissiveRadiance+=uTint*(rim*1.6+vine*1.2+ribL*.5+pow(vU.y,3.)*.8*fl)*uHeat;'); };
    this.canopy = add(this.cg, cm); this.canopy.frustumCulled = false;
    const bl = new THREE.ConeGeometry(.012, .115, 4); bl.scale(1, 1, .4); bl.translate(0, .045, 0); this.blades = new THREE.InstancedMesh(bl, met, N); this.blades.frustumCulled = false; this.blades.castShadow = true; g.add(this.blades); this.set(0, 0);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(.34, 1.55), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { h: this.heat, c: { value: new THREE.Color(tint) } }, vertexShader: 'varying vec2 u;void main(){u=uv;vec3 a=normalize((modelViewMatrix*vec4(0.,1.,0.,0.)).xyz);vec4 p=modelViewMatrix*vec4(0.,position.y+.42,0.,1.);vec3 s=normalize(cross(a,p.xyz));p.xyz+=s*position.x;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;uniform float h;uniform vec3 c;void main(){float a=exp(-pow((u.x-.5)*7.,2.))*smoothstep(0.,.25,u.y)*smoothstep(1.,.85,u.y);gl_FragColor=vec4(c*a*h*.55,1.);}' })); this.glow.frustumCulled = false; g.add(this.glow);
    [met, blk].forEach(m => m.envMapIntensity = 1.3);
  }
  set(open, spin) {
    this.canopy.rotation.y = this.blades.rotation.y = spin; if (Math.abs(open - this.open) < .002) return; this.open = open; const { nu, pos } = this, M = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), q = new THREE.Quaternion(), o = Math.max(0, open), Lr = .76;
    for (let j = 0; j < R; j++) { const v = j / (R - 1); for (let i = 0; i < nu; i++) {
      const u = i / S, f = Math.abs((u % 1) - .5) * 2, a = u / N * Math.PI * 2, sag = 1 - (1 - f * f) * .085 * v * o; // f=1 on a rib, 0 between ribs
      const rO = .66 * Math.sin(v * 1.30) / Math.sin(1.30) * sag, yO = TIP - .06 - .30 * (1 - Math.cos(v * 1.30)) / (1 - Math.cos(1.30)) - (1 - f * f) * .015 * v;
      const pl = .5 + .5 * f, rC = (.014 + .034 * Math.sin(Math.min(1, v * 1.12) * 2.75)) * pl + .004, yC = TIP - .06 - Lr * v * (1 - .06 * (1 - f)); const tw = (1 - o) * v * .55, r = rC + (rO - rC) * o, y = yC + (yO - yC) * o, k = (j * nu + i) * 3; pos[k] = Math.sin(a + tw) * r; pos[k + 1] = y; pos[k + 2] = Math.cos(a + tw) * r; } }
    for (let i = 0; i < N; i++) { const k = ((R - 1) * nu + i * S) * 3, k0 = ((R - 2) * nu + i * S) * 3; const p = new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2]); d.set(pos[k] - pos[k0], pos[k + 1] - pos[k0 + 1], pos[k + 2] - pos[k0 + 2]).normalize(); d.addScaledVector(new THREE.Vector3(p.x, 0, p.z).normalize(), .5 * o).normalize(); M.compose(p, q.setFromUnitVectors(Y, d), new THREE.Vector3(1, .55 + .75 * o, 1)); this.blades.setMatrixAt(i, M); }
    this.blades.instanceMatrix.needsUpdate = true; this.cg.attributes.position.needsUpdate = true; this.cg.computeVertexNormals();
    const n = this.cg.attributes.normal.array; for (let j = 0; j < R; j++) { const a = j * nu * 3, b = (j * nu + nu - 1) * 3; for (let c = 0; c < 3; c++) { const s = n[a + c] + n[b + c]; n[a + c] = n[b + c] = s / 2; } }
  }
}
