extends SceneTree

var g
var errors:Array[String]=[]
var results:Array=[]
var output:=OS.get_environment("REGZ_COMBAT_EVIDENCE")

func _initialize():
	call_deferred("run")

func check(ok:bool,message:String):
	if not ok:
		errors.append(message)
		push_error(message)

func tick(controls:Dictionary,commands:Array=[],mouse:=Vector2.ZERO):
	var c={"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"brake":false,"boost":false,"trigger":false,"chase":g.rig.get("chase_requested")==true,"chaseTactical":g.rig.get("chase_tactical")!=false}
	c.merge(controls,true)
	g.bridge.send({"kind":"tick","dt":.05,"control":c,"commands":commands,"mouse":[mouse.x,mouse.y],"look":false,"shot":false})
	await g.bridge.received
	g.rig.update_displays(.05,false,false)

func select(mode:String,mapid:String,enemy:String,loadout:int):
	g._reset()
	while g.configuring:await process_frame
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find(mode)
	g.mode_choice.set_block_signals(false)
	for i in g.maps.size():
		if g.maps[i][0]==mapid:g.map_choice.select(i)
	for i in g.foes.size():
		if g.foes[i][0]==enemy:g.opponent_choice.select(i)
	g.arm_choice.select(loadout)
	g.cabin_choice.select(2)
	g._select_session()
	while g.configuring:await process_frame
	g._start()

func run():
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	await select("training","reef","encounter",0)
	if g.deck.enabled:g.deck.skip()
	var raw:=OS.get_environment("REGZ_COMBAT_FRAMES")
	var capture:=not raw.is_empty() and not output.is_empty()
	var tape:=AudioEffectRecord.new()
	var marks:Array=[]
	var events:Array=[]
	var times:Array=[]
	var start_ms:=Time.get_ticks_msec()
	var panels:=0
	if capture:
		AudioServer.add_bus_effect(0,tape)
		tape.set_recording_active(true)
	for i in 500:
		await tick({"x":1 if i<36 else 0,"brake":i>=56,"trigger":true},[["lock",null]] if i==0 else [])
		if capture:await RenderingServer.frame_post_draw
		var t:float=(Time.get_ticks_msec()-start_ms)*.001
		var im:Image=root.get_texture().get_image() if capture else null
		for e in g.state.fx:
			events.append([t,"reef",g.state.time,e])
			if capture and e.kind in ["muzzle","surface","shed"]:
				var key:String=str(e.kind)+("-disabled" if e.get("disabled",false) else "")
				if not marks.has(key):
					marks.append(key)
					im.save_png(output.path_join(key+".png"))
		if capture:
			im.resize(960,600,Image.INTERPOLATE_BILINEAR)
			im.save_jpg(raw.path_join("%05d.jpg"%i),.9)
			times.append(t)
			while Time.get_ticks_msec()<start_ms+(i+1)*50:await process_frame
		panels=maxi(panels,g.rig.effects.hidden_panels.size())
		if not g.state.drill.encounter.outcome.is_empty():break
	check(panels>0,"no authored chest plate separated on component damage")
	check(events.any(func(row):return row[3].kind=="shed" and row[3].disabled),"no real disable event")
	if capture:
		tape.set_recording_active(false)
		var track:=tape.get_recording()
		track.save_to_wav(raw.path_join("native-audio.wav"))
		var log=FileAccess.open(output.path_join("movie-timeline.json"),FileAccess.WRITE)
		log.store_string(JSON.stringify({"frames":times,"events":events,"marks":marks,"audio_driver":AudioServer.get_driver_name(),"audio_seconds":track.get_length(),"detached_panels":panels,"errors":errors}))
	print("WEAPON_FEEDBACK detached=",panels," errors=",errors)
	quit(0 if errors.is_empty() else 1)
