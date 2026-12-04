extends "res://../tools/record-weapon-feedback.gd"

func camera_key():
	var e:=InputEventKey.new()
	e.physical_keycode=g.combat_camera_key
	e.pressed=true
	g._input(e)

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	for view in ["cabin","shoulder","tactical","switch"]:
		await select("custom","station","ms",0)
		g.rig.chase_tactical=view!="shoulder"
		if view in ["shoulder","tactical"]:camera_key()
		var impact:=0
		var flash:=0
		var shot_lines:Array=[]
		for i in 450:
			if view=="switch" and i in [14,65]:camera_key()
			await tick({"trigger":true},[["lock",null]] if i==0 else [])
			for e in g.state.fx:
				if e.kind=="surface":impact+=1
				if e.kind=="muzzle" and e.get("owner","")!="enemy":
					flash+=1
					shot_lines.append([e.position,e.direction])
			if g.state.battleResult!="":break
		check(g.state.battleResult=="success",view+" did not finish")
		check(impact>0 and flash>0,"missing real discharge/contact")
		results.append({"view":view,"result":g.state.battleResult,"time":g.state.time,"shots":g.state.shots,"hits":g.state.hits,"surfaces":impact,"outlets":flash,"chase_active":g.rig.chase_active,"shot_lines":shot_lines})
	for row in results:
		check(results[0].shots==row.shots and results[0].hits==row.hits and results[0].time==row.time and results[0].shot_lines==row.shot_lines,"view changed actual muzzle or combat")
	await select("custom","station","ms",1)
	var sources:Array=[]
	for i in 150:
		await tick({},[["lock",null]] if i==0 else [["remote",null]] if i==12 else [])
		for e in g.state.fx:
			if e.get("device")=="浮游光束" and e.kind=="muzzle":sources.append(e.position)
		if i==88:break
	check(sources.size()>=3 and g.state.shots==sources.size(),"no autonomous beams")
	results.append({"view":"autonomous","shots":g.state.shots,"hits":g.state.hits,"points":g.state.drill.playerPoints,"sources":sources,"units":g.state.units})
	await tick({},[["remote",null]])
	for i in 90:await tick({})
	check(g.state.units.all(func(u):return u.phase in ["charging","docked"]),"manual recall failed")
	await select("training","reef","encounter",0)
	camera_key()
	var shed:Array=[]
	var min_clear:=45.
	for i in 1800:
		await tick({"x":1 if i<36 else 0,"brake":i>=56,"trigger":true},[["lock",null]] if i==0 else [])
		min_clear=minf(min_clear,g.state.chaseClear)
		for e in g.state.fx:
			if e.kind=="shed":shed.append(e)
		if g.state.drill.encounter.outcome!="":break
	check(shed.any(func(e):return e.disabled),"no component-disable event")
	var panels:int=g.rig.effects.hidden_panels.size()
	check(panels>0,"no exported armour plate separated on component damage")
	results.append({"view":"reef","minimum_camera_clearance":min_clear,"shed":shed,"detached_panels":panels,"outcome":g.state.drill.encounter.outcome})
	await select("free","reef","",0)
	camera_key()
	var max_roll:=0.
	var shortest:=45.
	for i in 125:
		await tick({"roll":1 if i<70 else 0,"z":1})
		shortest=minf(shortest,g.state.chaseClear)
		max_roll=maxf(max_roll,Vector3.UP.angle_to(g.rig.pilot.global_basis.y))
		check(g.rig.chase_arm<=g.state.chaseClear+.001,"camera clearance")
	results.append({"view":"rolling","max_roll_deg":rad_to_deg(max_roll),"minimum_camera_clearance":shortest})
	check(max_roll>1.0,"no substantial roll")
	await select("free","station","",0)
	camera_key()
	var wall_min:=45.
	var fallback:=false
	for i in 350:
		var here:Vector3=g.rig.pilot.global_position
		var err:=Vector3(-24,2.5,-21)-here
		var vel:=Vector3(float(g.state.velocity[0]),float(g.state.velocity[1]),float(g.state.velocity[2]))
		var control:Vector3=(err*.72).limit_length(8)-vel
		await tick({"x":clampf(control.x,-1,1),"z":clampf(-control.z,-1,1),"hold":true})
		wall_min=minf(wall_min,g.state.chaseClear)
		if g.state.chaseClear<10.0 and not g.rig.chase_active:fallback=true;break
	var recovered:=false
	for i in 240:
		var here:Vector3=g.rig.pilot.global_position
		var vel:=Vector3(float(g.state.velocity[0]),float(g.state.velocity[1]),float(g.state.velocity[2]))
		var ctrl:Vector3=((Vector3(0,2.5,0)-here)*.7).limit_length(8)-vel
		await tick({"x":clampf(ctrl.x,-1,1),"z":clampf(-ctrl.z,-1,1),"hold":true})
		if g.rig.chase_active and g.state.chaseClear>14:
			recovered=true
			break
	check(recovered,"camera did not recover on leaving the station")
	results.append({"view":"station wall approach","minimum_camera_clearance":wall_min,"fallback":fallback,"recovered":recovered})
	check(fallback,"near-wall camera did not retract to cockpit")
	if not output.is_empty():
		var file=FileAccess.open(output.path_join("native-check.json"),FileAccess.WRITE)
		file.store_string(JSON.stringify({"errors":errors,"runs":results},"  "))
	print("DEV-COMBAT ",JSON.stringify(results)," errors=",errors)
	if errors.is_empty():g._quit_game()
	else:quit(1)
