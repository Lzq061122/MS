extends "res://../tools/record-combat-view.gd"

var samples:Array=[]
var cuts:Array=[]
var receipts:Dictionary={}
var seen_fx:Dictionary={}

func save_mark(name:String,img:Image):
	if receipts.has(name):return
	img.save_png(output.path_join(name+".png"))
	receipts[name]={"frame":frames.size(),"range":g.state.distance,"sim_s":g.state.time,"view":("tactical" if g.rig.chase_tactical else "shoulder") if g.rig.chase_active else "cockpit"}

func frame_example(id:String,i:int)->void:
	await RenderingServer.frame_post_draw
	var img:=root.get_texture().get_image()
	var t:float=float(Time.get_ticks_msec()-start_ms)/1000.
	for e in g.state.fx:
		var key:=id+"/"+str(e.id)
		if seen_fx.has(key):continue
		seen_fx[key]=true
		var here:Vector3=g.rig.camera.global_position
		var world:=Vector3(e.position[0],e.position[1],e.position[2])
		samples.append([t,id,g.state.time,e,here.distance_to(world)])
		if e.kind=="shed":save_mark(id+("-disable" if e.disabled else "-damage"),img)
		if e.kind=="surface":
			save_mark(id+"-surface",img)
			if e.get("owner")=="enemy":save_mark(id+"-enemy-contact",img)
		if e.kind=="muzzle" and e.get("owner","")!="enemy":save_mark(id+"-muzzle",img)
	if not g.state.shells.is_empty():save_mark(id+"-flight",img)
	if i in [16,45]:save_mark(id+"-view",img)
	if id=="near-pass" and i==50:save_mark(id+"-close",img)
	img.resize(960,600,Image.INTERPOLATE_LANCZOS)
	img.save_jpg(raw.path_join("%05d.jpg"%frames.size()),.91)
	frames.append(t)

func take(id:String,mode:String,mapid:String,foe:String,loadout:int,view:String,limit:int):
	await select(mode,mapid,foe,loadout)
	if g.deck.enabled:g.deck.skip()
	g.rig.chase_distance=26
	g.rig.chase_tactical=view=="tactical"
	if view!="cockpit":camera_key()
	cuts.append([float(Time.get_ticks_msec()-start_ms)/1000.,id])
	var entry:=Time.get_ticks_msec()
	var last_damage:=-1
	for i in limit:
		var c:Dictionary={}
		var commands:Array=[["lock",null]] if i==0 else []
		if id=="near-pass":
			c={"z":1 if i<43 else 0,"boost":i<43,"brake":i>=43,"trigger":i>=44}
		elif id.begins_with("close"):
			c={"x":1 if i<36 else 0,"brake":i>=56,"trigger":true}
		elif id.begins_with("pilot-hurt"):
			c={}
		elif id.begins_with("far"):
			if i==0:commands.append(["slot",1])
			c.trigger=i in [47,81,114,145]
		else:
			c.trigger=i<120
		await tick(c,commands)
		g.hud.queue_redraw()
		if g.state.fx.any(func(e):return e.kind=="shed"):last_damage=i
		await frame_example(id,i)
		if id.begins_with("pilot-hurt") and last_damage>=0 and i-last_damage>=8:break
		if mode=="training" and not g.state.drill.encounter.outcome.is_empty():
			for j in 7:
				await create_timer(.035).timeout
				await frame_example(id,i+j)
			break
		while Time.get_ticks_msec()<entry+(i+1)*50:await process_frame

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
	await take("near-pass","custom","station","ms",0,"shoulder",77)
	await take("medium-shoulder","custom","station","ms",0,"shoulder",100)
	await take("medium-tactical","custom","station","ms",0,"tactical",100)
	await take("far-rocket","custom","station","ma",1,"tactical",131)
	await take("close-pilot","training","reef","encounter",0,"cockpit",1500)
	await take("close-shoulder","training","reef","encounter",0,"shoulder",1500)
	await take("pilot-hurt","training","reef","encounter",0,"tactical",620)
	recording.set_recording_active(false)
	var wav=recording.get_recording()
	wav.save_to_wav(raw.path_join("native-audio.wav"))
	var log=FileAccess.open(output.path_join("movie-timeline.json"),FileAccess.WRITE)
	log.store_string(JSON.stringify({"frames":frames,"audio_seconds":wav.get_length(),"events":samples,"cuts":cuts,"pictures":receipts}))
	print("PLAYTEST FEEDBACK ",receipts.keys())
	quit()
