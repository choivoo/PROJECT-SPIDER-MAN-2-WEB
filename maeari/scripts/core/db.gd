extends Node
## Read-only game data. Everything the rules need is looked up by id here.
var tones: Dictionary; var skills: Dictionary; var creatures: Dictionary; var items: Dictionary; var tuners: Dictionary; var story: Dictionary
var _areas := {}

func _init() -> void:
	tones = _json("tones"); skills = _json("skills"); creatures = _json("creatures"); items = _json("items"); tuners = _json("tuners"); story = _json("story")

func _json(n: String) -> Dictionary: return JSON.parse_string(FileAccess.get_file_as_string("res://data/%s.json" % n))

func area(id: String) -> Dictionary:
	if not _areas.has(id): _areas[id] = _json("areas/" + id)
	return _areas[id]

func tone_name(t: String) -> String: return tones.tones[t].name if t else "맨몸"
func tone_color(t: String) -> Color: return Color(tones.tones[t].color) if t else Color("c9c2b4")

## Each tone beats the next one in the ring.
func tone_mult(atk: String, def: String) -> float:
	if atk == "" or def == "": return 1.0
	var o: Array = tones.order; var i := o.find(atk); var j := o.find(def)
	if (i + 1) % o.size() == j: return tones.strong
	if (j + 1) % o.size() == i: return tones.weak
	return 1.0

func skills_at(id: String, level: int) -> Array:
	var l: Dictionary = creatures[id].learn; var out := []
	for k: String in l: if int(k) <= level: out.append(l[k])
	return out

func stats(id: String, level: int) -> Dictionary:
	var b: Array = creatures[id].base; var g := 1.0 + 0.09 * (level - 1)
	return {"hp": int(b[0] * g), "power": int(b[1] * g), "guard": int(b[2] * g), "tempo": int(b[3] * (1.0 + 0.03 * (level - 1)))}

func xp_for(level: int) -> int: return 24 + level * level * 6
