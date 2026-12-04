extends SceneTree

var game
var start:int
var dest:=OS.get_environment("GULL_CAB_EVIDENCE")
var resolution:=OS.get_environment("GULL_BENCH_RESOLUTION")
var rows:Array=[]
var transitions:Array=[]
var stage:="startup"
var last:int
var errors:Array=[]
var touched:Array=[]
var recording_folder:=OS.get_environment("GULL_CYCLE_FRAMES")
var stamps:Array=[]
var record:AudioEffectRecord
var record_start:int
var long_samples:Array=[]
var old_settings:=PackedByteArray()
var had_settings:bool
const DISPLAY_CONF="user://flight_display_v1.cfg"
var high_readied:=false

func _initialize():
	start=Time.get_ticks_usec()
	last=start
	call_deferred("run")

func press(key:int,down:bool)->void:
	var event:=InputEventKey.new()
	event.keycode=key
	event.physical_keycode=key
	event.pressed=down
	Input.parse_input_event(event)
	Input.flush_buffered_events()

func mark(name:String):
	transitions.append([name,(Time.get_ticks_usec()-start)/1000000.,game.state.get("time",0) if game else 0])
	stage=name

func frame():
	await RenderingServer.frame_post_draw
	var now:=Time.get_ticks_usec()
	if game and game.rig and stage!="sustained_flight":
		var vp:RID=root.get_viewport_rid()
		var optics:RID=game.rig.surround.get_viewport_rid()
		rows.append([stage,(now-start)/1000000.,(now-last)/1000.,
			RenderingServer.viewport_get_measured_render_time_cpu(vp),RenderingServer.viewport_get_measured_render_time_gpu(vp),
			RenderingServer.viewport_get_measured_render_time_cpu(optics),RenderingServer.viewport_get_measured_render_time_gpu(optics),
			Performance.get_monitor(Performance.MEMORY_STATIC),RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED),
			game.state.get("time",0)])
	last=now
	if record and record.is_recording_active():
		var clock:float=(now-record_start)/1000000.
		if stamps.is_empty() or clock-float(stamps.back())>=.094:
			root.get_texture().get_image().save_jpg(recording_folder.path_join("%04d.jpg"%stamps.size()),.91)
			stamps.append(clock)

func delay(seconds:float):
	var until:=Time.get_ticks_msec()+roundi(seconds*1000.)
	while Time.get_ticks_msec()<until:await frame()

func await_result(test:Callable,max_seconds:float,label:String)->bool:
	var until:=Time.get_ticks_msec()+roundi(max_seconds*1000.)
	while not test.call() and Time.get_ticks_msec()<until:await frame()
	if not test.call():
		errors.append(label)
		return false
	return true

func button_named(parent:Node,text:String)->BaseButton:
	for n in parent.find_children("*","BaseButton",true,false):
		if n is BaseButton and n.text==text:return n
	return null

func option_named(parent:Node,label:String)->OptionButton:
	for n in parent.find_children("*","Label",true,false):
		if n.text==label and n.get_parent() is HBoxContainer:
			for sib in n.get_parent().get_children():
				if sib is OptionButton:return sib
	return null

