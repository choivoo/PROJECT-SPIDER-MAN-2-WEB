extends Node3D
## Screenshot helper: -- area x z face_deg clock out.png [flags,comma] [menu tab]
func _ready() -> void:
	var a := OS.get_cmdline_user_args(); Game.reset("나루", "naru_a"); Game.SAVE; Game.state.area = a[0]; Game.state.pos = [a[1].to_float(), a[2].to_float()]; Game.state.face = a[3].to_float(); Game.state.clock = a[4].to_float()
	for f in (a[6] if a.size() > 6 else "intro").split(","): Game.state.flags[f] = true
	if Game.has("partner"): for k: Array in [["daerong", 7], ["geumjuri", 6], ["dungduri", 6]]: Game.join(Game.make(k[0], k[1]))
	var t0 := Time.get_ticks_msec(); var w := World.new(); w.auto = true; add_child(w); print("INFO load ms ", Time.get_ticks_msec() - t0, " static MB ", OS.get_static_memory_usage() / 1048576); for i in 50: await get_tree().process_frame
	if a.size() > 7: w.menu(a[7]); for i in 12: await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png(a[5]); print("INFO fps ", Engine.get_frames_per_second(), " prims ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME), " draws ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)); get_tree().quit()
