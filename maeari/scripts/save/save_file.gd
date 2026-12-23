class_name SaveFile
extends RefCounted
## Versioned save with checksum. Writes to a temp file first and keeps the previous save as a backup.
const VERSION := 2

static func write(path: String, state: Dictionary) -> bool:
	var body := JSON.stringify(state)
	var doc := JSON.stringify({"version": VERSION, "sum": body.sha256_text(), "body": body})
	var f := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	if f == null: return false
	f.store_string(doc); f.close()
	if _parse(path + ".tmp").is_empty(): return false
	if FileAccess.file_exists(path) and not _parse(path).is_empty(): DirAccess.copy_absolute(path, path + ".bak")
	return DirAccess.rename_absolute(path + ".tmp", path) == OK

## Returns {} if nothing usable exists. `_recovered` is set when the backup had to be used.
static func read(path: String) -> Dictionary:
	var s := _parse(path)
	if s.is_empty():
		s = _parse(path + ".bak")
		if not s.is_empty(): s["_recovered"] = true
	return s

static func _parse(path: String) -> Dictionary:
	if not FileAccess.file_exists(path): return {}
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(path)) != OK: return {}
	var d: Variant = j.data
	if not (d is Dictionary and d.has_all(["version", "sum", "body"])): return {}
	if not d.body is String or d.body.sha256_text() != d.sum or int(d.version) > VERSION: return {}
	var s: Variant = JSON.parse_string(d.body)
	return migrate(s, int(d.version)) if s is Dictionary else {}

static func migrate(s: Dictionary, from: int) -> Dictionary:
	if from < 2:  # v1 kept a single list; v2 splits companions into the active three and the nest
		var all: Array = s.get("party", [])
		s["party"] = all.slice(0, 3); s["nest"] = s.get("nest", []) + all.slice(3)
		if not s.has("seen"): s["seen"] = {}
	return s
