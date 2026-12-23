shader_type spatial;
render_mode cull_disabled, specular_disabled;
uniform sampler2D tex : source_color, filter_linear_mipmap;
uniform vec4 tint : source_color = vec4(1.0);
uniform float sway = 0.06;
uniform bool card = true;
varying float hgt;
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; hgt = VERTEX.y;
	float a = card ? 1.0 : VERTEX.y * VERTEX.y * 1.6;
	VERTEX.x += sin(TIME * 1.7 + w.x * 0.6 + w.z * 0.4) * sway * a + sin(TIME * 4.1 + w.x * 2.1) * sway * 0.25 * a;
	VERTEX.z += cos(TIME * 1.3 + w.z * 0.7) * sway * 0.7 * a;
}
void fragment() {
	vec4 t = card ? texture(tex, UV) : vec4(1.0);
	if (t.a < 0.45) discard;
	ALBEDO = COLOR.rgb * tint.rgb * t.rgb;
	if (!FRONT_FACING) NORMAL = -NORMAL;
	ROUGHNESS = 1.0;
}
void light() {
	float nl = dot(NORMAL, LIGHT);
	float s = smoothstep(-0.35, 0.65, nl);
	float back = pow(max(dot(-LIGHT, VIEW), 0.0), 3.0) * 0.6;
	DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * (s + back) * 0.34;
}
