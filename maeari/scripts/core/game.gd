extends Node
## Player progress plus the few verbs that change it.
signal changed
signal toast(text: String)
const SAVE := "user://journey.save"
const PARTY_MAX := 3
var state := {}
var settings := {"music": 0.7, "sfx": 0.8, "sens": 0.5, "shadows": true, "invert": false}
var play_from := 0.0
var rng := RandomNumberGenerator.new()

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	rng.randomize(); _bind_keys(); reset("나루", "naru_a")
	var c := ConfigFile.new()
	if c.load("user://settings.cfg") == OK:
		for k: String in settings: settings[k] = c.get_value("s", k, settings[k])

func save_settings() -> void:
	var c := ConfigFile.new()
	for k: String in settings: c.set_value("s", k, settings[k])
	c.save("user://settings.cfg"); changed.emit()

func _bind_keys() -> void:
	var keys := {"fwd": [KEY_W, KEY_UP], "back": [KEY_S, KEY_DOWN], "left": [KEY_A, KEY_LEFT], "right": [KEY_D, KEY_RIGHT], "run": [KEY_SHIFT], "act": [KEY_E, KEY_SPACE, KEY_ENTER], "menu": [KEY_TAB, KEY_ESCAPE], "map": [KEY_M]}
	var pads := {"act": JOY_BUTTON_A, "run": JOY_BUTTON_B, "menu": JOY_BUTTON_START, "map": JOY_BUTTON_BACK}
	var axes := {"left": [JOY_AXIS_LEFT_X, -1], "right": [JOY_AXIS_LEFT_X, 1], "fwd": [JOY_AXIS_LEFT_Y, -1], "back": [JOY_AXIS_LEFT_Y, 1], "look_l": [JOY_AXIS_RIGHT_X, -1], "look_r": [JOY_AXIS_RIGHT_X, 1], "look_u": [JOY_AXIS_RIGHT_Y, -1], "look_d": [JOY_AXIS_RIGHT_Y, 1]}
	for a: String in keys.keys() + axes.keys():
		if not InputMap.has_action(a): InputMap.add_action(a, 0.25)
	for a: String in keys:
		for k: Key in keys[a]: var e := InputEventKey.new(); e.physical_keycode = k; InputMap.action_add_event(a, e)
	for k: Array in [["ui_accept", KEY_E], ["ui_up", KEY_W], ["ui_down", KEY_S], ["ui_left", KEY_A], ["ui_right", KEY_D]]: var e := InputEventKey.new(); e.physical_keycode = k[1]; InputMap.action_add_event(k[0], e)
	for a: String in pads: var e := InputEventJoypadButton.new(); e.button_index = pads[a]; InputMap.action_add_event(a, e)
	for a: String in axes: var e := InputEventJoypadMotion.new(); e.axis = axes[a][0]; e.axis_value = axes[a][1]; InputMap.action_add_event(a, e)

func reset(player: String, look: String) -> void:
	state = {"player": player, "look": look, "party": [], "nest": [], "bag": {"honey_tea": 2}, "flags": {}, "seen": {}, "area": "neoul", "pos": [-8.0, 16.0], "face": 180.0, "clock": 9.0, "time": 0.0, "uid": 0}

# --- flags and objectives ---
func has(f: String) -> bool: return state.flags.has(f)
func flag(f: String) -> void:
	if not has(f): state.flags[f] = true; changed.emit()
func objective() -> Dictionary:
	for o: Dictionary in Db.story.objectives: if o.until == "" or not has(o.until): return o
	return {}

# --- companions ---
func make(id: String, level: int) -> Dictionary:
	state.uid += 1
	return {"uid": int(state.uid), "id": id, "level": level, "xp": 0, "hp": Db.stats(id, level).hp}
func title(c: Dictionary) -> String: return Db.creatures[c.id].name
func max_hp(c: Dictionary) -> int: return Db.stats(c.id, int(c.level)).hp
func join(c: Dictionary) -> String:
	mark(c.id, 2)
	var where := "party" if state.party.size() < PARTY_MAX else "nest"
	state[where].append(c); changed.emit(); return where
