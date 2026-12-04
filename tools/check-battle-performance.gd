extends SceneTree
# Normal native game loop and physical input. A sortie ends only at a genuine battle result.
var game
var start:int
var last:int
var stage:="startup"
var dest:=OS.get_environment("GULL_BATTLE_DIR")
var label:=OS.get_environment("GULL_BATTLE_CASE")
var rows:Array=[]
var phases:Array=[]
var fights:Array=[]
var errors:Array=[]
var created:Array=[]
var start_utc:float
var timeline:Array=[]
var phase_origin:=0
var first_shot:=false

class TraceSink extends Node:
	var log_event:Callable
	func stamp(event:String):
		log_event.call(event)

func stamp(event:String):
	if stage.begins_with("battle") and first_shot and not event.begins_with("action."):return
	timeline.append([Time.get_ticks_usec()-start,event])

func render_phase(event:String):
	if stage in ["startup","load"] or stage.begins_with("board") and Time.get_ticks_usec()-phase_origin<550000:
		stamp(event)

func click_tablet(target:Control):
	var pos:Vector2=game.deck.screen_point(target.get_global_rect().get_center())
	var move:=InputEventMouseMotion.new()
	move.position=pos; move.global_position=pos
	root.push_input(move,true)
	for down in [true,false]:
		var event:=InputEventMouseButton.new()
		event.button_index=MOUSE_BUTTON_LEFT;event.position=pos;event.global_position=pos;event.pressed=down
		root.push_input(event,true)

func _initialize():
	start=Time.get_ticks_usec();last=start
	start_utc=Time.get_unix_time_from_system()
	call_deferred("go")

func mark(name:String):
	stage=name
	phase_origin=Time.get_ticks_usec()
	stamp("phase."+name)
	phases.append([stage,(Time.get_ticks_usec()-start)*.000001,Time.get_unix_time_from_system()])

func frame():
	await RenderingServer.frame_post_draw
	var now:=Time.get_ticks_usec()
	if game and game.rig:
		var a:RID=root.get_viewport_rid()
		var b:RID=game.rig.surround.get_viewport_rid()
		rows.append([stage,(now-start)*.000001,(now-last)*.001,RenderingServer.viewport_get_measured_render_time_cpu(a),RenderingServer.viewport_get_measured_render_time_gpu(a),RenderingServer.viewport_get_measured_render_time_cpu(b),RenderingServer.viewport_get_measured_render_time_gpu(b),Performance.get_monitor(Performance.MEMORY_STATIC),RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)])
	last=now

func until(check:Callable,limit:float,message:String)->bool:
	var end:=Time.get_ticks_msec()+roundi(limit*1000.)
	while not check.call() and Time.get_ticks_msec()<end:await frame()
	if not check.call():errors.append(message)
	return check.call()

func key(code:int,down:bool):
	var e:=InputEventKey.new()
	e.keycode=code;e.physical_keycode=code;e.pressed=down
	Input.parse_input_event(e);Input.flush_buffered_events()

func trigger(down:bool):
	var e:=InputEventMouseButton.new()
	e.button_index=MOUSE_BUTTON_LEFT;e.pressed=down
	Input.parse_input_event(e);Input.flush_buffered_events()

