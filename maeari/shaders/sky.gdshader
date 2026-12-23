shader_type sky;
render_mode use_quarter_res_pass;
uniform vec3 top : source_color; uniform vec3 horizon : source_color; uniform vec3 sun_c : source_color; uniform vec3 sun_dir; uniform float stars = 0.0; uniform float cloud = 0.5;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float a = 0.5, r = 0.0; for (int i = 0; i < 5; i++) { r += a * n2(p); p = p * 2.03 + 11.0; a *= 0.5; } return r; }
void sky() {
	float y = max(EYEDIR.y, 0.0); vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.75, y), 0.6));
	float s = max(dot(EYEDIR, normalize(sun_dir)), 0.0); c += sun_c * (pow(s, 700.0) * 3.0 + pow(s, 9.0) * 0.22);
	if (EYEDIR.y > 0.02) {
		vec2 p = EYEDIR.xz / (EYEDIR.y + 0.16); float n = fb(p * 1.15 + TIME * 0.006); float k = smoothstep(0.62 - cloud * 0.22, 0.80 - cloud * 0.15, n) * smoothstep(0.02, 0.2, EYEDIR.y);
		float shade = smoothstep(0.4, 0.8, fb(p * 1.15 + vec2(0.12, 0.09) + TIME * 0.006)); c = mix(c, mix(vec3(1.0), horizon * 0.82, shade * 0.7) * (0.35 + 0.65 * length(horizon) / 1.5), k * 0.85);
		vec2 g = floor(p * 60.0); float r = h2(g); c += vec3(0.9, 0.95, 1.0) * step(0.985, r) * smoothstep(0.35, 0.0, length(fract(p * 60.0) - 0.5)) * stars * (1.0 - k) * (0.6 + 0.4 * sin(TIME * 2.0 + r * 900.0));
	}
	COLOR = c;
}
