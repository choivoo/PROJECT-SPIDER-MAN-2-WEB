extends Node
## godot --headless --path . res://tests/test_rules.tscn
var passed := 0; var failed := 0
func ok(c: bool, n: String) -> void:
	if c: passed += 1
	else: failed += 1; print("FAIL ", n)
func _ready() -> void:
	for m in get_method_list(): if (m.name as String).begins_with("t_"): Game.reset("나루", "naru_a"); call(m.name)
	print("OK rules: %d passed, %d failed" % [passed, failed]); get_tree().quit(1 if failed else 0)
func duel(a: Array, b: Array, wild := true, sd := 7) -> BattleCore:
	var c := BattleCore.new(); c.setup(a.map(func(x: Array) -> Dictionary: return Game.make(x[0], x[1])), b.map(func(x: Array) -> Dictionary: return Game.make(x[0], x[1])), wild, sd); return c

func t_tone_ring() -> void:
	var o: Array = Db.tones.order
	for i in 5:
		ok(Db.tone_mult(o[i], o[(i + 1) % 5]) == 1.5, "strong " + o[i]); ok(Db.tone_mult(o[(i + 1) % 5], o[i]) == 0.7, "weak " + o[i]); ok(Db.tone_mult(o[i], o[i]) == 1.0, "same"); ok(Db.tone_mult("", o[i]) == 1.0, "plain")
func t_crack_opens_after_three_weak_hits() -> void:
	var c := duel([["dungduri", 5]], [["yeongrong", 12]]); var u := c.units[0]; var t := c.units[1]
	for i in 2: c.use(u, "thump", t)
	ok(t.crack == 2 and not t.open, "two cracks"); var at: float = t.at; c.use(u, "thump", t); ok(t.open, "opened"); ok(t.at > at, "open delays turn")
	var closed := c.damage(u, t, 50, "drum"); t.open = false; ok(closed > c.damage(u, t, 50, "drum"), "open takes more"); t.open = true; c.begin(t); ok(not t.open and t.crack == 0, "closes on its turn")
func t_neutral_hits_do_not_crack() -> void:
	var c := duel([["daerong", 5]], [["yeongrong", 9]]); c.use(c.units[0], "tap", c.units[1]); c.use(c.units[0], "reed_gust", c.units[1]); ok(c.units[1].crack == 0, "no crack")
func t_chord() -> void:
	var c := duel([["daerong", 5], ["geumjuri", 5], ["dungduri", 5]], [["meokmeok", 5]]); var t := c.units[3]
	c.use(c.units[0], "reed_gust", t); c.use(c.units[1], "pluck", t); ok(c.chord.size() == 2, "two tones")
	c.use(c.units[1], "pluck", t); ok(c.chord == ["string"], "repeat restarts"); c.use(c.units[0], "reed_gust", t); var ev := c.use(c.units[2], "thump", t)
	ok(ev.any(func(e: Dictionary) -> bool: return e.type == "chord"), "chord rings"); ok(c.chord.is_empty(), "chord resets")
func t_status() -> void:
	var c := duel([["geumjuri", 5]], [["bukdeung", 5]]); var u := c.units[0]; var t := c.units[1]
	var d := c.delay(t, 100); c.use(u, "tangle", t); ok(c.delay(t, 100) > d, "slow"); var p := c.damage(t, u, 50, ""); t.status["mute"] = 2; ok(c.damage(t, u, 50, "") < p, "mute"); t.status.erase("mute")
	u.status["ward"] = 2; ok(c.damage(t, u, 50, "") < p, "ward"); t.status["echo"] = 1; var h: int = t.hp; c.begin(t); ok(t.hp < h, "echo hurts"); c.use(t, "thump", u); ok(not t.status.has("echo"), "expires")
func t_attune() -> void:
	var c := duel([["daerong", 5]], [["solpiri", 3]]); var t := c.units[1]; var w := c.attune_width(t); t.hp = 1; ok(c.attune_width(t) == w, "low hp gives no bonus"); t.open = true; ok(c.attune_width(t) > w, "open widens")
	var e := c.attune(c.units[0], t, 0.5); ok(not e[0].ok and c.over == "", "miss"); e = c.attune(c.units[0], t, 0.0); ok(e[0].ok and c.over == "join", "joins")
	c = duel([["daerong", 5]], [["solpiri", 3]], false); ok(not c.can_attune(c.units[1]), "not a tuner's partner"); c = duel([["daerong", 5]], [["meokmeok", 3]]); ok(not c.can_attune(c.units[1]), "not the boss")
