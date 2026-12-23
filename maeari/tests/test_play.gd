extends Node
## Automated journey: plays the real story code from a new game to the ending.
## Movement between points is by teleport; walkability is proven separately by tools/validators/validate.py.
var log_: PackedStringArray = []; var fights := 0; var losses := 0; var extra := {}
func _ready() -> void:
	var a := OS.get_cmdline_user_args(); var pick: int = int(a[0]) if a else 0; Engine.time_scale = 80.0; Engine.max_fps = 0; Game.rng.seed = 100 + pick; seed(7 + pick); Game.reset("시험", "naru_b"); Game.state.flags["intro"] = true; Game.set_meta("pick", pick)
	var w := World.new(); w.auto = true; add_child(w); await _wait(w); var guard := 0
	while not Game.has("ending") and guard < 90:
		guard += 1; var o := Game.objective(); print("INFO %5.1fs step %d %s lv%d" % [Time.get_ticks_msec() / 1000.0, guard, o.until, _level()])
		if not Game.has("tea") and Game.has("partner") and w.d.id == "neoul": await _do(w, "mira"); continue
		if o.area != w.d.id: await _go(w); continue
		var need: int = {"beat_keeper": 7, "beat_boss": 9}.get(o.until, 0)
		if need: need += extra.get(o.until, 0)
		if need and _level() < need and fights < 40 and w.wilds: fights += 1; Game.rest(); await w.meet(w.wilds[0], true); await _wait(w); continue
		await _do(w, o.at)
		if Game.objective() == o: losses += 1; extra[o.until] = extra.get(o.until, 0) + 1
	var names: Array = Game.state.party.map(func(c: Dictionary) -> String: return "%s%d" % [Game.title(c), c.level])
	print("INFO partner %d: %d steps, %d wild meetings, %d retries, party %s, nest %d, seen %d" % [pick, guard, fights, losses, ", ".join(names), Game.state.nest.size(), Game.state.seen.size()])
	var good: bool = Game.has("ending") and Game.has("beat_boss") and Game.has("stone_3") and SaveFile.read(Game.SAVE).get("flags", {}).has("ending"); print("OK reached the ending" if good else "FAIL stopped at: " + str(Game.objective())); get_tree().quit(0 if good else 1)
func _level() -> int:
	var m := 0
	for c: Dictionary in Game.state.party: m = maxi(m, c.level)
	return m
## Watchdog: a battle that never ends is a bug, so report its state instead of hanging.
func _process(_dt: float) -> void:
	var w: World = get_child(0) if get_child_count() else null
	if w and w.battle and w.battle.stats.turns > 300: print("FAIL endless battle ", w.battle.core.units.map(func(u: Dictionary) -> Array: return [u.name, u.level, u.hp, u.max, u.status])); get_tree().quit(1)
func _wait(w: World) -> void:
	await get_tree().process_frame
	while w.busy: await get_tree().process_frame
func _do(w: World, id: String) -> void: for t in w.things: if t.id == id: w.player.place(w.terrain.at(t.pos.x + 1.2, t.pos.z + 1.2), 0); await w.interact(t); await _wait(w); return
func _go(w: World) -> void:
	var t: Vector3 = w._target(); var was: String = w.d.id; w.player.place(t, 0); var n := 0
	while w.d.id == was and n < 3000: await get_tree().process_frame; n += 1
	await _wait(w)
