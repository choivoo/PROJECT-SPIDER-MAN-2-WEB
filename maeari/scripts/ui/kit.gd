class_name Kit
extends RefCounted
## Shared look for every screen: ink-teal panels, warm brass accents, big legible Korean text.
const INK := Color("0f2330"); const PAPER := Color("f6efe0"); const BRASS := Color("eab65a"); const MIST := Color("a9c1c6"); const TEAL := Color("4fc0b4"); const RED := Color("e2593f")
static var bold: Font = load("res://assets/fonts/Pretendard-Bold.otf")
static func box(c: Color, r := 14, pad := 14, border := Color.TRANSPARENT, bw := 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(r); s.set_content_margin_all(pad); s.border_color = border; s.set_border_width_all(bw); s.anti_aliasing_size = 0.8; return s
static func theme() -> Theme:
	var t := Theme.new(); t.default_font = load("res://assets/fonts/Pretendard-Regular.otf"); t.default_font_size = 20
	t.set_color("font_color", "Label", PAPER)
	t.set_stylebox("normal", "Button", box(Color(INK, 0.72), 12, 11)); t.set_stylebox("hover", "Button", box(Color("1d4150"), 12, 11, Color(BRASS, 0.7), 2)); t.set_stylebox("focus", "Button", box(Color("24505f"), 12, 11, BRASS, 2)); t.set_stylebox("pressed", "Button", box(Color("326b78"), 12, 11, BRASS, 2)); t.set_stylebox("disabled", "Button", box(Color(INK, 0.4), 12, 11))
	t.set_color("font_color", "Button", PAPER); t.set_color("font_focus_color", "Button", Color.WHITE); t.set_color("font_hover_color", "Button", Color.WHITE); t.set_color("font_disabled_color", "Button", Color(PAPER, 0.35)); t.set_font("font", "Button", bold); t.set_constant("h_separation", "Button", 8)
	t.set_stylebox("panel", "PanelContainer", box(Color(INK, 0.86), 18, 20)); t.set_stylebox("normal", "LineEdit", box(Color(INK, 0.9), 12, 12, Color(BRASS, 0.5), 2)); t.set_stylebox("focus", "LineEdit", box(Color(INK, 0.9), 12, 12, BRASS, 2)); t.set_color("font_color", "LineEdit", PAPER)
	t.set_stylebox("background", "ProgressBar", box(Color(0, 0, 0, 0.45), 5, 0)); t.set_stylebox("fill", "ProgressBar", box(TEAL, 5, 0)); t.set_constant("separation", "VBoxContainer", 8); t.set_constant("separation", "HBoxContainer", 10)
	t.set_stylebox("slider", "HSlider", box(Color(0, 0, 0, 0.45), 5, 4)); t.set_stylebox("grabber_area", "HSlider", box(BRASS, 5, 4)); t.set_stylebox("grabber_area_highlight", "HSlider", box(BRASS, 5, 4)); return t
static func label(t: String, size := 20, c := PAPER, b := false) -> Label:
	var l := Label.new(); l.text = t; l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", c); l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if b: l.add_theme_font_override("font", bold)
	return l
static func shadow(l: Label) -> Label: l.add_theme_color_override("font_outline_color", Color(INK, 0.85)); l.add_theme_constant_override("outline_size", 8); return l
static func bar(v: float, m: float, w := 160, h := 10, c := TEAL) -> ProgressBar:
	var p := ProgressBar.new(); p.max_value = m; p.value = v; p.show_percentage = false; p.custom_minimum_size = Vector2(w, h); p.size_flags_vertical = Control.SIZE_SHRINK_CENTER; p.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.add_theme_stylebox_override("fill", box(c, 5, 0)); return p
static func hp_color(r: float) -> Color: return TEAL if r > 0.5 else BRASS if r > 0.22 else RED
static func button(t: String, f: Callable, w := 0) -> Button:
	var b := Button.new(); b.text = t; b.custom_minimum_size = Vector2(w, 46); b.focus_entered.connect(func() -> void: Sound.sfx("move", 1.0, 0.35)); b.mouse_entered.connect(b.grab_focus); b.pressed.connect(func() -> void: Sound.sfx("ok", 1.0, 0.5)); b.pressed.connect(f); return b
static func chip(t: String, c: Color, size := 15) -> PanelContainer:
	var p := PanelContainer.new(); var s := box(Color(c, 0.92), 9, 3); s.content_margin_left = 9; s.content_margin_right = 9; p.add_theme_stylebox_override("panel", s); p.add_child(label(t, size, INK, true)); p.size_flags_vertical = Control.SIZE_SHRINK_CENTER; p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN; p.mouse_filter = Control.MOUSE_FILTER_IGNORE; return p
static func root(layer: int) -> Array:  ## [CanvasLayer, full-rect Control]
	var cl := CanvasLayer.new(); cl.layer = layer; var c := Control.new(); c.set_anchors_preset(Control.PRESET_FULL_RECT); c.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.theme = theme(); cl.add_child(c); return [cl, c]
static func pin(c: Control, p: Control.LayoutPreset, off := Vector2.ZERO) -> Control:
	c.set_anchors_and_offsets_preset(p, Control.PRESET_MODE_MINSIZE); c.offset_left += off.x; c.offset_right += off.x; c.offset_top += off.y; c.offset_bottom += off.y
	c.grow_horizontal = [Control.GROW_DIRECTION_END, Control.GROW_DIRECTION_BEGIN, Control.GROW_DIRECTION_BOTH][0 if c.anchor_left == 0 and c.anchor_right == 0 else 1 if c.anchor_left == 1 else 2]; c.grow_vertical = [Control.GROW_DIRECTION_END, Control.GROW_DIRECTION_BEGIN, Control.GROW_DIRECTION_BOTH][0 if c.anchor_top == 0 and c.anchor_bottom == 0 else 1 if c.anchor_top == 1 else 2]; return c
static func clear(n: Node) -> void:
	for c in n.get_children(): n.remove_child(c); c.queue_free()
static func portrait(id: String, px := 150, dim := false) -> SubViewportContainer:  ## live 3D portrait
	var sc := SubViewportContainer.new(); sc.stretch = true; sc.custom_minimum_size = Vector2(px, px); sc.mouse_filter = Control.MOUSE_FILTER_IGNORE; var v := SubViewport.new(); v.own_world_3d = true; v.transparent_bg = true; v.msaa_3d = Viewport.MSAA_4X; sc.add_child(v)
	var h: float = Db.creatures[id].height; var a := Actor.creature(id, dim); v.add_child(a); a.face(Vector3(0.45, 0, 1), true); var e := WorldEnvironment.new(); e.environment = Environment.new(); e.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.environment.ambient_light_color = Color("a9bfe2"); e.environment.ambient_light_energy = 0.45; v.add_child(e)
	var s := DirectionalLight3D.new(); s.rotation_degrees = Vector3(-38, 30, 0); s.light_energy = 0.6; v.add_child(s); var c := Camera3D.new(); c.fov = 30; v.add_child(c); var r := maxf(h, 0.75); c.position = Vector3(0, h * 0.62, r * 2.5); c.look_at_from_position(c.position, Vector3(0, h * 0.5, 0))
	if dim: Look.set_param(a, "tint", Color(0.03, 0.06, 0.09)); 
	return sc
