class_name World
extends Node3D
## Loads one area, runs exploration, and hands over to dialogue and battles.
var terrain: Terrain; var sky: SkyRig; var player: Player; var hud: Hud; var d: Dictionary; var npcs := {}; var things: Array[Dictionary] = []; var wilds: Array[Wild] = []; var busy := false; var near := {}; var buddy: Actor; var buddy_id := ""; var trail: Array[Vector3] = []; var auto := false; var demo := false; var grace := 2.0; var battle: Node; var veil: MeshInstance3D; var stones := {}
func _ready() -> void:
	load_area(Game.state.area)
	if demo: return
	hud = Hud.new(); add_child(hud); hud.auto = auto; Game.changed.connect(_buddy); player = Player.new(); player.terrain = terrain; add_child(player); player.place(terrain.at(Game.state.pos[0], Game.state.pos[1]), Game.state.face); _buddy(); _enter(); if not auto: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if not Game.has("intro"): busy = true; player.frozen = true; await say("intro"); Game.flag("intro"); busy = false; player.frozen = false
func _enter() -> void: Sound.music(d.music); hud.title(d.name); hud.explore(true); await hud.curtain(0.0, 0.7)
func load_area(id: String) -> void:
	d = Db.area(id); Game.state.area = id; terrain = Terrain.new(); add_child(terrain); terrain.build(d); sky = SkyRig.new(); add_child(sky); sky.build(terrain); npcs.clear(); things.clear(); wilds.clear(); stones.clear(); near = {}
	for n: Dictionary in d.npcs:
		var a := Actor.person(n.person) if n.person else Actor.creature("meokmeok"); a.position = Vector3(n.x, n.y, n.z); add_child(a); a.face(Vector3(sin(deg_to_rad(n.face)), 0, cos(deg_to_rad(n.face))), true); npcs[n.id] = a
		if n.person == "child": a.scale *= 0.78
		if n.id == "boss": a.visible = not Game.has("beat_boss"); a.scale *= 0.8
		else: var b := StaticBody3D.new(); var c := CollisionShape3D.new(); c.shape = CapsuleShape3D.new(); c.shape.radius = 0.35; c.shape.height = 1.7; c.position.y = 0.85; b.add_child(c); a.add_child(b)
		things.append({"kind": "npc", "id": n.id, "pos": a.position, "r": 6.5 if n.id == "boss" else 2.4, "data": n, "text": "귀 기울이기" if n.id == "boss" else "말 걸기"})
	for s: Dictionary in d.stones:
		var m := Look.model("res://assets/models/props/listening_stone.glb", true); m.position = Vector3(s.x, s.y - 0.1, s.z); m.rotation_degrees.y = s.rot; add_child(m); stones[s.id] = m; _light_stone(s.id, Game.has(s.id)); things.append({"kind": "stone", "id": s.id, "pos": m.position, "r": 2.8, "text": "소리굽쇠 대기"}); _block(m.position, 0.75)
	for s: Dictionary in d.chests: if not Game.has("chest_" + s.id): var m := Look.model("res://assets/models/props/chest.glb"); m.position = Vector3(s.x, s.y, s.z); m.rotation.y = s.x; add_child(m); things.append({"kind": "chest", "id": s.id, "pos": m.position, "r": 2.0, "data": s, "node": m, "text": "상자 열기"})
	_spring(); if id == "jongbawi" and not Game.has("stone_3"): _veil()
	if not demo:
		for h: Dictionary in d.wild: for i in int(h.count): _spawn(h)
