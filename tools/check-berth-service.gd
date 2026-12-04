extends SceneTree
# Fixed port-side inspection of the service cart and original structural finishes.
func _initialize():call_deferred("run")
func run():
	var out:=OS.get_environment("GULL_BERTH_STATION")
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty() or g.configuring:await process_frame
	root.mode=Window.MODE_WINDOWED
	root.size=Vector2i(1440,900)
	g.set_process(false);g.set_physics_process(false)
	var deck=g.deck
	deck.set_process(false)
	deck._process(2.2)
	deck._pose_console()
	var saved:Array=[]
	for piece in deck.berth_model.find_children("*","MeshInstance3D",true,false):
		for i in piece.mesh.get_surface_count():
			if piece.get_surface_override_material(i) is ShaderMaterial:
				saved.append([piece,i,piece.get_surface_override_material(i)])
	var raking:DirectionalLight3D=deck.world.get_node("BayRakingLight")
	var lamp:OmniLight3D=deck.world.find_child("FittingWorkLamp",true,false)
	var pressure:=Vector2(raking.shadow_bias,raking.shadow_normal_bias)
	for finish in [false,true]:
		for pair in saved:pair[0].set_surface_override_material(pair[1],pair[2] if finish else null)
		for lighting in [false,true]:
			lamp.visible=lighting
			raking.shadow_bias=pressure.x if lighting else .14
			raking.shadow_normal_bias=pressure.y if lighting else 1.8
			for i in 3:await RenderingServer.frame_post_draw
			var id:String=(("refinished" if lighting else "new-finish-old-light") if finish else ("original-surfaces" if lighting else "old-finish-old-light"))
			root.get_texture().get_image().save_png(out.path_join(id+".png"))
	deck.tablet.hide()
	var mechanic:Node3D=deck.world.get_node("DeckTechnician")
	var inspection_eye:=mechanic.to_global(Vector3(1.85,1.74,-.66))
	var work_point:=mechanic.to_global(Vector3(.17,1.17,.18))
	deck.camera.position=inspection_eye
	deck.camera.look_at(work_point)
	var times:Array=[]
	var sequence:=OS.get_environment("GULL_BERTH_MOVIE")
	for i in 114:
		deck.maintenance_time=.0666667*i
		deck._process(0.)
		deck.camera.position=inspection_eye
		deck.camera.look_at(work_point)
		await RenderingServer.frame_post_draw
		var image=root.get_texture().get_image()
		if i in [0,29,55]:image.save_png(out.path_join("service-%03d.png"%i))
		if not sequence.is_empty():
			image.resize(800,500,Image.INTERPOLATE_BILINEAR)
			image.save_jpg(sequence.path_join("%04d.jpg"%i),.90)
		times.append([i,deck.maintenance_time,str(deck.service_arm.rotation),str(deck.wrench_joint.rotation)])
	var fd=FileAccess.open(out.path_join("maintenance.json"),FileAccess.WRITE)
	fd.store_string(JSON.stringify({"surface_groups":saved.size(),"frames":times}));fd.close()
	g._quit_game()
