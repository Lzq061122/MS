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


func key(k,down):
	var event=InputEventKey.new()
	event.keycode=k
	event.physical_keycode=k
	event.pressed=down
	Input.parse_input_event(event)
	Input.flush_buffered_events()
func left(down):
	var event=InputEventMouseButton.new()
	event.button_index=MOUSE_BUTTON_LEFT
	event.pressed=down
	Input.parse_input_event(event)
	Input.flush_buffered_events()
func _run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	for delay in [0.,.1,.4]:
		await configure("training","reef","encounter")
		game.start_button.pressed.emit()
		key(KEY_L,true)
		key(KEY_L,false)
		var fired=false
		var notified=0
		var began=Time.get_ticks_msec()
		while game.state.time<22 and Time.get_ticks_msec()-began<30000:
			if not fired and game.state.time>=delay:
				left(true)
				fired=true
				print("PHYSICAL_START ",delay," ",game.state.time," ",game.running)
			await physics_frame
			var s=game.state
			if s.shots!=notified:
				if s.shots<=6:print("PHYSICAL_SHOT ",delay," ",s.time," ",s.shots," ",s.drill.encounter.last," ",s.fireControl.status)
				notified=s.shots
			if s.drill.encounter.outcome!="": break
		left(false)
		print("PHYSICAL_END ",delay," ",game.state.time," ",game.state.shots," ",game.state.hits," ",game.state.drill.encounter.outcome)
		game._reset()
		while game.configuring: await process_frame
	quit()