func _block(p: Vector3, r: float) -> void: var b := StaticBody3D.new(); var c := CollisionShape3D.new(); c.shape = CylinderShape3D.new(); c.shape.radius = r; c.shape.height = 3; b.add_child(c); b.position = p + Vector3(0, 1.4, 0); add_child(b)
func _light_stone(id: String, on: bool) -> void: for mi: MeshInstance3D in stones[id].find_children("*", "MeshInstance3D", true, false): for i in mi.mesh.get_surface_count(): if (mi.mesh.surface_get_material(i).resource_name as String).begins_with("rune"): mi.get_surface_override_material(i).set_shader_parameter("glow", 2.4 if on else 0.0)
func _spring() -> void:
	var p := Vector3(d.spring.x, d.spring.y, d.spring.z); var m := StandardMaterial3D.new(); m.albedo_color = Color("7fdcf0"); m.emission_enabled = true; m.emission = Color("4fb8e0"); m.emission_energy_multiplier = 0.7; var c := CylinderMesh.new(); c.top_radius = 0.85; c.bottom_radius = 0.85; c.height = 0.1; c.material = m; var w := MeshInstance3D.new(); w.mesh = c; w.position = p + Vector3(0, 0.24, 0); add_child(w); var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.mesh = Look.prop_mesh("rock_c"); mm.instance_count = 11
	for i in 11: mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, i * 2.1).scaled(Vector3.ONE * 0.34), p + Vector3(cos(i * TAU / 11), 0.05, sin(i * TAU / 11)) * Vector3(1.0, 1, 1.0)))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; add_child(mi); things.append({"kind": "spring", "id": "spring", "pos": p, "r": 2.4, "text": "샘에서 쉬기"}); var o := OmniLight3D.new(); o.position = p + Vector3(0, 0.9, 0); o.light_color = Color("7fdcf0"); o.light_energy = 0.5; o.omni_range = 4.5; add_child(o)
func _veil() -> void:
	veil = MeshInstance3D.new(); var s := SphereMesh.new(); s.radius = 11.5; s.height = 17; var m := StandardMaterial3D.new(); m.albedo_color = Color(0.32, 0.3, 0.46, 0.55); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.cull_mode = BaseMaterial3D.CULL_DISABLED; m.rim_enabled = true; m.rim = 1.0; m.emission_enabled = true; m.emission = Color("55508c"); m.emission_energy_multiplier = 0.35; s.material = m; veil.mesh = s; veil.position = terrain.at(0, -32); add_child(veil)
func _spawn(h: Dictionary) -> void:
	var tot := 0; for k: String in h.table: tot += int(h.table[k])
	var r := Game.rng.randi_range(1, tot); for k: String in h.table: r -= int(h.table[k]); if r <= 0: var w := Wild.new(); add_child(w); w.setup(terrain, k, Game.rng.randi_range(int(h.level[0]), int(h.level[1])), Vector3(h.x, 0, h.z), h.r); w.set_meta("herd", h); wilds.append(w); return
func _buddy() -> void:
	var id: String = Game.state.party[0].id if Game.state.party else ""; if id == buddy_id and is_instance_valid(buddy): return
	if is_instance_valid(buddy): buddy.queue_free()
	buddy_id = id; buddy = null; if id and player: buddy = Actor.creature(id); add_child(buddy); buddy.position = player.global_position + Vector3(1, 0, 1); trail.clear()
func _process(dt: float) -> void:
	sky.tick(dt); if demo: return
	Game.state.time += dt; sky.follow(player.global_position); var ck: float = Game.state.clock; hud.clock.text = "%s  %02d:%02d" % [d.name, int(ck), int(fmod(ck, 1) * 60)]
	if veil: veil.rotation.y += dt * 0.05
	_follow(dt); if busy: return
	grace -= dt; hud.guide(_target(), player); near = {}; var bd := 1e9
	for t in things: var q := Vector2(t.pos.x - player.global_position.x, t.pos.z - player.global_position.z).length(); if q < t.r and q < bd: bd = q; near = t
	for w in wilds:
		if Game.has("partner") and w.step(minf(dt, 0.05), player) and grace <= 0: meet(w, false); return
		var q := w.position.distance_to(player.global_position); if q < 2.6 and q < bd and Game.has("partner"): bd = q; near = {"kind": "wild", "node": w, "text": "%s에게 다가가기" % Db.creatures[w.id].name}
	hud.ask(near.get("text", ""))
	for w: Dictionary in d.warps: if Vector2(w.x - player.global_position.x, w.z - player.global_position.z).length() < w.r: _warp(w); return
