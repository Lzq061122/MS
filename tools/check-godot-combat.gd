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

func rifle_pass(flank: bool, track: bool) -> void:
	await select_sortie("encounter",2,0)
	check(game.state.covered,"Expected a blocked chest sightline at the bridge entry")
	var first_open := -1.0
	for i in 400:
		var t := i*STEP
		var control := {"x":int(flank and t < 1.8),"brake":flank and t >= 2.8 and t < 4.1,
			"trigger":t >= (4.1 if track else .4)}
		await step(control,[],aim_at_chest() if track and t >= 4.1 else Vector2.ZERO)
		if not game.state.covered and first_open < 0:
			first_open = game.state.time
		if not game.state.drill.encounter.outcome.is_empty():
			break
	var s: Dictionary = game.state
	print("rifle flank=",flank," track=",track," first_open=",first_open," time=",s.time," shots=",s.shots," hits=",s.hits," result=",s.drill.encounter.outcome)
	if flank:
		check(s.drill.encounter.outcome=="砾鸥胜出","Aimed crossing pass did not defeat the opponent")
	elif track:
		check(s.drill.encounter.outcome=="折肩胜出","Tracking through the truss matched the flanking pass")
	elif not track:
		check(s.hits==0 and s.drill.encounter.outcome=="折肩胜出","Unmoved default aim defeated or hit the opponent")

func saber_sweep() -> void:
	await select_sortie("encounter",2,0)
	await step({},[["slot",1]])
	for i in 45:
		await step()
		if game.state.gunPhase=="ready": break
	var rig=game.rig
	var blade=rig._named("hull-close",rig.hull_nodes,"beamBlade")
	var saber=rig._named("hull-close",rig.hull_nodes,"module-saber")
	var wrist=rig._named("hull-close",rig.hull_nodes,"trainingDevice")
	check(saber.get_parent()==wrist,"Saber stayed on the equipment rack")
	var samples := 0
	var trail_frames := 0
	var swings_heard := 0
	var ignitions := 0
	var max_error := 0.0
	var palm: Node3D = rig._named("hull-close",rig.hull_nodes,"rightArmWrist")
	var eye_y: float = rig.pilot.to_local(rig.head_sensor.global_position).y
	var crest := -INF
	var drop := 0.0
	var tip_crest := -INF
	var tip_drop := 0.0
	for i in 24:
		await step({"trigger":i==0})
		trail_frames += int(rig.blade_trail.get_surface_count() > 0)
		swings_heard += int("saber" in game.state.sounds)
		if "saber-on" in game.state.sounds:
			ignitions += 1
			check(swings_heard==0 and game.state.blade is Array,"Ignition did not coincide with the rising blade")
		check(not ("saber-hit" in game.state.sounds),"Saber produced a hit sound out of range")
		var ends=game.state.blade
		if ends is Array:
			samples+=1
			var height: float = rig.pilot.to_local(palm.global_position).y
			var tip_height: float = rig.pilot.to_local(blade.to_global(Vector3.FORWARD)).y
			crest=maxf(crest,height)
			tip_crest=maxf(tip_crest,tip_height)
			if rig.blade_trail.get_surface_count()>0:
				drop=maxf(drop,crest-height)
				tip_drop=maxf(tip_drop,tip_crest-tip_height)
			max_error=maxf(max_error,blade.global_position.distance_to(rig._vector(ends[0])))
			max_error=maxf(max_error,blade.to_global(Vector3.FORWARD).distance_to(rig._vector(ends[1])))
	print("saber samples=",samples," maximum endpoint error (m)=",max_error)
	check(samples>=10 and max_error<.01,"Visible blade diverged from its collision segment")
	check(trail_frames>=4 and swings_heard==1,"Saber drive lost its afterimage or swing sound")
	check(ignitions==1,"Expected exactly one blade ignition")
	check(crest>eye_y and drop>2 and tip_drop>9,"Saber did not raise the actual wrist and cut down")

func rifle_exchange() -> void:
	await select_sortie("pod",1,0)
	var rig=game.rig
	var rifle: Node3D = rig._named("hull-close",rig.hull_nodes,"module-rifle")
	var chamber: Vector3 = rifle.to_local(rig.capacitor_a.global_position)
	var spare: Vector3 = rifle.to_local(rig.capacitor_b.global_position)
	var max_lowering := 0.0
	var shots_heard := 0
	for i in 130:
		await step({"trigger":game.state.shots<6})
		shots_heard += game.state.sounds.count("rifle")
		check(shots_heard==int(game.state.shots),"Rifle report diverged from shots fired")
		var progress: float = game.state.rifleReload
		if progress>0:
			var first: Vector3 = rifle.to_local(rig.capacitor_a.global_position)
			max_lowering=maxf(max_lowering,chamber.y-first.y)
		if game.state.shots==6 and progress==0 and game.state.gunPhase=="ready":
			break
	check(max_lowering>.25,"Spent pack did not clear the original socket")
	check(chamber.distance_to(rifle.to_local(rig.capacitor_b.global_position))<.01 and
		spare.distance_to(rifle.to_local(rig.capacitor_a.global_position))<.01,"Imported full and spent packs did not trade places")
	await step({"trigger":true})
	check(game.state.shots==7,"Rifle did not fire after the new pack locked")

