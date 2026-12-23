class_name GameMenu
extends CanvasLayer
signal closed
var c: Control; var body: MarginContainer; var tabs := {}; var tab := ""; var sel := 0; var world: Node
const TABS := {"party": "동료", "bag": "가방", "book": "울림첩", "map": "지도", "card": "조율사 수첩", "save": "저장", "opts": "설정"}
func open(w: Node, first := "party") -> void:
	world = w; layer = 20; var r := Kit.root(20); c = r[1]; r[0].remove_child(c); r[0].queue_free(); add_child(c); var bg := ColorRect.new(); bg.color = Color(0.03, 0.08, 0.11, 0.78); bg.set_anchors_preset(Control.PRESET_FULL_RECT); c.add_child(bg)
	var h := HBoxContainer.new(); h.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 44); h.add_theme_constant_override("separation", 26); c.add_child(h); var side := VBoxContainer.new(); side.custom_minimum_size.x = 210; h.add_child(side); side.add_child(Kit.label("메아리 군도", 28, Kit.BRASS, true)); side.add_child(Kit.label("%s의 여정" % Game.state.player, 16, Kit.MIST))
	for k: String in TABS: var b := Kit.button(TABS[k], show_tab.bind(k), 200); b.alignment = HORIZONTAL_ALIGNMENT_LEFT; side.add_child(b); tabs[k] = b
	var sp := Control.new(); sp.size_flags_vertical = Control.SIZE_EXPAND_FILL; side.add_child(sp); side.add_child(Kit.button("닫기", close, 200))
	var p := PanelContainer.new(); p.size_flags_horizontal = Control.SIZE_EXPAND_FILL; p.size_flags_vertical = Control.SIZE_EXPAND_FILL; h.add_child(p); body = MarginContainer.new(); p.add_child(body); show_tab(first); tabs[first].grab_focus()
func close() -> void: Game.save_settings(); closed.emit(); queue_free()
func _unhandled_input(e: InputEvent) -> void: if e.is_action_pressed("menu") or e.is_action_pressed("map"): get_viewport().set_input_as_handled(); Sound.sfx("back", 1.0, 0.5); close()
func show_tab(k: String) -> void: tab = k; Kit.clear(body); for t: String in tabs: tabs[t].modulate = Color.WHITE if t == k else Color(1, 1, 1, 0.72); call("_" + k)
func _scroll() -> VBoxContainer: var s := ScrollContainer.new(); s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; s.size_flags_horizontal = Control.SIZE_EXPAND_FILL; var v := VBoxContainer.new(); v.size_flags_horizontal = Control.SIZE_EXPAND_FILL; s.add_child(v); body.add_child(s); return v
func _party() -> void:
	var h := HBoxContainer.new(); h.add_theme_constant_override("separation", 24); body.add_child(h); var s := ScrollContainer.new(); s.custom_minimum_size.x = 380; s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; h.add_child(s); var l := VBoxContainer.new(); s.add_child(l); var all: Array = Game.state.party + Game.state.nest
	if all.is_empty(): l.add_child(Kit.label("아직 함께하는 울림이가 없다.", 20, Kit.MIST)); return
	sel = clampi(sel, 0, all.size() - 1); l.add_child(Kit.label("함께 걷는 동료 (최대 3)", 16, Kit.BRASS, true))
	for i in all.size():
		if i == Game.state.party.size(): l.add_child(Kit.label("둥지", 16, Kit.BRASS, true))
		var m: Dictionary = all[i]; var b := Kit.button("%s   Lv.%d   %d/%d" % [Game.title(m), m.level, m.hp, Game.max_hp(m)], func() -> void: sel = i; show_tab("party"), 360); b.alignment = HORIZONTAL_ALIGNMENT_LEFT; l.add_child(b)
		if i == sel: b.add_theme_stylebox_override("normal", Kit.box(Color("24505f"), 12, 11, Kit.TEAL, 2))
	var m: Dictionary = all[sel]; var d: Dictionary = Db.creatures[m.id]; var st := Db.stats(m.id, m.level); var v := VBoxContainer.new(); v.size_flags_horizontal = Control.SIZE_EXPAND_FILL; h.add_child(v); var top := HBoxContainer.new(); v.add_child(top); top.add_child(Kit.portrait(m.id, 200)); var tv := VBoxContainer.new(); top.add_child(tv); tv.add_child(Kit.label(d.name, 30, Kit.PAPER, true)); tv.add_child(Kit.chip(Db.tone_name(d.tone), Db.tone_color(d.tone))); tv.add_child(Kit.label("체력 %d/%d" % [m.hp, st.hp], 18)); tv.add_child(Kit.bar(m.hp, st.hp, 240, 10, Kit.hp_color(float(m.hp) / st.hp))); tv.add_child(Kit.label("성장 %d/%d" % [m.xp, Db.xp_for(m.level)], 16, Kit.MIST)); tv.add_child(Kit.bar(m.xp, Db.xp_for(m.level), 240, 6, Kit.BRASS))
	v.add_child(Kit.label("힘 %d    버팀 %d    빠르기 %d" % [st.power, st.guard, st.tempo], 19)); var n := Kit.label(d.note, 17, Kit.MIST); n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; v.add_child(n)
	for sk: String in Db.skills_at(m.id, m.level): var q: Dictionary = Db.skills[sk]; var r := HBoxContainer.new(); r.add_child(Kit.chip(Db.tone_name(q.tone), Db.tone_color(q.tone), 13)); r.add_child(Kit.label(q.name, 18, Kit.PAPER, true)); r.add_child(Kit.label(q.desc, 15, Kit.MIST)); v.add_child(r)
	var act := HBoxContainer.new(); v.add_child(act); var inp: bool = sel < Game.state.party.size()
	if inp and sel > 0: act.add_child(Kit.button("맨 앞으로", func() -> void: Game.state.party.erase(m); Game.state.party.push_front(m); sel = 0; Game.changed.emit(); show_tab("party")))
	if inp and Game.state.party.size() > 1: act.add_child(Kit.button("둥지로 보내기", _to_nest.bind(m)))
	if not inp: act.add_child(Kit.button("데려가기", _to_party.bind(m)))
