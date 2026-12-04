extends SceneTree

var g
var dest:=OS.get_environment("GULL_CAB_EVIDENCE")
var shots:=0
var max_error:=0.
var best_touch:=-1.
var previous:={}
var run_time:=0.
var metrics:Array=[]
var rec:AudioEffectRecord
var frame_times:Array=[]
var movie_path:=OS.get_environment("GULL_CAB_FRAMES")

func _initialize():call_deferred("run")

func tick(control:Dictionary={},cmd:Array=[],look:=false,motion:=Vector2.ZERO):
	var input={"x":0,"y":0,"z":0,"roll":0,"hold":false,"shield":false,"trigger":false,"align":false,"brake":false,"boost":false}
	input.merge(control,true)
	g.bridge.send({"kind":"tick","dt":.10,"control":input,"commands":cmd,"mouse":[motion.x,motion.y],"look":look,"shot":false})
	await g.bridge.received
	g.rig.update_displays(.1,false,false)
	g.hud.queue_redraw()

func capture(id:String):
	for j in 3:await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(dest.path_join(id+".png"))
	print("SHOT ",id," ",g.state.time)

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	var deadline:=Time.get_ticks_msec()+20000
	while g.state.is_empty():
		await process_frame
		if Time.get_ticks_msec()>deadline:
			push_error("Missing worker state")
			quit(1)
			return
	g.set_process(false)
	g.set_physics_process(false)
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find("custom")
	g.mode_choice.set_block_signals(false)
	g.wing_choice.set_pressed_no_signal(true)
	for i in g.maps.size():
		if g.maps[i][0]=="station":g.map_choice.select(i)
	for i in g.foes.size():
		if g.foes[i][0]=="ms":g.opponent_choice.select(i)
	g.cabin_choice.select(2)
	g._select_session()
	while g.configuring:await process_frame
	g._start()
	if "deck" in g and g.deck!=null:
		g.deck.stow()
	g.rig.camera.make_current()
	g.rig.show()
	g.menu.hide()
	g.hud.show()
	var opts:=OS.get_environment("GULL_CAB_BENCH")
	if opts!="":
		await benchmark(opts)
		quit()
		return
	var viewport:Viewport=root
	var old=g.rig.legacy_panorama
	g.rig.legacy_panorama=true
	g.rig.active_cabin=""
	await tick()
	await capture("original")
	g.rig.legacy_panorama=false
	g.rig.active_cabin=""
	g.rig.current_sortie=""
	await tick()
	await capture("startup")
	var old_gain=g.sound
	g.sound=true
	rec=AudioEffectRecord.new()
	AudioServer.add_bus_effect(0,rec)
	rec.set_recording_active(true)
	var begin:=Time.get_ticks_usec()
	var fired:=false
	var swapped:=false
	var damaged:=false
	for i in 120:
		var cmd:Array=[]
		if i==3:cmd.append(["wing","cover"])
		if i==11:cmd.append(["lock",null])
		if i==35:cmd.append(["slot",1])
		if i==60:cmd.append(["slot",0])
		var mv:=Vector2.ZERO
		var looking:=i in [43,44,45,46,75,76,77]
		if looking:mv=Vector2(70,42) if i<50 else Vector2(-90,20)
		await tick({"z":int(i>8 and i<19),"brake":i>19 and i<32,"trigger":i in [20,28],"roll":int(i>=84 and i<91)},cmd,looking,mv)
		g._set_loop("cabin",.13)
		g._set_loop("rocket",g.state.thrust*.35)
		var station=g.rig.service_station
		for e in station.arm_errors.values():max_error=maxf(max_error,e)
		if station.active_touch_error>=0:best_touch=station.active_touch_error if best_touch<0 else minf(best_touch,station.active_touch_error)
		metrics.append({"game_s":g.state.time,"hull":g.state.sortie.hull,"event":station.task,"contact_m":station.active_touch_error,"bone_error":station.arm_errors.duplicate(),"weapon":g.state.weapon,"shots":g.state.shots,"sounds":g.state.sounds,"instrument":g.state.cockpitInstruments})
		if i==18:await capture("normal")
		if i==39:await capture("exchange")
		if i==46:await capture("look")
		if not damaged and g.state.sortie.hull<100:await capture("damage");damaged=true
		if i==105:await capture("flight")
		await RenderingServer.frame_post_draw
		if movie_path!="":
			var time:float=(Time.get_ticks_usec()-begin)/1000000.
			root.get_texture().get_image().save_jpg(movie_path.path_join("%04d.jpg"%i),.91)
			frame_times.append(time)
		await create_timer(.055).timeout
	rec.set_recording_active(false)
	var sound=rec.get_recording()
	if sound:sound.save_to_wav(dest.path_join("station-audio.wav"))
	var f=FileAccess.open(dest.path_join("station-run.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"max_bone_error_m":max_error,"best_touch_m":best_touch,"damage":damaged,"frame_times":frame_times,"seconds":(Time.get_ticks_usec()-begin)/1000000.,"samples":metrics}))
	f.close()
	print("RUN hull=",g.state.sortie.hull," bone=",max_error," touch=",best_touch)
	g._stop_audio()
	quit(0 if max_error<.003 and best_touch>=0 and best_touch<.003 else 1)

func benchmark(opts:String):
	var settings=opts.split(",")
	var width:=int(settings[0])
	var height:=int(settings[1])
	var ratio:=float(settings[2])
	var legacy:=bool(int(settings[3]))
	root.mode=Window.MODE_WINDOWED
	root.size=Vector2i(width,height)
	var original:bool=not ("service_station" in g.rig)
	var prefix:String="baseline-" if original else "bench-"
	if original:
		g.rig.surround.scaling_3d_scale=ratio
	else:
		g.rig.scene_scale=ratio
		g.rig.legacy_panorama=legacy
	root.scaling_3d_scale=ratio
	g.rig.active_cabin=""
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(),true)
	RenderingServer.viewport_set_measure_render_time(g.rig.surround.get_viewport_rid(),true)
	var rows:Array=[]
	# Tick the normal worker asynchronously; sampling a frame must never wait for a worker reply.
	var last:=Time.get_ticks_usec()
	var debt:=0.
	var busy:=[false]
	g.bridge.received.connect(func(_packet):busy[0]=false)
	for i in 1800:
		await RenderingServer.frame_post_draw
		var now:=Time.get_ticks_usec()
		var dt:float=(now-last)/1000000.
		last=now
		debt=minf(debt+dt,.16)
		if not busy[0] and debt>.008:
			busy[0]=g.bridge.send({"kind":"tick","dt":debt,"control":{"x":0,"y":0,"z":0,"roll":0,"trigger":false},"commands":[],"mouse":[0,0],"look":false,"shot":false})
			if busy[0]:debt=0.
		g.rig.update_displays(dt,false,false)
		g.hud.queue_redraw()
		if i>=150:
			rows.append([dt*1000.,RenderingServer.viewport_get_measured_render_time_cpu(root.get_viewport_rid()),RenderingServer.viewport_get_measured_render_time_gpu(root.get_viewport_rid()),RenderingServer.viewport_get_measured_render_time_cpu(g.rig.surround.get_viewport_rid()),RenderingServer.viewport_get_measured_render_time_gpu(g.rig.surround.get_viewport_rid()),Performance.get_monitor(Performance.MEMORY_STATIC),RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)])
	root.get_texture().get_image().save_jpg(dest.path_join(prefix+opts+".jpg"),.85)
	var f=FileAccess.open(dest.path_join(prefix+opts+".json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"viewport":[root.get_texture().get_width(),root.get_texture().get_height()],"sensor":[g.rig.surround.size.x,g.rig.surround.size.y],"ratio":ratio,"legacy":legacy,"gpu":RenderingServer.get_video_adapter_name(),"driver":RenderingServer.get_current_rendering_driver_name(),"rows":rows,"time":g.state.time}))
	f.close()