func _follow(dt: float) -> void:
	if not is_instance_valid(buddy) or not buddy.visible: return
	var p := player.global_position; if trail.is_empty() or trail[-1].distance_to(p) > 0.35: trail.append(p)
	while trail.size() > 6: trail.pop_front()
	var g: Vector3 = trail[0]; var to := g - buddy.position; to.y = 0; var gap := Vector2(p.x - buddy.position.x, p.z - buddy.position.z).length()
	if gap > 14: buddy.position = g; return
	if gap > 1.7 and to.length() > 0.15: var sp := clampf(gap * 2.1, 1.0, 7.0); buddy.position += to.normalized() * minf(sp * dt, to.length()); buddy.face(to); buddy.play("run" if sp > 4.5 else "walk")
	else: buddy.play("idle")
	buddy.position.y = lerpf(buddy.position.y, terrain.h(buddy.position.x, buddy.position.z), minf(dt * 14, 1))
func _target() -> Variant:
	var o := Game.objective(); if o.area == "": return null
	if o.area == d.id: for t in things: if t.id == o.at: return t.pos
	var step: String = {"neoul>galdae": "east", "neoul>jongbawi": "east", "galdae>neoul": "west", "galdae>jongbawi": "cave", "jongbawi>galdae": "out", "jongbawi>neoul": "out"}.get(d.id + ">" + o.area, "")
	for w: Dictionary in d.warps: if w.id == step: return terrain.at(w.x, w.z)
	return null
func _unhandled_input(e: InputEvent) -> void:
	if demo or busy: return
	if e.is_action_pressed("act") and near: get_viewport().set_input_as_handled(); interact(near)
	elif e.is_action_pressed("menu"): get_viewport().set_input_as_handled(); menu("party")
	elif e.is_action_pressed("map"): get_viewport().set_input_as_handled(); menu("map")
func menu(tab: String) -> GameMenu:
	busy = true; player.frozen = true; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; Sound.sfx("ok", 1.0, 0.5); hud.visible = false; var m := GameMenu.new(); add_child(m); m.open(self, tab); m.closed.connect(func() -> void: hud.visible = true; _free()); return m
func _free() -> void: busy = false; player.frozen = false; if not auto: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
func store() -> void: Game.state.pos = [player.global_position.x, player.global_position.z]; Game.state.face = rad_to_deg(player.body.yaw)
func say(id: String, sub := {}) -> void: await hud.say(Db.story.scenes[id], sub)

func interact(t: Dictionary) -> void:
	if busy: return
	busy = true; player.frozen = true; player.velocity = Vector3.ZERO; hud.ask("")
	if t.has("pos"): player.body.face(t.pos - player.global_position)
	match t.kind:
		"npc": await _talk(t)
		"stone": await _stone(t.id)
		"chest": Sound.sfx("chest"); Game.flag("chest_" + t.id); Game.give(t.data.item, int(t.data.count)); things.erase(t); (t.node as Node3D).queue_free(); Game.toast.emit("%s ×%d(을)를 얻었다" % [Db.items[t.data.item].name, t.data.count])
		"spring": Game.rest(); Sound.sfx("heal"); player.body.once("cast"); await say("spring"); store(); Game.save()
		"wild": await meet(t.node, true); return
	if busy: _free()
