// 하늘과 물 셰이더. 색과 무늬는 블렌더판 노드 재질을 옮긴 것입니다.
import * as THREE from 'three';
import { Q0, Q1, NQ } from './wave.js';

export const SUN_DIR = new THREE.Vector3(.90, -.20, .34).normalize();
export const TILE = 1000;                          // 무늬 좌표가 되감기는 간격(m). 아래 배율은 모두 1/1000 의 정수배

const f = n => n.toFixed(6);

// 블렌더의 "AgX - Punchy" 에 맞춘 톤매핑
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = pow( max( AgXToneMapping( color ), 0.0 ), vec3( 1.0 / 2.2 ) );
    c = pow( c, vec3( 1.22 ) );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    return pow( clamp( l + ( c - l ) * 1.32, 0.0, 1.0 ), vec3( 2.2 ) );
  }`);

export const SKY = /* glsl */`
  uniform sampler2D uNoise;
  const vec3 SUN = vec3(${f(SUN_DIR.x)}, ${f(SUN_DIR.y)}, ${f(SUN_DIR.z)});
  const vec3 HORIZON = vec3(1.0, .54, .30);
  vec3 skyBase(float z) {
    z = clamp(z, 0.0, 1.0);
    vec3 c = mix(HORIZON, vec3(.95, .50, .30), smoothstep(0.0, .07, z));
    c = mix(c, vec3(.50, .42, .50), clamp((z - .07) / .13, 0.0, 1.0));
    c = mix(c, vec3(.10, .23, .48), clamp((z - .20) / .25, 0.0, 1.0));
    return mix(c, vec3(.03, .10, .30), clamp((z - .45) / .55, 0.0, 1.0));
  }
  vec3 sunGlow(vec3 c, vec3 d) {
    return mix(c, vec3(2.2, 1.15, .45), pow(max(dot(d, SUN), 0.0), 70.0) * .85);
  }
  vec3 skyFull(vec3 d) {
    vec3 c = skyBase(d.z);
    vec2 uv = d.xy / (max(d.z, 0.0) + .16) * .075;
    float n = texture(uNoise, uv * vec2(.7, 1.0) + .13).r * .68 + texture(uNoise, uv * 2.7).r * .32;
    float cloud = smoothstep(.51, .67, n) * .75 * smoothstep(.02, .16, d.z);
    c = mix(c, vec3(1.0, .74, .60), cloud);
    c = sunGlow(c, d);
    return mix(c, vec3(40.0, 28.0, 15.0), smoothstep(.9993, .9997, dot(d, SUN)));
  }`;

const WATER_FRAG = /* glsl */`
  precision highp float;
  ${SKY}
  uniform sampler2D uRipple;
  uniform vec3 uSurfer[4];                         // 보드 앞, 뒤, 발, 머리 (그림자용)
  uniform float uScale;
  uniform vec4 uShade[8];                          // 물체 그림자: xyz, 반지름 (음수면 고리)
  varying vec3 vPos, vN, vT;
  varying vec2 vFlow;
  varying vec4 vData;                              // 거품, 빛남, 높이, 그늘

  float segShadow(vec3 p, vec3 a, vec3 b, float r) {
    // 태양 방향으로 투영한 평면에서 선분까지의 거리
    vec3 pa = p - a, ba = b - a;
    if (dot(pa + (p - b), SUN) > r * 4.0) return 0.0;
    pa -= SUN * dot(pa, SUN); ba -= SUN * dot(ba, SUN);
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    return 1.0 - smoothstep(r * .75, r * 1.25, length(pa - ba * h));
  }

  void main() {
    float dist = distance(cameraPosition, vPos);
    vec3 V = (cameraPosition - vPos) / dist;
    float foamV = vData.x, glow = vData.y, high = vData.z, lit = 1.0 - .82 * vData.w;

    float lace = mix(texture(uNoise, vFlow * vec2(.041, .030)).r, texture(uNoise, vFlow * vec2(.097, .071) + .37).r, .34);
    float streak = mix(texture(uNoise, vFlow * vec2(.053, .007)).g, texture(uNoise, vFlow * vec2(.171, .019) + .21).g, .36);
    float patchy = texture(uNoise, vFlow * vec2(.007, .003)).b;

    float pattern = lace * .75 + streak * .25;
    float foam = smoothstep(.74, 1.02, pattern + foamV * .95);
    float line = 1.0 - smoothstep(0.0, .045, abs(lace - .5));
    foam = max(foam, line * smoothstep(.47, .62, patchy) * .62 * (1.0 - smoothstep(150.0, 500.0, dist)));

    vec3 deep = mix(vec3(.001, .013, .032), vec3(.003, .062, .090), high);
    deep = mix(deep, vec3(.006, .105, .13), smoothstep(.42, .70, streak) * .5);
    vec3 albedo = mix(deep, vec3(.02, .46, .38), glow);
    // 거품 덩어리의 굴곡: 결을 따라 푸르스름한 골을 만들어 하얀 판처럼 보이지 않게
    float crease = smoothstep(.36, .60, lace * .55 + streak * .45);
    vec3 froth = mix(vec3(.44, .64, .72), vec3(.92, .96, .96), crease);
    albedo = mix(albedo, froth, foam) * lit;

    // 잔물결 법선. 멀어질수록 밉맵이 평평하게 만들어 주므로 그만큼 거칠기를 올립니다.
    vec3 N = normalize(vN), T = normalize(vT - N * dot(vT, N)), B = cross(N, T);
    vec2 r = (texture(uRipple, vFlow * vec2(.062, .027)).rg * 2.0 - 1.0) * .62
           + (texture(uRipple, vFlow * vec2(.211, .083) + .4).rg * 2.0 - 1.0) * .38;
    float calm = smoothstep(60.0, 900.0, dist);
    N = normalize(N + (T * r.x + B * r.y * .55) * mix(.62, .20, calm));
    float NV = max(dot(N, V), .02);
    if (dot(vN, V) < 0.0 && gl_FrontFacing) NV = .3;

    float shadow = segShadow(vPos, uSurfer[0], uSurfer[1], .27 * uScale);
    shadow = max(shadow, segShadow(vPos, uSurfer[2], uSurfer[3], .26 * uScale));
    for (int i = 0; i < 8; i++) {
      float R = uShade[i].w;
      if (R == 0.0) continue;
      vec3 p = vPos - uShade[i].xyz;
      float along = dot(p, SUN);
      if (along > abs(R)) continue;
      float d = length(p - SUN * along);
      shadow = max(shadow, (R > 0.0 ? 1.0 - smoothstep(R * .7, R * 1.2, d) : 1.0 - smoothstep(.14, .32, abs(d + R))) * .8);
    }
    float sun = 1.0 - shadow * .92;

    const vec3 SUNC = vec3(1.0, .76, .54) * 1.6;
    float NL = max(dot(N, SUN), 0.0);
    vec3 amb = mix(vec3(.55, .40, .36), vec3(.24, .30, .46), clamp(N.z * .5 + .5, 0.0, 1.0));
    vec3 col = albedo * (SUNC * NL * sun + amb * 1.05);

    // 물 안쪽에서 비치는 빛 + 역광으로 빛나는 립
    float back = pow(max(dot(-V, SUN), 0.0), 3.0);
    col += mix(vec3(.02, .55, .45), vec3(.7, .8, .85), foam) * lit * (glow * (.24 + .5 * back * sun) + foam * .12);

    // 반사
    vec3 Rf = reflect(-V, N);
    Rf.z = abs(Rf.z);
    float F = (.02 + .98 * pow(1.0 - NV, 5.0)) * (1.0 - foam * .85);
    col += sunGlow(skyBase(Rf.z), Rf) * F * .8 * (1.0 - .75 * vData.w);
    vec3 Hh = normalize(V + SUN);
    float a2 = pow(mix(.20, .42, max(foam, calm * .5)), 4.0), nh = max(dot(N, Hh), 0.0);
    float D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
    float Fs = .02 + .98 * pow(1.0 - max(dot(V, Hh), 0.0), 5.0);
    col += SUNC * min(D * Fs * NL / (4.0 * max(NV, .12) * max(NL, .12)) * 3.4, 9.0) * sun * (1.0 - foam * .8);

    col = mix(col, HORIZON * .82, smoothstep(120.0, 1900.0, dist) * .97);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const DISPLACE = /* glsl */`
  vec2 displace(float x, float y, float z, float rough) {
    float chop = (.10 + .004 * uH) * (sin(x * .21 + y * .13 + uT * 1.3) + .7 * sin(x * .37 - y * .29 - uT * 1.7)
      + .5 * sin(x * .09 + z * .33 + uT * .9));
    float k = 9.0 / uH;
    float lump = abs(sin(x * k + 1.7 * sin(z * k + uT * 1.9) + uT * .8)) + .6 * abs(sin(x * k * 2.1 - y * k * 1.7 + uT * 2.6))
      + .4 * abs(sin(z * k * 3.3 + x * k * 1.3 - uT * 3.4)) - .8;
    lump *= rough * uH * .11;
    return vec2(y + chop * .35 - lump * .6, z + chop * .6 + lump);
  }`;

const WAVE_VERT = /* glsl */`
  precision highp float;
  precision highp sampler2D;
  uniform sampler2D tA, tB;
  uniform float uH, uCurl, uX0, uT, uRows;         // uCurl: 원점(서퍼) 기준 말리는 지점, uX0: 원점의 실제 X
  uniform vec2 uFlow;
  varying vec3 vPos, vN, vT;
  varying vec2 vFlow;
  varying vec4 vData;
  ${DISPLACE}
  vec4 row(sampler2D tex, float q, int r) {
    float f = clamp((q - ${f(Q0)}) / ${f(Q1 - Q0)} * ${f(NQ - 1)}, 0.0, ${f(NQ - 1.001)});
    int i = int(f);
    return mix(texelFetch(tex, ivec2(r, i), 0), texelFetch(tex, ivec2(r, i + 1), 0), f - float(i));
  }
  float warp(float q, float x) {
    float ragged = .10 * sin(x * 3.1 / uH + uT * .7) + .06 * sin(x * 7.7 / uH - uT * 1.1);
    float e = (q - .8) / 1.6;
    return q + ragged * exp(-e * e);
  }
  vec3 point(float q, int r, out vec4 a, out float qw) {
    float xr = uCurl + q * uH, x = uX0 + xr;
    qw = warp(q, x);
    a = row(tA, qw, r);
    return vec3(xr, displace(x, a.x * uH, a.y * uH, a.z));
  }
  void main() {
    float q = position.x, e = max(.6 / uH, .004), qw, dummy;
    int r = int(position.y + .5), last = int(uRows) - 1;
    vec4 a, u;
    vec3 p = point(q, r, a, qw);
    vec3 tx = point(q + e, r, u, dummy) - point(q - e, r, u, dummy);
    vec3 ts = point(q, min(r + 1, last), u, dummy) - point(q, max(r - 1, 0), u, dummy);
    vec4 b = row(tB, qw, r);
    vPos = p;
    vN = normalize(cross(tx, ts));
    vT = normalize(tx);
    vFlow = vec2(uFlow.x + p.x, b.z * uH - uFlow.y);
    vData = vec4(a.w, b.x, clamp(a.y, 0.0, 1.0), b.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const OCEAN_VERT = /* glsl */`
  precision highp float;
  uniform vec2 uFlow;
  uniform float uH;
  varying vec3 vPos, vN, vT;
  varying vec2 vFlow;
  varying vec4 vData;
  void main() {
    vPos = vec3(position.xy, -.11 * uH);
    vN = vec3(0.0, 0.0, 1.0); vT = vec3(1.0, 0.0, 0.0);
    vFlow = vec2(uFlow.x + position.x, position.y - uFlow.y);
    vData = vec4(0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }`;

export function waterMaterials(uniforms) {
  const make = vertexShader => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: WATER_FRAG, side: THREE.DoubleSide });
  return { wave: make(WAVE_VERT), ocean: make(OCEAN_VERT) };
}

export function skyMaterial(uNoise) {
  return new THREE.ShaderMaterial({
    uniforms: { uNoise }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * vec4(position * 100.0 + cameraPosition, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `${SKY} varying vec3 vDir; void main() { gl_FragColor = vec4(skyFull(normalize(vDir)) * .95, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

// 물보라: 카메라를 바라보는 부드러운 점
export function sprayMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 iPos; attribute vec2 iData; varying vec2 vUv; varying float vFade;
      void main() { vUv = position.xy; vec4 mv = viewMatrix * vec4(iPos, 1.0);
        vFade = iData.y * clamp((-mv.z - iData.x) / 6.0 - .2, 0.0, 1.0);
        mv.xy += position.xy * iData.x * .62; gl_Position = vFade <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        // 물 표면에 반쯤 잠긴 물방울이 칼로 자른 듯 보이지 않게 깊이만 살짝 앞으로
        mv.z += iData.x * .9 + .15; vec4 near = projectionMatrix * mv; if (vFade > 0.0) gl_Position.z = near.z / near.w * gl_Position.w; }`,
    fragmentShader: `varying vec2 vUv; varying float vFade;
      void main() { float r = length(vUv), a = vFade * exp(-r * r * 3.2) * (1.0 - smoothstep(.7, 1.0, r)); if (a < .004) discard;
        gl_FragColor = vec4(mix(vec3(.62, .60, .66), vec3(1.05, .92, .82), vUv.y * .35 + .6), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

// 보드가 지나간 자국
export function trailMaterial(uNoise) {
  return new THREE.ShaderMaterial({
    uniforms: { uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute float fade; attribute vec2 flow; varying float vFade; varying vec2 vFlow;
      void main() { vFade = fade; vFlow = flow; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; varying float vFade; varying vec2 vFlow;
      void main() { float n = texture(uNoise, vFlow * vec2(.111, .111)).r * .6 + texture(uNoise, vFlow * vec2(.307, .307)).g * .4;
        float a = vFade * smoothstep(.36, .60, n + vFade * .12); if (a < .004) discard;
        gl_FragColor = vec4(.95, .90, .86, a * .92);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

// ---- 이어 붙일 수 있는 노이즈 텍스처를 실행할 때 만듭니다 ----
function fbm(size, cells, octaves, rough, seed) {
  let s = seed;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
  const out = new Float32Array(size * size);
  let amp = 1;
  for (let o = 0; o < octaves; o++, amp *= rough) {
    const n = cells << o;
    if (n > size / 2) break;
    const gx = new Float32Array(n * n), gy = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    const cell = size / n, fade = new Float32Array(size), idx = new Int32Array(size), frac = new Float32Array(size);
    for (let i = 0; i < size; i++) { const c = i / cell, k = Math.floor(c), t = c - k; idx[i] = k; frac[i] = t; fade[i] = t * t * t * (t * (t * 6 - 15) + 10); }
    for (let y = 0; y < size; y++) {
      const y0 = idx[y] * n, y1 = ((idx[y] + 1) % n) * n, fy = frac[y], v = fade[y];
      for (let x = 0; x < size; x++) {
        const x0 = idx[x], x1 = (x0 + 1) % n, fx = frac[x], u = fade[x];
        const a = gx[y0 + x0] * fx + gy[y0 + x0] * fy, b = gx[y0 + x1] * (fx - 1) + gy[y0 + x1] * fy;
        const c = gx[y1 + x0] * fx + gy[y1 + x0] * (fy - 1), d = gx[y1 + x1] * (fx - 1) + gy[y1 + x1] * (fy - 1);
        out[y * size + x] += amp * (a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v);
      }
    }
  }
  let m = 0, sd = 0;                                               // 평균 .5, 표준편차 .115 로 맞춤 (블렌더 노이즈와 비슷)
  for (const v of out) m += v;
  m /= out.length;
  for (const v of out) sd += (v - m) ** 2;
  sd = Math.sqrt(sd / out.length);
  for (let i = 0; i < out.length; i++) out[i] = .5 + (out[i] - m) / sd * .115;
  return out;
}

function texture(size, channels, aniso) {
  const px = new Uint8Array(size * size * 4).fill(255);
  channels.forEach((c, k) => { for (let i = 0; i < size * size; i++) px[i * 4 + k] = Math.max(0, Math.min(255, Math.round(c[i] * 255))); });
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

export function noiseTextures(aniso) {
  const n = 512, noise = texture(n, [fbm(n, 8, 6, .66, 11), fbm(n, 8, 5, .6, 23), fbm(n, 8, 2, .5, 37)], aniso);
  const m = 256, h = fbm(m, 8, 4, .5, 53), dx = new Float32Array(m * m), dy = new Float32Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    dx[y * m + x] = .5 + (h[y * m + (x + m - 1) % m] - h[y * m + (x + 1) % m]) * 3.4;
    dy[y * m + x] = .5 + (h[(y + m - 1) % m * m + x] - h[(y + 1) % m * m + x]) * 3.4;
  }
  return { noise, ripple: texture(m, [dx, dy], aniso) };
}

export function shapeTextures(field) {
  const G = field.gridS, a = new Float32Array(NQ * G * 4), b = new Float32Array(NQ * G * 4), T = field.table;
  for (let i = 0; i < NQ * G; i++) {
    a.set([T[i * 6], T[i * 6 + 1], T[i * 6 + 4], T[i * 6 + 2]], i * 4);
    b.set([T[i * 6 + 3], T[i * 6 + 5], field.arc[i], 0], i * 4);
  }
  return [a, b].map(d => { const t = new THREE.DataTexture(d, G, NQ, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; });
}

export function addHaze(material, near, far, most) {
  material.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>',
      `gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, .54, .30) * .82, smoothstep(${f(near)}, ${f(far)}, length(vViewPosition)) * ${f(most)});
      #include <tonemapping_fragment>`);
  };
  return material;
}
