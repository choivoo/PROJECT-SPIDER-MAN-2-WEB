extends Node3D
## Plays a BattleCore on open ground in the world: staging, camera, input and effects.
signal finished(result: String)
signal picked(v: Variant)
var core := BattleCore.new(); var world: World; var acts := {}; var cam := Camera3D.new(); var mid := Vector3.ZERO; var dir := Vector3.FORWARD; var side := Vector3.RIGHT; var auto := false; var ui: Control; var order: HBoxContainer; var cards := {}; var tags := {}; var menu: VBoxContainer; var chord: HBoxContainer; var note: Label; var shake := 0.0; var look := Vector3.ZERO; var want := Vector3.ZERO; var want_look := Vector3.ZERO; var fov := 46.0; var orbit := 0.0; var hinted := false; var needle: Control; var pointer: MeshInstance3D; var level_events := []; var stats := {"turns": 0}
const STATUS := {"slow": ["느림", "e9b13f"], "mute": ["먹먹", "8f9be0"], "echo": ["잔향", "c9b8ff"], "ward": ["든든", "e58a6a"]}
func start(w: World, foes: Array, wild: bool, stand: Actor, gentle: bool) -> void:
	world = w; auto = w.auto; var mine: Array = Game.state.party.filter(func(c: Dictionary) -> bool: return c.hp > 0); core.setup(mine, foes, wild, Game.rng.randi())
	if gentle: for u in core.units: if u.side == 1: u.heard += 1
	var boss: bool = core.boss; var from := w.player.global_position; var pref := (stand.global_position - from) if stand else -w.player.cam.global_basis.z
	if boss: mid = w.terrain.at(0, -29); dir = Vector3(0, 0, -1)
	else: var a := w.terrain.arena(from, pref); mid = a.pos; dir = a.dir
	side = dir.cross(Vector3.UP).normalized(); w.player.visible = true; var back := mid - dir * 4.9 - side * 2.6; w.player.place(w.terrain.at(back.x, back.z), 0); w.player.body.face(dir, true); w.player.body.play("idle")
	if stand and not wild: var q := mid + dir * 5.0 + side * 2.6; stand.set_meta("home", stand.position); stand.position = w.terrain.at(q.x, q.z); stand.face(-dir, true)
	for u in core.units:
		var n: int = core.units.filter(func(x: Dictionary) -> bool: return x.side == u.side).size(); var lane: float = (u.slot - (n - 1) * 0.5) * 2.0; var p := mid + dir * ((2.7 if not boss else 4.2) * (1 if u.side else -1) - absf(lane) * 0.22 * (-1 if u.side else 1)) + side * lane
		var a := Actor.creature(u.id, true); add_child(a); a.scale *= 0.72 if u.boss else 1.25; a.global_position = w.terrain.at(p.x, p.z); a.face(-dir if u.side else dir, true); acts[_k(u)] = a; a.set_meta("home", a.global_position)
	pointer = Vfx.mesh(self, Vfx.prism(0.16), Kit.BRASS, mid, 1.0, 1.2); pointer.rotation.z = PI; pointer.visible = false
	cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; cam.far = 420; add_child(cam); cam.current = true; _wide(true); _ui(); w.sky.follow(mid); _run()
func _k(u: Dictionary) -> int: return u.side * 10 + u.slot
func act(u: Dictionary) -> Actor: return acts[_k(u)]
func chest(u: Dictionary) -> Vector3: return act(u).global_position + Vector3(0, Db.creatures[u.id].height * (0.42 if u.boss else 0.62), 0)
# --- camera ---
func _wide(snap := false) -> void: var b := 1.35 if core.boss else 1.0; _shot(mid - dir * 6.6 * b + side * 3.9 * b + Vector3(0, 3.1 * b, 0), mid + dir * 1.1 + Vector3(0, 0.75 * b, 0), 46, snap)
func _shot(p: Vector3, l: Vector3, f := 46.0, snap := false) -> void: p.y = maxf(p.y, world.terrain.h(p.x, p.z) + 0.6); want = p; want_look = l; fov = f; if snap: cam.global_position = p; look = l; cam.fov = f
func _on(u: Dictionary, close := 1.0) -> void:
	var h: float = maxf(Db.creatures[u.id].height * (0.72 if u.boss else 1.25), 0.8); var s := 1.0 if u.side == 0 else -1.0; _shot(act(u).global_position + dir * s * (2.1 + h) * close + side * (1.5 + h * 0.5) * close + Vector3(0, h * 0.9 + 0.35, 0), chest(u) + Vector3(0, 0.05, 0), 42)
