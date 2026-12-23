shader_type spatial;
render_mode specular_disabled, cull_disabled;
uniform sampler2D heights : filter_linear, repeat_disable; uniform float size = 112.0; uniform float level = 0.0;
uniform vec4 shallow : source_color = vec4(0.35, 0.78, 0.76, 1.0); uniform vec4 deep : source_color = vec4(0.06, 0.27, 0.42, 1.0); uniform vec4 sky : source_color = vec4(0.7, 0.85, 0.95, 1.0); uniform float glow = 0.0;
varying vec3 wp;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float wv(vec2 p) { return n2(p * 0.55 + TIME * vec2(0.25, 0.12)) + 0.5 * n2(p * 1.5 - TIME * vec2(0.22, 0.31)) + 0.22 * n2(p * 4.0 + TIME * 0.5); }
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; VERTEX.y += sin(TIME * 0.9 + wp.x * 0.35 + wp.z * 0.2) * 0.05; }
void fragment() {
	vec2 uv = wp.xz / size + 0.5; float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
	float d = mix(4.0, level - texture(heights, uv).r, inside); float w = wv(wp.xz), e = 0.12;
	vec3 nm = normalize(vec3(w - wv(wp.xz + vec2(e, 0)), 0.32, w - wv(wp.xz + vec2(0, e))));
	vec3 V = normalize((INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz); float fr = pow(1.0 - max(dot(nm, V), 0.0), 3.0);
	vec3 c = mix(shallow.rgb, deep.rgb, smoothstep(0.0, 2.4, d)); c = mix(c, sky.rgb, clamp(fr * 0.75, 0.0, 0.85));
	float foam = smoothstep(0.55, 0.0, d + (n2(wp.xz * 2.4 + TIME * 0.4) - 0.5) * 0.45 + sin(TIME * 1.1 - d * 9.0) * 0.07); c = mix(c, vec3(0.95, 0.98, 0.97), foam * 0.8 * (1.0 - glow));
	c += smoothstep(1.17, 1.3, w) * 0.28 * sky.rgb;
	ALBEDO = c; EMISSION = c * (0.12 + glow); ROUGHNESS = 0.3; ALPHA = clamp(0.42 + d * 0.5 + foam * 0.5 + fr * 0.4, 0.0, 0.97) * smoothstep(-0.12, 0.02, d);
}
void light() { DIFFUSE_LIGHT += LIGHT_COLOR * mix(0.6, 1.0, ATTENUATION) * 0.27; }
