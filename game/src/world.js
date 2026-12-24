// Arena: wet stone tiles with metal seams, a crimson city hanging from the night sky, horizon mist, embers.
import * as THREE from 'three';
import { G, NOISE, rand } from './util.js';

const c3 = (...a) => ({ value: new THREE.Vector3(...a) });
// colours of the air, shared by the sky, the ground, buildings and people.  A theme moves all of them together
export const mistU = { uM1: c3(.36, .14, .22), uM2: c3(.84, .50, .66), uM3: c3(.10, .05, .07), uM4: c3(.115, .040, .062), uMo: c3(.10, .13, .05), uFg: { value: 92 } };
export const MIST = 'uniform vec3 uM1,uM2,uM3,uM4,uMo;uniform float uFg;vec3 mistCol(vec3 d){float a=atan(d.x,d.z);return mix(uM1,uM2,.5+.5*sin(a*2.+.6))*(.8+.25*sin(a*5.));}';
const skyU = { uZ1: c3(.017, .011, .020), uZ2: c3(.004, .003, .007), uN1: c3(.30, .17, .34), uN2: c3(.42, .08, .14), uH1: c3(1, .72, .84), uH2: c3(.75, .06, .16), uB: c3(.05, .026, .036), uSD: c3(.3, .5, 1), uSC: c3(0, 0, 0), uSk: { value: new THREE.Vector4(1, 0, 1, 0) } }; // uSk: stars, clouds, curtains, eclipse
// m1 m2 m3 m4 mist, z1 z2 zenith, n1 n2 clouds of light, h1 h2 horizon, b below, sd/sc disc in the sky, k [stars, clouds, curtains, eclipse], city the hanging city, sun [colour, strength, direction], amb [sky, ground, strength], motes colour + drift
export const THEMES = {
  red: { m: [[.36, .14, .22], [.84, .50, .66], [.10, .05, .07], [.115, .040, .062]], fog: 92, z: [[.017, .011, .020], [.004, .003, .007]], n: [[.30, .17, .34], [.42, .08, .14]], h: [[1, .72, .84], [.75, .06, .16]], b: [.05, .026, .036], sc: [0, 0, 0], k: [1, 0, 1, 0], city: 1, sun: [0xffd9dc, 2.1, [6, 14, -7]], amb: [0xd6c4ea, 0x6d3444, 1.25], mo: [[1, .16, .20], 1], fl: [1, 1, 1] },
  still: { m: [[.10, .17, .30], [.34, .52, .74], [.045, .065, .10], [.030, .050, .095]], fog: 110, z: [[.012, .022, .052], [.002, .005, .016]], n: [[.14, .26, .50], [.10, .16, .40]], h: [[.55, .80, 1], [.10, .22, .50]], b: [.02, .034, .055], sd: [.35, .55, .8], sc: [.85, 1.0, 1.25], k: [1.6, 0, 0, 0], city: 0, sun: [0xbfdcff, 1.9, [6, 14, 9]], amb: [0xa9c4f0, 0x33405c, 1.15], mo: [[.45, .80, 1.2], .04], fl: [.72, .86, 1.12] },
  forest: { m: [[.16, .27, .20], [.55, .70, .44], [.060, .085, .055], [.085, .125, .090]], fog: 78, z: [[.075, .150, .165], [.018, .050, .085]], n: [[.20, .34, .28], [.24, .30, .14]], h: [[.95, 1, .72], [.36, .48, .16]], b: [.04, .065, .04], sd: [.55, .52, .55], sc: [1.3, 1.15, .72], k: [.22, .7, 0, 0], city: 0, sun: [0xfff0c4, 2.7, [8, 13, 7]], amb: [0xc7e8d8, 0x39482a, 1.35], mo: [[.75, 1.2, .35], .55], fl: [.8, 1, .75] },
  sea: { m: [[.10, .15, .20], [.32, .42, .50], [.040, .055, .070], [.045, .060, .080]], fog: 105, z: [[.032, .046, .062], [.008, .014, .024]], n: [[.14, .20, .27], [.10, .16, .20]], h: [[.70, .88, 1], [.62, .30, .10]], b: [.012, .020, .028], sd: [-.5, .30, .8], sc: [.62, .74, .86], k: [.28, 1.0, 0, 0], city: 0, sun: [0xd4e6ff, 1.9, [-7, 13, 8]], amb: [0xb4cce4, 0x2c343f, 1.2], mo: [[.9, .55, .25], .8], fl: [.72, .84, 1] },
  deep: { m: [[.03, .12, .17], [.08, .32, .38], [.018, .050, .062], [.016, .048, .062]], fog: 60, z: [[.010, .040, .055], [.002, .012, .020]], n: [[.05, .22, .26], [.03, .10, .16]], h: [[.30, .85, .95], [.05, .25, .30]], b: [.008, .024, .030], sc: [0, 0, 0], k: [0, .5, 0, 0], city: 0, sun: [0x9fe4f0, 1.3, [3, 16, 3]], amb: [0x88c8d8, 0x14303a, 1.15], mo: [[.30, 1.1, 1.3], .5], fl: [.5, .9, 1] },
  forge: { m: [[.24, .13, .07], [.62, .38, .18], [.075, .048, .032], [.060, .040, .030]], fog: 80, z: [[.030, .022, .018], [.008, .006, .006]], n: [[.30, .16, .06], [.22, .10, .04]], h: [[1, .70, .36], [.80, .30, .06]], b: [.030, .020, .014], sc: [0, 0, 0], k: [0, .8, 0, 0], city: 0, sun: [0xffdcae, 1.9, [5, 14, -6]], amb: [0xe8cfae, 0x4a3524, 1.15], mo: [[1.3, .62, .16], 1.3], fl: [1, .9, .72] },
  moon: { m: [[.30, .035, .045], [.72, .16, .14], [.085, .020, .024], [.100, .018, .024]], fog: 130, z: [[.030, .004, .008], [.006, .001, .003]], n: [[.40, .06, .08], [.30, .10, .04]], h: [[1, .42, .32], [.90, .10, .06]], b: [.030, .006, .010], sd: [.0, .42, 1], sc: [1.25, .16, .10], k: [.9, .55, .4, 1], city: 0, sun: [0xffb9a6, 2.0, [2, 13, 9]], amb: [0xe0a8ac, 0x4a1a20, 1.15], mo: [[1.3, .22, .12], 1.5], fl: [1, .62, .60] },
  mind: { m: [[.60, .56, .58], [.92, .88, .88], [.16, .15, .155], [.36, .33, .345]], fog: 58, z: [[.52, .49, .51], [.30, .28, .31]], n: [[.10, .06, .07], [.20, .02, .04]], h: [[.75, .70, .72], [.30, .05, .08]], b: [.45, .42, .43], sc: [0, 0, 0], k: [0, .3, 0, 0], city: 0, sun: [0xffffff, 2.1, [4, 14, 6]], amb: [0xffffff, 0x8d8488, 1.5], mo: [[.9, .05, .10], .3], fl: [1.55, 1.5, 1.5] },
  crown: { m: [[.42, .34, .28], [.98, .86, .66], [.13, .11, .085], [.16, .135, .12]], fog: 150, z: [[.050, .058, .110], [.012, .014, .040]], n: [[.50, .38, .24], [.26, .28, .46]], h: [[1, .92, .72], [.70, .48, .20]], b: [.10, .085, .075], sd: [0, .34, 1], sc: [1.5, 1.35, 1.0], k: [1.2, .65, .8, 0], city: 0, sun: [0xfff2d6, 2.5, [3, 13, 8]], amb: [0xe6e0ff, 0x6a5a48, 1.35], mo: [[1.3, 1.05, .55], .8], fl: [1.15, 1.08, .96] },
};
export const GRAY = 'uniform float uGray;vec3 gr(vec3 c){return mix(c,vec3(dot(c,vec3(.3,.5,.2)))*.85,uGray);}';