func _process(dt: float) -> void:
	var k := 1.0 - exp(-5.5 * dt); orbit += dt; cam.global_position = cam.global_position.lerp(want + side * sin(orbit * 0.35) * 0.25, k); look = look.lerp(want_look, k); cam.look_at(look + Vector3(randf_range(-1, 1), randf_range(-1, 1), 0) * shake * 0.12); cam.fov = lerpf(cam.fov, fov, k); shake = maxf(0.0, shake - dt * 3.2)
	for u in core.units: var t: Control = tags[_k(u)]; var hp: Vector3 = chest(u) + Vector3(0, Db.creatures[u.id].height * (0.42 if u.boss else 0.75) + 0.15, 0); t.visible = u.hp > 0 and u.side == 1 and not cam.is_position_behind(hp); if t.visible: var sp := cam.unproject_position(hp); t.position = sp - Vector2(t.size.x * 0.5, t.size.y)
	if pointer.visible: pointer.rotation.y += dt * 3.0
# --- interface ---
func _ui() -> void:
	var r := Kit.root(8); add_child(r[0]); ui = r[1]; order = HBoxContainer.new(); order.add_theme_constant_override("separation", 6); ui.add_child(order); Kit.pin(order, Control.PRESET_CENTER_TOP, Vector2(0, 18)); var al := HBoxContainer.new(); ui.add_child(al); Kit.pin(al, Control.PRESET_BOTTOM_LEFT, Vector2(24, -20))
	for u in core.units:
		if u.side == 0: var p := PanelContainer.new(); var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 4); p.add_child(v); al.add_child(p); cards[_k(u)] = p
		var t := VBoxContainer.new(); t.add_theme_constant_override("separation", 3); t.mouse_filter = Control.MOUSE_FILTER_IGNORE; ui.add_child(t); tags[_k(u)] = t
	chord = HBoxContainer.new(); ui.add_child(chord); Kit.pin(chord, Control.PRESET_BOTTOM_LEFT, Vector2(28, -132)); menu = VBoxContainer.new(); menu.add_theme_constant_override("separation", 6); ui.add_child(menu); Kit.pin(menu, Control.PRESET_BOTTOM_RIGHT, Vector2(-26, -22)); note = Kit.shadow(Kit.label("", 25, Kit.PAPER, true)); note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; ui.add_child(note); Kit.pin(note, Control.PRESET_CENTER_TOP, Vector2(0, 92)); refresh()
