extends Node
var _music := [AudioStreamPlayer.new(), AudioStreamPlayer.new()]; var _on := 0; var _name := ""; var _pool: Array[AudioStreamPlayer] = []; var _i := 0
func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for p: AudioStreamPlayer in _music: add_child(p)
	for i in 10: var p := AudioStreamPlayer.new(); add_child(p); _pool.append(p)
func _db(v: float) -> float: return linear_to_db(maxf(v, 0.0001))
func music(n: String, fade := 1.2) -> void:
	if n == _name: return
	_name = n; var old: AudioStreamPlayer = _music[_on]; _on = 1 - _on; var p: AudioStreamPlayer = _music[_on]
	var t := create_tween().set_parallel(); t.tween_property(old, "volume_db", -60.0, fade)
	if n:
		var st: AudioStreamOggVorbis = load("res://assets/audio/%s.ogg" % n); st.loop = true
		p.stream = st; p.volume_db = -40.0; p.play(); t.tween_property(p, "volume_db", _db(Game.settings.music), fade)
	t.chain().tween_callback(old.stop)
func refresh() -> void: (_music[_on] as AudioStreamPlayer).volume_db = _db(Game.settings.music)
func sfx(n: String, pitch := 1.0, vol := 1.0) -> void:
	_i = (_i + 1) % _pool.size(); var p := _pool[_i]; p.stream = load("res://assets/audio/sfx_%s.wav" % n); p.pitch_scale = pitch; p.volume_db = _db(Game.settings.sfx * vol); p.play()