func _bag() -> void:
	var v := _scroll(); if Game.state.bag.is_empty(): v.add_child(Kit.label("가방이 비어 있다.", 20, Kit.MIST))
	for k: String in Game.state.bag:
		var it: Dictionary = Db.items[k]; v.add_child(Kit.label("%s  ×%d" % [it.name, Game.state.bag[k]], 22, Kit.PAPER, true)); v.add_child(Kit.label(it.desc, 16, Kit.MIST)); var h := HBoxContainer.new(); v.add_child(h)
		for m: Dictionary in Game.state.party: var b := Kit.button("%s %d/%d" % [Game.title(m), m.hp, Game.max_hp(m)], _use.bind(k, m)); b.disabled = (m.hp > 0) if it.has("revive") else (m.hp <= 0 or m.hp >= Game.max_hp(m)); h.add_child(b)
func _book() -> void:
	var v := _scroll(); var got := 0; for id: String in Game.state.seen: if Game.state.seen[id] >= 2: got += 1
	v.add_child(Kit.label("만난 울림이 %d · 함께한 울림이 %d / %d" % [Game.state.seen.size(), got, Db.creatures.size()], 18, Kit.BRASS, true)); var g := GridContainer.new(); g.columns = 4; g.add_theme_constant_override("h_separation", 12); g.add_theme_constant_override("v_separation", 12); v.add_child(g)
	for id: String in Db.creatures:
		var d: Dictionary = Db.creatures[id]; var rank := int(Game.state.seen.get(id, 0)); var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", Kit.box(Color(0, 0, 0, 0.25), 14, 10)); p.tooltip_text = d.note if rank >= 2 else ""; var b := VBoxContainer.new(); p.add_child(b); b.add_child(Kit.portrait(id, 170, rank == 0)); b.add_child(Kit.label("%02d  %s" % [d.no, d.name if rank else "???"], 18, Kit.PAPER if rank else Kit.MIST, true)); b.add_child(Kit.chip(Db.tone_name(d.tone), Db.tone_color(d.tone), 13) if rank else Kit.label("아직 듣지 못한 소리", 14, Kit.MIST)); g.add_child(p)
func _map() -> void:
	var a := Db.area(Game.state.area); var n := int(a.size); var v := VBoxContainer.new(); body.add_child(v); v.add_child(Kit.label(a.name, 26, Kit.BRASS, true)); var w := n + 1; var img := Image.create_empty(w, w, false, Image.FORMAT_RGB8); var pal: Array = Terrain.PAL[a.id]
	for i in w: for j in w:
		var k := i * w + j; var hh: float = a.heights[k]; var col := Color(pal[0]).lerp(Color(pal[1]), 0.5).lerp(Color(pal[4]), a.paint[2][k] / 9.0).lerp(Color(pal[2]), a.paint[0][k] / 9.0).lerp(Color(pal[3]), a.paint[1][k] / 9.0).lerp(Color("14141f"), a.paint[3][k] / 9.0); var s := hh - float(a.heights[i * w + maxi(j - 1, 0)]) + hh - float(a.heights[maxi(i - 1, 0) * w + j]); col = col.lightened(clampf(s * 0.18, 0, 0.3)) if s > 0 else col.darkened(clampf(-s * 0.18, 0, 0.35))
		if hh < float(a.get("water", -99)): col = Color("3f93a8").lerp(Color("1c4a68"), clampf((a.water - hh) / 2.5, 0, 1))
		img.set_pixel(j, i, col)
	var t := TextureRect.new(); t.texture = ImageTexture.create_from_image(img); t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; t.custom_minimum_size = Vector2(500, 500); t.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN; v.add_child(t); var put := func(x: float, z: float, c2: Color, name: String, r := 6) -> void:
		var q := Panel.new(); q.add_theme_stylebox_override("panel", Kit.box(c2, r, 0, Kit.INK, 2)); q.size = Vector2.ONE * r * 2; q.position = Vector2(x / n + 0.5, z / n + 0.5) * 500 - Vector2.ONE * r; t.add_child(q); if name: var l := Kit.shadow(Kit.label(name, 14, Kit.PAPER, true)); l.position = q.position + Vector2(r * 2 + 3, -5); t.add_child(l)
	for x: Dictionary in a.warps: put.call(x.x, x.z, Kit.TEAL, "→ " + Db.area(x.to).name)
	for x: Dictionary in a.stones: put.call(x.x, x.z, Color("8ff3e2") if Game.has(x.id) else Color("77717c"), "귀돌")
	for x: Dictionary in a.npcs: if x.person: put.call(x.x, x.z, Kit.BRASS, "", 6)
	put.call(a.spring.x, a.spring.z, Color("6fc7ff"), "샘"); var pp: Vector3 = world.player.global_position; put.call(pp.x, pp.z, Kit.RED, "나", 7)