func refresh(cur := {}) -> void:
	Kit.clear(order); var pv := core.preview(8)
	for i in pv.size(): var u: Dictionary = pv[i]; var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", Kit.box(Color("1d5560") if u.side == 0 else Color("5c2b33"), 10, 8, Kit.BRASS if i == 0 else Color.TRANSPARENT, 2)); p.add_child(Kit.label(u.name, 17 if i == 0 else 14, Kit.PAPER, i == 0)); p.size_flags_vertical = Control.SIZE_SHRINK_CENTER; order.add_child(p)
	for u in core.units:
		var ch := HBoxContainer.new(); ch.add_theme_constant_override("separation", 5); ch.add_child(Kit.chip(Db.tone_name(u.tone), Db.tone_color(u.tone), 13)); ch.add_child(Kit.shadow(Kit.label("%s Lv.%d" % [u.name, u.level], 16, Kit.PAPER, true))); var st := HBoxContainer.new(); st.add_theme_constant_override("separation", 4); for s: String in u.status: st.add_child(Kit.chip(STATUS[s][0], Color(STATUS[s][1]), 12)); if u.open: st.add_child(Kit.chip("열림", Color("ffe28a"), 13))
		if u.side == 0:
			var c: PanelContainer = cards[_k(u)]; var v: VBoxContainer = c.get_child(0); Kit.clear(v); v.add_child(ch); v.add_child(Kit.bar(u.hp, u.max, 180, 11, Kit.hp_color(float(u.hp) / u.max))); var h := HBoxContainer.new(); h.add_child(Kit.label("%d / %d" % [u.hp, u.max], 16)); h.add_child(st); v.add_child(h); c.add_theme_stylebox_override("panel", Kit.box(Color(Kit.INK, 0.84), 14, 12, Kit.BRASS if u == cur else Color.TRANSPARENT, 2)); c.modulate.a = 1.0 if u.hp > 0 else 0.5
		else:
			var t: VBoxContainer = tags[_k(u)]; Kit.clear(t); t.add_child(ch); t.add_child(Kit.bar(u.hp, u.max, 300 if u.boss else 170, 9, Kit.RED)); var pips := HBoxContainer.new(); pips.add_theme_constant_override("separation", 4); for i in int(u.cracks): var q := Panel.new(); q.custom_minimum_size = Vector2(17, 7); q.add_theme_stylebox_override("panel", Kit.box(Color("ffe28a") if i < u.crack else Color(0, 0, 0, 0.5), 3, 0)); q.size_flags_vertical = Control.SIZE_SHRINK_CENTER; pips.add_child(q)
			pips.add_child(st); t.add_child(pips); t.reset_size()
	Kit.clear(chord); if core.chord: chord.add_child(Kit.shadow(Kit.label("화음", 17, Kit.BRASS, true))); for t in core.chord: chord.add_child(Kit.chip(Db.tone_name(t), Db.tone_color(t), 16))
func tell(t: String, secs := 1.1) -> void: note.text = Game.josa(t); note.modulate.a = 1; note.create_tween().tween_property(note, "modulate:a", 0.0, 0.4).set_delay(secs)
func pause(t: float) -> void: await get_tree().create_timer(t).timeout
func pop(u: Dictionary, t: String, c: Color, s := 34) -> void:
	var l := Label3D.new(); l.text = t; l.font = Kit.bold; l.font_size = s * 2; l.outline_size = 18; l.pixel_size = 0.0042; l.modulate = c; l.outline_modulate = Color(Kit.INK, 0.9); l.billboard = BaseMaterial3D.BILLBOARD_ENABLED; l.no_depth_test = true; add_child(l); l.global_position = chest(u) + Vector3(randf_range(-0.25, 0.25), 0.35, 0); var tw := l.create_tween(); tw.tween_property(l, "position:y", l.position.y + 0.8, 0.8).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC); tw.parallel().tween_property(l, "modulate:a", 0.0, 0.3).set_delay(0.55); tw.tween_callback(l.queue_free)
# --- turn loop ---
func _run() -> void:
	for u in core.living(1): act(u).once("joy")
	tell("%s(이)가 다가왔다" % core.living(1)[0].name if core.wild else "합주 겨루기!", 1.3); await pause(1.2)
	while core.over == "":
		var u := core.actor(); stats.turns += 1; await _play(core.begin(u)); refresh(u)
		if u.hp <= 0: core._finish([]); continue
		var ev: Array
		if u.side == 1: await pause(0.25); var a := core.choose(u, 0.7); ev = core.use(u, a.skill, a.target)
		elif auto: ev = _auto(u)
		else: ev = await _command(u)
		await _play(ev); refresh()
	core.write_back(); await _end()
