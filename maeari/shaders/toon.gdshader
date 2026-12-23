shader_type spatial;
render_mode cull_back, diffuse_burley, specular_disabled;
// Soft three-step cel shading with cool shadows and a rim, driven by vertex colour.
uniform vec4 tint : source_color = vec4(1.0);
uniform float glow = 0.0;
uniform float gloss = 0.0;
uniform float grain = 0.0;
uniform float rim = 0.35;
uniform float flash = 0.0;
uniform float dissolve = 0.0;
varying vec3 opos;
float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
void vertex() { opos = VERTEX; }
void fragment() {
	vec3 c = COLOR.rgb * tint.rgb;
	if (grain > 0.0) { float n = n3(opos * 3.0) * 0.6 + n3(opos * 11.0) * 0.4; c *= mix(1.0, 0.62 + n * 0.72, grain); }
	if (dissolve > 0.0) { float d = n3(opos * 9.0); if (d < dissolve) discard; if (d < dissolve + 0.08) EMISSION += vec3(0.7, 1.6, 1.5); }
	ALBEDO = mix(c, vec3(1.0), flash);
	ROUGHNESS = 1.0;
	EMISSION += c * glow + vec3(flash * 0.7);
}
void light() {
	float nl = dot(NORMAL, LIGHT);
	float s = smoothstep(-0.05, 0.18, nl) * (0.74 + 0.26 * smoothstep(0.35, 0.7, nl));
	DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * s * 0.34;
	float r = pow(1.0 - max(dot(NORMAL, VIEW), 0.0), 3.5) * smoothstep(-0.2, 0.5, nl);
	vec3 hv = normalize(LIGHT + VIEW);
	float sp = smoothstep(0.45, 0.6, pow(max(dot(NORMAL, hv), 0.0), 42.0)) * gloss;
	SPECULAR_LIGHT += LIGHT_COLOR * ATTENUATION * (r * rim * 0.35 + sp * 0.5);
}