func go():
	DirAccess.make_dir_recursive_absolute(dest)
	var tap:=TraceSink.new()
	tap.log_event=stamp
	root.add_child(tap)
	tap.add_to_group("flight_trace")
	RenderingServer.frame_pre_draw.connect(render_phase.bind("render.before"))
	RenderingServer.frame_post_draw.connect(render_phase.bind("render.after"))
	process_frame.connect(render_phase.bind("script.before"))
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	var options=preload("res://flight_settings.gd")
	var cfg=options.DEFAULTS.duplicate()
	cfg.merge({"size":0 if label=="smoke" else 3,"scale":1 if "67" in label else 3,"quality":2,"msaa":2,"filter":2,"window":0},true)
	options.apply(game,cfg)
	root.unfocusable=true
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(),true)
	RenderingServer.viewport_set_measure_render_time(game.rig.surround.get_viewport_rid(),true)
	if not await until(func():return not game.state.is_empty() and game.deck.powered,18,"initial flight worker or terminal"):finish();return
	mark("hangar")
	var sortie_button:BaseButton
	for item in game.hangar_panel.find_children("*","BaseButton",true,false):
		if item.visible and item.is_visible_in_tree() and item.text=="任务调度":sortie_button=item
	if sortie_button:
		click_tablet(sortie_button)
		if not await until(func():return game.terminal_page=="sortie",2,"projected tablet sortie"):finish();return
	else:
		errors.append("projected sortie control absent");finish();return
	for i in 15:await frame()
	game.mode_choice.set_block_signals(true)
	game.mode_choice.current_tab=game.MODES.find("custom")
	game.mode_choice.set_block_signals(false)
	for i in game.maps.size():
		if game.maps[i][0]=="reef":game.map_choice.select(i)
	for i in game.foes.size():
		if game.foes[i][0]=="ms":game.opponent_choice.select(i)
	game.wing_choice.set_pressed_no_signal(true)
	game.cabin_choice.select(2)
	game.arm_choice.select(0)
	mark("load")
	game._select_session()
	if not await until(func():return not game.configuring,15,"sortie configuration"):finish();return
	var count:=1 if label=="smoke" else 3
	for i in count:
		mark("board"+str(i+1))
		if i==0:click_tablet(game.start_button)
		else:game.retry_button.pressed.emit()
		if not await until(func():return game.started and game.running and not game.deck.enabled,8,"board or retry"):finish();return
		created.append(game.sortie_id)
		first_shot=false
		mark("battle"+str(i+1))
		key(KEY_L,true);key(KEY_L,false)
		stamp("action.trigger")
		trigger(true)
		var combat_start:=Time.get_ticks_usec()
		var minimum_hull:=100.
		while game.sortie_report.is_empty() and (Time.get_ticks_usec()-combat_start)<75000000:
			await frame()
			if not first_shot and game.state.shots>0:
				stamp("action.first_shot")
				first_shot=true
			if game.state.get("sortie") is Dictionary:minimum_hull=minf(minimum_hull,game.state.sortie.hull)
		trigger(false)
		fights.append({"result":game.state.battleResult,"seconds":game.state.time,"wall_s":(Time.get_ticks_usec()-combat_start)*.000001,"shots":game.state.shots,"hits":game.state.hits,"hull_min":minimum_hull,"outcome":game.sortie_report.get("outcome",""),"resolution":[root.size.x,root.size.y],"optics":[game.rig.surround.size.x,game.rig.surround.size.y],"aa":root.msaa_3d,"ratio":game.rig.scene_scale})
		if game.sortie_report.is_empty() or game.state.battleResult not in ["success","failure","draw"] or game.state.shots<1:
			errors.append("no completed live battle");finish();return
		mark("report"+str(i+1))
		await frame()
	mark("return")
	game.service_button.pressed.emit()
	if not await until(func():return not game.started and not game.configuring and game.deck.powered,8,"serviced return"):finish();return
	mark("ready")
	finish()

func finish():
	var f=FileAccess.open(dest.path_join(label+"-engine.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"label":label,"start_utc":start_utc,"gpu":RenderingServer.get_video_adapter_name(),"driver":RenderingServer.get_current_rendering_driver_name(),"screen_hz":DisplayServer.screen_get_refresh_rate(),"phases":phases,"timeline_us":timeline,"first_view_steps":game.rig.first_draw.timings if "first_draw" in game.rig else [],"model_timings_ms":game.rig.sortie_assets.timings,"fights":fights,"errors":errors,"columns":["phase","sec","wall_ms","main_cpu_ms","main_gpu_ms","sensor_cpu_ms","sensor_gpu_ms","engine_static_bytes","graphics_bytes"],"rows":rows}))
	f.close()
	if game:
		for id in created:
			var path:String=game.HISTORY_DIR+"/"+id+".json"
			if FileAccess.file_exists(path):
				var row=JSON.parse_string(FileAccess.get_file_as_string(path))
				if row is Dictionary and row.id==id:DirAccess.remove_absolute(path)
	print("FULL BATTLE ",label," ",fights," ",errors)
	quit(0 if errors.is_empty() else 1)