func _auto(u: Dictionary) -> Array:
	for t: Dictionary in core.living(1): if core.can_attune(t) and Game.state.party.size() + Game.state.nest.size() < 6 and (t.open or t.heard >= 2): return core.attune(u, t, 0.0)
	for t: Dictionary in core.living(0): for k: String in ["warm_broth", "honey_tea"]: if t.hp < t.max * 0.35 and Game.take(k): return core.use_item(u, k, t)
	var a := core.choose(u, 0.95); return core.use(u, a.skill, a.target)
func _command(u: Dictionary) -> Array:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; act(u).once("joy") if u.hp > u.max * 0.8 else act(u).play("idle"); _shot(mid - dir * (7.4 if not core.boss else 9.5) + side * (1.6 if u.slot < 2 else -1.6) + Vector3(0, 3.3, 0), mid + dir * 1.6 + side * 0.9 + Vector3(0, 0.5, 0), 48)
	if not hinted and not Game.has("battle_hint"): hinted = true; Game.flag("battle_hint"); tell("약한 음색으로 균열을 모두 채우면 마음이 열린다", 3.5)
	while true:
		var opts := []
		for s: String in u.skills:
			var sk: Dictionary = Db.skills[s]; var strong: bool = sk.has("power") and core.living(1).any(func(t: Dictionary) -> bool: return Db.tone_mult(sk.tone, t.tone) > 1.0)
			opts.append([sk.name + ("  ▲" if strong else ""), s, sk])
		if core.wild and not core.boss: opts.append(["조율하기", "#attune", {}])
		if not Game.state.bag.is_empty(): opts.append(["가방", "#bag", {}])
		if core.wild and not core.boss: opts.append(["물러나기", "#flee", {}])
		var p: String = await _pick(opts)
		if p == "#flee": menu.hide(); return core.flee(u)
		if p == "#attune":
			var t: Variant = await _target(core.living(1), func(x: Dictionary) -> String: return "조율 폭 %d%%" % int(core.attune_width(x) * 100)); if t == null: continue
			var acc := await _tune(u, t); return core.attune(u, t, acc)
		if p == "#bag":
			var io := []; for k: String in Game.state.bag: if core.units.any(func(x: Dictionary) -> bool: return x.side == 0 and core.item_useful(k, x)): io.append(["%s ×%d" % [Db.items[k].name, Game.state.bag[k]], k, {"desc": Db.items[k].desc}])
			if io.is_empty(): tell("지금 쓸 수 있는 것이 없다"); continue
			io.append(["뒤로", "", {}]); var k: String = await _pick(io); if k == "": continue
			var t: Variant = await _target(core.units.filter(func(x: Dictionary) -> bool: return x.side == 0 and core.item_useful(k, x))); if t == null: continue
			menu.hide(); Game.take(k); return core.use_item(u, k, t)
		var sk: Dictionary = Db.skills[p]
		if sk.target in ["enemies", "allies"]: menu.hide(); return core.use(u, p)
		var t: Variant = await _target(core.targets_for(u, sk), func(x: Dictionary) -> String: return ("효과가 크다" if Db.tone_mult(sk.tone, x.tone) > 1 else "효과가 작다" if Db.tone_mult(sk.tone, x.tone) < 1 else "") if sk.has("power") else ""); if t != null: menu.hide(); return core.use(u, p, t)
	return []
func _pick(opts: Array) -> String:
	Kit.clear(menu); menu.show(); var first: Button; var desc := Kit.shadow(Kit.label("", 16, Kit.PAPER)); desc.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT; menu.add_child(desc)
	for o: Array in opts:
		var b := Kit.button(o[0], func() -> void: picked.emit(o[1]), 300); b.custom_minimum_size.y = 42; b.alignment = HORIZONTAL_ALIGNMENT_LEFT; menu.add_child(b); var sk: Dictionary = o[2]
		if sk.has("beat"): var h := HBoxContainer.new(); h.add_child(Kit.chip(Db.tone_name(sk.tone), Db.tone_color(sk.tone), 13)); h.add_child(Kit.label("박 %d" % sk.beat, 14, Kit.MIST)); h.mouse_filter = Control.MOUSE_FILTER_IGNORE; b.add_child(h); h.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT); h.grow_horizontal = Control.GROW_DIRECTION_BEGIN; h.grow_vertical = Control.GROW_DIRECTION_BOTH; h.offset_left -= 12; h.offset_right -= 12
		b.focus_entered.connect(func() -> void: desc.text = sk.get("desc", {"#attune": "소리굽쇠를 울려 마음을 여는지 듣는다", "#bag": "챙겨 온 물건을 쓴다", "#flee": "조용히 자리를 뜬다"}.get(o[1], ""))); if first == null: first = b
	first.grab_focus(); return await picked
