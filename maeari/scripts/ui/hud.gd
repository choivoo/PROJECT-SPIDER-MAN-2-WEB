class_name Hud
extends CanvasLayer
## Objective, area title, prompts, toasts, minimap compass and dialogue.
signal advanced
var c: Control; var goal: Label; var dist: Label; var prompt: PanelContainer; var prompt_l: Label; var toasts: VBoxContainer; var dlg: PanelContainer; var who: Label; var text: Label; var more: Label; var fade: ColorRect; var clock: Label; var goal_box: PanelContainer; var party: VBoxContainer; var banner: Label; var typing := false; var auto := false; var talking := false; var hint: Label; var arrow: Polygon2D
func _ready() -> void:
	var r := Kit.root(5); layer = 5; c = r[1]; r[0].remove_child(c); r[0].queue_free(); add_child(c)
	goal_box = PanelContainer.new(); goal_box.add_theme_stylebox_override("panel", Kit.box(Color(Kit.INK, 0.66), 14, 13)); var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 2); goal_box.add_child(v); v.add_child(Kit.label("지금 할 일", 14, Kit.BRASS, true)); goal = Kit.label("", 19, Kit.PAPER, true); v.add_child(goal); dist = Kit.label("", 15, Kit.MIST); v.add_child(dist); c.add_child(goal_box); Kit.pin(goal_box, Control.PRESET_TOP_LEFT, Vector2(24, 22))
	arrow = Polygon2D.new(); arrow.polygon = PackedVector2Array([Vector2(0, -15), Vector2(10, 11), Vector2(0, 5), Vector2(-10, 11)]); arrow.color = Kit.BRASS; c.add_child(arrow)
	clock = Kit.shadow(Kit.label("", 18, Kit.PAPER, true)); c.add_child(clock); Kit.pin(clock, Control.PRESET_TOP_RIGHT, Vector2(-26, 22)); party = VBoxContainer.new(); party.add_theme_constant_override("separation", 6); c.add_child(party); Kit.pin(party, Control.PRESET_BOTTOM_LEFT, Vector2(24, -22))
	hint = Kit.shadow(Kit.label("WASD 이동 · Shift 달리기 · E 상호작용 · Tab 메뉴 · M 지도", 15, Color(Kit.PAPER, 0.85))); c.add_child(hint); Kit.pin(hint, Control.PRESET_BOTTOM_RIGHT, Vector2(-24, -18))
	prompt = PanelContainer.new(); prompt.add_theme_stylebox_override("panel", Kit.box(Color(Kit.INK, 0.82), 22, 10, Kit.BRASS, 2)); var h := HBoxContainer.new(); prompt.add_child(h); h.add_child(Kit.chip("E", Kit.BRASS, 17)); prompt_l = Kit.label("", 19, Kit.PAPER, true); h.add_child(prompt_l); c.add_child(prompt); Kit.pin(prompt, Control.PRESET_CENTER_BOTTOM, Vector2(0, -128)); prompt.visible = false
	toasts = VBoxContainer.new(); toasts.alignment = BoxContainer.ALIGNMENT_BEGIN; c.add_child(toasts); Kit.pin(toasts, Control.PRESET_CENTER_TOP, Vector2(0, 88))
	banner = Kit.shadow(Kit.label("", 46, Kit.PAPER, true)); banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; c.add_child(banner); Kit.pin(banner, Control.PRESET_CENTER_TOP, Vector2(0, 150)); banner.modulate.a = 0
	dlg = PanelContainer.new(); dlg.add_theme_stylebox_override("panel", Kit.box(Color(Kit.INK, 0.92), 20, 24, Color(Kit.BRASS, 0.55), 2)); dlg.custom_minimum_size = Vector2(860, 150); v = VBoxContainer.new(); dlg.add_child(v); who = Kit.label("", 19, Kit.BRASS, true); v.add_child(who); text = Kit.label("", 23); text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; text.custom_minimum_size = Vector2(812, 62); v.add_child(text); more = Kit.label("▼", 15, Kit.BRASS); more.size_flags_horizontal = Control.SIZE_SHRINK_END; v.add_child(more); c.add_child(dlg); Kit.pin(dlg, Control.PRESET_CENTER_BOTTOM, Vector2(0, -34)); dlg.visible = false
	fade = ColorRect.new(); fade.color = Color("0a1620"); fade.set_anchors_preset(Control.PRESET_FULL_RECT); fade.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.add_child(fade)
	Game.toast.connect(toast); Game.changed.connect(refresh); refresh()