func _talk(t: Dictionary) -> void:
	var a: Actor = npcs[t.id]; var old := a.yaw
	if t.id != "boss": a.face(player.global_position - a.position); a.play("talk")
	var done := Game.has("ending")
	match t.id:
		"haewon":
			if not Game.has("met_haewon"): await say("haewon_first"); Game.flag("met_haewon"); await _partner()
			elif not Game.has("partner"): await _partner()
			elif Game.has("beat_boss") and not done: await say("haewon_end"); Game.flag("ending"); store(); Game.save(); a.play("idle"); await _credits()
			else: await say("haewon_after" if done else "haewon_wait")
		"dodam":
			if not Game.has("partner"): await hud.say([["도담", "해원 스승님이 종탑 앞에서 기다리셔. 얼른 가 봐!"]])
			elif not Game.has("beat_dodam"): await say("dodam_first"); await duel("dodam", "beat_dodam", a)
			else: await say("dodam_end" if done else "dodam_after")
		"mira":
			if not Game.has("tea"): await say("mira"); Game.give("honey_tea", 3); Game.flag("tea"); Sound.sfx("join"); Game.toast.emit("꿀차 ×3(을)를 받았다")
			else: await say("mira_after")
		"fisher":
			if Game.has("partner") and not Game.has("beat_fisher"): await say("fisher_first"); if await hud.choose("바우와 겨룰까?", ["겨룬다", "다음에"]) == 0: await duel("fisher", "beat_fisher", a)
			else: await say("fisher_after")
		"keeper":
			if not (Game.has("stone_1") and Game.has("stone_2")): await say("keeper_locked")
			elif not Game.has("beat_keeper"): await say("keeper_first"); await duel("keeper", "beat_keeper", a)
			else: await say("keeper_after")
		"boss": await _boss(a)
		"elder": await say("elder_end" if done else "elder")
		_: await say(t.data.scene)
	if is_instance_valid(a) and t.id != "boss": a.play("idle"); a.yaw = old
func _partner() -> void:
	var ids := ["daerong", "geumjuri", "dungduri"]; var i := await hud.choose("어떤 가락에 마음이 가나요?", ["바람이 관을 스치는 가락", "빛줄이 떨리는 가락", "가슴을 두드리는 가락"], ["숨 · 빠르고 회복에 능한 대롱비", "현 · 얽고 다독이는 금줄이", "북 · 든든하게 버티는 둥두리"])
	Sound.sfx(["breath", "string", "drum"][i]); player.body.once("cast"); var c := Game.make(ids[i], 3); Game.join(c); Game.state["partner"] = ids[i]; if buddy: buddy.position = player.global_position + Vector3(1.4, 0, 0.6); buddy.once("joy"); Sound.sfx("join"); await say("haewon_partner", {"creature": Game.title(c)}); Game.flag("partner"); store(); Game.save()
func _stone(id: String) -> void:
	if Game.has(id): await hud.say([["", "귀돌이 잔잔히 노래하고 있다."]]); return
	player.body.once("cast"); Sound.sfx("tune"); Sound.sfx("bell", 1.5, 0.6); _light_stone(id, true); await say(id); Game.flag(id); Game.rest(); Game.toast.emit("귀돌의 울림에 동료들이 기운을 되찾았다")
	if id == "stone_3" and veil: var tw := create_tween(); tw.tween_property(veil, "scale", Vector3.ONE * 0.01, 1.6).set_trans(Tween.TRANS_CUBIC); tw.tween_callback(veil.queue_free); veil = null
	store(); Game.save()
func _boss(a: Actor) -> void:
	if Game.has("beat_boss"): return
	if not Game.has("stone_3"): await say("boss_locked"); return
	await say("boss_first"); var r: String = await fight([Game.make("meokmeok", 8)], true, "boss", a)
	if r == "win": await say("boss_after"); Sound.sfx("bell"); Game.flag("beat_boss"); Game.mark("meokmeok", 2); store(); Game.save()
	elif r == "lose": await _wake()
func duel(id: String, f: String, a: Actor) -> void:
	var t: Dictionary = Db.tuners[id]; var foes := []; var rival: String = {"daerong": "dungduri", "geumjuri": "daerong", "dungduri": "geumjuri"}[Game.state.get("partner", "daerong")]
	for p: Array in t.party: foes.append(Game.make(rival if p[0] == "$rival" else p[0], int(p[1])))
	var r: String = await fight(foes, false, "battle", a)
	await hud.say([[t.name, t.win if r == "win" else t.lose]])
	if r == "win": Game.flag(f); store(); Game.save()
	else: Game.rest()
