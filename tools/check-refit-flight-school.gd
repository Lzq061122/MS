extends "res://../tools/record-weapon-feedback.gd"

func run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_physics_process(false);g.set_process(false)
	await select("training","station","",0)
	if g.deck.enabled:g.deck.skip()
	if not g.state.lesson is Dictionary:
		push_error("Expected station flight school")
		quit(1)
		return
	var last:=-1
	for i in 800:
		var phase:int=g.state.lesson.completed
		if phase!=last:
			print("SCHOOL ",phase," time=",g.state.time," speed=",g.state.speed," contact=",g.state.fireControl.status," hits=",g.state.hits)
			last=phase
		if phase==5:break
		var control:Dictionary={}
		var commands:Array=[]
		var mouse:=Vector2.ZERO
		match phase:
			0:control.z=1
			2:control.brake=true
			3,4:
				var ref:Basis=g.rig.pilot.global_basis.inverse()
				var from:Vector3=ref*g.rig._vector(g.state.aim)
				var to:Vector3=ref*(g.rig._vector(g.state.target[1])-g.rig.head_sensor.global_position).normalized()
				mouse=Vector2(wrapf(atan2(to.x,-to.z)-atan2(from.x,-from.z),-PI,PI),asin(from.y)-asin(to.y)).limit_length(.35)*150
				if phase==3 and g.state.fireControl.status=="off":commands.append(["lock",null])
				if phase==4:control.trigger=true
		await tick(control,commands,mouse)
	check(int(g.state.lesson.completed)==5 and g.state.hits>=1,"Flight school did not register the locked beacon hit")
	print("SCHOOL result ",g.state.lesson," shots=",g.state.shots," errors=",errors)
	quit(0 if errors.is_empty() else 1)
