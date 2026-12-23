class_name BattleCore
extends RefCounted
## Pure battle rules: a shared timeline, tones, cracks, chords and attunement. No nodes, fully seedable.
## Actions return a list of events that the battle scene plays back.
const CHORD := 3
const OPEN_BONUS := 1.4
var units: Array[Dictionary] = []
var chord: Array[String] = []
var rng := RandomNumberGenerator.new()
var wild := true
var boss := false
var over := ""   # "", win, lose, join, flee

func setup(allies: Array, foes: Array, is_wild: bool, sd := 0) -> void:
	wild = is_wild; rng.seed = sd if sd else randi()
	for i in allies.size(): units.append(_unit(allies[i], 0, i))
	for i in foes.size(): units.append(_unit(foes[i], 1, i))

func _unit(c: Dictionary, side: int, slot: int) -> Dictionary:
	var d: Dictionary = Db.creatures[c.id]; var s := Db.stats(c.id, int(c.level))
	if d.get("boss", false): boss = true
	var n := int(d.get("cracks", 3))
	return {"ref": c, "id": c.id, "name": d.name, "tone": d.tone, "level": int(c.level), "side": side, "slot": slot, "hp": int(c.hp), "max": s.hp, "power": s.power, "guard": s.guard, "tempo": s.tempo,
		"skills": Db.skills_at(c.id, int(c.level)), "crack": 0, "cracks": n, "open": false, "heard": 0, "status": {}, "at": 4200.0 / s.tempo + slot * 3.0 + side * 2.0 + rng.randf() * 4.0, "boss": d.get("boss", false)}

func living(side: int) -> Array: return units.filter(func(u: Dictionary) -> bool: return u.side == side and u.hp > 0)
func delay(u: Dictionary, beat: float) -> float: return beat * 60.0 / u.tempo * (1.45 if u.status.has("slow") else 1.0)
func actor() -> Dictionary:
	var best := {}
	for u in units: if u.hp > 0 and (best.is_empty() or u.at < best.at): best = u
	return best

## Upcoming turn order assuming everyone uses an average action.
func preview(n := 8) -> Array:
	var t := []; for u in units: if u.hp > 0: t.append([u.at, u])
	var out := []
	while out.size() < n and t:
		var m: Array = t[0]
		for e: Array in t: if e[0] < m[0]: m = e
		out.append(m[1]); m[0] += delay(m[1], 105)
	return out

## Start-of-turn effects. A unit knocked out by echoes loses its turn.
func begin(u: Dictionary) -> Array:
	var ev := []
	if u.status.has("echo"):
		var d := maxi(1, int(u.max * (0.03 if u.boss else 0.08))); u.hp = maxi(0, u.hp - d); ev.append({"type": "echo", "to": u, "amount": d}); _check_down(u, ev)
	if u.open and u.hp > 0: u.open = false; u.crack = 0; ev.append({"type": "close", "to": u})
	return ev

func _end(u: Dictionary, beat: float) -> void:
	for k: String in u.status.keys(): u.status[k] -= 1; if u.status[k] <= 0: u.status.erase(k)
	u.at += delay(u, beat)

func targets_for(u: Dictionary, sk: Dictionary) -> Array:
	return living(1 - u.side) if (sk.target as String).begins_with("enem") else living(u.side)

func damage(u: Dictionary, t: Dictionary, power: float, tone: String, roll := 1.0) -> int:
	var d: float = power * u.power / (t.guard + 34.0) * 0.92 * Db.tone_mult(tone, t.tone) * roll
	if u.status.has("mute"): d *= 0.7
	if t.status.has("ward"): d *= 0.6
	if t.open: d *= OPEN_BONUS
	return maxi(1, int(d))

func use(u: Dictionary, skill: String, target: Dictionary = {}) -> Array:
	var sk: Dictionary = Db.skills[skill]; var ev := [{"type": "skill", "by": u, "skill": skill, "target": target}]
	var ts: Array = [target] if sk.target in ["enemy", "ally"] else targets_for(u, sk)
	for t: Dictionary in ts:
		if t.hp <= 0: continue
		if sk.has("power"): _strike(u, t, sk.power, sk.tone, int(sk.get("crack", 1)), ev)
		if sk.has("heal"):
			var h := mini(int(t.max * sk.heal), t.max - t.hp); t.hp += h; ev.append({"type": "heal", "to": t, "amount": h})
		if sk.has("status") and t.hp > 0: t.status[sk.status] = int(sk.turns); ev.append({"type": "status", "to": t, "status": sk.status})
		if sk.tone and t.side != u.side and sk.tone == t.tone: t.heard += 1
	if u.side == 0 and sk.tone: _add_chord(u, sk.tone, ev)
	_end(u, sk.beat); _finish(ev); return ev

func _strike(u: Dictionary, t: Dictionary, power: float, tone: String, crack: int, ev: Array) -> void:
	var m := Db.tone_mult(tone, t.tone); var d := damage(u, t, power, tone, rng.randf_range(0.94, 1.06)); t.hp = maxi(0, t.hp - d)
	ev.append({"type": "hit", "by": u, "to": t, "amount": d, "mult": m})
	if m > 1.0 and not t.open and t.hp > 0:
		t.crack = mini(t.crack + crack, t.cracks); ev.append({"type": "crack", "to": t})
		if t.crack >= t.cracks: t.open = true; t.at += delay(t, 70); ev.append({"type": "open", "to": t})
	_check_down(t, ev)

