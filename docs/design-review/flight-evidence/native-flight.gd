extends SceneTree
# Run with REGZ_PROBE_DIR containing frames/ and REGZ_REVIEW_DIR for evidence files.
const DT := 1.0/24.0
var game
var out := OS.get_environment("REGZ_PROBE_DIR")
var evidence := OS.get_environment("REGZ_REVIEW_DIR")
var frame_id := 0
var telemetry: FileAccess
func _initialize():
	call_deferred("run")
func key(k, down):
	var e=InputEventKey.new()
	e.keycode=k
	e.physical_keycode=k
	e.pressed=down
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func button(k, down):
	var e=InputEventMouseButton.new()
	e.button_index=k
	e.pressed=down
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func motion(dx,dy=0.):
	var e=InputEventMouseMotion.new()
	e.relative=Vector2(dx,dy)
	e.screen_relative=e.relative
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func heading(v: Vector3):
	return rad_to_deg(atan2(v.x,-v.z))
func fly(label,n,dx=0.):
	for j in n:
		if dx!=0: motion(dx)
		game._physics_process(DT)
		await game.bridge.received
		game._process(DT)
		game.hud.queue_redraw()
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_jpg(out.path_join("frames/%04d.jpg"%frame_id),.92)
		var s=game.state
		var rig=game.rig
		var vel=rig._vector(s.velocity)
		telemetry.store_csv_line(PackedStringArray([str(frame_id),label,str(s.time),s.mode,str(heading(rig._vector(s.aim))),str(heading(-rig.weapon_mount.global_basis.z)),str(heading(-rig.pilot.global_basis.z)),str(heading(-rig.head_sensor.global_basis.z)),str(rad_to_deg(s.camera[1][1])),str(heading(-rig.surround_eye.global_basis.z)),str(s.speed),str(heading(vel)),str(s.ambac),str(s.jet),str(s.shots)]))
		frame_id+=1
func fresh():
	game._reset()
	while game.configuring: await process_frame
	game.start_button.pressed.emit()
func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_physics_process(false)
	game.set_process(false)
	game.start_button.pressed.emit()
	telemetry=FileAccess.open(evidence.path_join("mouse-trace.csv"),FileAccess.WRITE)
	telemetry.store_line("frame,segment,game_s,mode,aim_world_deg,weapon_world_deg,chest_world_deg,head_sensor_world_deg,eye_relative_yaw_deg,surround_world_deg,speed_mps,velocity_heading_deg,ambac_index,jet_index,shots")
	await fly("A-default",32,4)
	await fresh()
	key(KEY_C,true)
	await fly("A-hold",36,4)
	key(KEY_C,false)
	await fly("F-release-all",35)
	await fresh()
	motion(654.5)
	await fly("B-flick",18)
	button(MOUSE_BUTTON_RIGHT,true)
	await fly("B-align",47)
	button(MOUSE_BUTTON_RIGHT,false)
	await fresh()
	key(KEY_W,true)
	await fly("C-accelerate",65)
	key(KEY_W,false)
	motion(-654.5)
	button(MOUSE_BUTTON_RIGHT,true)
	await fly("C-left",66)
	button(MOUSE_BUTTON_LEFT,true)
	await fly("C-fire",7)
	button(MOUSE_BUTTON_LEFT,false)
	button(MOUSE_BUTTON_RIGHT,false)
	key(KEY_ALT,true)
	motion(920.)
	await fly("D-look",17)
	key(KEY_ALT,false)
	await fly("G-recenter",24)
	button(MOUSE_BUTTON_RIGHT,true)
	motion(1309.)
	await fly("E-reverse-aim",108)
	button(MOUSE_BUTTON_RIGHT,false)
	key(KEY_F,true)
	key(KEY_F,false)
	motion(-400.)
	key(KEY_ALT,true)
	await fly("D-F-plus-Alt",5)
	key(KEY_ALT,false)
	await fly("D-F-stays",5)
	key(KEY_F,true)
	key(KEY_F,false)
	key(KEY_I,true)
	await fly("I-hand",11)
	key(KEY_I,false)
	await fly("I-return",11)
	telemetry.close()
	print("CAPTURED ",frame_id)
	quit()
