class_name Actor
extends Node3D
## A model with animation blending and smooth facing. People and creatures alike.
var model: Node3D; var anim: AnimationPlayer; var yaw := 0.0; var turn := 9.0; var current := ""
static func person(id: String) -> Actor: return _of("people/" + id, false)
static func creature(id: String, unique := false) -> Actor: return _of("creatures/" + id, unique)
static func _of(p: String, unique: bool) -> Actor:
	var a := Actor.new(); a.model = Look.model("res://assets/models/%s.glb" % p, unique); a.add_child(a.model); a.anim = a.model.find_child("AnimationPlayer", true, false); a.play("idle"); return a
func play(n: String, speed := 1.0, blend := 0.18) -> void:
	if anim == null or not anim.has_animation(n): return
	if current == n and anim.is_playing(): anim.speed_scale = speed; return
	current = n; anim.speed_scale = speed; anim.play(n, blend)
func once(n: String, then := "idle") -> void:
	if anim == null: return
	anim.speed_scale = 1.0; anim.stop(true); anim.play(n, 0.08); current = n
	if then: anim.queue(then)
func length(n: String) -> float: return anim.get_animation(n).length if anim and anim.has_animation(n) else 0.5
func face(dir: Vector3, now := false) -> void:
	if Vector2(dir.x, dir.z).length() < 0.01: return
	yaw = atan2(dir.x, dir.z)
	if now: model.rotation.y = yaw; model.reset_physics_interpolation()
func _process(dt: float) -> void: model.rotation.y = lerp_angle(model.rotation.y, yaw, 1.0 - exp(-turn * dt))
