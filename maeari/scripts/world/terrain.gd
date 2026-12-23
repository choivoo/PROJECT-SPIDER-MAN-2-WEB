class_name Terrain
extends Node3D
## Turns a compiled area file into ground, water, collision, props and grass.
var d: Dictionary; var n: int; var heights: PackedFloat32Array; var solids: Array[Vector3] = []   # x, z, radius
var water_mat: ShaderMaterial
const PAL := {
	"neoul": ["7fae5a", "a6c56a", "d8b98a", "ecd9ae", "9c948f", "222831"], "galdae": ["b7a452", "d9bd66", "c69a6c", "dcc79a", "94888a", "222831"], "jongbawi": ["4d4f74", "5e6290", "7d789c", "6a6a90", "4b4a6e", "10101c"]}

func h(x: float, z: float) -> float:
	var i := clampf(z + n * 0.5, 0, n - 0.001); var j := clampf(x + n * 0.5, 0, n - 0.001); var a := int(i); var b := int(j); var u := i - a; var v := j - b; var w := n + 1
	return lerpf(lerpf(heights[a * w + b], heights[a * w + b + 1], v), lerpf(heights[(a + 1) * w + b], heights[(a + 1) * w + b + 1], v), u)
func at(x: float, z: float) -> Vector3: return Vector3(x, h(x, z), z)
func cell(layer: Array, x: float, z: float) -> float: return layer[clampi(roundi(z + n * 0.5), 0, n) * (n + 1) + clampi(roundi(x + n * 0.5), 0, n)]

func build(data: Dictionary) -> void:
	d = data; n = int(d.size); heights = PackedFloat32Array(d.heights); var w := n + 1; var pal: Array = PAL[d.id]
	var V := PackedVector3Array(); var N := PackedVector3Array(); var C := PackedColorArray(); var I := PackedInt32Array(); V.resize(w * w); N.resize(w * w); C.resize(w * w)
	for i in w: for j in w:
		var k := i * w + j; V[k] = Vector3(j - n * 0.5, heights[k], i - n * 0.5); C[k] = Color(d.paint[0][k] / 9.0, d.paint[1][k] / 9.0, d.paint[2][k] / 9.0, d.paint[3][k] / 9.0)
		N[k] = Vector3(heights[i * w + maxi(j - 1, 0)] - heights[i * w + mini(j + 1, n)], 2.0, heights[maxi(i - 1, 0) * w + j] - heights[mini(i + 1, n) * w + j]).normalized()
	for i in n: for j in n: var k := i * w + j; I.append_array([k, k + 1, k + w, k + 1, k + w + 1, k + w])
	var arr := []; arr.resize(Mesh.ARRAY_MAX); arr[Mesh.ARRAY_VERTEX] = V; arr[Mesh.ARRAY_NORMAL] = N; arr[Mesh.ARRAY_COLOR] = C; arr[Mesh.ARRAY_INDEX] = I
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr); var mat := ShaderMaterial.new(); mat.shader = preload("res://shaders/ground.gdshader")
	for i in 6: mat.set_shader_parameter(["grass_a", "grass_b", "path_c", "sand_c", "rock_c", "dark_c"][i], Color(pal[i]))
	m.surface_set_material(0, mat); var mi := MeshInstance3D.new(); mi.mesh = m; add_child(mi)
	var body := StaticBody3D.new(); add_child(body); var hs := HeightMapShape3D.new(); hs.map_width = w; hs.map_depth = w; hs.map_data = heights; _shape(body, hs, Transform3D())
	if d.get("water") != null: _water(w)
	var groups := {}
	for p: Dictionary in d.props:
		var b := Basis(Vector3.UP, deg_to_rad(p.rot)).scaled(Vector3.ONE * p.scale); var t := Transform3D(b, Vector3(p.x, p.y, p.z))
		if not groups.has(p.kind): groups[p.kind] = []
		groups[p.kind].append(t)
		if p.has("solid"): _solid(body, p, t)
	for k: String in groups: _multi(k, groups[k])
	if d.grass > 0.0: _grass(pal)

func _shape(body: StaticBody3D, s: Shape3D, t: Transform3D) -> void: var c := CollisionShape3D.new(); c.shape = s; c.transform = t; body.add_child(c)
func _solid(body: StaticBody3D, p: Dictionary, t: Transform3D) -> void:
	var a: PackedStringArray = (p.solid as String).split(":"); var v := a[1].split_floats(","); var r := Basis(Vector3.UP, deg_to_rad(p.rot)); var s: float = p.scale
	if a[0] == "cyl": var c := CylinderShape3D.new(); c.radius = v[0] * s; c.height = 4.0; _shape(body, c, Transform3D(r, t.origin + Vector3(0, 1.6, 0))); solids.append(Vector3(p.x, p.z, c.radius))
	else: var b := BoxShape3D.new(); b.size = Vector3(v[0], v[1], v[2]) * 2.0 * s; _shape(body, b, Transform3D(r, t.origin + Vector3(0, v[1] * s if v[1] > 0.1 else 0.0, 0))); solids.append(Vector3(p.x, p.z, maxf(v[0], v[2]) * s))
## Instances are split into 28 m tiles so frustum and distance culling can drop them.
func _multi(kind: String, ts: Array) -> void:
	var mesh := Look.prop_mesh(kind); var tiles := {}; var far: float = {"reeds": 55.0, "fence": 80.0, "sign": 60.0, "chest": 60.0}.get(kind, 0.0)
	for t: Transform3D in ts:
		var k := Vector2i(floori(t.origin.x / 28.0), floori(t.origin.z / 28.0))
		if not tiles.has(k): tiles[k] = []
		tiles[k].append(t)
	for k: Vector2i in tiles:
		var c := Vector3(k.x * 28.0 + 14.0, 0, k.y * 28.0 + 14.0); var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = mesh; mm.instance_count = tiles[k].size()
		for i in tiles[k].size(): var t: Transform3D = tiles[k][i]; t.origin -= c; mm.set_instance_transform(i, t)
		var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.position = c; mi.name = kind; add_child(mi)
		if far > 0.0: mi.visibility_range_end = far; mi.visibility_range_end_margin = 6.0
		if kind == "reeds": mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