func mark(id: String, rank: int) -> void: state.seen[id] = maxi(int(state.seen.get(id, 0)), rank)
func rest() -> void:
	for c: Dictionary in state.party + state.nest: c.hp = max_hp(c)
	changed.emit()
func alive() -> bool: return state.party.any(func(c: Dictionary) -> bool: return c.hp > 0)

## Adds xp and returns readable events: [{type, ...}]
func gain_xp(c: Dictionary, amount: int) -> Array:
	var ev := []; c.xp = int(c.xp) + amount
	while c.level < 30 and c.xp >= Db.xp_for(int(c.level)):
		c.xp -= Db.xp_for(int(c.level)); var old := Db.skills_at(c.id, int(c.level)); var was := max_hp(c)
		c.level = int(c.level) + 1; ev.append({"type": "level", "name": title(c), "level": c.level})
		var b: Dictionary = Db.creatures[c.id].get("bloom", {})
		if b and c.level >= b.level: ev.append({"type": "bloom", "from": title(c), "to": Db.creatures[b.to].name}); c.id = b.to; mark(c.id, 2)
		for s: String in Db.skills_at(c.id, int(c.level)): if not s in old: ev.append({"type": "skill", "name": title(c), "skill": Db.skills[s].name})
		if c.hp > 0: c.hp = mini(int(c.hp) + max_hp(c) - was, max_hp(c))
	return ev

# --- bag ---
func give(item: String, n := 1) -> void: state.bag[item] = int(state.bag.get(item, 0)) + n; changed.emit()
func take(item: String) -> bool:
	if int(state.bag.get(item, 0)) < 1: return false
	state.bag[item] = int(state.bag[item]) - 1
	if state.bag[item] <= 0: state.bag.erase(item)
	changed.emit(); return true
func use_on(item: String, c: Dictionary) -> bool:
	var it: Dictionary = Db.items[item]; var m := max_hp(c)
	if it.has("revive"):
		if c.hp > 0: return false
		if not take(item): return false
		c.hp = int(m * it.revive)
	else:
		if c.hp <= 0 or c.hp >= m or not it.has("heal"): return false
		if not take(item): return false
		c.hp = mini(int(c.hp) + int(it.heal), m)
	changed.emit(); return true

# --- persistence ---
func save() -> bool: return SaveFile.write(SAVE, state)
func can_load() -> bool: return not SaveFile.read(SAVE).is_empty()
func load_game() -> bool:
	var s := SaveFile.read(SAVE)
	if s.is_empty(): return false
	var rec: bool = s.get("_recovered", false); s.erase("_recovered")
	reset("나루", "naru_a"); state.merge(s, true)
	for k in ["party", "nest"]:
		state[k] = state[k].filter(func(c: Dictionary) -> bool: return Db.creatures.has(c.id))
		for c: Dictionary in state[k]: for f in ["uid", "level", "xp", "hp"]: c[f] = int(c[f])
	if rec: toast.emit.call_deferred("저장 파일이 손상되어 백업에서 복구했습니다.")
	return true

func say_name(t: String) -> String: return t.replace("{player}", state.player)
## Picks 이/가 for the "(이)가" marker by the final consonant.
static func josa(t: String) -> String:
	for m: Array in [["(이)가", "이", "가"], ["(을)를", "을", "를"], ["(은)는", "은", "는"]]:
		var i := t.find(m[0])
		while i > 0:
			var u := t.unicode_at(i - 1); var fin := u >= 0xAC00 and u <= 0xD7A3 and (u - 0xAC00) % 28 != 0
			t = t.substr(0, i) + (m[1] if fin else m[2]) + t.substr(i + (m[0] as String).length()); i = t.find(m[0])
	return t
func go(scene: String) -> void: get_tree().change_scene_to_file.call_deferred("res://scenes/%s.tscn" % scene)
