extends Node3D
## -- area x z out_prefix [boss]: stages a battle and saves a few moments
func _ready() -> void:
	var a := OS.get_cmdline_user_args(); Game.rng.seed = 5; seed(5); Game.reset("나루", "naru_a"); Game.state.area = a[0]; Game.state.pos = [a[1].to_float(), a[2].to_float()]; Game.state.clock = 10.0; for f in ["intro", "partner", "stone_3", "battle_hint"]: Game.state.flags[f] = true
	for k: Array in [["daerong", 7], ["geumjuri", 8], ["dungduri", 7]]: Game.join(Game.make(k[0], k[1]))
	var w := World.new(); w.auto = true; add_child(w); for i in 5: await get_tree().process_frame
	w.auto = false; var boss := a.size() > 4; w.busy = true; w.fight([Game.make("meokmeok", 9)] if boss else [Game.make("yeongrong", 6), Game.make("solpiri", 6)], true, "battle", w.npcs.get("boss"))
	while w.battle == null: await get_tree().process_frame
	var b: Node3D = w.battle; var n := 0
	while b.menu.get_child_count() == 0 or not b.menu.visible: await get_tree().process_frame
	await get_tree().create_timer(1.2).timeout; _s(a[3] + "_menu.png"); var foe: Dictionary = b.core.living(1)[0]
	b.picked.emit({"daerong": "reed_gust", "geumjuri_b": "bowstorm", "dungduri": "thump"}[b.core.actor().id]); await get_tree().process_frame; b.picked.emit(foe)
	for t: float in [0.75, 0.25, 0.3]: await get_tree().create_timer(t).timeout; n += 1; _s(a[3] + "_%d.png" % n)
	get_tree().quit()
func _s(p: String) -> void: get_viewport().get_texture().get_image().save_png(p)