func _water(w: int) -> void:
	var img := Image.create_from_data(w, w, false, Image.FORMAT_RF, heights.to_byte_array()); water_mat = ShaderMaterial.new(); water_mat.shader = preload("res://shaders/water.gdshader")
	water_mat.set_shader_parameter("heights", ImageTexture.create_from_image(img)); water_mat.set_shader_parameter("size", float(w)); water_mat.set_shader_parameter("level", d.water)
	if d.has("indoor"): water_mat.set_shader_parameter("glow", 0.55); water_mat.set_shader_parameter("shallow", Color("4fd0d8")); water_mat.set_shader_parameter("deep", Color("243a8c")); water_mat.set_shader_parameter("sky", Color("6a7ad8"))
	var pm := PlaneMesh.new(); pm.size = Vector2.ONE * (n if d.has("indoor") else 420); pm.subdivide_width = 60; pm.subdivide_depth = 60; pm.material = water_mat; var mi := MeshInstance3D.new(); mi.mesh = pm; mi.position.y = d.water; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(mi)
func _grass(pal: Array) -> void:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var r := RandomNumberGenerator.new(); r.seed = 5
	for i in 6:
		var a := r.randf() * TAU; var o := Vector3(cos(a), 0, sin(a)) * r.randf_range(0.02, 0.24); var s := Vector3(cos(a + 1.3), 0, sin(a + 1.3)) * 0.03; var tip := o * 1.6 + Vector3(0, r.randf_range(0.26, 0.5), 0); var mid := o * 1.15 + Vector3(0, tip.y * 0.55, 0)
		for q: Array in [[o - s, 0.0], [o + s, 0.0], [mid + s * 0.7, 0.5], [o - s, 0.0], [mid + s * 0.7, 0.5], [mid - s * 0.7, 0.5], [mid - s * 0.7, 0.5], [mid + s * 0.7, 0.5], [tip, 1.0]]:
			st.set_color(Color(1, 1, 1).darkened(0.34 * (1.0 - q[1]))); st.set_normal(Vector3.UP); st.add_vertex(q[0])
	st.set_material(Look.shared("sway")); var mesh := st.commit(); var ga := Color(pal[0]); var gb := Color(pal[1]); var tiles := {}
	var count := int(n * n * 2.6 * d.grass); var nz := FastNoiseLite.new(); nz.frequency = 0.05
	for i in count:
		var x := r.randf_range(-n * 0.5 + 1, n * 0.5 - 1); var z := r.randf_range(-n * 0.5 + 1, n * 0.5 - 1)
		if cell(d.paint[0], x, z) > 2 or cell(d.paint[1], x, z) > 3 or cell(d.paint[2], x, z) > 3 or nz.get_noise_2d(x * 2, z * 2) < -0.28: continue
		var y := h(x, z)
		if y < float(d.get("water", -99)) + 0.7: continue
		var k := Vector2i(floori(x / 14.0), floori(z / 14.0)); if not tiles.has(k): tiles[k] = []
		tiles[k].append([Transform3D(Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * r.randf_range(0.7, 1.35)), Vector3(x, y - 0.03, z)), ga.lerp(gb, clampf(nz.get_noise_2d(x, z) + 0.5 + r.randf_range(-0.2, 0.2), 0, 1)).darkened(0.04)])
	for k: Vector2i in tiles:
		var c := Vector3(k.x * 14.0 + 7.0, 0, k.y * 14.0 + 7.0); var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_colors = true; mm.mesh = mesh; mm.instance_count = tiles[k].size()
		for i in tiles[k].size(): var t: Transform3D = tiles[k][i][0]; t.origin -= c; mm.set_instance_transform(i, t); mm.set_instance_color(i, tiles[k][i][1])
		var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.position = c; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; mi.visibility_range_end = 46.0; mi.visibility_range_end_margin = 4.0; add_child(mi)

## Finds open, level ground near a point for an in-world battle. Returns {pos, dir}.
func arena(p: Vector3, prefer: Vector3) -> Dictionary:
	var best := {}; var top := -1e9; var lim := n * 0.5 - 9.0
	for r: float in [0.0, 3.0, 6.0, 9.0, 12.0, 16.0]: for a in (1 if r == 0.0 else 10):
		var c := p + Vector3(cos(a * TAU / 10.0), 0, sin(a * TAU / 10.0)) * r
		if absf(c.x) > lim or absf(c.z) > lim: continue
		var hc := h(c.x, c.z); var rough := 0.0
		for q in 12: for e: float in [3.0, 6.0]: var hq := h(c.x + cos(q * TAU / 12.0) * e, c.z + sin(q * TAU / 12.0) * e); rough += absf(hq - hc) * (1.6 if hq > hc else 1.0) + (4.0 if hq < float(d.get("water", -99)) + 0.1 else 0.0)
		var hard := 0.0
		for s in solids: hard += maxf(0.0, 7.5 + s.z - Vector2(s.x - c.x, s.y - c.z).length())
		var v := -rough * 0.8 - hard * 2.2 - r * 0.7
		if v > top: top = v; best = {"pos": Vector3(c.x, hc, c.z)}
	best["dir"] = Vector3(prefer.x, 0, prefer.z).normalized() if Vector2(prefer.x, prefer.z).length() > 0.1 else Vector3.FORWARD
	return best