export class World {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; this.g = new THREE.Group(); scene.add(this.g); this.R = 27;
    this.sky = new THREE.Group(); this.buildSky(); this.g.add(this.sky); this.envs = new Map(); scene.environmentIntensity = 1.0;
    this.buildFloor(); this.buildBarrier(); this.buildMotes();
    this.sun = new THREE.DirectionalLight(0xffd9dc, 2.1); this.sun.position.set(6, 14, -7); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; c.near = 2; c.far = 40; this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .02; scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0xd6c4ea, 0x6d3444, 1.25); scene.add(this.fill);
    this.flash = new THREE.PointLight(0xff3040, 0, 16, 1.6); scene.add(this.flash); this.flashK = 0; this.sunK = 2.1; this.ambK = 1.25; this.sunD = [6, 14, -7]; this.dark = 0; this.setTheme('red');
  }
  // reflections: the finished sky baked into a filtered cube map, the last three kept
  bake(n) { let e = this.envs.get(n); if (e) this.envs.delete(n); else { const tmp = new THREE.Scene(), at = this.sky.position.clone(); this.sky.position.set(0, 0, 0); tmp.add(this.sky); const pm = new THREE.PMREMGenerator(this.r); e = pm.fromScene(tmp, .006, .5, 900); pm.dispose(); this.g.add(this.sky); this.sky.position.copy(at); } this.envs.set(n, e); if (this.envs.size > 3) { const k = this.envs.keys().next().value; this.envs.get(k).dispose(); this.envs.delete(k); } this.env = this.scene.environment = e.texture; }
  setTheme(n) { if (this.theme === n) return; const T = THEMES[n]; if (!T) return; this.theme = n; const u = mistU, k = skyU, S = (q, v) => q.value.set(...v); T.m.forEach((v, i) => S(u['uM' + (i + 1)], v)); u.uFg.value = T.fog; S(u.uMo, T.mo_ ?? [.10, .13, .05]); S(k.uZ1, T.z[0]); S(k.uZ2, T.z[1]); S(k.uN1, T.n[0]); S(k.uN2, T.n[1]); S(k.uH1, T.h[0]); S(k.uH2, T.h[1]); S(k.uB, T.b); const d = new THREE.Vector3(...(T.sd ?? [0, 1, 0])).normalize(); k.uSD.value.copy(d); S(k.uSC, T.sc); k.uSk.value.set(...T.k); for (const o of this.cityG) o.visible = !!T.city; this.sun.color.set(T.sun[0]); this.sun.intensity = this.sunK = T.sun[1]; this.sunD = T.sun[2]; this.fill.color.set(T.amb[0]); this.fill.groundColor.set(T.amb[1]); this.fill.intensity = this.ambK = T.amb[2]; S(this.motes.material.uniforms.uK, T.mo[0]); this.moV = T.mo[1]; S(this.flT, T.fl); this.bake(n); }
  buildSky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uGray: G.gray, uT: G.time, ...mistU, ...skyU },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 uZ1,uZ2,uN1,uN2,uH1,uH2,uB,uSD,uSC;uniform vec4 uSk;uniform float uT;${GRAY}${NOISE}${MIST}
        float stars(vec2 u,float s,float th){vec2 i=floor(u*s),f=fract(u*s)-.5;float h=h21(i);vec2 o=(vec2(h21(i+3.1),h21(i+7.7))-.5)*.7;float r=length(f-o);return step(th,h)*exp(-r*r*(60.+400.*h21(i+1.7)))*(.6+.4*sin(uT*2.*h+h*40.));}
        void main(){vec3 n=normalize(d);float a=atan(n.x,n.z),y=n.y;vec2 u=vec2(a*1.9,y*2.6);
          vec3 c=mix(uZ1,uZ2,smoothstep(.0,.6,y));
          float neb=fbm(u*2.2+vec2(0.,1.))*fbm(u*4.7+9.);c+=uN1*smoothstep(.20,.55,neb)*.20*smoothstep(.03,.3,y);c+=uN2*smoothstep(.25,.6,fbm(u*1.4+31.))*.045*smoothstep(1.,.2,y);
          float cl=.35+1.5*smoothstep(.22,.5,neb);c+=(stars(u,42.,.93)*1.5+stars(u+5.,90.,.95)*.8+stars(u+9.,15.,.97)*2.2)*cl*vec3(1.,.93,1.05)*smoothstep(.05,.22,y)*uSk.x;
          if(uSk.y>0.){vec2 q=n.xz/(max(y,.0)+.22);float cd=fbm(q*1.5+uT*vec2(.006,.003))*.65+fbm(q*4.1-uT*.004)*.35;float cv=smoothstep(.40,.72,cd)*smoothstep(.0,.16,y);c=mix(c,mix(uZ1*1.6,uM2*.62,smoothstep(.42,.80,cd)),cv*uSk.y*.8);}
          if(dot(uSC,uSC)>0.){float sa=acos(clamp(dot(n,uSD),-1.,1.));if(uSk.w>0.){float R=.135;float ds=smoothstep(R+.002,R-.002,sa);vec2 mp=vec2(dot(n,normalize(cross(uSD,vec3(0.,1.,0.)))),n.y-uSD.y);vec3 moon=uSC*(.25+.55*fbm(mp*16.+3.))*(1.-.55*smoothstep(-.02,.16,length(mp-vec2(.05,.045))));c=mix(c,moon,ds);c+=uSC*(exp(-abs(sa-R)*46.)*.95+exp(-max(sa-R,0.)*7.)*.22);}else{c+=uSC*(smoothstep(.030,.026,sa)*2.2+exp(-sa*22.)*.5+exp(-sa*5.)*.13);}}
          float h=abs(y);vec3 m=mistCol(n);float roll=fbm(vec2(a*7.+uT*.01,y*22.));
          c+=m*vec3(.86,.92,1.)*exp(-h*30.)*(.18+.85*roll)*.50;c+=uH1*exp(-h*120.)*.42;c+=uH2*exp(-pow((y-.055)*15.,2.))*.35*roll;
          float cu=smoothstep(.62,.9,fbm(vec2(a*24.,1.)))*exp(-max(y,0.)*9.)*smoothstep(-.01,.03,y);c+=uH1*vec3(1.,.53,.43)*cu*.16*uSk.z;       // curtains of light on the horizon
          if(y<0.)c=mix(c,uB,smoothstep(0.,-.12,y));
          gl_FragColor=vec4(gr(c),1.);}` }));
    dome.renderOrder = -10; this.sky.add(dome); this.cityG = [];
    // hanging city: every tower is one instance; roofs point at the player
    const N = 620, box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, -.5, 0); const m = new THREE.ShaderMaterial({ uniforms: { uGray: G.gray, uT: G.time },
      vertexShader: `attribute float sd;varying vec3 vP,vN,vS;varying float vH,vD,vSd;void main(){vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vP=position*s;vS=s;vN=normal;vH=-position.y;vSd=sd;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vD=length(w.xz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec3 vP,vN,vS;varying float vH,vD,vSd;uniform float uT;${GRAY}${NOISE}
        void main(){vec2 q=abs(vN.x)>.5?vP.zy:vP.xy;vec2 g=q/vec2(2.5,3.4),i=floor(g),f=fract(g);float on=step(.62,h21(i+vSd*91.));float w=step(.18,f.x)*step(f.x,.82)*step(.24,f.y)*step(f.y,.8);
          float strip=step(.86,fract(q.x*.16+vSd))*.9;vec3 hot=mix(vec3(1.,.16,.22),vec3(1.,.62,.66),h21(i*1.7+vSd));float top=1.-vH;
          vec3 c=vec3(.030,.010,.020)*(1.+.5*vN.x);c+=hot*w*on*(.8+2.6*top*top);c+=vec3(1.,.42,.46)*strip*top*1.3;c+=vec3(1.,.16,.24)*(pow(top,2.)*1.0+.045);
          if(abs(vN.y)>.5)c=vec3(.10,.02,.035);
          float fog=smoothstep(90.,330.,vD);c=mix(c,vec3(.30,.055,.10),fog*.62);gl_FragColor=vec4(gr(c),1.);}` });
    const city = new THREE.InstancedMesh(box, m, N), sd = new Float32Array(N), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0;
    const put = (x, z, y, w, h, d) => { if (k < N) { e.set(0, Math.floor(rand(4)) * .02, 0); M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(w, h, d)); city.setMatrixAt(k, M); sd[k++] = Math.random(); } };
    for (const [cx, cz, R, n, H] of [[0, 205, 105, 330, 78], [-190, 60, 80, 120, 60], [185, 40, 85, 120, 62], [20, -210, 90, 50, 50]]) for (let i = 0; i < n; i++) { const a = rand(6.283), r = R * Math.sqrt(Math.random()), f = 1 - r / R, w = rand(5, 13) * (1 + .5 * f); put(cx + Math.cos(a) * r, cz + Math.sin(a) * r * .75, 128, w, 26 + H * f * rand(.45, 1.15) + rand(16), rand(5, 13)); }
    city.count = k; box.setAttribute('sd', new THREE.InstancedBufferAttribute(sd, 1)); city.frustumCulled = false; this.sky.add(city); this.cityG.push(city);
    // light pouring down between the towers
    const sg = new THREE.PlaneGeometry(1, 1); sg.translate(0, -.5, 0); const st = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uGray: G.gray, uT: G.time },
      vertexShader: 'varying vec2 u;varying float s;void main(){u=uv;s=instanceMatrix[3].x;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;varying float s;uniform float uT;${GRAY}void main(){float a=pow(u.y,1.6)*pow(1.-abs(u.x*2.-1.),2.)*(.7+.3*sin(uT*.7+s));gl_FragColor=vec4(gr(vec3(1.,.22,.28))*a*.26,1.);}` }), 90);
    for (let i = 0; i < 90; i++) { const a = rand(-1.1, 1.1) + (i % 5 == 0 ? Math.PI : 0), r = rand(110, 270); const p = new THREE.Vector3(Math.sin(a) * r, 124, Math.cos(a) * r); q.setFromEuler(e.set(0, a, 0)); M.compose(p, q, new THREE.Vector3(rand(2, 9), rand(40, 118), 1)); st.setMatrixAt(i, M); } st.frustumCulled = false; this.sky.add(st); this.cityG.push(st);
    // great dark rails crossing the sky
    const rail = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uGray: G.gray }, vertexShader: 'varying vec3 n;varying vec2 u;varying vec3 v;void main(){n=normalize(mat3(modelMatrix)*normal);u=uv;vec4 w=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec3 n,v;varying vec2 u;${GRAY}void main(){float r=pow(1.-abs(dot(n,v)),3.);float seg=step(.965,fract(u.x*46.));float line=smoothstep(.03,.0,abs(fract(u.y*4.)-.5)*.5);vec3 c=vec3(.030,.030,.040)+vec3(.05,.10,.10)*line*.5+vec3(.45,.16,.22)*r*.35+vec3(.55,.35,.35)*seg*.10;gl_FragColor=vec4(gr(c),1.);}` });
    for (const [R, t, x, y, z, rx, ry, rz] of [[260, 7, 0, 30, 60, 1.46, .1, 0], [330, 10, -60, -10, 40, 1.30, -.5, .1], [210, 4, 60, 70, 0, 1.75, .7, .1]]) { const a = new THREE.Mesh(new THREE.TorusGeometry(R, t, 8, 90), rail); a.position.set(x, y, z); a.rotation.set(rx, ry, rz); a.scale.z = .45; this.sky.add(a); this.cityG.push(a); }
    const sp = new THREE.Mesh(new THREE.ConeGeometry(.9, 46, 5), rail); sp.position.set(18, 22, 330); this.sky.add(sp); this.cityG.push(sp);
  }
  buildFloor() {
    const g = new THREE.CircleGeometry(420, 96); g.rotateX(-Math.PI / 2); const m = this.floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .4, metalness: 0, envMapIntensity: 1 }); this.mirror = { t: { value: null }, m: { value: new THREE.Matrix4() }, k: { value: 0 } }; this.flT = c3(1, 1, 1);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, mistU, { uFl: this.flT, uGray: G.gray, uMir: this.mirror.t, uMirM: this.mirror.m, uMirK: this.mirror.k });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform mat4 uMirM;varying vec4 vMir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vMir=uMirM*vec4(vW,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW;varying vec4 vMir;uniform sampler2D uMir;uniform float uMirK;uniform vec3 uFl;${GRAY}${NOISE}${MIST} float fRough,fMetal,fWet;vec2 fN;`)
        .replace('#include <map_fragment>', `
          vec2 w=vW.xz;float dist=length(vW-cameraPosition),far=smoothstep(14.,75.,dist);
          vec2 p=mat2(.7071,-.7071,.7071,.7071)*w/2.35;vec2 c0=floor(p),f=fract(p);
          vec2 e2=min(f,1.-f);float e=min(e2.x,e2.y);float aw=max(fwidth(p.x),fwidth(p.y));
          vec2 b=mod(c0+vec2(0.,0.),6.);float plus=step(min(abs(b.x-2.),abs(b.y-2.)),.5)*step(max(abs(b.x-2.),abs(b.y-2.)),1.5);   // teal crosses in a field of marble
          float step2=step(.5,mod(floor(c0.x/6.)+floor(c0.y/6.),2.))*step(abs(b.x-b.y),.5)*step(3.5,b.x);float plate=max(plus,step2);
          float centre=1.-smoothstep(5.55,5.6,max(max(abs(w.x),abs(w.y)),(abs(w.x)+abs(w.y))*.7071));plate=max(plate,centre);           // octagonal dais
          float hh=h21(c0+3.);float mar=fbm(w*1.1+hh*20.),vein=smoothstep(.06,.0,abs(fbm(w*.9+hh*31.+mar*1.3)-.5))*.55;
          vec3 stone=mix(vec3(.27,.205,.215),vec3(.58,.47,.46),mar)*(.72+.45*hh);stone=mix(stone,vec3(.17,.12,.14),vein*.5);
          float scr=fbm(w*vec2(9.,1.3)),wear=fbm(w*.55+4.);vec3 steel=mix(vec3(.030,.062,.066),vec3(.075,.125,.125),scr)*(.7+.8*wear);
          vec3 col=mix(stone,steel,plate);float seamW=mix(.055,.030,plate);float seam=1.-smoothstep(seamW,seamW+aw*1.3+.004,e);float groove=smoothstep(.012+aw,.0,abs(e-seamW-.012));
          float inner=1.-smoothstep(.0,aw*1.5+.006,abs(e-.13));                                                                      // inlaid line
          vec3 frame=mix(vec3(.050,.058,.060),vec3(.11,.10,.085),wear);float ro=length(w);
          if(centre>.5){vec2 a2=abs(w);float oc=max(max(a2.x,a2.y),(a2.x+a2.y)*.7071);seam=(1.-smoothstep(.05,.07+aw,abs(oc-5.45)))+(1.-smoothstep(.035,.05+aw,abs(oc-3.2)))+(1.-smoothstep(.03,.045+aw,min(a2.x,a2.y)))*step(3.2,oc);
            float an=atan(w.x,w.y);float q1=max(abs(w.x),abs(w.y)),q2=(abs(w.x)+abs(w.y))*.7071,lw=.022,ea=.012+aw;float em=1.-smoothstep(lw,lw+ea,abs(q1-1.05));em+=1.-smoothstep(lw,lw+ea,abs(q2-1.05));em+=1.-smoothstep(lw,lw+ea,abs(ro-1.72));em+=1.-smoothstep(lw*.8,lw*.8+ea,abs(ro-1.86));em+=1.-smoothstep(.0,ea,min(ro,1.)-.20);em+=(1.-smoothstep(lw,lw+ea,abs(ro-.52)))*step(-.80,cos(an));seam=clamp(seam,0.,1.);frame=mix(frame,vec3(.30,.20,.18),clamp(em,0.,1.));seam=max(seam,clamp(em,0.,1.));inner=0.;}
          col=mix(col,frame,seam);col*=1.-groove*.55;col=mix(col,vec3(.03),inner*.45*(1.-seam));
          float wet=smoothstep(.42,.66,fbm(w*.23+7.))*(1.-seam*.5);fWet=wet;col*=1.-wet*.30;
          col=mix(col,vec3(.17,.12,.135),far*.5);
          diffuseColor.rgb=col*uFl;fMetal=mix(mix(.0,.65,plate),.8,seam);fRough=mix(mix(.42+.22*mar,.40+.25*scr,plate),.42,seam);fRough=mix(fRough,.13,wet);fRough=mix(fRough,.36,far);
          fN=(vec2(vn(w*3.1),vn(w*3.1+40.))-.5)*mix(.05,.012,wet)+(vec2(vn(w*22.),vn(w*22.+9.))-.5)*.05*(1.-wet);fN*=1.-far;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fMetal;')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(fN.x,0.,fN.y,0.)).xyz);')
        .replace('#include <opaque_fragment>', `
          if(uMirK>0.){vec2 mu=vMir.xy/vMir.w+fN*.35;vec4 r=texture2D(uMir,mu);float fr=.10+.75*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);outgoingLight=mix(outgoingLight,r.rgb,clamp(r.a*fr*mix(.45,1.5,fWet)*uMirK,0.,.85));}
          vec3 md=normalize(vW-cameraPosition);float fg=1.-exp(-pow(max(dist-16.,0.)/uFg,1.5));outgoingLight=mix(outgoingLight,mistCol(md)*.62+uM3,clamp(fg,0.,1.)*.92);outgoingLight=gr(outgoingLight);
          #include <opaque_fragment>`);
    };
    this.floor = new THREE.Mesh(g, m); this.floor.receiveShadow = true; this.g.add(this.floor);
  }
  buildBarrier() {
    const g = new THREE.CylinderGeometry(this.R + .6, this.R + .6, 7, 96, 1, true); this.bar = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { p: { value: new THREE.Vector3() }, uT: G.time },
      vertexShader: 'varying vec3 w;varying vec2 u;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: `varying vec3 w;varying vec2 u;uniform vec3 p;uniform float uT;${NOISE}void main(){float d=distance(w,p);float a=smoothstep(7.5,1.,d);if(a<=0.)discard;vec2 q=vec2(u.x*150.,u.y*7.);float s=sin(q.x+sin(q.y*2.+uT)*1.4),t=sin(q.x*1.03-sin(q.y*1.7-uT*.8)*1.6);float l=smoothstep(.10,.0,abs(s))+smoothstep(.10,.0,abs(t));float th=smoothstep(.6,.9,vn(q*3.));gl_FragColor=vec4(vec3(1.,.10,.18)*(l*(.6+th))*a*(1.-u.y)*1.2,1.);}` })); this.bar.position.y = 3.5; this.g.add(this.bar);
  }
  buildMotes() {
    const n = 420, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([rand(-30, 30), rand(0, 12), rand(-30, 30)], i * 3); s[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uH: { value: 800 }, uK: c3(1, .16, .20) },
      vertexShader: 'attribute float s;uniform float uT,uH;uniform vec3 uC;varying float a;void main(){vec3 p=position;p.y=mod(p.y+uT*(.25+s*.7),12.);p.x+=sin(uT*.5+s*40.)*.8;p.z+=cos(uT*.4+s*70.)*.8;p.xz=uC.xz+mod(p.xz-uC.xz+30.,60.)-30.;p.y+=uC.y;vec4 v=viewMatrix*vec4(p,1.);a=(.35+.65*sin(uT*3.*s+s*50.))*smoothstep(12.,8.,p.y-uC.y)*smoothstep(.5,3.,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=clamp(uH*(.012+.026*s*s)/-v.z,1.,24.);}',
      fragmentShader: 'varying float a;uniform vec3 uK;void main(){float r=length(gl_PointCoord-.5)*2.;float k=exp(-r*r*5.)-.01;gl_FragColor=vec4(uK*k*a*2.2+mix(uK,vec3(1.),.45)*pow(max(k,0.),6.)*a,1.);}' })); this.motes.frustumCulled = false; this.g.add(this.motes);
  }
  // planar mirror for the two fighters only (high quality)
  setMirror(on, w = 480, h = 270) { this.mirror.k.value = on ? 1 : 0; this.mrt?.dispose(); this.mrt = on ? new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }) : null; this.mirror.t.value = this.mrt?.texture ?? null; this.mcam ??= new THREE.PerspectiveCamera(); }
  renderMirror(scene, cam, hide) {
    if (!this.mrt || cam.position.y < .05 || !this.floor.visible) return; const c = this.mcam, F = new THREE.Matrix4().makeScale(1, -1, 1); c.projectionMatrix.copy(cam.projectionMatrix); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
    const e = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), f = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld), u = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld); e.y *= -1; f.y *= -1; u.y *= -1; c.up.copy(u); c.position.copy(e); c.lookAt(e.clone().add(f)); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    this.mirror.m.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const r = this.r, sh = r.shadowMap.autoUpdate, vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); r.shadowMap.autoUpdate = false; const old = r.getRenderTarget(), ca = r.getClearAlpha(); r.setRenderTarget(this.mrt); r.setClearAlpha(0); r.clear(); r.render(scene, c); r.setRenderTarget(old); r.setClearAlpha(ca); r.shadowMap.autoUpdate = sh; hide.forEach((o, i) => o.visible = vis[i]);
  }
  burst(p, k = 1, c = 0xff3040) { if (k > this.flashK) { this.flashK = k; this.flash.color.set(c); this.flash.position.copy(p); this.flash.position.y = Math.max(.8, p.y); } }
  update(dt, focus, cam) {
    this.flashK *= Math.exp(-dt * 9); this.flash.intensity = this.flashK * 60; this.bar.material.uniforms.p.value.copy(focus); this.motes.material.uniforms.uC.value.copy(focus); this.motes.material.uniforms.uT.value += dt * (this.moV ?? 1); this.sky.position.set(cam.position.x * .9, 0, cam.position.z * .9); if (this.town) this.floor.position.set(Math.round(cam.position.x / 50) * 50 + 17, 0, Math.round(cam.position.z / 50) * 50 + 17); else this.floor.position.set(0, 0, 0);
    const S = this.sunD; this.sun.position.set(focus.x + S[0], focus.y + S[1], focus.z + S[2]); this.sun.target.position.copy(focus).setY(focus.y + .5);
  }
}