func run():
	root.unfocusable=true
	had_settings=FileAccess.file_exists(DISPLAY_CONF)
	if had_settings:old_settings=FileAccess.get_file_as_bytes(DISPLAY_CONF)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(),true)
	RenderingServer.viewport_set_measure_render_time(game.rig.surround.get_viewport_rid(),true)
	if not await await_result(func():return not game.state.is_empty(),20,"first worker frame"):finish();return
	mark("hangar_ready")
	await await_result(func():return game.deck.powered,3,"tablet powered")
	var settings:=button_named(game.menu,"驾驶与显示设置")
	if settings==null:settings=button_named(game.deck,"驾驶与显示设置")
	# The tablet reparents its actual interface. Search the full scene when the UI is on the device.
	if settings==null:settings=button_named(game,"驾驶与显示设置")
	if settings==null:errors.append("settings action missing");finish();return
	settings.pressed.emit()
	if not game.settings_page.visible:errors.append("settings did not open")
	var size_option:=option_named(game.settings_page,"窗口分辨率")
	var quality:=option_named(game.settings_page,"画质预设")
	var scale_option:=option_named(game.settings_page,"三维渲染比例")
	var big:=button_named(game.settings_page,"大字仪表")
	if not size_option or not quality or not scale_option or not big:errors.append("display controls absent");finish();return
	var setting_pairs:=[[quality,2],[size_option,3 if resolution.begins_with("4k") else 1],[scale_option,1 if resolution.ends_with("67") else 3]]
	for selection in setting_pairs:
		selection[0].select(selection[1])
		selection[0].item_selected.emit(selection[1])
	var ui:=option_named(game.settings_page,"界面缩放")
	var prior_ui:=ui.selected
	ui.select(2)
	ui.item_selected.emit(2)
	await delay(.12)
	var tablet_size:Vector2=game.deck.panel_view.get_visible_rect().size
	if not tablet_size.is_equal_approx(Vector2(400,469)):errors.append("tablet UI did not scale")
	var back:BaseButton=game.history_button
	var uv:Vector2=back.get_global_rect().get_center()/tablet_size
	var glass:Vector3=game.deck.screen.to_global(Vector3((uv.x-.5)*game.deck.SCREEN_SIZE.x,(.5-uv.y)*game.deck.SCREEN_SIZE.y,0))
	var pointer:Vector2=game.deck.camera.unproject_position(glass)*game.deck.size/Vector2(game.deck.scene_view.size)
	for down in [true,false]:
		var mouse:=InputEventMouseButton.new()
		mouse.button_index=MOUSE_BUTTON_LEFT
		mouse.position=pointer
		mouse.global_position=pointer
		mouse.pressed=down
		game.deck._gui_input(mouse)
	await delay(.06)
	if game.terminal_page!="home":errors.append("150% physical tablet hit missed back")
	settings.pressed.emit()
	ui.select(prior_ui)
	ui.item_selected.emit(prior_ui)
	var was_big:bool=big.button_pressed
	big.button_pressed=not was_big
	if game.rig.large_type==was_big:errors.append("large text did not apply")
	big.button_pressed=was_big
	high_readied=true
	if not recording_folder.is_empty():
		await frame()
		game.sound=true
		record=AudioEffectRecord.new()
		AudioServer.add_bus_effect(0,record)
		record_start=Time.get_ticks_usec()
		record.set_recording_active(true)
	await delay(.85 if record else .25)
	mark("settings_applied")
	root.get_texture().get_image().save_jpg(dest.path_join("settings-"+resolution+".jpg"),.87)
	last=Time.get_ticks_usec()
	game._terminal_select("sortie")
	game.mode_choice.set_block_signals(true)
	game.mode_choice.current_tab=game.MODES.find("custom")
	game.mode_choice.set_block_signals(false)
	game.wing_choice.set_pressed_no_signal(true)
	for i in game.maps.size():
		if game.maps[i][0]=="station":game.map_choice.select(i)
	for i in game.foes.size():
		if game.foes[i][0]=="ms":game.opponent_choice.select(i)
	game.cabin_choice.select(2)
	mark("load_sortie")
	game._select_session()
	if not await await_result(func():return not game.configuring,8,"configured sortie"):finish();return
	mark("board")
	game.start_button.pressed.emit()
	if not await await_result(func():return game.started and game.running and not game.deck.enabled,6,"boarding completed"):finish();return
	touched.append(game.sortie_id)
	mark("cruise")
	press(KEY_W,true)
	await delay(.8)
	press(KEY_W,false)
	press(KEY_I,true)
	await delay(.34)
	if game.rig.inspection_weight<.95:errors.append("I key failed to inspect the weapon")
	press(KEY_I,false)
	await delay(.31)
	if game.rig.inspection_weight>.05:errors.append("I release did not restore optics")
	press(KEY_X,true)
	await delay(.55)
	press(KEY_X,false)
	press(KEY_L,true)
	press(KEY_L,false)
	await delay(2.4)
	mark("firing")
	var click:=InputEventMouseButton.new()
	click.button_index=MOUSE_BUTTON_LEFT
	click.pressed=true
	Input.parse_input_event(click)
	Input.flush_buffered_events()
	await delay(.22)
	click.pressed=false
	Input.parse_input_event(click)
	Input.flush_buffered_events()
	await delay(.8)
	root.get_texture().get_image().save_jpg(dest.path_join("sortie-"+resolution+".jpg"),.9)
	last=Time.get_ticks_usec()
	if game.state.shots<1:errors.append("no live shot")
	mark("withdraw")
	press(KEY_F4,true)
	press(KEY_F4,false)
	if not await await_result(func():return not game.sortie_report.is_empty(),4,"sortie report"):finish();return
	mark("retry")
	game.retry_button.pressed.emit()
	if not await await_result(func():return game.started and game.running and not game.deck.enabled,7,"retry launch"):finish();return
	touched.append(game.sortie_id)
	mark("second_sortie")
	await delay(.88)
	press(KEY_F4,true)
	press(KEY_F4,false)
	if not await await_result(func():return not game.sortie_report.is_empty(),4,"second report"):finish();return
	mark("return")
	game.service_button.pressed.emit()
	if not await await_result(func():return not game.started and not game.configuring and game.deck.powered,6,"serviced return"):finish();return
	mark("hangar_restored")
	if game.state.sortie.fuel<99:errors.append("service fuel")
	var sustained:=OS.get_environment("GULL_STEADY_SECONDS").to_int()
	if sustained>0:await steady_flight(sustained)
	finish()

