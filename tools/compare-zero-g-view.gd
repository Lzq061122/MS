extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty():await process_frame
	g.set_physics_process(false)
	g.set_process(false)
	g._reset()
	while g.configuring:await process_frame
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find("custom")
	g.mode_choice.set_block_signals(false)
	for i in g.maps.size():
		if g.maps[i][0]=="station":g.map_choice.select(i)
	for i in g.foes.size():
		if g.foes[i][0]=="ms":g.opponent_choice.select(i)
	g.arm_choice.select(0)
	g.cabin_choice.select(2)
	g._select_session()
	while g.configuring:await process_frame
	g._start()
	if g.get("deck") and g.deck.enabled:g.deck.skip()
	for i in 28:
		g.bridge.send({"kind":"tick","dt":.05,"control":{"z":0,"hold":true},"commands":[],"mouse":[0,0],"look":false,"shot":false})
		await g.bridge.received
	g.hud.hide()
	g.rig.show()
	var cam:=Camera3D.new()
	cam.near=.16
	cam.far=5500
	cam.fov=58
	cam.cull_mask=2|4|8|16
	g.rig.add_child(cam)
	var pilot:Node3D=g.rig.pilot
	var anchor:=pilot.to_global(Vector3(0,-2.1,0))
	cam.global_position=anchor+pilot.global_basis*Vector3(.18,.44,1).normalized()*41.08
	cam.look_at(anchor-pilot.global_basis.z*25.0-pilot.global_basis.y*4,pilot.global_basis.y)
	cam.make_current()
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(OS.get_environment("REGZ_COMPARE_FRAME"))
	print("FIXED_NATIVE_COMPARISON world=",cam.global_position," fov=",cam.fov," sim=",g.state.time)
	quit()
