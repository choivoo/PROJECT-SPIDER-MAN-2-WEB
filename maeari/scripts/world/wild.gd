class_name Wild
extends Node3D
## A visible wild Ullimi. Walk up gently and it stays curious; run and it is startled into a charge.
var id := ""; var level := 1; var actor: Actor; var terrain: Terrain; var home := Vector3.ZERO; var roam := 6.0; var goal := Vector3.ZERO; var wait := 0.0; var mood := "roam"; var cool := 0.0; var mark: Label3D
func setup(t: Terrain, cid: String, lv: int, h: Vector3, r: float) -> void:
	terrain = t; id = cid; level = lv; home = h; roam = r; actor = Actor.creature(cid); actor.scale *= 1.15; actor.turn = 6.0; add_child(actor); position = _spot(); goal = position; wait = randf() * 4.0
	mark = Label3D.new(); mark.text = "!"; mark.font_size = 90; mark.pixel_size = 0.005; mark.outline_size = 22; mark.modulate = Color("ffd36b"); mark.billboard = BaseMaterial3D.BILLBOARD_ENABLED; mark.no_depth_test = true; mark.position.y = Db.creatures[cid].height * 1.15 + 0.45; mark.visible = false; add_child(mark)
func _spot() -> Vector3:
	for i in 12:
		var a := randf() * TAU; var q := home + Vector3(cos(a), 0, sin(a)) * randf() * roam; q.y = terrain.h(q.x, q.z)
		if q.y > float(terrain.d.get("water", -99)) + 0.15 and absf(terrain.h(q.x + 1, q.z) - q.y) < 0.8 and terrain.solids.all(func(s: Vector3) -> bool: return Vector2(s.x - q.x, s.y - q.z).length() > s.z + 0.5): return q
	return terrain.at(home.x, home.z)
## Returns true when it touches the player.
func step(dt: float, p: Player) -> bool:
	cool -= dt; var to := p.global_position - position; to.y = 0; var d := to.length(); var sp := 0.9
	if mood != "charge" and cool <= 0 and d < 8.0 and p.running(): mood = "charge"; mark.visible = true; cool = 3.5; actor.once("joy"); Sound.sfx("tune", 1.5, 0.6)
	elif mood == "roam" and d < 4.5: mood = "curious"
	elif mood == "curious" and d > 6.5: mood = "roam"
	if mood == "charge":
		if cool <= 0 or d > 14.0: mood = "roam"; mark.visible = false; cool = 3.0
		goal = p.global_position; sp = 5.2 if cool < 3.0 else 0.0
	elif mood == "curious": actor.face(to); goal = position
	elif position.distance_to(goal) < 0.4:
		wait -= dt; if wait <= 0: wait = randf_range(1.5, 6.0); goal = _spot()
	var g := goal - position; g.y = 0
	if g.length() > 0.35 and sp > 0:
		var q := position + g.normalized() * sp * dt
		if terrain.h(q.x, q.z) > float(terrain.d.get("water", -99)) + 0.05: position = q
		else: goal = position
		position.y = terrain.h(position.x, position.z); actor.face(g); actor.play("run" if sp > 3 else "walk")
	elif actor.current != "joy" or not actor.anim.is_playing(): actor.play("idle")
	return d < 1.15 and mood == "charge" and not p.frozen
