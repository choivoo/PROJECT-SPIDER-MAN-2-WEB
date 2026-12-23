extends Node
## Turns material names written by the model forge ("kind__part") into game materials.
var _toon := preload("res://shaders/toon.gdshader")
var _leaf := preload("res://shaders/leaf.gdshader")
var _two := _double_sided()
var _shared := {}

const KINDS := {  # glow, gloss, grain, rim
	"toon": [0.0, 0.0, 0.0, 0.35], "skin": [0.05, 0.0, 0.0, 0.3], "hair": [0.0, 0.35, 0.0, 0.5], "metal": [0.04, 1.0, 0.12, 0.7],
	"glow": [1.5, 0.0, 0.0, 0.2], "eye": [0.0, 0.3, 0.0, 0.0], "glint": [0.9, 0.0, 0.0, 0.0], "wood": [0.0, 0.0, 0.35, 0.2],
	"rock": [0.0, 0.0, 0.6, 0.15], "bark": [0.0, 0.0, 0.6, 0.2], "plaster": [0.0, 0.0, 0.22, 0.1], "hull": [0.0, 0.12, 0.3, 0.2], "window": [0.15, 0.6, 0.0, 0.1],
	"hull2": [0.0, 0.12, 0.3, 0.2], "rune": [0.1, 0.0, 0.0, 0.1], "void": [0.0, 0.0, 0.0, 0.0]}

func _double_sided() -> Shader:
	var s := Shader.new(); s.code = _toon.code.replace("cull_back", "cull_disabled").replace("ROUGHNESS = 1.0;", "ROUGHNESS = 1.0; if (!FRONT_FACING) NORMAL = -NORMAL;"); return s

func material(kind: String, part: String, unique := false) -> Material:
	var key := kind + (part if kind == "face" else "")
	if not unique and _shared.has(key): return _shared[key]
	var m: Material
	if kind == "face":
		var s := StandardMaterial3D.new()
		s.albedo_texture = load("res://assets/textures/%s.png" % part)
		s.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		s.diffuse_mode = BaseMaterial3D.DIFFUSE_TOON; s.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
		s.emission_enabled = true; s.emission_texture = s.albedo_texture; s.emission_energy_multiplier = 0.12
		m = s
	elif kind == "glass":
		var g := StandardMaterial3D.new()
		g.vertex_color_use_as_albedo = true; g.vertex_color_is_srgb = false
		g.albedo_color = Color(1, 1, 1, 0.62); g.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
		g.roughness = 0.12; g.rim_enabled = true; g.rim = 1.0; g.rim_tint = 0.2
		g.emission_enabled = true; g.emission = Color(0.42, 0.5, 0.85); g.emission_energy_multiplier = 0.28
		m = g
	else:
		var sm := ShaderMaterial.new()
		if kind == "leaf" or kind == "sway":
			sm.shader = _leaf
			sm.set_shader_parameter("tex", load("res://assets/textures/leaf.png"))
			sm.set_shader_parameter("card", kind == "leaf")
			sm.set_shader_parameter("sway", 0.06 if kind == "leaf" else 0.09)
		else:
			sm.shader = _toon
			var k: Array = KINDS.get(kind, KINDS.toon)
			if kind == "hull2": sm.shader = _two
			for i in 4: sm.set_shader_parameter(["glow", "gloss", "grain", "rim"][i], k[i])
		m = sm
	if not unique: _shared[key] = m
	return m

func shared(kind: String) -> Material: return material(kind, "")

func dress(root: Node, unique := false) -> void:
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		dress_mesh(mi.mesh, mi, unique)

func dress_mesh(mesh: Mesh, mi: MeshInstance3D = null, unique := false) -> void:
	for i in mesh.get_surface_count():
		var src := mesh.surface_get_material(i)
		if src == null or not "__" in src.resource_name: continue
		var p := src.resource_name.split("__")
		var m := material(p[0], p[1], unique)
		if mi: mi.set_surface_override_material(i, m)
		else: mesh.surface_set_material(i, m)

func model(path: String, unique := false) -> Node3D:
	var n: Node3D = load(path).instantiate()
	dress(n, unique)
	return n

func set_param(root: Node, param: String, v: Variant) -> void:
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		for i in mi.mesh.get_surface_count():
			var m := mi.get_surface_override_material(i)
			if m is ShaderMaterial: m.set_shader_parameter(param, v)

## First mesh of a prop scene with game materials baked in, for MultiMesh use.
func prop_mesh(prop: String) -> Mesh:
	var n: Node = load("res://assets/models/props/%s.glb" % prop).instantiate()
	var mesh: Mesh = n.find_children("*", "MeshInstance3D", true, false)[0].mesh
	n.free(); dress_mesh(mesh)
	return mesh
