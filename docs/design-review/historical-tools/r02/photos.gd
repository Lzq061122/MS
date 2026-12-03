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


var dest=OS.get_environment("REGZ_REVIEW")
func pic(n):
	game.rig.update_displays(.2,false,false)
	game.hud.queue_redraw()
	for i in 5: await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(dest.path_join(n+".png"))
	print("IMAGE ",n," ",game.state.time," ",game.state.distance," ",game.state.fireControl.status," ",game.state.gun," ",game.state.sounds," shots=",game.state.shots," hits=",game.state.hits," speed=",game.state.speed)
func again():
	game._reset()
	while game.configuring: await process_frame
func _run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_physics_process(false)
	game.set_process(false)
	await pic("01-hangar")
	var r=game.rig
	r.diagnostic.size=Vector2i(1600,1000)
	r.diagnostic_eye.cull_mask |=r.CARRIED
	r.diagnostic_eye.projection=Camera3D.PROJECTION_ORTHOGONAL
	r.diagnostic_eye.size=22.
	for entry in [["02-front",Vector3(0,-2,-40)],["03-side",Vector3(40,-2,0)],["04-rear",Vector3(0,-2,40)]]:
		r.diagnostic_eye.global_position=r.pilot.to_global(entry[1])
		r.diagnostic_eye.look_at(r.pilot.to_global(Vector3(0,-2,0)),r.pilot.global_basis.y.normalized())
		r.diagnostic.render_target_update_mode=SubViewport.UPDATE_ALWAYS
		for i in 4: await RenderingServer.frame_post_draw
		r.diagnostic.get_texture().get_image().save_png(dest.path_join(entry[0]+".png"))
	for cabin in 3:
		await configure("free","station","",false,cabin)
		game._start()
		for i in 10: await step({"z":1},[],Vector2.ZERO,.1)
		await pic(["05-analog","06-linear","07-panorama"][cabin])
		await again()
	await configure("custom","station","ma")
	game._start()
	var got_lock=false
	var far_shot=false
	for i in 540:
		var s=game.state
		var retreating=s.distance<216 and not far_shot
		var fire=i>30 and not retreating
		await step({"z":-1 if retreating else 0,"brake":not retreating,"trigger":fire},[["lock",null]] if i==0 else [],Vector2.ZERO,.05)
		s=game.state
		if not got_lock and s.fireControl.status=="locked":
			got_lock=true
			await pic("08-lock")
		if fire and not far_shot and "rifle" in s.sounds:
			far_shot=true
			await pic("09-long-range")
		if s.battleResult!="": break
	print("FAR END ",game.state.time," ",game.state.battleResult," range=",game.state.distance," hp=",game.state.sortie.hull," enemyscore=",game.state.drill.enemyPoints," exposures=",game.state.drill.exposures)
	await again()
	await configure("custom","station","ma",false,2,1)
	game._start()
	await step({},[["slot",2],["remote",null],["lock",null]])
	for i in 60: await step()
	await step({"trigger":true})
	await pic("11-relays")
	print("RELAYS ",game.state.units," beams=",game.state.beams.size())
	quit()
