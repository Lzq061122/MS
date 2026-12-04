extends "res://../tools/record-weapon-feedback.gd"

# Godot inspection camera around the complete normally assembled weapon, including its active carousel.
func visible_surfaces(source:Node3D,dest:Node3D,space:Transform3D)->Node3D:
	var copy:=Node3D.new()
	dest.add_child(copy)
	for real in source.find_children("*","MeshInstance3D",true,false):
		if real.mesh==null or not real.is_visible_in_tree():continue
		var panel:=MeshInstance3D.new()
		panel.mesh=real.mesh
		panel.material_override=real.material_override
		for i in real.mesh.get_surface_count():
			var override=real.get_surface_override_material(i)
			if override:panel.set_surface_override_material(i,override)
		copy.add_child(panel)
		panel.transform=space*real.global_transform
	return copy

func closeup(id:String):
	await select("custom","station","ma",1)
	if g.deck.enabled:g.deck.skip()
	if id=="bazooka":
		for i in 56:await tick({},[["slot",1]] if i==0 else [])
	for i in 46:await tick({"hold":true},[["grip",null]] if i==0 and not g.state.grip else [])
	var model:Node3D=g.rig._named("hull-remote",g.rig.hull_nodes,"module-"+id)
	var viewport:=SubViewport.new()
	viewport.size=Vector2i(1440,900)
	viewport.own_world_3d=true
	viewport.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var room:=Node3D.new()
	viewport.add_child(room)
	var instance:Node3D=visible_surfaces(model,room,model.global_transform.affine_inverse())
	var env:=Environment.new()
	env.background_mode=Environment.BG_COLOR
	env.background_color=Color("#253340")
	env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color=Color("#afc7d6")
	env.ambient_light_energy=.48
	var worldenv:=WorldEnvironment.new()
	worldenv.environment=env
	room.add_child(worldenv)
	var key_light:=DirectionalLight3D.new()
	room.add_child(key_light)
	key_light.rotation_degrees=Vector3(-38,-34,0)
	key_light.light_color=Color("#fff0dd")
	key_light.light_energy=1.5
	key_light.shadow_enabled=true
	var rim:=DirectionalLight3D.new()
	room.add_child(rim)
	rim.rotation_degrees=Vector3(-20,137,0)
	rim.light_color=Color("#adc6dc")
	rim.light_energy=1.0
	var cam:=Camera3D.new()
	room.add_child(cam)
	cam.projection=Camera3D.PROJECTION_ORTHOGONAL
	var center:=Vector3(0,.10,-.31) if id=="rifle" else Vector3(0,.14,-.18)
	for label in ["profile","outlet","carousel" if id=="rifle" else "rear-saddle"]:
		var focal:=center
		var ray:=Vector3(1,.24,-.36)
		cam.size=3.85 if id=="rifle" else 4.4
		if label=="outlet":
			focal=Vector3(0,.14,-2.36)
			ray=Vector3(.7,.44,-1.0)
			cam.size=2.45 if id=="rifle" else 2.8
		elif label!="profile":
			focal=Vector3(-.15,-.20,-.74) if id=="rifle" else Vector3(.04,.05,2.47)
			ray=Vector3(-1,-.43,-.45) if id=="rifle" else Vector3(.7,.25,1)
			cam.size=2.55
		cam.position=focal+ray.normalized()*9.0
		cam.look_at(focal)
		await process_frame
		await RenderingServer.frame_post_draw
		viewport.get_texture().get_image().save_png(output.path_join(id+"-"+label+".png"))
	instance.hide()
	visible_surfaces(g.rig.hull_instance,room,Transform3D.IDENTITY)
	var holding:Vector3=g.rig.primary_handle.global_position.lerp(g.rig.support_handle.global_position,.50)
	var where:Vector3=g.rig.pilot.global_basis*Vector3(1.0,.42,-1.0)
	cam.position=holding+where.normalized()*16
	cam.look_at(holding,g.rig.pilot.global_basis.y)
	cam.size=5.1
	await process_frame
	await RenderingServer.frame_post_draw
	viewport.get_texture().get_image().save_png(output.path_join(id+"-in-hands.png"))
	print("WEAPON HAND ",id," engaged=",g.state.grip," separation=",g.rig.primary_handle.global_position.distance_to(g.rig.support_handle.global_position))
	viewport.queue_free()
	await process_frame

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	await closeup("rifle")
	await closeup("bazooka")
	g._quit_game()
