extends SceneTree
var game
var path := OS.get_environment("MS_REVIEW_PATH")
func _initialize():
	call_deferred("run")
func key(k, down):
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
func shot(down):
	var e=InputEventMouseButton.new()
	e.button_index=MOUSE_BUTTON_LEFT
	e.pressed=down
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func pic(f):
	for j in 4: await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(path.path_join(f+".png"))
func run():
	create_timer(50).timeout.connect(func(): print("INPUT TIMEOUT ",game.state.get("lesson")," running=",game.running);quit(2))
	if not current_scene:
		change_scene_to_file("res://game.tscn")
		await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	print("DEFAULT ",game.state.map," ",game.state.sortieMode)
	var model=game.menu.find_children("*","Button",true,false).filter(func(c): return c.text=="机体预览")[0]
	model.pressed.emit()
	await pic("hangar-exterior")
	game.rig.diagnostic.get_texture().get_image().save_png(path.path_join("hull-monitor.png"))
	game.mode_choice.current_tab=game.MODES.find("training")
	while game.configuring: await process_frame
	for i in game.maps.size():
		if game.maps[i][0]=="station":
			game.map_choice.select(i)
			game.map_choice.item_selected.emit(i)
			break
	while game.configuring: await process_frame
	await tap(KEY_P)
	await create_timer(.35).timeout
	print("LAUNCH ",game.running," lesson=",game.state.lesson)
	key(KEY_W,true)
	while game.state.lesson.completed==0: await process_frame
	key(KEY_W,false)
	print("W ",game.state.speed)
	while game.state.lesson.completed==1: await process_frame
	print("DRIFT ",game.state.speed)
	await pic("lesson-drift")
	key(KEY_X,true)
	while game.state.lesson.completed==2: await process_frame
	key(KEY_X,false)
	print("X ",game.state.speed)
	await tap(KEY_P)
	await create_timer(.15).timeout
	print("PAUSE ",not game.running)
	await tap(KEY_P)
	await tap(KEY_1)
	await create_timer(.6).timeout
	print("CAB ",game.rig.active_cabin)
	await pic("analog")
	await tap(KEY_2)
	await create_timer(.55).timeout
	print("CAB ",game.rig.active_cabin)
	await pic("linear")
	await tap(KEY_3)
	await create_timer(.5).timeout
	await tap(KEY_L)
	while game.state.lesson.completed==3:
		var rig=game.rig
		var inv:Basis=rig.pilot.global_basis.inverse()
		var aim:Vector3=inv*rig._vector(game.state.aim)
		var wish:Vector3=inv*(rig._vector(game.state.target[1])-rig.head_sensor.global_position).normalized()
		var delta:=Vector2(wrapf(atan2(wish.x,-wish.z)-atan2(aim.x,-aim.z),-PI,PI),asin(aim.y)-asin(wish.y)).limit_length(.4)*190.0
		var e=InputEventMouseMotion.new()
		e.relative=delta
		e.screen_relative=delta
		Input.parse_input_event(e)
		await create_timer(.1).timeout
	print("L ",game.state.fireControl.status)
	await create_timer(.9).timeout
	shot(true)
	while game.sortie_report.is_empty(): await process_frame
	shot(false)
	print("FINISH ",game.sortie_report.stats," ",game.sortie_report.result)
	await pic("lesson-report")
	quit(0)