func t_items() -> void:
	var c := duel([["daerong", 5], ["dungduri", 5]], [["solpiri", 3]]); var a := c.units[0]; var b := c.units[1]; b.hp = 0; ok(c.item_useful("wake_bell", b) and not c.item_useful("honey_tea", b), "useful"); c.use_item(a, "wake_bell", b); ok(b.hp == int(b.max * 0.5), "revive")
	b.hp = b.max - 5; c.use_item(a, "honey_tea", b); ok(b.hp == b.max, "no overheal"); b.status["mute"] = 3; c.use_item(a, "clear_drop", b); ok(not b.status.has("mute"), "cure")
	var g := Game.make("daerong", 5); Game.state.bag = {"honey_tea": 1}; ok(not Game.use_on("honey_tea", g), "full hp keeps item"); g.hp = 1; ok(Game.use_on("honey_tea", g) and Game.state.bag.is_empty(), "consumed")
func t_growth() -> void:
	var g := Game.make("dungduri", 7); var ev := Game.gain_xp(g, Db.xp_for(7)); ok(g.level == 8 and g.id == "dungduri_b", "blooms at 8"); ok(ev.any(func(e: Dictionary) -> bool: return e.type == "skill"), "learns skill")
	for id: String in Db.creatures: ok(Db.skills_at(id, 1).size() > 0, id + " has a skill"); ok(Db.stats(id, 10).hp > Db.stats(id, 9).hp, id + " grows")
func t_party_overflow() -> void:
	for i in 5: Game.join(Game.make("solpiri", 2))
	ok(Game.state.party.size() == 3 and Game.state.nest.size() == 2, "nest overflow")
func t_battles_terminate() -> void:
	for s in 60:
		var c := duel([["daerong", 6], ["silnabi", 6], ["bukdeung", 6]], [["yeongrong", 6], ["jongge", 6], ["ungdorong", 6]], false, s + 1); var n := 0
		while c.over == "" and n < 400:
			var u := c.actor(); c.begin(u); n += 1
			if u.hp <= 0: c._finish([]); continue
			var a := c.choose(u); c.use(u, a.skill, a.target)
		ok(c.over in ["win", "lose"], "battle %d ends" % s)
func t_save() -> void:
	var p := "user://test.save"; for x in ["", ".bak", ".tmp"]: DirAccess.remove_absolute(p + x)
	ok(SaveFile.read(p).is_empty(), "nothing yet"); Game.join(Game.make("daerong", 4)); Game.flag("partner"); Game.state.pos = [1.5, -2.25]; ok(SaveFile.write(p, Game.state), "write"); var r := SaveFile.read(p); ok(r.party[0].id == "daerong" and r.flags.has("partner") and r.pos[1] == -2.25, "round trip")
	Game.flag("second"); SaveFile.write(p, Game.state); var f := FileAccess.open(p, FileAccess.WRITE); f.store_string("{broken"); f.close(); r = SaveFile.read(p); ok(r.get("_recovered", false) and r.flags.has("partner"), "recovers from backup")
	ok(SaveFile.write(p, Game.state), "write over damage"); r = SaveFile.read(p); ok(not r.has("_recovered"), "healthy again")
	var body := JSON.stringify({"party": [{"id": "a"}, {"id": "b"}, {"id": "c"}, {"id": "d"}]}); f = FileAccess.open(p, FileAccess.WRITE); f.store_string(JSON.stringify({"version": 1, "sum": body.sha256_text(), "body": body})); f.close(); r = SaveFile.read(p); ok(r.party.size() == 3 and r.nest.size() == 1 and r.has("seen"), "v1 migrates")
	f = FileAccess.open(p, FileAccess.WRITE); f.store_string(JSON.stringify({"version": 99, "sum": body.sha256_text(), "body": body})); f.close(); DirAccess.remove_absolute(p + ".bak"); ok(SaveFile.read(p).is_empty(), "future version refused")
func t_josa() -> void: ok(Game.josa("둥두리(이)가") == "둥두리가" and Game.josa("달랑(이)가") == "달랑이", "josa")