func refresh() -> void:
	goal.text = Game.objective().get("text", ""); Kit.clear(party)
	for m: Dictionary in Game.state.party:
		var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", Kit.box(Color(Kit.INK, 0.66), 12, 9)); var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 3); p.add_child(v); var h := HBoxContainer.new(); v.add_child(h); var t: String = Db.creatures[m.id].tone; h.add_child(Kit.chip(Db.tone_name(t), Db.tone_color(t), 12)); h.add_child(Kit.label(Game.title(m), 16, Kit.PAPER, true)); h.add_child(Kit.label("Lv.%d" % m.level, 14, Kit.MIST)); var mx := Game.max_hp(m); v.add_child(Kit.bar(m.hp, mx, 170, 7, Kit.hp_color(float(m.hp) / mx))); party.add_child(p)
func explore(on: bool) -> void:
	for n: CanvasItem in [goal_box, clock, party, hint, arrow]: n.visible = on
	if not on: prompt.visible = false
func ask(t: String) -> void: prompt.visible = t != ""; prompt_l.text = t
func guide(target: Variant, p: Player) -> void:
	arrow.visible = target != null and goal_box.visible; dist.visible = arrow.visible
	if target == null: return
	var to: Vector3 = target - p.global_position; dist.text = "%d m" % int(Vector2(to.x, to.z).length()); arrow.position = goal_box.position + Vector2(goal_box.size.x + 24, goal_box.size.y * 0.5); arrow.rotation = -(atan2(-to.x, -to.z) - p.yaw)
func toast(t: String) -> void:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", Kit.box(Color(Kit.INK, 0.85), 16, 11, Color(Kit.BRASS, 0.5), 1)); p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER; p.add_child(Kit.label(Game.josa(t), 19, Kit.PAPER, true)); toasts.add_child(p); var tw := create_tween(); p.modulate.a = 0; tw.tween_property(p, "modulate:a", 1.0, 0.2); tw.tween_interval(2.6); tw.tween_property(p, "modulate:a", 0.0, 0.5); tw.tween_callback(p.queue_free)
func title(t: String) -> void: banner.text = t; var tw := create_tween(); tw.tween_property(banner, "modulate:a", 1.0, 0.7); tw.tween_interval(1.8); tw.tween_property(banner, "modulate:a", 0.0, 0.9)
func curtain(to: float, t := 0.45) -> void: var tw := create_tween(); tw.tween_property(fade, "color:a", to, t); await tw.finished
func say(lines: Array, sub := {}) -> void:
	talking = true; dlg.visible = true
	for l: Array in lines:
		var body: String = l[1]; for k: String in sub: body = body.replace("{%s}" % k, sub[k])
		who.text = Game.say_name(l[0]); who.visible = l[0] != ""; text.text = Game.josa(Game.say_name(body)); more.visible = false; typing = true; text.visible_ratio = 0.0
		var n := text.text.length(); var shown := 0.0
		while typing and shown < n: await get_tree().process_frame; shown += get_process_delta_time() * 42.0; text.visible_ratio = shown / n; if auto: break
		typing = false; text.visible_ratio = 1.0; more.visible = true
		if auto: await get_tree().process_frame
		else: await advanced; Sound.sfx("move", 0.8, 0.3)
	dlg.visible = false; talking = false
func _unhandled_input(e: InputEvent) -> void:
	if not dlg.visible: return
	if e.is_action_pressed("act") or (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT):
		get_viewport().set_input_as_handled()
		if typing: typing = false
		else: advanced.emit()
func choose(head: String, opts: Array, desc: Array = []) -> int:
	if auto: return int(Game.get_meta("pick", 0)) if opts.size() == 3 else 0
	var mouse := Input.mouse_mode; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; var p := PanelContainer.new(); var v := VBoxContainer.new(); p.add_child(v); v.add_child(Kit.label(head, 22, Kit.BRASS, true)); var got := [-1]; var first: Button
	for i in opts.size():
		var b := Kit.button(opts[i], func() -> void: got[0] = i, 420); v.add_child(b); if first == null: first = b
		if i < desc.size(): v.add_child(Kit.label(desc[i], 16, Kit.MIST))
	c.add_child(p); Kit.pin(p, Control.PRESET_CENTER); first.grab_focus()
	while got[0] < 0: await get_tree().process_frame
	p.queue_free(); Input.mouse_mode = mouse; return got[0]