func _target(ts: Array, info := Callable()) -> Variant:
	if ts.size() == 1 and not info.is_valid(): return ts[0]
	Kit.clear(menu); menu.show(); menu.add_child(Kit.shadow(Kit.label("누구에게?", 18, Kit.BRASS, true))); var first: Button; pointer.visible = true
	for t: Dictionary in ts: var ex: String = info.call(t) if info.is_valid() else ""; var b := Kit.button(t.name + ("  · " + ex if ex else ""), func() -> void: picked.emit(t), 300); b.focus_entered.connect(func() -> void: pointer.global_position = chest(t) + Vector3(0, Db.creatures[t.id].height * 0.8 + 0.6, 0)); menu.add_child(b); if first == null: first = b
	menu.add_child(Kit.button("뒤로", func() -> void: picked.emit(null), 300)); first.grab_focus(); var r: Variant = await picked; pointer.visible = false; return r
## Rhythm bar: stop the needle inside the glowing zone. Returns distance from its centre.
func _tune(u: Dictionary, t: Dictionary) -> float:
	menu.hide(); _on(t); world.player.body.once("cast"); Sound.sfx("tune"); var w := core.attune_width(t); var p := PanelContainer.new(); var v := VBoxContainer.new(); p.add_child(v); v.add_child(Kit.label("바늘이 빛나는 곳에 올 때 E 또는 클릭", 18, Kit.PAPER, true)); var bar := Panel.new(); bar.custom_minimum_size = Vector2(560, 34); bar.add_theme_stylebox_override("panel", Kit.box(Color(0, 0, 0, 0.5), 10, 0)); v.add_child(bar); var z := Panel.new(); z.add_theme_stylebox_override("panel", Kit.box(Db.tone_color(t.tone), 8, 0)); z.position = Vector2((0.5 - w * 0.5) * 560, 3); z.size = Vector2(w * 560, 28); bar.add_child(z); var nd := Panel.new(); nd.add_theme_stylebox_override("panel", Kit.box(Color.WHITE, 3, 0)); nd.size = Vector2(6, 42); bar.add_child(nd); ui.add_child(p); Kit.pin(p, Control.PRESET_CENTER_BOTTOM, Vector2(0, -150))
	await pause(0.25); var x := 0.0; var tm := 0.0
	while tm < 7.0: await get_tree().process_frame; tm += get_process_delta_time(); x = 0.5 - 0.5 * cos(tm * 3.3); nd.position = Vector2(x * 560 - 3, -4); if Input.is_action_just_pressed("act") or Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT): break
	p.queue_free(); return absf(x - 0.5)