func _card() -> void:
	var v := _scroll(); v.add_child(Kit.label("조율사 %s" % Game.state.player, 30, Kit.PAPER, true)); var t := int(Game.state.time); v.add_child(Kit.label("여정 %d시간 %02d분" % [t / 3600, (t / 60) % 60], 19)); v.add_child(Kit.label("지금 할 일: " + Game.objective().get("text", ""), 19, Kit.BRASS)); v.add_child(Kit.label("걸어온 길", 20, Kit.PAPER, true))
	for o: Dictionary in Db.story.objectives: if o.until: v.add_child(Kit.label(("●  " if Game.has(o.until) else "○  ") + (o.text if Game.has(o.until) or o == Game.objective() else "······"), 18, Kit.TEAL if Game.has(o.until) else Kit.MIST))
	v.add_child(Kit.label("음색의 고리", 20, Kit.PAPER, true)); for k: String in Db.tones.order: var h := HBoxContainer.new(); h.add_child(Kit.chip(Db.tone_name(k), Db.tone_color(k))); h.add_child(Kit.label(Db.tones.tones[k].note, 18)); v.add_child(h)
func _save() -> void:
	var v := VBoxContainer.new(); body.add_child(v); v.add_child(Kit.label("여정을 기록할까?", 24, Kit.PAPER, true)); v.add_child(Kit.label("이전 기록은 백업으로 남는다. 지역을 옮길 때와 샘에서 쉴 때는 자동으로 기록된다.", 17, Kit.MIST)); var res := Kit.label("", 20, Kit.TEAL, true); v.add_child(Kit.button("기록하기", func() -> void: world.store(); var good := Game.save(); res.text = "기록했다." if good else "기록하지 못했다. 저장 공간을 확인하자."; Sound.sfx("join" if good else "back"), 260)); v.add_child(res); v.add_child(Kit.button("제목 화면으로", func() -> void: get_tree().paused = false; Game.go("title"), 260))
func _opts() -> void:
	var v := VBoxContainer.new(); body.add_child(v)
	for k: Array in [["music", "음악"], ["sfx", "효과음"], ["sens", "시점 감도"]]: var h := HBoxContainer.new(); var l := Kit.label(k[1], 20); l.custom_minimum_size.x = 140; h.add_child(l); var s := HSlider.new(); s.min_value = 0; s.max_value = 1; s.step = 0.05; s.value = Game.settings[k[0]]; s.custom_minimum_size = Vector2(320, 34); s.value_changed.connect(func(x: float) -> void: Game.settings[k[0]] = x; Sound.refresh()); h.add_child(s); v.add_child(h)
	for k: Array in [["shadows", "그림자"], ["invert", "상하 시점 반전"]]: v.add_child(Kit.button("%s: %s" % [k[1], "켜짐" if Game.settings[k[0]] else "꺼짐"], _toggle.bind(k[0]), 340))
	v.add_child(Kit.button("전체 화면 전환", func() -> void: DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN), 340))
func _toggle(k: String) -> void:
	Game.settings[k] = not Game.settings[k]; world.sky.sun.shadow_enabled = Game.settings.shadows; show_tab("opts")
func _use(k: String, m: Dictionary) -> void:
	if Game.use_on(k, m): Sound.sfx("heal")
	show_tab("bag")
func _to_nest(m: Dictionary) -> void:
	if not Game.state.party.any(func(x: Dictionary) -> bool: return x.uid != m.uid and x.hp > 0): Game.toast.emit("기운이 남은 동료가 한 명은 있어야 한다"); return
	Game.state.party.erase(m); Game.state.nest.append(m); Game.changed.emit(); show_tab("party")
func _to_party(m: Dictionary) -> void:
	Game.state.nest.erase(m)
	if Game.state.party.size() >= Game.PARTY_MAX: Game.state.nest.append(Game.state.party.pop_back())
	Game.state.party.append(m); Game.changed.emit(); show_tab("party")
