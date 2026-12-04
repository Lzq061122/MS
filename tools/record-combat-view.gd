extends "res://../tools/check-combat-view.gd"

var start_ms:int
var frame_count:=0
var marks:Array=[]
var frames:Array=[]
var raw:String
var recording:AudioEffectRecord
var event_log:Array=[]

func shot(name:String,im:Image):
	if marks.has(name):return
	marks.append(name)
	im.save_png(output.path_join(name+".png"))

func save_frame(segment:String,i:int):
	await RenderingServer.frame_post_draw
	var image:=root.get_texture().get_image()
	var t:float=(Time.get_ticks_msec()-start_ms)*.001
	var state:Dictionary=g.state
	for fx in state.get("fx",[]):
		event_log.append([t,segment,state.time,fx])
		if fx.kind=="shed":
			shot("actual-disable" if fx.disabled else "actual-plate-hit",image)
		elif fx.kind=="muzzle" and fx.get("device")=="浮游光束":shot("relay-discharge",image)
		elif fx.kind=="muzzle" and fx.get("device")=="训练筒弹":shot("tube-launch",image)
	if segment=="duel" and i==18:shot("pilot-aim",image)
	if segment=="duel" and i==71:shot("chase-combat",image)
	if segment=="rockets" and i==61:shot("round-in-flight",image)
	if segment=="shield-hammer" and i==29:shot("shield",image)
	if segment=="shield-hammer" and i==119:shot("tether",image)
	if segment=="saber" and state.blade is Array and state.bladeTrail.size()>1:shot("saber-sweep",image)
	image.resize(960,600,Image.INTERPOLATE_BILINEAR)
	image.save_jpg(raw.path_join("%05d.jpg"%frame_count),.88)
	frames.append(t)
	frame_count+=1
	return t

func passage(segment:String,mode:String,mapid:String,enemy:String,loadout:int,steps:int):
	await select(mode,mapid,enemy,loadout)
	if g.deck.enabled:g.deck.skip()
	if segment!="duel":camera_key()
	var entered:=Time.get_ticks_msec()
	for i in steps:
		var c:Dictionary={}
		var cmd=[]
		if segment=="duel":
			if i==0:cmd.append(["lock",null])
			if i==39:camera_key()
			c.trigger=true
		elif segment=="relay":
			if i==0:cmd.append(["lock",null])
			if i==12:cmd.append(["remote",null])
			if i==96:cmd.append(["remote",null])
		elif segment=="reef":
			if i==0:cmd.append(["lock",null])
			c={"x":1 if i<36 else 0,"brake":i>=56,"trigger":true}
		elif segment=="rockets":
			if i==0:cmd=[["slot",1],["lock",null]]
			c.trigger=i>=51 and i<56
		elif segment=="saber":
			if i==0:cmd=[["slot",1]]
			c.trigger=i==53
		elif segment=="shield-hammer":
			if i==34:cmd=[["slot",2]]
			c={"shield":i<33,"trigger":i==105,"roll":.3 if i>125 else 0}
		await tick(c,cmd)
		g.hud.queue_redraw()
		await save_frame(segment,i)
		if segment=="reef" and not g.state.drill.encounter.outcome.is_empty():
			for j in 8:await save_frame(segment,i+1+j)
			break
		var target:=entered+int((i+1)*50)
		while Time.get_ticks_msec()<target:await process_frame

func run():
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	raw=OS.get_environment("REGZ_COMBAT_FRAMES")
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	recording=AudioEffectRecord.new()
	AudioServer.add_bus_effect(0,recording)
	recording.set_recording_active(true)
	start_ms=Time.get_ticks_msec()
	await passage("duel","custom","station","ms",0,108)
	await passage("relay","custom","station","ms",1,110)
	await passage("rockets","custom","station","ma",1,81)
	await passage("shield-hammer","custom","station","ms",0,144)
	await passage("saber","custom","station","ms",0,85)
	await passage("reef","training","reef","encounter",0,420)
	recording.set_recording_active(false)
	var audio:=recording.get_recording()
	if audio!=null:audio.save_to_wav(raw.path_join("native-audio.wav"))
	var f=FileAccess.open(output.path_join("movie-timeline.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"frames":frames,"marks":marks,"events":event_log,"audio_driver":AudioServer.get_driver_name(),"audio_seconds":audio.get_length() if audio else 0,"interval":"wall seconds","source_size":[1440,900]}))
	print("FINISHED_COMBAT_CAPTURE frames=",frame_count," marks=",marks)
	quit()
