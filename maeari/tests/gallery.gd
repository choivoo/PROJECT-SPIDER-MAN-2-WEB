extends Node3D
## Visual check: godot --path . res://tests/gallery.tscn -- <kind> <anim> <out.png> [names]
func _ready() -> void:
	var a := OS.get_cmdline_user_args(); var kind := a[0]; var anim := a[1]; var only := a[3].split(",") if a.size() > 3 else PackedStringArray()
	var env := WorldEnvironment.new(); env.environment = Environment.new(); env.environment.background_mode = Environment.BG_COLOR; env.environment.background_color = Color("9fc3cf")
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; env.environment.ambient_light_color = Color("a9b8dc"); env.environment.ambient_light_energy = 0.42; add_child(env)
	var sun := DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-42, 32, 0); sun.shadow_enabled = true; sun.light_energy = 0.62; sun.light_color = Color("fff0d8"); add_child(sun)
	var names := PackedStringArray()
	for f in DirAccess.get_files_at("res://assets/models/" + kind):
		if f.ends_with(".glb") and (only.is_empty() or f.get_basename() in only): names.append(f.get_basename())
	var gap := {"people": 0.85, "creatures": 1.15, "props": 7.0}[kind] as float; var cols: int = mini(names.size(), 9 if kind == "people" else 7)
	for i in names.size():
		var m := Look.model("res://assets/models/%s/%s.glb" % [kind, names[i]]); add_child(m)
		if names[i] == "meokmeok": m.scale *= 0.16
		m.position = Vector3((i % cols - (cols - 1) / 2.0) * gap, 0, -(i / cols) * gap * 1.5); m.rotation_degrees.y = 24
		var ap: AnimationPlayer = m.find_child("AnimationPlayer", true, false)
		if ap: ap.play(anim); ap.seek(ap.current_animation_length * 0.3, true)
	var fl := MeshInstance3D.new(); fl.mesh = PlaneMesh.new(); fl.mesh.size = Vector2(90, 90); var fm := StandardMaterial3D.new(); fm.albedo_color = Color("7f9f80"); fl.material_override = fm; add_child(fl)
	var cam := Camera3D.new(); add_child(cam); var w := cols * gap; cam.fov = 28; var rows := ceilf(names.size() / float(cols))
	var dist := maxf(w * 1.16, 1.9 if kind == "people" else 1.6) + (1.2 if kind != "props" else 14.0)
	var hy := 0.88 if kind == "people" else 0.45 if kind == "creatures" else 2.0
	cam.position = Vector3(0, hy + dist * (0.05 if rows < 2 else 0.42), dist); cam.look_at(Vector3(0, hy, -(rows - 1) * gap * 0.7)); cam.current = true
	for i in 6: await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png(a[2]); get_tree().quit()
