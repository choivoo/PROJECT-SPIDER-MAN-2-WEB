class_name SkyRig
extends Node3D
## Time-of-day light, sky, fog and weather.
var sun := DirectionalLight3D.new(); var env := Environment.new(); var mat := ShaderMaterial.new(); var cave := false; var lamps: Array[OmniLight3D] = []; var terrain: Terrain; var parts: GPUParticles3D; var rain := 0.0
# hour: top, horizon, sun colour, sun energy, ambient colour, ambient energy
const K := [[0.0, "0d1836", "26345c", "8fa8e8", 0.20, "5468a8", 0.36], [5.0, "27356a", "c98a86", "ffb08a", 0.24, "7a78b0", 0.38], [6.5, "5b8fcf", "ffd0a0", "ffc994", 0.46, "a5a6cf", 0.40], [9.0, "3f8fdc", "c4e6f2", "fff0d8", 0.55, "a9bfe2", 0.42], [15.0, "3f8fdc", "c9e8f0", "ffefd2", 0.55, "a9bfe2", 0.42], [18.0, "5a74b8", "ffb277", "ffab6e", 0.50, "b09cc4", 0.40], [20.0, "1b2550", "6b5a8e", "9aa6e0", 0.22, "6870b0", 0.38], [24.0, "0d1836", "26345c", "8fa8e8", 0.20, "5468a8", 0.36]]
func build(t: Terrain) -> void:
	terrain = t; cave = t.d.has("indoor"); var we := WorldEnvironment.new(); we.environment = env; add_child(we); add_child(sun)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; env.fog_enabled = true; env.glow_enabled = true; env.glow_intensity = 0.55; env.glow_bloom = 0.04; env.glow_hdr_threshold = 1.05; env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.adjustment_enabled = true; env.adjustment_saturation = 1.06; env.adjustment_contrast = 1.03
	sun.shadow_enabled = Game.settings.shadows; sun.directional_shadow_max_distance = 70.0; sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS; sun.shadow_bias = 0.12; sun.shadow_normal_bias = 3.0; sun.shadow_blur = 1.2; sun.directional_shadow_fade_start = 0.85
	if cave:
		env.background_mode = Environment.BG_COLOR; env.background_color = Color("0b0c18"); env.fog_light_color = Color("1b1d3c"); env.fog_density = 0.024; env.ambient_light_color = Color("7f86d0"); env.ambient_light_energy = 0.42
		sun.light_color = Color("9fb4ff"); sun.light_energy = 0.26; sun.rotation_degrees = Vector3(-72, 30, 0)
	else:
		env.background_mode = Environment.BG_SKY; env.sky = Sky.new(); env.sky.sky_material = mat; env.sky.radiance_size = Sky.RADIANCE_SIZE_32; mat.shader = preload("res://shaders/sky.gdshader"); env.fog_density = 0.0045; env.fog_sky_affect = 0.0
	for l: Array in t.d.lights:
		var o := OmniLight3D.new(); o.position = t.at(l[0], l[1]) + Vector3(0, 1.0 if cave else 2.0, 0); o.omni_range = 8.0 if cave else 7.0; o.light_color = Color("7fd8ff") if cave else Color("ffc37a"); o.light_energy = 0.8 if cave else 0.0; o.distance_fade_enabled = true; o.distance_fade_begin = 32.0; add_child(o); lamps.append(o)
	_motes(); tick(0.0)
func _motes() -> void:
	parts = GPUParticles3D.new(); var pm := ParticleProcessMaterial.new(); pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX; pm.emission_box_extents = Vector3(16, 5, 16); pm.gravity = Vector3(0.25, -0.05 if cave else -0.22, 0.1); pm.initial_velocity_min = 0.1; pm.initial_velocity_max = 0.5; pm.turbulence_enabled = true; pm.turbulence_noise_strength = 0.7; pm.scale_min = 0.4; pm.scale_max = 1.2
	var q := QuadMesh.new(); q.size = Vector2.ONE * 0.08; var m := StandardMaterial3D.new(); m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES; m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.albedo_color = Color("9feaff") if cave else Color("fff2c4"); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; var gt := GradientTexture2D.new(); gt.fill = GradientTexture2D.FILL_RADIAL; gt.fill_from = Vector2(0.5, 0.5); gt.fill_to = Vector2(1.0, 0.5); gt.width = 32; gt.height = 32; gt.gradient = Gradient.new(); gt.gradient.set_color(0, Color.WHITE); gt.gradient.set_color(1, Color(1, 1, 1, 0)); m.albedo_texture = gt; q.material = m
	parts.process_material = pm; parts.draw_pass_1 = q; parts.amount = 90; parts.lifetime = 7.0; parts.preprocess = 6.0; parts.local_coords = false; parts.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; parts.visibility_aabb = AABB(Vector3(-22, -8, -22), Vector3(44, 18, 44)); add_child(parts)
func follow(p: Vector3) -> void: parts.global_position = p + Vector3(0, 3, 0)
func night() -> float: var c: float = Game.state.clock; return clampf(maxf((c - 18.0) / 1.6, (6.6 - c) / 1.4), 0.0, 1.0)
func tick(dt: float) -> void:
	Game.state.clock = fmod(float(Game.state.clock) + dt / 45.0, 24.0)
	if cave: return
	var c: float = Game.state.clock; var i := 0
	while K[i + 1][0] <= c: i += 1
	var a: Array = K[i]; var b: Array = K[i + 1]; var t: float = (c - a[0]) / (b[0] - a[0]); var col := func(k: int) -> Color: return Color(a[k]).lerp(Color(b[k]), t)
	var up := c > 5.4 and c < 19.2; var e := ((c - 5.4) / 13.8 if up else fmod(c - 19.2 + 24.0, 24.0) / 10.2) * PI; var dir := Vector3(cos(e), maxf(sin(e), 0.24) * 1.1, 0.55).normalized()
	sun.look_at_from_position(dir * 10.0, Vector3.ZERO); sun.light_color = col.call(3); sun.light_energy = lerpf(a[4], b[4], t); env.ambient_light_color = col.call(5); env.ambient_light_energy = lerpf(a[6], b[6], t); env.fog_light_color = col.call(2)
	for k: Array in [["top", 1], ["horizon", 2], ["sun_c", 3]]: mat.set_shader_parameter(k[0], col.call(k[1]))
	mat.set_shader_parameter("sun_dir", dir); var nt := night(); mat.set_shader_parameter("stars", nt)
	if terrain.water_mat: terrain.water_mat.set_shader_parameter("sky", col.call(2))
	(Look.shared("window") as ShaderMaterial).set_shader_parameter("glow", 0.12 + nt * 1.7); (Look.shared("glow") as ShaderMaterial).set_shader_parameter("glow", 0.5 + nt * 1.3)
	for l in lamps: l.light_energy = nt * 1.1; l.visible = nt > 0.02
