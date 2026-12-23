class_name Vfx
extends RefCounted
## Procedural skill effects, one builder per archetype, tinted by tone.
static func mat(c: Color, a := 1.0, e := 1.15) -> StandardMaterial3D:
	var m := StandardMaterial3D.new(); m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.albedo_color = Color(c.r * e, c.g * e, c.b * e, a); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD if a < 0.95 else BaseMaterial3D.BLEND_MODE_MIX; m.cull_mode = BaseMaterial3D.CULL_DISABLED; return m
static func mesh(p: Node3D, m: Mesh, c: Color, at: Vector3, a := 1.0, e := 1.15) -> MeshInstance3D:
	var i := MeshInstance3D.new(); i.mesh = m; i.material_override = mat(c, a, e); i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; p.add_child(i); i.global_position = at; return i
static func fade(i: MeshInstance3D, t: float, delay := 0.0) -> void: var tw := i.create_tween(); tw.tween_interval(delay); tw.tween_property(i, "material_override:albedo_color:a", 0.0, t); tw.tween_callback(i.queue_free)
static func burst(p: Node3D, at: Vector3, c: Color, n := 26, sp := 4.0, size := 0.09, up := 0.0, life := 0.7) -> void:
	var g := CPUParticles3D.new(); g.one_shot = true; g.explosiveness = 0.92; g.amount = n; g.lifetime = life; g.direction = Vector3.UP; g.spread = 180.0 if up == 0.0 else 40.0; g.initial_velocity_min = sp * 0.4; g.initial_velocity_max = sp; g.gravity = Vector3(0, -5.0 + up, 0); g.scale_amount_min = 0.4; g.scale_amount_max = 1.2; var cv := Curve.new(); cv.add_point(Vector2(0, 1)); cv.add_point(Vector2(1, 0)); g.scale_amount_curve = cv
	var q := SphereMesh.new(); q.radius = size * 0.5; q.height = size; q.radial_segments = 6; q.rings = 3; g.mesh = q; g.material_override = mat(c, 1.0, 1.1); p.add_child(g); g.global_position = at; g.emitting = true; g.get_tree().create_timer(life + 0.4).timeout.connect(g.queue_free)
static func ring(p: Node3D, at: Vector3, c: Color, r := 1.6, t := 0.55, flat := true, delay := 0.0) -> void:
	var m := TorusMesh.new(); m.inner_radius = 0.9; m.outer_radius = 1.0; m.rings = 40; m.ring_segments = 8; var i := mesh(p, m, c, at, 0.8); i.scale = Vector3.ONE * 0.05; if not flat: i.rotation.x = PI / 2
	var tw := i.create_tween(); tw.tween_interval(delay); tw.tween_property(i, "scale", Vector3(r, r * 0.6, r), t).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC); fade(i, t * 0.6, delay + t * 0.45)
static func fly(p: Node3D, a: Vector3, b: Vector3, c: Color, m: Mesh, t := 0.32, arc := 0.6, delay := 0.0) -> void:
	var i := mesh(p, m, c, a); i.visible = false; var tw := i.create_tween(); tw.tween_interval(delay); tw.tween_callback(func() -> void: i.visible = true); tw.tween_method(func(k: float) -> void: var q := a.lerp(b, k) + Vector3(0, sin(k * PI) * arc, 0); if q.distance_to(i.global_position) > 0.01 and absf((q - i.global_position).normalized().y) < 0.98: i.look_at_from_position(q, q + (q - i.global_position)); i.global_position = q, 0.0, 1.0, t); tw.tween_callback(i.queue_free)
static func beam(p: Node3D, a: Vector3, b: Vector3, c: Color, w := 0.16, t := 0.4, delay := 0.0) -> void:
	var m := CylinderMesh.new(); m.top_radius = w; m.bottom_radius = w; m.height = a.distance_to(b); m.radial_segments = 10; var i := mesh(p, m, c, (a + b) * 0.5, 0.85); i.look_at_from_position((a + b) * 0.5, b, Vector3.UP if absf((b - a).normalized().y) < 0.95 else Vector3.RIGHT); i.rotate_object_local(Vector3.RIGHT, PI / 2); i.scale = Vector3(0.05, 1, 0.05); var tw := i.create_tween(); tw.tween_interval(delay); tw.tween_property(i, "scale", Vector3.ONE, 0.08); tw.tween_property(i, "scale", Vector3(0.02, 1, 0.02), t); tw.tween_callback(i.queue_free)
