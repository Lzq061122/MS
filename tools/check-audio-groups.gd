extends "res://../tools/record-weapon-feedback.gd"

var capture := AudioEffectCapture.new()
var sliders:Dictionary={}

func measure(group:String)->float:
	g._stop_audio()
	await create_timer(.12).timeout
	capture.clear_buffer()
	if group=="Drive":
		g.ambience.rocket.play()
		g._process(.05)
	elif group=="Weapons":
		g._play_at("rifle",g.rig.camera.global_position)
	else:
		g._play("warning")
	await create_timer(.39).timeout
	var frames:=capture.get_buffer(capture.get_frames_available())
	var peak:=0.
	for sample in frames:
		peak=maxf(peak,maxf(absf(sample.x),absf(sample.y)))
	return peak

func run():
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	g._terminal_select("settings")
	if g.deck.enabled:g._toggle_standard()
	g._terminal_select("settings")
	for key in g.audio_mix.GROUPS:
		var slider:HSlider=g.settings_page.find_child(key+"Volume",true,false)
		check(slider!=null and slider.is_visible_in_tree(),"missing settings slider "+key)
		sliders[key]=slider
		slider.value=65 if key=="Drive" else 80 if key=="Weapons" else 100
	if not output.is_empty():
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png(output.path_join("audio-settings.png"))
	var reloaded=load("res://flight_audio.gd").new()
	reloaded.prepare()
	check(reloaded.levels==g.audio_mix.levels,"group levels did not persist")
	for slider in sliders.values():slider.value=100
	await select("free","station","",0)
	if g.deck.enabled:g.deck.skip()
	var idle_thrust:float=g.state.thrust
	for i in 12:await tick({"z":1,"boost":true})
	var thrust:float=g.state.thrust
	check(thrust>idle_thrust+.01,"thrust did not respond to the flight input")
	capture.buffer_length=1.
	AudioServer.add_bus_effect(0,capture)
	var runs:Array=[]
	for mute in ["none","Drive","Weapons","Cockpit"]:
		for key in sliders:sliders[key].value=0 if key==mute else 100
		var row={"muted":mute}
		for group in sliders:
			row[group]=await measure(group)
			check(row[group]<.0001 if mute==group else row[group]>.0003,"audio isolation "+mute+" / "+group+" peak "+str(row[group]))
		runs.append(row)
	for slider in sliders.values():slider.value=100
	var data={"master_peaks":runs,"thrust_at_idle":idle_thrust,"thrust_after_input":thrust,"persisted":reloaded.levels,"driver":AudioServer.get_driver_name(),"errors":errors}
	if not output.is_empty():
		var f=FileAccess.open(output.path_join("audio-groups.json"),FileAccess.WRITE)
		f.store_string(JSON.stringify(data,"  "))
	print("FLIGHT_AUDIO ",JSON.stringify(data))
	quit(0 if errors.is_empty() else 1)
