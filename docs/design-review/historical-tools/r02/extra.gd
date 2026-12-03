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
func steer(goal: Vector3, max_speed: float) -> Dictionary:
	var rig = game.rig
	var displacement: Vector3 = goal-rig.pilot.global_position
	var velocity: Vector3 = rig._vector(game.state.velocity)
	var desired := (displacement*.65).limit_length(max_speed)
	var change: Vector3 = rig.pilot.global_basis.inverse()*(desired-velocity)
	var tolerance := .35 if displacement.length()<6 else .75
	return {"x":signf(change.x) if absf(change.x)>tolerance else 0.0,
		"y":signf(change.y) if absf(change.y)>tolerance else 0.0,
		"z":-signf(change.z) if absf(change.z)>tolerance else 0.0}

func aim_at(world: Vector3) -> Vector2:
	var rig = game.rig
	var inv: Basis = rig.pilot.global_basis.inverse()
	var sight: Vector3 = inv * rig._vector(game.state.aim)
	var target: Vector3 = inv * (world-rig.pilot.global_position).normalized()
	return Vector2(wrapf(atan2(target.x,-target.z)-atan2(sight.x,-sight.z),-PI,PI),
		asin(sight.y)-asin(target.y)).limit_length(.36)*150.0

func _run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_physics_process(false)
	game.set_process(false)
	var r=game.rig
	r.diagnostic.size=Vector2i(1600,1000)
	r.diagnostic_eye.cull_mask |=r.CARRIED
	r.diagnostic_eye.projection=Camera3D.PROJECTION_ORTHOGONAL
	r.diagnostic_eye.size=24.
	for entry in [["02-front",Vector3(0,-5,-40)],["03-side",Vector3(40,-5,0)],["04-rear",Vector3(0,-5,40)]]:
		r.diagnostic_eye.global_position=r.pilot.to_global(entry[1])
		r.diagnostic_eye.look_at(r.pilot.to_global(Vector3(0,-5,0)),r.pilot.global_basis.y.normalized())
		r.diagnostic.render_target_update_mode=SubViewport.UPDATE_ALWAYS
		for i in 4: await RenderingServer.frame_post_draw
		r.diagnostic.get_texture().get_image().save_png(dest.path_join(entry[0]+".png"))
	game.running=false
	await configure("escort","reef","")
	game._start()
	for i in 190:
		var s=game.state
		var ship=game.rig._vector(s.mission.transport.position)
		var ally=game.rig._vector(s.mission.wing.position)
		var ctrl=steer(Vector3(-12,6,39),10)
		await step(ctrl,[],aim_at((ship+ally)/2),.1)
	await pic("12-formation")
	for i in 75:
		await step({"brake":true},[],aim_at(game.rig._vector(game.state.mission.transport.position)),.05)
	await pic("12b-transport")
	for i in 85:
		await step({"brake":true},[],aim_at(game.rig._vector(game.state.mission.wing.position)),.05)
	await pic("12c-wing")
	await again()
	for offset in [7.,4.,10.]:
		await configure("training","reef","encounter")
		game._start()
		var taken=false
		var best=100.
		var hit_at=0.
		for i in 1000:
			var s=game.state
			var t=i*.05
			var chest=game.rig._vector(s.target[1])
			var pilot=game.rig.pilot.global_position
			var dir=(pilot-chest).normalized()
			var ctrl={"x":1} if t<1.8 else ({"brake":true} if t<3.3 else steer(chest+dir*offset,13))
			ctrl.align=t>=3.3
			ctrl.trigger=t>3.3 and s.distance<13
			var cmds=[["slot",1]] if i==0 else []
			await step(ctrl,cmds,aim_at_chest() if t>=3.3 else Vector2.ZERO,.05)
			s=game.state
			best=minf(best,s.distance)
			if "saber-hit" in s.sounds or s.drill.encounter.enemy.chest>hit_at:
				print("CONTACT ",s.time," range=",s.distance," speed=",s.speed," ",s.drill.encounter.last)
				hit_at=s.drill.encounter.enemy.chest
				if not taken and s.drill.encounter.outcome=="":
					await pic("10-close")
					taken=true
			if s.drill.encounter.outcome!="": break
		print("MELEE ",offset," t=",game.state.time," min=",best," ",game.state.drill.encounter)
		if taken and game.state.drill.encounter.outcome=="砾鸥胜出":break
		await again()
	quit()