func meet(w: Wild, gentle: bool) -> void:
	busy = true; player.frozen = true; hud.ask(""); var foes := [Game.make(w.id, w.level)]; var h: Dictionary = w.get_meta("herd")
	if Game.state.party.size() > 1 and Game.rng.randf() < 0.55: foes.append(Game.make(h.table.keys()[Game.rng.randi() % h.table.size()], maxi(1, w.level - 1)))
	wilds.erase(w); w.queue_free(); var r: String = await fight(foes, true, "battle", null, gentle); if r == "lose": await _wake()
	_spawn(h); grace = 2.5; _free()
func fight(foes: Array, wild: bool, music: String, stand: Actor, gentle := false) -> String:
	for f: Dictionary in foes: Game.mark(f.id, 1)
	Sound.sfx("tune", 0.8); Sound.music(music, 0.5); await hud.curtain(1.0, 0.3); hud.banner.text = ""; hud.explore(false); if buddy: buddy.visible = false
	if stand and wild: stand.visible = false
	for w in wilds: w.visible = false
	var b: Node3D = load("res://scripts/battle/battle.gd").new(); battle = b; add_child(b); b.start(self, foes, wild, stand, gentle); hud.curtain(0.0, 0.35); var r: String = await b.finished
	await hud.curtain(1.0, 0.3); b.queue_free(); battle = null; player.cam.current = true; if buddy: buddy.visible = true
	for w in wilds: w.visible = true
	if stand and wild and r != "win": stand.visible = true
	_buddy(); hud.explore(true); hud.refresh(); Sound.music(d.music); hud.curtain(0.0, 0.4); return r
func _wake() -> void:
	Game.rest(); player.place(terrain.at(d.spring.x + 1.6, d.spring.z + 1.6), 0); await hud.say([["", "가까운 샘가에서 눈을 떴다. 울림이들이 곁을 지키고 있었다."]])
func _warp(w: Dictionary) -> void:
	busy = true; player.frozen = true
	if w.has("need") and not Game.has(w.need): await hud.say([["", w.deny]]); var back := (Vector3(0, 0, 0) - player.global_position); back.y = 0; var p := player.global_position + back.normalized() * 2.5; player.place(terrain.at(p.x, p.z), rad_to_deg(atan2(back.x, back.z))); _free(); return
	await hud.curtain(1.0); travel(w.to, w.at, w.face)
func travel(id: String, at: Array, face: float) -> void:
	Game.state.area = id; Game.state.pos = at; Game.state.face = face; Game.save()
	if auto: 
		for c in get_children(): if c != hud and c != player: remove_child(c); c.queue_free()
		buddy = null; buddy_id = ""; veil = null; load_area(id); player.terrain = terrain; player.place(terrain.at(at[0], at[1]), face); _buddy(); grace = 2.0; _enter(); _free()
	else: Game.go("world")
func _credits() -> void:
	if auto: return
	Sound.sfx("bell"); var r := Kit.root(30); add_child(r[0]); var bg := ColorRect.new(); bg.color = Color(Kit.INK, 0.0); bg.set_anchors_preset(Control.PRESET_FULL_RECT); r[1].add_child(bg); var v := VBoxContainer.new(); r[1].add_child(v); for l: String in Db.story.credits: var q := Kit.label(l, 34 if l == Db.story.credits[0] else 22, Kit.BRASS if l == Db.story.credits[0] else Kit.PAPER, true); q.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(q)
	Kit.pin(v, Control.PRESET_CENTER_BOTTOM, Vector2(0, 460)); var tw := create_tween(); tw.tween_property(bg, "color:a", 0.88, 1.5); tw.parallel().tween_property(v, "position:y", -480.0, 13.0); tw.tween_property(r[1], "modulate:a", 0.0, 1.0); await tw.finished; r[0].queue_free()
