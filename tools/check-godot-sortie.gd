extends SceneTree

# Drives the normal hangar and flight worker. Only pilot inputs are sent to the simulation.
const STEP := .12
var game
var failures := 0
var captures := OS.get_environment("GULL_SORTIE_SCREENSHOTS")

func _initialize() -> void:
	call_deferred("run")

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		push_error(message)

func picture(name: String) -> void:
	if captures.is_empty(): return
	game.rig.update_displays(STEP,false,false)
	game.hud.queue_redraw()
	for i in 3: await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(captures.path_join(name+".png"))

func select_mode(mode: String) -> void:
	var index: int = game.MODES.find(mode)
	game.mode_choice.current_tab=index
	while game.configuring: await process_frame

func tick(control: Dictionary, commands := [], mouse := Vector2.ZERO) -> void:
	var input := {"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"brake":false,"boost":false,"trigger":false,"shield":false}
	input.merge(control,true)
	game.bridge.send({"kind":"tick","dt":STEP,"control":input,"commands":commands,"mouse":[mouse.x,mouse.y],"look":false,"shot":false})
	await game.bridge.received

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

func fly_escort() -> void:
	var phases: Array = []
	var saw_lock := false
	var returning_gate := 0
	var return_route := [Vector3(-10,7,-99),Vector3(0,1,-42)]
	for i in 1800:
		var state: Dictionary = game.state
		var mission: Dictionary = state.mission
		var phase: String = mission.phase
		if phases.is_empty() or phases.back()!=phase:
			print("escort ",phase," t=",state.time," fuel=",state.sortie.fuel," hits=",state.hits," ship=",mission.transport.hp)
			phases.append(phase)
			await picture(phase)
		if not mission.outcome.is_empty(): break
		var point: Vector3 = game.rig._vector(mission.navigation.position)
		var commands := []
		var mouse := Vector2.ZERO
		var control := {}
		match phase:
			"search":
				if mission.order!="search": commands.append(["wing","search"])
				control=steer(Vector3(0,2,-32),6)
			"engage":
				if mission.order!="cover": commands.append(["wing","cover"])
				if state.fireControl.status=="off": commands.append(["lock",null])
				if state.fireControl.status!="locked": mouse=aim_at(game.rig._vector(state.target[1]))
				saw_lock = saw_lock or state.fireControl.status=="locked"
				control=steer(Vector3(0,3,-33),5)
				control.trigger=state.fireControl.status=="locked"
			"return":
				if returning_gate<return_route.size():
					point=return_route[returning_gate]
					if game.rig.pilot.global_position.distance_to(point)<5: returning_gate+=1
				control=steer(point,12)
			_: control=steer(point,phase_speed(phase))
		await tick(control,commands,mouse)
	check(phases==["depart","search","engage","escort","return","complete"],"Sortie did not pass every mission objective: "+str(phases))
	check(game.state.mission.outcome=="success" and saw_lock and game.state.hits>0,"No confirmed player combat and successful delivery")

func phase_speed(phase: String) -> float:
	return 14.0 if phase=="escort" else 9.0

func fly_patrol(bypass := false) -> void:
	game.route_choice.select(1)
	game.route_choice.item_selected.emit(1)
	while game.configuring: await process_frame
	check(game.rig.patrol_scene!=null and game.rig.patrol_scene.visible,"Outer-route scenery failed to load")
	await picture("patrol-config")
	game.start_button.pressed.emit()
	var seen: Array[String] = []
	var photographed: Array[String] = []
	var last := ""
	for i in 8200:
		var s: Dictionary=game.state
		var m: Dictionary=s.mission
		var stage := str(int(m.leg))+"-"+str(m.phase)
		if stage!=last:
			print("patrol ",stage," t=",s.time," fuel=",snappedf(s.sortie.fuel,.1)," ship=",m.transport.hp)
			last=stage
			await picture("patrol-"+stage)
		if not m.outcome.is_empty(): break
		var point: Vector3=game.rig._vector(m.navigation.position)
		var control := steer(point,15)
		var commands := []
		var mouse := Vector2.ZERO
		if m.phase=="engage":
			if not seen.has(m.threat.id): seen.append(m.threat.id)
			if bypass and m.threat.id=="boat":
				var ship: Vector3=game.rig._vector(m.transport.position)
				control=steer(ship+(point-ship).limit_length(32)+Vector3.UP*8,16)
				control.hold=true
				if i%80==0:
					print("divert pilot=",game.rig.pilot.global_position," ship=",ship," waypoint=",point," fuel=",snappedf(s.sortie.fuel,.1))
				if m.order!="cover": commands.append(["wing","cover"])
				await tick(control,commands)
				continue
			if "rifle" in s.sounds and not photographed.has(m.threat.id):
				photographed.append(m.threat.id)
				await picture("fire-"+m.threat.id)
			if m.order!="cover": commands.append(["wing","cover"])
			if s.fireControl.status=="off": commands.append(["lock",null])
			if s.fireControl.status!="locked":
				# Use the attacker's visible model in this scripted visual chase.
				mouse=aim_at(game.rig.enemy_lens.global_position)
			control=steer(game.rig._vector(m.transport.position)+Vector3(-12,10,4),12)
			control.trigger=s.fireControl.status=="locked"
			if i%50==0:
				print("contact ",m.threat.id," ",s.fireControl.status," source=",s.track.source,
					" shots=",s.shots," hits=",s.hits," confirmed=",m.threat.playerHits," distance=",snappedf(s.distance,.1))
		elif m.phase=="search":
			if m.order!="search": commands.append(["wing","search"])
			mouse=aim_at(point)
			control=steer(point+Vector3(0,2,12),10)
		elif m.phase=="escort":
			if m.order!="follow": commands.append(["wing","follow"])
		await tick(control,commands,mouse)
	check(game.state.mission.outcome=="success" and game.state.mission.delivered,"Standard escort did not return successfully")
	check(seen==["pod","boat"] and game.state.hits>0,"Standard route did not generate distinct physical encounters")
	check(game.state.mission.bypassed==bypass,"The patrol boat outcome disagreed with the pilot's decision")
	check(game.state.time>=600 and game.state.time<=1500,"Standard sortie length missed its 10–25 minute target")

func check_service() -> void:
	if game.sortie_report.is_empty(): return
	var record_path: String = game.HISTORY_DIR+"/"+game.sortie_id+".json"
	var saved = JSON.parse_string(FileAccess.get_file_as_string(record_path))
	check(saved is Dictionary and saved.id==game.sortie_id and saved.result==game.sortie_report.result,"Result did not persist")
	game.service_button.pressed.emit()
	while game.configuring: await process_frame
	check(not game.started and game.state.sortie.fuel==100 and game.state.sortie.energy==100 and game.state.shots==0,"Refit failed")
	# Only remove the unique sortie created by this automated flight.
	if saved is Dictionary and saved.id==record_path.get_file().get_basename():
		DirAccess.remove_absolute(record_path)

func run() -> void:
	root.unfocusable=true
	create_timer(200).timeout.connect(func(): push_error("Sortie validation timed out"); quit(2))
	if current_scene==null:
		change_scene_to_file("res://game.tscn")
		await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_physics_process(false)
	game.set_process(false)
	await select_mode("escort")
	if "--bypass" in OS.get_cmdline_user_args():
		await fly_patrol(true)
		await check_service()
		print("diversion regression failures=",failures)
		quit(1 if failures else 0)
		return
	check(game.state.map=="reef" and game.rig.escort_ship.visible and game.rig.wing_unit.visible,"Friendly craft missing at departure")
	await picture("hangar")
	game.start_button.pressed.emit()
	await fly_escort()
	if failures==0:
		await check_service()
		game.start_button.pressed.emit()
		await tick({},[["withdraw",null]])
		for i in 8: await tick({})
		check(game.state.mission.outcome=="retreated","Emergency return credited incorrectly")
		await check_service()
		await fly_patrol()
		await check_service()
		await select_mode("custom")
		check(game.state.sortie is Dictionary and game.state.drill is Dictionary and game.state.wing is Dictionary,"Custom setup lost friend or foe")
		game.start_button.pressed.emit()
		await tick({"shield":true})
		for j in 8: await tick({"shield":true})
		check(game.state.sortie.shieldActive and game.state.sortie.energy<100,"Shield or resource feedback missing in native flight")
		await picture("guard")
		await tick({},[["lock",null],["wing","cover"]])
		for j in 400:
			if not game.state.battleResult.is_empty(): break
			var mouse := Vector2.ZERO
			if game.state.fireControl.status!="locked": mouse=aim_at(game.rig.enemy_lens.global_position)
			await tick({"trigger":game.state.fireControl.status=="locked"},[],mouse)
		check(game.state.battleResult=="success" and game.state.hits>0,"Custom opponent never resolved")
		await check_service()
		await select_mode("free")
		check(game.state.sortie==null and game.state.wing==null and not game.rig.escort_ship.visible and not game.rig.wing_unit.visible,"Free flight retained combat setup")
	print("sortie regression failures=",failures)
	quit(1 if failures else 0)