static func prism(s: float) -> Mesh: var m := PrismMesh.new(); m.size = Vector3(s, s * 2.6, s * 0.6); return m
static func ball(s: float) -> Mesh: var m := SphereMesh.new(); m.radius = s; m.height = s * 2; m.radial_segments = 14; m.rings = 8; return m
## Plays the travelling part of a skill; returns seconds until impact.
static func launch(p: Node3D, kind: String, a: Vector3, bs: Array, c: Color) -> float:
	var up := Vector3(0, 0.1, 0); var w := 0.3
	match kind:
		"bolt": for b: Vector3 in bs: fly(p, a, b, c, ball(0.13), 0.3, 0.3); fly(p, a, b, c.lightened(0.4), ball(0.08), 0.3, 0.7, 0.05); fly(p, a, b, c.lightened(0.4), ball(0.07), 0.3, -0.1, 0.08)
		"shard": for b: Vector3 in bs: for i in 6: fly(p, a + Vector3(randf_range(-0.6, 0.6), 1.2 + randf(), randf_range(-0.6, 0.6)), b + Vector3(randf_range(-0.3, 0.3), randf_range(-0.2, 0.3), 0), c.lightened(0.25), prism(0.1), 0.26, 0.2, i * 0.035)
		"beam": for b: Vector3 in bs: for i in 3: beam(p, a, b + Vector3(0, i * 0.12 - 0.12, 0), c.lightened(i * 0.15), 0.07 + 0.05 * (2 - i), 0.5, i * 0.05); w = 0.16
		"thread": for b: Vector3 in bs: for i in 5: beam(p, a + Vector3(0, i * 0.09 - 0.2, 0), b + Vector3(randf_range(-0.3, 0.3), randf_range(-0.35, 0.35), randf_range(-0.3, 0.3)), c.lightened(0.2), 0.016, 0.5, i * 0.05); w = 0.26
		"ring": for i in 3: ring(p, a, c, 1.1 + i * 0.3, 0.5, false, i * 0.09)
		"wave": for i in 4: ring(p, a - Vector3(0, 0.3, 0), c, 7.0, 0.8, true, i * 0.08)
		"quake": for i in 3: ring(p, a - Vector3(0, 0.5, 0), c, 5.0, 0.5, true, i * 0.07); w = 0.12
		"ward", "heal": w = 0.1
		_: w = 0.02
	return w
static func impact(p: Node3D, kind: String, at: Vector3, c: Color, big: bool) -> void:
	match kind:
		"heal": burst(p, at - Vector3(0, 0.4, 0), Color("8ff0b8"), 26, 1.6, 0.08, 6.5, 1.0); ring(p, at - Vector3(0, 0.45, 0), Color("8ff0b8"), 0.9, 0.7)
		"ward": var i := mesh(p, ball(0.85), c, at, 0.28, 1.2); i.scale = Vector3.ONE * 0.2; i.create_tween().tween_property(i, "scale", Vector3.ONE, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT); fade(i, 0.4, 0.4)
		_:
			burst(p, at, c.lightened(0.15), 40 if big else 22, 6.0 if big else 3.6, 0.12 if big else 0.08); ring(p, at, c, 1.7 if big else 0.9, 0.35, false)
			if kind == "slash": var i := mesh(p, prism(0.16), Color.WHITE, at, 0.9); i.scale = Vector3(1, 4, 1); i.rotation = Vector3(0, 0, 0.9); fade(i, 0.18)
			elif kind == "burst" or kind == "quake": for k in 7: fly(p, at - Vector3(0, 0.3, 0), at + Vector3(cos(k * TAU / 7) * 1.3, -0.4, sin(k * TAU / 7) * 1.3), Color("b9a58c"), ball(0.07), 0.5, 0.9)
