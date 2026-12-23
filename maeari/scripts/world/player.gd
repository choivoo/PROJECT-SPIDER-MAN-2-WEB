class_name Player
extends CharacterBody3D
## Third-person movement with an orbiting, wall-aware camera that eases behind you while you walk.
var body: Actor; var cam := Camera3D.new(); var arm := SpringArm3D.new(); var yaw := 0.0; var pitch := -0.24; var dist := 4.6; var frozen := false; var terrain: Terrain; var safe := Vector3.ZERO; var idle_look := 0.0; var stride := 0.0; var speed := 0.0; var drive := Vector2.ZERO
func _ready() -> void:
	collision_layer = 2; collision_mask = 1; floor_max_angle = deg_to_rad(48); floor_snap_length = 0.45
	var c := CollisionShape3D.new(); c.shape = CapsuleShape3D.new(); c.shape.radius = 0.28; c.shape.height = 1.65; c.position.y = 0.83; add_child(c)
	body = Actor.person(Game.state.look); body.turn = 12.0; add_child(body)
	arm.top_level = true; arm.collision_mask = 1; arm.margin = 0.2; var s := SphereShape3D.new(); s.radius = 0.22; arm.shape = s; arm.spring_length = dist; arm.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(arm); arm.add_excluded_object(get_rid())
	cam.fov = 58; cam.far = 420; cam.near = 0.08; cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; arm.add_child(cam); cam.current = true
func place(p: Vector3, face_deg: float) -> void:
	global_position = p + Vector3(0, 0.15, 0); safe = global_position; velocity = Vector3.ZERO; body.face(Vector3(sin(deg_to_rad(face_deg)), 0, cos(deg_to_rad(face_deg))), true); yaw = deg_to_rad(face_deg) + PI; reset_physics_interpolation(); arm.global_position = global_position + Vector3(0, 1.45, 0)
func _unhandled_input(e: InputEvent) -> void:
	if frozen: return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var k: float = 0.0012 + 0.0045 * Game.settings.sens; yaw -= e.relative.x * k; pitch = clampf(pitch - e.relative.y * k * (-1.0 if Game.settings.invert else 1.0), -1.15, 0.35); idle_look = 1.6
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: dist = maxf(dist - 0.4, 2.4)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN: dist = minf(dist + 0.4, 8.0)
func _process(dt: float) -> void:
	var l := Vector2.ZERO if frozen else Input.get_vector("look_l", "look_r", "look_u", "look_d")
	if l != Vector2.ZERO: yaw -= l.x * dt * 2.9; pitch = clampf(pitch - l.y * dt * 1.9, -1.15, 0.35); idle_look = 1.6
	idle_look -= dt
	if idle_look < 0.0 and speed > 1.0: yaw = lerp_angle(yaw, body.yaw + PI, dt * 0.55 * absf(sin(body.yaw + PI - yaw))); pitch = lerpf(pitch, -0.24, dt * 0.5)
	var p := get_global_transform_interpolated().origin; arm.global_position = arm.global_position.lerp(p + Vector3(0, 1.45, 0), 1.0 - exp(-14.0 * dt)); arm.rotation = Vector3(pitch, yaw, 0); arm.spring_length = dist
	cam.fov = lerpf(cam.fov, 58.0 + maxf(speed - 4.0, 0.0) * 2.0, dt * 4.0)
func _physics_process(dt: float) -> void:
	var i := Vector2.ZERO if frozen else Input.get_vector("left", "right", "fwd", "back") + drive; i = i.limit_length(1.0)
	var dir := Vector3(i.x, 0, i.y).rotated(Vector3.UP, yaw); var run := Input.is_action_pressed("run"); var top := (6.2 if run else 3.1) * i.length()
	var hv := Vector3(velocity.x, 0, velocity.z).lerp(dir.normalized() * top, 1.0 - exp(-(11.0 if top > 0 else 15.0) * dt)); velocity = Vector3(hv.x, velocity.y - 22.0 * dt, hv.z)
	move_and_slide(); speed = Vector2(get_real_velocity().x, get_real_velocity().z).length()
	if is_on_floor(): velocity.y = maxf(velocity.y, -1.0)
	var lim := terrain.n * 0.5 - 1.5; var wl: float = terrain.d.get("water", -99.0)
	if global_position.y < wl - 0.55 or absf(global_position.x) > lim or absf(global_position.z) > lim or global_position.y < terrain.h(global_position.x, global_position.z) - 1.5: global_position = safe; velocity = Vector3.ZERO
	elif is_on_floor(): safe = safe.lerp(global_position, 1.0) if global_position.y > wl - 0.45 else safe
	if i.length() > 0.05 and speed > 0.2: body.face(dir)
	if speed > 4.2: body.play("run", clampf(speed / 6.0, 0.7, 1.2))
	elif speed > 0.35: body.play("walk", clampf(speed / 2.7, 0.6, 1.5))
	else: body.play("idle")
	stride += speed * dt
	if stride > (1.9 if speed > 4.2 else 1.25): stride = 0.0; Sound.sfx("splash" if global_position.y < wl + 0.05 else "step", randf_range(0.85, 1.15), 0.4)
func running() -> bool: return speed > 4.2