## Three different tones in a row resolve into a chord that hits every foe.
func _add_chord(u: Dictionary, tone: String, ev: Array) -> void:
	if tone in chord: chord = [tone]
	else: chord.append(tone)
	ev.append({"type": "tone", "chord": chord.duplicate()})
	if chord.size() < CHORD: return
	chord.clear(); ev.append({"type": "chord"})
	for t: Dictionary in living(1):
		var d := maxi(1, int(26.0 * u.power / (t.guard + 34.0) * (OPEN_BONUS if t.open else 1.0))); t.hp = maxi(0, t.hp - d); ev.append({"type": "hit", "by": u, "to": t, "amount": d, "mult": 1.0}); _check_down(t, ev)
		if t.hp > 0 and not t.open:
			t.crack = mini(t.crack + 1, t.cracks); ev.append({"type": "crack", "to": t})
			if t.crack >= t.cracks: t.open = true; t.at += delay(t, 70); ev.append({"type": "open", "to": t})

func _check_down(t: Dictionary, ev: Array) -> void:
	if t.hp <= 0: t.status.clear(); t.open = false; ev.append({"type": "down", "to": t})
func _finish(ev: Array) -> void:
	if over == "": over = "win" if living(1).is_empty() else "lose" if living(0).is_empty() else ""
	if over: ev.append({"type": "over", "result": over})

func can_attune(t: Dictionary) -> bool: return wild and not t.boss and t.hp > 0 and t.side == 1
## Width (0..1) of the good zone on the rhythm bar. Hurting a creature never helps; listening does.
func attune_width(t: Dictionary) -> float: return clampf(0.10 + (0.20 if t.open else 0.0) + 0.05 * mini(t.heard, 3) + 0.03 * t.crack, 0.10, 0.45)
func attune(u: Dictionary, t: Dictionary, accuracy: float) -> Array:  ## accuracy: distance of the needle from the centre, 0..0.5
	var ok := can_attune(t) and accuracy <= attune_width(t) * 0.5; var ev := [{"type": "attune", "by": u, "to": t, "ok": ok}]
	if ok:
		t.ref.hp = t.hp; t.hp = 0; t["joined"] = true; ev.append({"type": "join", "to": t})
		if living(1).is_empty(): over = "join"
	else: t.heard += 1
	_end(u, 90); _finish(ev); return ev

func use_item(u: Dictionary, item: String, t: Dictionary) -> Array:
	var it: Dictionary = Db.items[item]; var ev := [{"type": "item", "by": u, "item": item, "to": t}]
	if it.has("revive"):
		if t.hp <= 0: t.hp = int(t.max * it.revive); t.at = u.at + delay(t, 60); ev.append({"type": "revive", "to": t})
	else:
		var h := mini(int(it.get("heal", 0)), t.max - t.hp); t.hp += h; ev.append({"type": "heal", "to": t, "amount": h})
		if it.has("cure"): for s in ["mute", "echo", "slow"]: t.status.erase(s)
	_end(u, 70); return ev
func item_useful(item: String, t: Dictionary) -> bool:
	var it: Dictionary = Db.items[item]
	if it.has("revive"): return t.hp <= 0
	return t.hp > 0 and (t.hp < t.max or (it.has("cure") and ["mute", "echo", "slow"].any(func(s: String) -> bool: return t.status.has(s))))

func flee(u: Dictionary) -> Array:
	var ok := wild and not boss and rng.randf() < 0.8
	if ok: over = "flee"
	_end(u, 80); return [{"type": "flee", "ok": ok}] + ([{"type": "over", "result": over}] if ok else [])

## Scores every legal action; used by foes and by the automated playthrough.
func choose(u: Dictionary, sharp := 0.85) -> Dictionary:
	var best := {}; var top := -1e9
	for s: String in u.skills:
		var sk: Dictionary = Db.skills[s]; var ts := targets_for(u, sk); var single: bool = sk.target in ["enemy", "ally"]
		for g: Array in (ts.map(func(x: Dictionary) -> Array: return [x]) if single else [ts]):
			var v := 0.0
			for t: Dictionary in g:
				if sk.has("power"):
					var d := damage(u, t, sk.power, sk.tone); v += minf(d, t.hp) + (45.0 if d >= t.hp else 0.0)
					if Db.tone_mult(sk.tone, t.tone) > 1.0 and not t.open: v += 12.0 * int(sk.get("crack", 1))
				if sk.has("heal"): var miss := float(t.max - t.hp); v += minf(t.max * sk.heal, miss) * (1.35 if t.hp < t.max * 0.45 else 0.35)
				if sk.has("status"): v += 0.0 if t.status.has(sk.status) else 11.0
			if u.side == 0 and sk.tone and not sk.tone in chord: v += 9.0 * (chord.size() + 1)
			v *= 100.0 / sk.beat * rng.randf_range(sharp, 1.0)
			if v > top: top = v; best = {"skill": s, "target": g[0] if single else {}}
	return best

func xp_reward() -> int:
	var x := 0
	for u in units: if u.side == 1: x += (18 + u.level * 9) * (5 if u.boss else 1)
	return x
## Copies hit points back to the persistent companions.
func write_back() -> void:
	for u in units: if u.side == 0: u.ref.hp = u.hp
