// Scene -> HDR target -> bloom pyramid -> final grade (distortion, radial blur, flash, vignette)
import * as THREE from 'three';
import { G, damp } from './util.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });

export class Post {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.pre = mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*px;c+=min(texture2D(t,vUv+o).rgb,vec3(9.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.80,1.9,l),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.down = mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv-px).rgb+texture2D(t,vUv+px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = mat(`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,vUv+vec2(px.x,0.)*2.).rgb+texture2D(t,vUv-vec2(px.x,0.)*2.).rgb+texture2D(t,vUv+vec2(0.,px.y)*2.).rgb+texture2D(t,vUv-vec2(0.,px.y)*2.).rgb+2.*(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.*k+texture2D(b,vUv).rgb,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .9 } });
    this.fin = mat(`varying vec2 vUv;uniform sampler2D t,b;uniform float time,blur,ca,inv,flash,vig,gray,asp,bloom,sat;uniform vec3 fcol,tint;uniform vec2 bc;uniform vec4 w[4];
      vec3 S(vec2 u){return texture2D(t,u).rgb;}
      void main(){vec2 u=vUv;
        for(int i=0;i<4;i++){if(w[i].w>0.){vec2 d=u-w[i].xy;d.x*=asp;float l=length(d),r=w[i].z,k=exp(-pow((l-r)/.055,2.));vec2 n=d/max(l,1e-4);n.x/=asp;u-=n*k*w[i].w*.055;}}
        vec2 dir=(u-bc);vec3 c;
        if(blur>.002){c=vec3(0.);float s=0.;for(int i=0;i<8;i++){float f=float(i)/7.;float q=1.-f*.5;c+=S(u-dir*f*blur)*q;s+=q;}c/=s;}else c=S(u);
        if(ca>.0005){c.r=mix(c.r,S(u+dir*ca).r,.85);c.b=mix(c.b,S(u-dir*ca).b,.85);}
        c+=texture2D(b,u).rgb*bloom;
        float mx=max(c.r,max(c.g,c.b));if(mx>.72){float k=(.72+(1.-exp(-(mx-.72)*.9))*.34)/mx;c=mix(c/(1.+max(vec3(0.),c-.72)*.62),c*k+vec3(1.)*max(0.,mx-3.2)*.07,.78);}                       // soft shoulder, keeps the toon colours below it exact
        float l=dot(c,vec3(.3,.55,.15));c=mix(vec3(l),c,sat);
        c*=tint;
        if(inv>.0){float s=smoothstep(.40,.46,l)+smoothstep(.055,.02,l)*.0;c=mix(c,mix(vec3(.96),vec3(.02,.0,.0),s)-vec3(.0,.93,.88)*smoothstep(.30,.36,l)*(1.-s),inv);}
        c=mix(c,fcol,flash);
        vec2 q=vUv-.5;c*=1.-vig*smoothstep(.25,.95,length(q*vec2(1.05,1.2)));
        c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
        gl_FragColor=vec4(c,1.);}`,
      { t: { value: null }, b: { value: null }, time: { value: 0 }, blur: { value: 0 }, ca: { value: 0 }, inv: { value: 0 }, flash: { value: 0 }, vig: { value: .55 }, gray: G.gray, asp: { value: 1 }, bloom: { value: .55 }, sat: { value: 1.06 }, fcol: { value: new THREE.Color(1, 1, 1) }, tint: { value: new THREE.Color(1, 1, 1) }, bc: { value: new THREE.Vector2(.5, .5) }, w: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } });
    this.waves = []; this.blurT = 0; this.caT = 0; this.flashT = 0; this.invT = 0; this.hurt = 0; this.rts = [];
  }
  size(w, h, samples, levels) {
    this.rt?.dispose(); this.rts.forEach(r => r.dispose()); this.w = w; this.h = h; const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); this.rts = [];
    for (let i = 0; i < levels; i++) this.rts.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1 + (levels < 5 ? 1 : 0))), Math.max(2, h >> (i + 1 + (levels < 5 ? 1 : 0))), o), new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1 + (levels < 5 ? 1 : 0))), Math.max(2, h >> (i + 1 + (levels < 5 ? 1 : 0))), o));
    this.levels = levels; this.fin.uniforms.asp.value = w / h;
  }
  wave(pos, cam, k = 1, dur = .45, r = .55) { const v = pos.clone().project(cam); if (v.z < 1) { this.waves.push({ x: v.x * .5 + .5, y: v.y * .5 + .5, t: 0, dur, k, r }); if (this.waves.length > 4) this.waves.shift(); } }
  blur(k, x = .5, y = .5) { this.blurT = Math.max(this.blurT, k); this.fin.uniforms.bc.value.set(x, y); }
  flash(k, c = 0xffffff) { this.flashT = k; this.fin.uniforms.fcol.value.set(c); }
  update(dt) {
    const u = this.fin.uniforms; this.blurT = damp(this.blurT, 0, 7, dt); this.caT = damp(this.caT, 0, 7, dt); this.flashT = damp(this.flashT, 0, 9, dt); this.hurt = damp(this.hurt, 0, 3, dt); if (this.invT > 0) this.invT -= dt;
    u.blur.value = this.blurT; u.ca.value = this.caT + this.hurt * .01; u.flash.value = this.flashT < .01 ? 0 : this.flashT; u.inv.value = this.invT > 0 ? 1 : 0; u.vig.value = .52 + G.gray.value * .25 + this.hurt * .5; u.tint.value.setRGB(1, 1 - this.hurt * .3, 1 - this.hurt * .3);
    this.waves = this.waves.filter(w => (w.t += dt) < w.dur);
    for (let i = 0; i < 4; i++) { const w = this.waves[i], q = u.w.value[i]; if (w) { const f = w.t / w.dur; q.set(w.x, w.y, w.r * (1 - (1 - f) ** 2), w.k * (1 - f)); } else q.w = 0; }
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    const r = this.r, R = this.rts, L = this.levels; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    this.pre.uniforms.t.value = this.rt.texture; this.pre.uniforms.px.value.set(1.5 / this.w, 1.5 / this.h); this.pass(this.pre, R[0]);
    for (let i = 1; i < L; i++) { this.down.uniforms.t.value = R[(i - 1) * 2].texture; this.down.uniforms.px.value.set(1 / R[(i - 1) * 2].width, 1 / R[(i - 1) * 2].height); this.pass(this.down, R[i * 2]); }
    let src = R[(L - 1) * 2]; for (let i = L - 2; i >= 0; i--) { const u = this.up.uniforms; u.t.value = src.texture; u.b.value = R[i * 2].texture; u.px.value.set(.5 / src.width, .5 / src.height); this.pass(this.up, R[i * 2 + 1]); src = R[i * 2 + 1]; }
    this.fin.uniforms.t.value = this.rt.texture; this.fin.uniforms.b.value = src.texture; this.pass(this.fin, null);
  }
}