# --- event playback ---
func _play(ev: Array) -> void:
	var i := 0
	while i < ev.size():
		var e: Dictionary = ev[i]; i += 1
		match e.type:
			"skill": i = await _skill(e, ev, i)
			"echo": pop(e.to, str(e.amount), Color("c9b8ff")); Sound.sfx("glass", 0.8, 0.5); await pause(0.35)
			"close": tell("%s의 마음이 다시 닫혔다" % e.to.name, 0.7)
			"hit", "crack", "open", "heal", "status", "down", "revive": await _react(e, "chord")
			"tone": refresh()
			"chord": await _chord()
			"item": Sound.sfx("chest", 1.2, 0.6); tell("%s(을)를 썼다" % Db.items[e.item].name); _on(e.to); await pause(0.45)
			"attune":
				_on(e.to); Vfx.ring(self, chest(e.to), Db.tone_color(e.to.tone), 1.4, 0.8, false); Vfx.ring(self, chest(e.to), Color.WHITE, 1.0, 0.8, false, 0.15); await pause(0.7);
				if not e.ok: tell("아직은 마음이 닫혀 있다. 하지만 소리를 기억했다."); act(e.to).once("hit"); Sound.sfx("back"); await pause(0.7)
			"join": tell("%s(이)가 네 소리에 대답했다!" % e.to.name, 2.0); Sound.sfx("join"); act(e.to).once("joy"); Vfx.burst(self, chest(e.to), Kit.BRASS, 50, 3.5, 0.1, 6.0, 1.3); await pause(1.7); act(e.to).visible = false; var c: Dictionary = e.to.ref; var where := Game.join(c); Game.toast.emit("%s(이)가 %s" % [e.to.name, "동료가 되었다" if where == "party" else "둥지로 갔다"])
			"flee": tell("조용히 물러났다" if e.ok else "빠져나갈 틈이 없다!"); await pause(0.8)
			"over": pass
func _skill(e: Dictionary, ev: Array, i: int) -> int:
	var u: Dictionary = e.by; var sk: Dictionary = Db.skills[e.skill]; var a := act(u); var c := Db.tone_color(sk.tone); var ts: Array = [e.target] if e.target else core.targets_for(u, sk); var re := []; tell(sk.name, 0.8); refresh(u); _on(u, 1.1)
	while i < ev.size() and ev[i].type in ["hit", "crack", "open", "heal", "status", "down"]: re.append(ev[i]); i += 1
	for q: Dictionary in re: if q.type == "down" and not q.to in ts: ts.append(q.to)
	if u.side == 0: world.player.body.once("cast")
	Vfx.ring(self, a.global_position + Vector3(0, 0.08, 0), c, 1.2, 0.6); await pause(0.3); a.once(sk.anim); Sound.sfx({"breath": "breath", "string": "string", "drum": "drum", "glass": "glass", "deep": "deep"}.get(sk.tone, "move"), randf_range(0.95, 1.05)); var home: Vector3 = a.get_meta("home"); var melee: bool = sk.anim == "attack" and e.target and not u.boss
	if melee: var tp := act(e.target).global_position; var to := tp - (tp - home).normalized() * 1.35; var tw := create_tween(); tw.tween_property(a, "global_position", to, 0.3).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD); await pause(0.3)
	else: await pause(a.length(sk.anim) * 0.36)
	if e.target and not e.target.is_empty(): _on(e.target, 1.25)
	else: _wide()
	var pts := ts.map(func(x: Dictionary) -> Vector3: return chest(x)); await pause(Vfx.launch(self, sk.vfx, chest(u) + (dir if u.side == 0 else -dir) * 0.4, pts, c)); var big: bool = sk.get("power", 0) >= 70
	for q: Dictionary in re: await _react(q, sk.vfx, c, big)
	if melee: create_tween().tween_property(a, "global_position", home, 0.35).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	await pause(0.45); _wide(); return i