func relays(cabin: int) -> void:
	await select_sortie("pod",cabin,1)
	await step({},[["slot",2],["remote",null]])
	for i in 50:
		await step()
	var rig=game.rig
	for u in game.state.units:
		var node=rig._named("hull-remote",rig.hull_nodes,"relayFin-"+str(int(u.id)))
		var mesh=node.find_children("*","MeshInstance3D",true,false)[0]
		check(u.ready and (mesh.layers & rig.EXTERIOR)!=0 and node.global_position.distance_to(rig._vector(u.position))<.01,
			"Deployed relay missing or misaligned in cabin "+str(cabin))
	await step({"trigger":true})
	var beams: int = game.state.beams.size()
	check(beams==3,"Volley did not draw three beams in cabin "+str(cabin))
	await step({},[["remote",null]])
	for i in 80:
		await step()
	for u in game.state.units:
		var node=rig._named("hull-remote",rig.hull_nodes,"relayFin-"+str(int(u.id)))
		var mesh=node.find_children("*","MeshInstance3D",true,false)[0]
		check(u.phase=="docked" and mesh.layers==rig.AIRFRAME,"Recalled relay still visible in exterior")
	print("relay cabin=",cabin," beams=",beams," recalled=",game.state.units.size())

func map_colors() -> void:
	for i in game.maps.size():
		game.map_choice.select(i)
		await select_sortie("",2,0)
		var colored := 0
		for part in game.rig.stage.find_children("*","MeshInstance3D",true,false):
			var mesh := part.mesh as ArrayMesh
			if mesh == null:
				continue
			for surface in mesh.get_surface_count():
				if mesh.surface_get_format(surface) & Mesh.ARRAY_FORMAT_COLOR:
					colored+=1
					var paint=part.get_active_material(surface)
					if paint is ShaderMaterial:
						check(game.state.map=="reef" and paint.shader==load("res://reef_enamel.gdshader"),"Unexpected map surface shader")
						var channels=mesh.surface_get_arrays(surface)
						check(channels[Mesh.ARRAY_TEX_UV]!=null and channels[Mesh.ARRAY_TEX_UV].size()==channels[Mesh.ARRAY_COLOR].size(),"Reef panel coordinates and paint samples must cover the same vertices")
					else:
						check(paint is BaseMaterial3D and paint.vertex_color_use_as_albedo,"Disabled vertex colors in "+game.state.map)
		if game.state.map in ["reef","cylinder"]:
			check(colored>0,"Missing authored color data in "+game.state.map)
		print("map=",game.state.map," colored surfaces=",colored)

