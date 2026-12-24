import * as THREE from 'three';
export const D2R = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = { l: t => t, s: t => t * t * (3 - 2 * t), o: t => 1 - (1 - t) ** 3, O: t => 1 - (1 - t) ** 5, i: t => t * t * t, b: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
// shared by every shader: world drained of colour while the ultimate state is on, and the clock
export const G = { gray: { value: 0 }, time: { value: 0 }, quality: 2 };
// lets a standard material lose its colour together with the rest of the world
export function grayable(m, amount = 1) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r); s.uniforms.uGray = G.gray;
    s.fragmentShader = 'uniform float uGray;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(1.15));gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(dot(gl_FragColor.rgb,vec3(.3,.5,.2)))*.9,uGray*${amount.toFixed(2)});`);
  };
  m.customProgramCacheKey = () => 'gray' + amount + (old ? old.toString().length : ''); return m;
}
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.3;a*=.5;}return s;}
`;