func _react(e: Dictionary, vfx: String, c := Color("ffe28a"), big := false) -> void:
	var t: Dictionary = e.to; var a := act(t)
	match e.type:
		"hit":
			Vfx.impact(self, vfx, chest(t), c, big or e.mult > 1); a.once("hit"); Sound.sfx("hit", randf_range(0.9, 1.1) * (0.8 if big else 1.0)); shake = 1.0 if big or e.mult > 1 else 0.45; pop(t, str(e.amount), Color("ffe28a") if e.mult > 1 else Color("b9c7cc") if e.mult < 1 else Color.WHITE, 46 if e.mult > 1 else 34); refresh(); Look.set_param(a, "flash", 0.7)
			if not auto: Engine.time_scale = 0.08; await get_tree().create_timer(0.09 if big or e.mult > 1 else 0.045, true, false, true).timeout; Engine.time_scale = 1.0   # hit stop
			Look.set_param(a, "flash", 0.0); await pause(0.1)
		"crack": Sound.sfx("crack", 1.0, 0.7); refresh()
		"open": tell("%s의 마음이 열렸다!" % t.name, 1.4); Sound.sfx("open"); Vfx.ring(self, chest(t), Color("ffe28a"), 2.0, 0.7, false); Vfx.burst(self, chest(t), Color("ffe28a"), 40, 4.0); refresh(); await pause(0.5)
		"heal": Vfx.impact(self, "heal", chest(t), c, false); Sound.sfx("heal", 1.0, 0.7); pop(t, "+%d" % e.amount, Color("8ff0b8")); refresh(); await pause(0.12)
		"status":
			if e.status == "ward": Vfx.impact(self, "ward", chest(t), c, false)
			else: pop(t, STATUS[e.status][0], Color(STATUS[e.status][1]), 26)
			refresh()
		"revive": a.visible = true; Look.set_param(a, "dissolve", 0.0); a.once("joy"); Sound.sfx("join"); refresh(); await pause(0.4)
		"down":
			Sound.sfx("faint"); a.once("faint", ""); refresh(); await pause(0.7)
			if t.side == 1 and not t.boss: create_tween().tween_method(func(x: float) -> void: Look.set_param(a, "dissolve", x), 0.0, 1.1, 0.6); await pause(0.5); a.visible = false
func _chord() -> void:
	_wide(); fov = 40; tell("화음!", 1.2); Sound.sfx("chord"); var cs: Array = Db.tones.order
	for u in core.living(0): act(u).once("cast")
	for i in 5: Vfx.ring(self, mid - dir * 2.0 + Vector3(0, 0.3, 0), Db.tone_color(cs[i]), 8.0, 0.9, true, i * 0.07)
	await pause(0.55); refresh()
func _end() -> void:
	var r := core.over; await pause(0.4); var res := "win" if r in ["win", "join"] else r
	if res == "win":
		Sound.sfx("win"); _shot(mid - dir * 0.2 + side * 1.6 + Vector3(0, 1.5, 0), mid - dir * 3.2 + Vector3(0, 0.8, 0), 52); for u in core.living(0): act(u).once("joy")
		world.player.body.once("joy"); var x := core.xp_reward(); var lines := ["모두 %d만큼 성장했다" % x]
		for c: Dictionary in Game.state.party: for e: Dictionary in Game.gain_xp(c, x):
			lines.append({"level": "%s Lv.%s 달성" % [e.get("name", ""), e.get("level", "")], "skill": "%s(이)가 새 기술 「%s」(을)를 익혔다" % [e.get("name", ""), e.get("skill", "")], "bloom": "%s(이)가 피어나 %s(이)가 되었다!" % [e.get("from", ""), e.get("to", "")]}[e.type])
		if not auto: await _result(lines)
	elif res == "lose": tell("모두 지쳐 쓰러졌다…", 1.6); await pause(1.6)
	if world: for a: Actor in world.npcs.values(): if a.has_meta("home"): a.position = a.get_meta("home"); a.remove_meta("home")
	if not auto: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	finished.emit(res)
func _result(lines: Array) -> void:
	await pause(0.7); menu.hide(); var p := PanelContainer.new(); var v := VBoxContainer.new(); p.add_child(v); v.add_child(Kit.label("좋은 울림이었다", 30, Kit.BRASS, true)); ui.add_child(p)
	for l: String in lines: v.add_child(Kit.label(Game.josa(l), 20)); Sound.sfx("level" if l != lines[0] else "move", 1.0, 0.6)
	var b := Kit.button("계속", func() -> void: picked.emit(null), 300); v.add_child(b); Kit.pin(p, Control.PRESET_CENTER_RIGHT, Vector2(-70, 0)); b.grab_focus(); await picked; p.queue_free()
