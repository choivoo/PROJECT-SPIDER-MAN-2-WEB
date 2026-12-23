shader_type spatial;
render_mode specular_disabled;
uniform vec4 grass_a : source_color; uniform vec4 grass_b : source_color; uniform vec4 path_c : source_color; uniform vec4 sand_c : source_color; uniform vec4 rock_c : source_color; uniform vec4 dark_c : source_color;
varying vec3 wp; varying vec4 pt;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.7 + 3.0) * 0.15; }
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; pt = COLOR; }
void fragment() {
	float n = fb(wp.xz * 0.9), m = fb(wp.xz * 0.12), d = n2(wp.xz * 9.0);
	vec3 c = mix(grass_a.rgb, grass_b.rgb, smoothstep(0.3, 0.7, m)) * (0.82 + 0.3 * n);
	float s = smoothstep(0.35, 0.65, pt.g + (n - 0.5) * 0.5); c = mix(c, sand_c.rgb * (0.88 + 0.2 * d), s);
	float p = smoothstep(0.35, 0.6, pt.r + (n - 0.5) * 0.7); c = mix(c, path_c.rgb * (0.78 + 0.3 * n + 0.1 * d), p);
	float strata = 0.8 + 0.25 * n2(vec2(wp.y * 2.6 + n * 1.5, 3.0)) + 0.18 * (n - 0.5);
	float r = smoothstep(0.35, 0.6, pt.b + (n - 0.5) * 0.35); c = mix(c, rock_c.rgb * strata, r);
	c = mix(c, dark_c.rgb, pt.a);
	ALBEDO = c * 0.82; ROUGHNESS = 1.0;
}
void light() { float nl = dot(NORMAL, LIGHT); DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * smoothstep(-0.02, 0.55, nl) * 0.34; }