func hand_view(cabin: int, loadout: int) -> void:
	await select_sortie("pod",cabin,loadout)
	var rig=game.rig
	var asset: String = "hull-" + rig.active_loadout
	# The verifier changes the loadout while berthed. Power the same optics the pilot uses in flight.
	var wall_was_dark:bool=rig.wall_dark
	rig.set_wall_dark(false)
	var eye: Camera3D = rig.panels.limb.eye if rig.panels.has("limb") else rig.surround_eye
	var rest: Node3D = rig._named(asset,rig.hull_nodes,"leftArmPalm")
	var initial: Vector3 = rig.pilot.to_local(rest.global_position)
	var finger: Node3D = rig._named(asset,rig.hull_nodes,"leftArmDigit2Base")
	var open := finger.quaternion
	var cab_asset: String = "cab-" + rig.active_cabin
	var glove: Node3D = rig._named(cab_asset,rig.cabin_nodes,"leftHand")
	var trigger_finger: Node3D = rig._named(cab_asset,rig.cabin_nodes,"rightFinger0")
	var on_stick:Vector3 = rig.cabin_instance.to_local(glove.global_position)
	var trigger_rest := trigger_finger.position
	await step({"trigger":true},[["pin",null]])
	for i in 8:
		await step({"trigger":true})
	check(rig.cabin_instance.to_local(glove.global_position).distance_to(on_stick)>.04 and trigger_finger.position.distance_to(trigger_rest)>.002,"Pilot glove or trigger finger did not move")
	for i in 25:
		await step()
	check(rig.cabin_instance.to_local(glove.global_position).distance_to(on_stick)<.005,"Pilot hand did not return to the stick")
	await step({},[["grip",null]])
	for i in 70:
		await step()
	check(game.state.grip and initial.distance_to(rig.pilot.to_local(rest.global_position))>.5,"Support hand did not reach the weapon")
	check(finger.quaternion.angle_to(open)>.1,"Support fingers did not close")
	if rig.service_station!=null:rig.update_displays(.25,false,false,true)
	check(eye.is_position_in_frustum(rest.global_position) and eye.is_position_in_frustum(rig.primary_handle.global_position),"Grip camera lost a hand")
	if rig.service_station!=null:rig.update_displays(.25,false,false,false)
	await step({},[["grip",null]])
	for i in 56:
		await step()
	check(not game.state.grip and finger.quaternion.angle_to(open)<.02,"Support fingers did not reopen")
	var views := [eye]
	if cabin == 0:
		for monitor in rig.monitors:
			views.append(monitor.eye)
	else:
		views.append(rig.surround_eye)
	var glass: MeshInstance3D = rig._named(asset,rig.hull_nodes,"pairedRangefinder • 防护玻璃")
	var chip: MeshInstance3D = rig._named(asset,rig.hull_nodes,"pairedRangefinder • 成像芯片")
	var lens := glass.to_global(glass.get_aabb().get_center())
	var optical_axis := chip.to_global(chip.get_aabb().get_center()).direction_to(lens)
	check(rig.camera.cull_mask == rig.INTERIOR and rig.pilot.to_local(lens).y > 2.5,"Exterior came directly from the seated pilot")
	check(optical_axis.dot(-rig.head_sensor.global_basis.z)>.9999,"Sensor axis differs from the physical lens")
	var forward_view: Transform3D = rig.optical_view
	rig.update_displays(.25,false,false,true)
	check(rig.optical_view.basis.is_equal_approx(rig.head_sensor.global_basis * Basis(rig.grip_bearing)),"Main monitor did not look at the hands")
	for view in views:
		check((view.cull_mask & (rig.AIRFRAME | rig.CARRIED)) != 0,"Missing arm or weapon camera layer")
		check(view.global_position.distance_to(lens)<.001,"View moved away from the head optical windows")
	rig.update_displays(.25,false,false,false)
	check(rig.optical_view.is_equal_approx(forward_view),"Main monitor did not return to its forward framing")
	var rifle: Node3D = rig._named(asset,rig.hull_nodes,"module-rifle")
	var other: Node3D = rig._named(asset,rig.hull_nodes,"module-" + ("saber" if loadout == 0 else "bazooka"))
	for slot in [1,0]:
		var carried: Node3D = rifle if slot == 0 else other
		var stowed: Node3D = other if slot == 0 else rifle
		var initial_shots: int = game.state.shots
		var outbound := false
		var inbound := false
		var last_old: Vector3 = rig.pilot.to_local(stowed.global_position)
		var last_new: Vector3 = rig.pilot.to_local(carried.global_position)
		await step({},[["slot",slot]],Vector2.ZERO,1.0/60)
		for i in 192:
			var t: float = game.state.exchange[2] if game.state.exchange is Array else 1.0
			var old_pos: Vector3 = rig.pilot.to_local(stowed.global_position)
			var new_pos: Vector3 = rig.pilot.to_local(carried.global_position)
			var displacement := maxf(old_pos.distance_to(last_old),new_pos.distance_to(last_new))
			check(displacement<1.5,"Imported module moved %.2f m in one video frame at %.2f" % [displacement,t])
			last_old=old_pos
			last_new=new_pos
			if t>.15 and t<.46 and old_pos.x>5.4: outbound=true
			if t>.55 and t<.91 and new_pos.x>5.4: inbound=true
			if game.state.exchange == null: break
			await step({"trigger":t>.25 and t<.85},[],Vector2.ZERO,1.0/60)
		check(outbound and inbound and game.state.shots==initial_shots,"Incomplete transfer or fired before lock")
		check(carried.get_parent() == rig.weapon_mount,"Wrong weapon on the wrist")
		for module in [carried,stowed]:
			for mesh in module.find_children("*","MeshInstance3D",true,false):
				check(((mesh.layers & rig.CARRIED) != 0) == (module == carried),"Carried/stowed mesh visibility mismatch")
	rig.set_wall_dark(wall_was_dark)
	print("hands cabin=",rig.active_cabin," loadout=",rig.active_loadout," grip and return swap checked")

func _run() -> void:
	create_timer(90).timeout.connect(func(): push_error("Flight scene or worker timed out"); quit(2))
	if current_scene==null:
		change_scene_to_file("res://game.tscn")
		await scene_changed
	game=current_scene
	while game.state.is_empty():
		await process_frame
	for cue in ["rifle","saber-on","saber","saber-hit"]:
		check(game.clips.has(cue) and game.clips[cue].get_length()>.25,"Missing or truncated beam audio: "+cue)
	await rifle_pass(false,false)
	await rifle_pass(false,true)
	await rifle_pass(true,true)
	await saber_sweep()
	await rifle_exchange()
	for cabin in 3:
		await relays(cabin)
		await hand_view(cabin,1 if cabin == 1 else 0)
	await saber_sweep()
	await map_colors()
	print("combat regression failures=",failures)
	quit(1 if failures else 0)
