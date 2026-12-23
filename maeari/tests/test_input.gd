extends Node
## -- <a|b> [screenshot prefix].  a: title to load, b: talk and battle.
## Drives the shipped scenes with real key events: title, naming, intro, walking, menu, save, load, talk, battle, attunement.
var bad := 0; var shots := ""
func _ready() -> void:
	var a := OS.get_cmdline_user_args(); var part := a[0] if a else "a"; shots = a[1] if a.size() > 1 else ""; process_mode = Node.PROCESS_MODE_ALWAYS; Engine.time_scale = 3.0; for x in ["", ".bak"]: DirAccess.remove_absolute(Game.SAVE + x)
	await _f(2); get_tree().current_scene = null; 
	if part == "a": await _part_a()
	else: await _part_b()
	print("OK input " + part if bad == 0 else "FAIL input: %d" % bad); get_tree().quit(1 if bad else 0)
func _part_a() -> void:
	get_tree().change_scene_to_file("res://scenes/title.tscn"); await _until(func() -> bool: return _scene() is Node3D and _scene().name == "Title"); await _f(10); await _shot("title")
	await key(KEY_ENTER); await _f(3); _btn("짧은 머리로 시작").grab_focus(); await key(KEY_E); await _until(func() -> bool: return _scene() is World); var w: World = _scene()
	await _until(func() -> bool: return w.hud.dlg.visible); await _talk(w); ok(Game.has("intro"), "intro finishes with the E key"); ok(not w.busy, "control returns")
	var p := w.player.global_position; await hold(KEY_W, 1.5); var walked := top; ok(w.player.global_position.distance_to(p) > 1.0, "W walks (%.1f m/s)" % walked); p = w.player.global_position; _ev(KEY_SHIFT, true); await hold(KEY_W, 1.4); _ev(KEY_SHIFT, false); var ran := top; ok(ran > walked * 1.4, "Shift runs (%.1f m/s)" % ran)
	await key(KEY_TAB); await _f(8); ok(w.busy and _menu(w) != null, "Tab opens the menu"); await _shot("card", "card", w); _menu(w).show_tab("save"); await _f(2); _btn("기록하기").grab_focus(); await key(KEY_ENTER); ok(FileAccess.file_exists(Game.SAVE), "menu saves"); await key(KEY_ESCAPE); await _f(4); ok(_menu(w) == null and not w.busy, "Esc closes the menu")
	var at := w.player.global_position; Game.go("title"); await _until(func() -> bool: return _scene() != null and _scene().name == "Title"); await _f(10); ok(_btn("이어서 걷기") != null, "title offers to continue"); await key(KEY_ENTER); await _until(func() -> bool: return _scene() is World); w = _scene(); await _f(20); ok(w.player.global_position.distance_to(at) < 0.8, "load restores position")
func _part_b() -> void:
	Game.flag("intro"); get_tree().change_scene_to_file("res://scenes/world.tscn"); await _until(func() -> bool: return _scene() is World); var w: World = _scene(); await _f(10); var p := Vector3.ZERO
	var h: Vector3 = w.npcs.haewon.global_position; w.player.place(w.terrain.at(h.x + 1.3, h.z + 1.0), 200); await _f(12); ok(w.near.get("id", "") == "haewon", "prompt near Haewon"); await key(KEY_E); await _until(func() -> bool: return w.hud.dlg.visible); await _talk(w, func() -> bool: return _btn("가슴을 두드리는 가락") != null); _btn("가슴을 두드리는 가락").grab_focus(); await key(KEY_E); await _f(5); await _talk(w); ok(Game.state.party.size() == 1 and Game.state.party[0].id == "dungduri", "partner chosen by keyboard")
	Game.state.party[0].level = 9; Game.state.party[0].hp = Game.max_hp(Game.state.party[0]); w.travel("galdae", [-44, 6], 0); await _until(func() -> bool: return _scene() is World and _scene() != w); w = _scene(); await _f(20); w.meet(w.wilds[0], true); await _until(func() -> bool: return w.battle != null); var b: Node3D = w.battle; var tried := false
	while is_instance_valid(b) and b.core.over == "":
		if Engine.get_process_frames() % 200 < 5: print("INFO battle ", b.core.units.map(func(u: Dictionary) -> int: return u.hp), " menu ", b.menu.visible, " ", b.menu.get_child_count())
		if b.menu.visible and b.menu.get_child_count() > 1:
			var t: Button = _btn("조율하기")
			if t and not tried:
				tried = true; t.grab_focus(); await key(KEY_E); await _f(3)
				if b.pointer.visible: await key(KEY_E)
				await _f(40); await _shot("tune"); await key(KEY_E)
			else: await key(KEY_E); await _f(3)
		await _f(4)
	await _until(func() -> bool: return _btn("계속") != null or not is_instance_valid(b)); ok(_btn("계속") != null and tried, "battle won by keyboard, attunement bar shown"); await _shot("result"); await key(KEY_E); await _until(func() -> bool: return not w.busy); await _f(10); p = w.player.global_position; await hold(KEY_S, 1.0); ok(w.player.global_position.distance_to(p) > 0.8, "walking works after battle")
func ok(c: bool, n: String) -> void: print(("INFO pass  " if c else "FAIL ") + n); bad += 0 if c else 1
func _scene() -> Node: return get_tree().current_scene
func _menu(w: World) -> GameMenu:
	for c in w.get_children(): if c is GameMenu and not c.is_queued_for_deletion(): return c
	return null
func _btn(t: String) -> Button:
	for b: Button in get_tree().root.find_children("*", "Button", true, false): if b.is_visible_in_tree() and b.text.begins_with(t): return b
	return null
func _f(n: int) -> void: for i in n: await get_tree().process_frame
func _until(c: Callable) -> void:
	var n := 0
	while not c.call() and n < 4000: n += 1; await get_tree().process_frame
	if n >= 4000: ok(false, "timed out waiting"); print_stack(); get_tree().quit(1); await get_tree().create_timer(99).timeout
func _ev(k: Key, down: bool) -> void: var e := InputEventKey.new(); e.keycode = k; e.physical_keycode = k; e.pressed = down; Input.parse_input_event(e)
func key(k: Key) -> void: _ev(k, true); await _f(3); _ev(k, false); await _f(3)
var top := 0.0  ## highest player speed seen while a key was held
func hold(k: Key, t: float) -> void:
	_ev(k, true); top = 0.0; var end := Time.get_ticks_msec() + int(t * 1000 / Engine.time_scale)
	while Time.get_ticks_msec() < end: await get_tree().process_frame; if _scene() is World: top = maxf(top, _scene().player.speed)
	_ev(k, false); await _f(2)
func _talk(w: World, stop := Callable()) -> void:
	var n := 0
	while w.busy and n < 900:
		n += 1
		if stop.is_valid() and stop.call(): return
		if w.hud.dlg.visible: await key(KEY_E)
		else: await _f(1)
func _shot(n: String, tab := "", w: World = null) -> void:
	if not shots: return
	if tab:
		for t: String in ["party", "book", "map"]: _menu(w).show_tab(t); await _f(8); get_viewport().get_texture().get_image().save_png(shots + t + ".png")
	else: await _f(2); get_viewport().get_texture().get_image().save_png(shots + n + ".png")
