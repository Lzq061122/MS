extends "../tools/check-battle-performance.gd"
# Engineering captures use the same full-size render targets and vary one feature for one first draw.
var driver_samples:Array=[]

func render_phase(event:String):
	super.render_phase(event)
	if event=="render.after":
		driver_samples.append([Time.get_ticks_usec()-start,Engine.get_frames_drawn(),stage,
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_BUFFER_MEM_USED),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW)])

func go():
	var option:=OS.get_environment("GULL_DRAW_ISOLATION")
	if option.is_empty():push_error("Missing GULL_DRAW_ISOLATION");quit(1);return
	var tap:=TraceSink.new()
	tap.log_event=stamp
	root.add_child(tap)
	tap.add_to_group("flight_trace")
	RenderingServer.frame_pre_draw.connect(render_phase.bind("render.before"))
	RenderingServer.frame_post_draw.connect(render_phase.bind("render.after"))
	process_frame.connect(render_phase.bind("script.before"))
	DirAccess.make_dir_recursive_absolute(dest)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	var settings=preload("res://flight_settings.gd")
	var cfg:Dictionary=settings.DEFAULTS.duplicate()
	cfg.merge({"size":3,"scale":3,"quality":2,"msaa":2,"filter":2,"window":0},true)
	settings.apply(game,cfg)
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(),true)
	RenderingServer.viewport_set_measure_render_time(game.rig.surround.get_viewport_rid(),true)
	if not await until(func():return not game.state.is_empty() and game.deck.powered,18,"terminal"):finish();return
	game._terminal_select("sortie")
	game.mode_choice.set_block_signals(true)
	game.mode_choice.current_tab=game.MODES.find("custom")
	game.mode_choice.set_block_signals(false)
	for i in game.maps.size():
		if game.maps[i][0]=="reef":game.map_choice.select(i)
	for i in game.foes.size():
		if game.foes[i][0]=="ms":game.opponent_choice.select(i)
	game.cabin_choice.select(2);game.wing_choice.set_pressed_no_signal(true)
	mark("load")
	game._select_session()
	while game.configuring:await frame()
	if option in ["separate","tiny","station_only"]:
		game.set_process(false)
		game.rig.show()
		game.rig.camera.cull_mask=game.rig.INTERIOR if option=="station_only" else 0
		game.rig.surround.size=Vector2i(64,64) if option=="tiny" else Vector2i(3840,2160)
		game.rig.surround_eye.cull_mask=game.rig.EXTERIOR | game.rig.AIRFRAME if option=="tiny" else 0
		game.rig.surround.render_target_update_mode=SubViewport.UPDATE_DISABLED if option=="station_only" else SubViewport.UPDATE_ONCE
		mark("warm")
		for i in 3:await frame()
		game.rig.camera.cull_mask=game.rig.INTERIOR
		game.rig.surround_eye.cull_mask=game.rig.EXTERIOR | game.rig.AIRFRAME
		game.set_process(true)
	mark("board1")
	print("GL first frame before board ",Engine.get_frames_drawn())
	game._start()
	match option:
		"no_geometry":
			game.rig.camera.cull_mask=0
			game.rig.surround_eye.cull_mask=0
		"no_shadow":
			game.rig.sun.shadow_enabled=false
		"no_exterior":
			game.rig.surround_eye.cull_mask=0
		"no_station":
			game.rig.camera.cull_mask=0
		"no_sensor_3d":
			game.rig.surround.disable_3d=true
		"no_msaa":
			game.rig.surround.msaa_3d=Viewport.MSAA_DISABLED
			root.msaa_3d=Viewport.MSAA_DISABLED
	if "first_draw" in game.rig:
		if not await until(func():return not game.deck.enabled,8,"boarding completed"):finish();return
	else:
		for i in 30:await frame()
	mark("ready")
	var snapshot:=OS.get_environment("GULL_BACKGROUND_IMAGE")
	if not snapshot.is_empty() and DisplayServer.get_name()!="headless":
		var rendered:=root.get_texture().get_image()
		if rendered and not rendered.is_empty():rendered.save_png(snapshot)
	print("GL frame after sample ",Engine.get_frames_drawn())
	var log=FileAccess.open(dest.path_join(label+"-driver.json"),FileAccess.WRITE)
	log.store_string(JSON.stringify({"columns":["elapsed_us","draw_id","phase","texture_bytes","buffer_bytes","draw_calls","mesh_pipeline_total","surface_pipeline_total","draw_pipeline_total"],"frames":driver_samples}))
	log.close()
	finish()
