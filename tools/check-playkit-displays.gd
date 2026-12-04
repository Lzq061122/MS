extends SceneTree
# May be invoked as an external absolute --script from the unpacked Play.cmd.
func _initialize():call_deferred("run")
func run():
	var dest:=OS.get_environment("GULL_PACK_ACCEPT")
	var mode=RenderingServer.get_current_rendering_method()
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty() or g.configuring:await process_frame
	root.mode=Window.MODE_WINDOWED;root.size=Vector2i(1440,900)
	var result={"method":mode,"driver":RenderingServer.get_current_rendering_driver_name(),"adapter":RenderingServer.get_video_adapter_name(),"hangar":g.deck.enabled,"build_files":{}}
	for name in ["generated/hull-close.glb","art/crew_glove_left.glb","panorama.gdshader"]:
		result.build_files[name]=FileAccess.get_sha256("res://"+name)
	g.cabin_choice.select(2)
	g._select_session()
	while g.configuring:await process_frame
	g._start()
	if g.deck.enabled:g.deck.skip()
	g.rig.show();g.menu.hide();g.hud.show()
	for i in 12:await RenderingServer.frame_post_draw
	var st=g.rig.service_station
	result["station_ready"]=st!=null and st.gloves.size()==2 and st.screens.size()==3
	result["started"]=g.started
	result["worker_s"]=g.state.time
	result["first_person"]=g.rig.camera.current
	root.get_texture().get_image().save_png(dest.path_join("package-"+mode+".png"))
	var note=FileAccess.open(dest.path_join("package-"+mode+".json"),FileAccess.WRITE)
	note.store_string(JSON.stringify(result,"  "));note.close()
	g._quit_game()
