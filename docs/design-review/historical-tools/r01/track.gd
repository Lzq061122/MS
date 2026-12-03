extends SceneTree
var g
var path:=OS.get_environment("MS_REVIEW_PATH")
func _initialize():
	call_deferred("run")
func wait_draw(n):
	for i in n: await RenderingServer.frame_post_draw
func pic(name):
	await wait_draw(4)
	root.get_texture().get_image().save_png(path.path_join(name+".png"))
func key(k,down):
	var e=InputEventKey.new()
	e.keycode=k
	e.physical_keycode=k
	e.pressed=down
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func tap(k):
	key(k,true)
	await process_frame
	key(k,false)
	await process_frame
func run():
	create_timer(45).timeout.connect(func(): print("PROBE TIMEOUT");quit(2))
	if not current_scene:
		change_scene_to_file("res://game.tscn")
		await scene_changed
	g=current_scene
	while g.state.is_empty(): await process_frame
	print("AUDIO driver=",AudioServer.get_driver_name()," clips=",g.clips.size()," ambience=",g.ambience.keys())
	g.mode_choice.current_tab=g.MODES.find("training")
	while g.configuring: await process_frame
	for i in g.foes.size():
		if g.foes[i][0]=="ms":
			g.opponent_choice.select(i)
			g.opponent_choice.item_selected.emit(i)
			break
	while g.configuring: await process_frame
	await tap(KEY_P)
	await create_timer(.25).timeout
	await tap(KEY_L)
	var frames=0
	var peak=-200.0
	var locked=false
	var measured=false
	var drawn_start=Engine.get_frames_drawn()
	var stable_shot=false
	var start=Time.get_ticks_usec()
	while Time.get_ticks_usec()-start<8500000:
		await process_frame
		frames+=1
		peak=maxf(peak,AudioServer.get_bus_peak_volume_left_db(0,0))
		if g.running and not locked and frames%8==0:
			var rig=g.rig
			var inv:Basis=rig.pilot.global_basis.inverse()
			var aim:Vector3=inv*rig._vector(g.state.aim)
			var wish:Vector3=inv*(rig._vector(g.state.target[1])-rig.head_sensor.global_position).normalized()
			var delta:=Vector2(wrapf(atan2(wish.x,-wish.z)-atan2(aim.x,-aim.z),-PI,PI),asin(aim.y)-asin(wish.y)).limit_length(.35)*160.0
			var e=InputEventMouseMotion.new()
			e.relative=delta
			e.screen_relative=delta
			Input.parse_input_event(e)
		if not locked and g.state.fireControl.status=="locked":
			locked=true
			print("REGULAR TRAINING: mode=",g.state.sortieMode," lesson=",g.state.lesson," locked=",g.state.fireControl," target=",g.state.target[0])
			await pic("training-lock")
		if locked and not stable_shot and Time.get_ticks_usec()-start>6500000:
			stable_shot=true
			await pic("training-lock")
		if locked and not measured and frames>220:
			measured=true
			var e=InputEventMouseButton.new()
			e.button_index=MOUSE_BUTTON_LEFT;e.pressed=true
			Input.parse_input_event(e)
			await create_timer(.08).timeout
			e.pressed=false
			Input.parse_input_event(e)
	print("COMBAT short sample rendered frames=",Engine.get_frames_drawn()-drawn_start," real_seconds=",(Time.get_ticks_usec()-start)/1000000.0," audio_peak_db=",peak," shots=",g.state.shots," hits=",g.state.hits," render objects=",Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME)," draw calls=",Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)," video_mem_bytes=",Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED))
	quit(0 if locked else 1)