func steady_flight(seconds:int)->void:
	game._terminal_select("sortie")
	game.mode_choice.current_tab=game.MODES.find("free")
	if not await await_result(func():return not game.configuring,8,"free flight configuration"):return
	game.start_button.pressed.emit()
	if not await await_result(func():return game.started and game.running and not game.deck.enabled,6,"free flight boarding"):return
	touched.append(game.sortie_id)
	mark("sustained_flight")
	for i in seconds:
		var start_tick:=Time.get_ticks_usec()
		var phase:=i%10
		var key:int=KEY_W if phase<2 else KEY_A if phase>=3 and phase<5 else KEY_X if phase>=6 and phase<9 else 0
		if key:press(key,true)
		var intervals:Array[float]=[]
		var previous:=start_tick
		while Time.get_ticks_usec()-start_tick<1000000:
			await frame()
			var now:=Time.get_ticks_usec()
			intervals.append((now-previous)/1000.)
			previous=now
		if key:press(key,false)
		intervals.sort()
		long_samples.append([i+1,game.state.time,game.state.speed,intervals.size(),intervals[ceili(intervals.size()*.99)-1],intervals.back(),Performance.get_monitor(Performance.MEMORY_STATIC),RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)])
		if not game.running:errors.append("free flight interrupted");return
	press(KEY_P,true)
	press(KEY_P,false)
	if not await await_result(func():return not game.running and game.reset_button.is_visible_in_tree(),3,"free flight pause menu"):return
	game.reset_button.pressed.emit()
	if not await await_result(func():return not game.sortie_report.is_empty(),4,"sustained sortie report"):return
	game.service_button.pressed.emit()
	await await_result(func():return not game.started and game.deck.powered,8,"sustained return")
	mark("sustained_return")

func finish():
	if record:
		record.set_recording_active(false)
		var audio:=record.get_recording()
		if audio:audio.save_to_wav(dest.path_join("display-audio.wav"))
		var clock_file:=FileAccess.open(dest.path_join("display-video.json"),FileAccess.WRITE)
		clock_file.store_string(JSON.stringify({"seconds":(Time.get_ticks_usec()-record_start)/1000000.,"frame_times":stamps}))
		clock_file.close()
	var viewport_pixels:=root.get_texture().get_size()
	var f=FileAccess.open(dest.path_join("cycle-"+resolution+".json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"gpu":RenderingServer.get_video_adapter_name(),"run":resolution,"size":[viewport_pixels.x,viewport_pixels.y],
		"sensor":[game.rig.surround.size.x,game.rig.surround.size.y],"ratio":game.rig.scene_scale,
		"msaa":root.msaa_3d,"settings_via_terminal":high_readied,"columns":["phase","wall_s","frame_ms","root_cpu_ms","root_gpu_ms","optics_cpu_ms","optics_gpu_ms","engine_static_bytes","graphics_bytes","simulation_s"],
		"transitions":transitions,"errors":errors,"steady_columns":["wall_bucket_1s","simulation_s","speed_m_s","draw_count","p99_ms","peak_ms","engine_static_bytes","graphics_bytes"],"steady":long_samples,"assembly_ms":game.rig.sortie_assets.timings if "sortie_assets" in game.rig else [],"rows":rows}))
	f.close()
	for id in touched:
		var path:String=game.HISTORY_DIR+"/"+id+".json"
		if FileAccess.file_exists(path):
			var row=JSON.parse_string(FileAccess.get_file_as_string(path))
			if row is Dictionary and row.id==id:DirAccess.remove_absolute(path)
	if had_settings:
		var cfg=FileAccess.open(DISPLAY_CONF,FileAccess.WRITE)
		cfg.store_buffer(old_settings)
		cfg.close()
	elif high_readied:
		DirAccess.remove_absolute(DISPLAY_CONF)
	print("DISPLAY CYCLE ",resolution," ",transitions," errors ",errors)
	quit(0 if errors.is_empty() else 1)
