extends Node3D
var world: World; var cam := Camera3D.new(); var c: Control; var box: VBoxContainer; var t := 0.0
func _ready() -> void:
	get_tree().paused = false; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; Game.reset("나루", "naru_a"); Game.state.clock = 17.3; world = World.new(); world.demo = true; add_child(world); add_child(cam); cam.fov = 46; cam.far = 420; cam.current = true; _process(0.0); Sound.music("village")
	var r := Kit.root(5); add_child(r[0]); c = r[1]; var g := TextureRect.new(); var gt := GradientTexture2D.new(); gt.gradient = Gradient.new(); gt.gradient.set_color(0, Color(Kit.INK, 0.82)); gt.gradient.set_color(1, Color(Kit.INK, 0.0)); gt.fill_to = Vector2(0.72, 0); g.texture = gt; g.set_anchors_preset(Control.PRESET_FULL_RECT); g.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.add_child(g)
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 4); c.add_child(v); v.add_child(Kit.shadow(Kit.label("메아리 군도", 82, Kit.PAPER, true))); v.add_child(Kit.shadow(Kit.label("제1장 · 금 간 종", 25, Kit.BRASS, true))); Kit.pin(v, Control.PRESET_CENTER_LEFT, Vector2(84, -130)); box = VBoxContainer.new(); c.add_child(box); Kit.pin(box, Control.PRESET_CENTER_LEFT, Vector2(88, 110)); _main()
func _process(dt: float) -> void: t += dt * 0.035; var p := Vector3(cos(t + 0.9) * 25, 10.5, sin(t + 0.9) * 25); cam.look_at_from_position(p, Vector3(0, 5.2, -5)); Game.state.clock = 17.3
func _main() -> void:
	Kit.clear(box); var first: Button
	if Game.can_load(): first = Kit.button("이어서 걷기", func() -> void: if Game.load_game(): Game.go("world"), 300); box.add_child(first)
	var n := Kit.button("새 여정", _new, 300); box.add_child(n); box.add_child(Kit.button("끝내기", func() -> void: get_tree().quit(), 300)); (first if first else n).grab_focus()
func _new() -> void:
	Kit.clear(box); box.add_child(Kit.label("이름", 18, Kit.BRASS, true)); var e := LineEdit.new(); e.text = "나루"; e.max_length = 8; e.custom_minimum_size.x = 300; box.add_child(e); box.add_child(Kit.label("모습", 18, Kit.BRASS, true)); var h := HBoxContainer.new(); box.add_child(h); var go := func(look: String) -> void: Game.reset(e.text.strip_edges() if e.text.strip_edges() else "나루", look); Game.go("world")
	for k: Array in [["naru_a", "짧은 머리로 시작"], ["naru_b", "묶은 머리로 시작"]]: h.add_child(Kit.button(k[1], go.bind(k[0]), 190))
	box.add_child(Kit.button("뒤로", _main, 190)); e.grab_focus()
