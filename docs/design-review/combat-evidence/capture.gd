extends SceneTree

# Run against the real scene and flight worker. Keep the scene paused so desktop
# keyboard/mouse events cannot contaminate the input comparisons.
const STEP := .05
var game
var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		push_error(message)

func select_sortie(opponent: String, cabin: int, loadout: int) -> void:
	for i in game.foes.size():
		if game.foes[i][0] == opponent:
			game.opponent_choice.select(i)
			break
	game.cabin_choice.select(cabin)
	game.arm_choice.select(loadout)
	game._select_session()
	while game.configuring:
		await process_frame

func step(controls := {}, commands := [], mouse := Vector2.ZERO, dt := STEP) -> void:
	var input := {"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"brake":false,"boost":false,"trigger":false}
	input.merge(controls,true)
	game.bridge.send({"kind":"tick","dt":dt,"control":input,"commands":commands,
		"mouse":[mouse.x,mouse.y],"look":false,"shot":false})
	await game.bridge.received

func aim_at_chest() -> Vector2:
	var s: Dictionary = game.state
	var inv: Basis = game.rig.pilot.global_basis.inverse()
	var eye: Vector3 = game.rig.head_sensor.global_position
	var sight: Vector3 = inv * (game.rig._vector(s.aimPoint)-eye).normalized()
	var goal: Vector3 = inv * (game.rig._vector(s.target[1])-eye).normalized()
	var yaw := wrapf(atan2(goal.x,-goal.z)-atan2(sight.x,-sight.z),-PI,PI)
	return Vector2(yaw,asin(sight.y)-asin(goal.y)).limit_length(.2)*70

func configure(mode, mapid, enemy, wing=false, cabin=2, loadout=0):
	game.mode_choice.set_block_signals(true)
	game.mode_choice.current_tab=game.MODES.find(mode)
	game.mode_choice.set_block_signals(false)
	game.wing_choice.set_pressed_no_signal(wing)
	for i in game.maps.size():
		if game.maps[i][0]==mapid: game.map_choice.select(i)
	await select_sortie(enemy,cabin,loadout)

func _run():
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_physics_process(false)
	game.set_process(false)
	var dest=OS.get_environment("REGZ_REVIEW")
	var temp=OS.get_environment("REGZ_FRAMES")
	var tape=JSON.parse_string(FileAccess.get_file_as_string(dest+"/replay-input.json"))
	var logbook=FileAccess.open(dest+"/capture.jsonl",FileAccess.WRITE)
	for mode in ["A","C"]:
		await configure("custom","station","ms",false,2,0)
		game._start()
		for i in mini(tape[mode].size(),80):
			var frame=tape[mode][i]
			await step(frame.control,frame.commands,Vector2(frame.mouse[0],frame.mouse[1]),.05)
			game.rig.update_displays(.05,false,false)
			game.hud.queue_redraw()
			for j in 2: await RenderingServer.frame_post_draw
			var img=root.get_texture().get_image()
			img.save_png(temp.path_join("%s-%03d.png"%[mode,i]))
			if i in [19,59]: img.save_png(dest.path_join("%s-%02ds.png"%[mode,1 if i==19 else 3]))
			if i%10==9: logbook.store_line(JSON.stringify([mode,i,game.state.time,game.state.preset,game.state.shots,game.state.hits,game.state.fireControl.status,game.state.aim,game.state.body]))
		game._reset()
		while game.configuring: await process_frame
	logbook.close()
	quit()
