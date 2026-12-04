extends "res://../tools/check-combat-view.gd"

# Keep the game's normal process/physics callbacks active. RenderingServer supplies one image per presented draw.
var queue:Array[int]=[]
var receipts:Array=[]
var clocks:Array=[]
var events:Array=[]
var previous:Image
var seen:Dictionary={}
var fired:Dictionary={}
var marked:Dictionary={}
var damage:Dictionary={}
var seq:=0
var beginning:int
var folder:String
var notes_dir:String
var take_name:String
var spectator:Camera3D

func key(code:int):
	var e:=InputEventKey.new()
	e.physical_keycode=code
	e.pressed=true
	g._input(e)

func held(code:int,down:bool):
	var e:=InputEventKey.new()
	e.physical_keycode=code
	e.keycode=code
	e.pressed=down
	Input.parse_input_event(e)

func frame_write(img:Image,path:String,png:bool):
	if png:img.save_png(path)
	else:img.save_jpg(path,.91)

func enqueue(img:Image,path:String,png:=false):
	while not queue.is_empty() and WorkerThreadPool.is_task_completed(queue.front()):
		WorkerThreadPool.wait_for_task_completion(queue.pop_front())
	if queue.size()>30:WorkerThreadPool.wait_for_task_completion(queue.pop_front())
	queue.append(WorkerThreadPool.add_task(frame_write.bind(img,path,png)))

func record_still(label:String,img:Image,frame:int,why:Dictionary):
	if marked.has(label) or img==null or frame<0:return
	marked[label]=true
	receipts.append({"label":label,"frame":frame,"time":clocks[frame],"event":why})
	# Duplicate only when another thread may already be encoding this native viewport image.
	enqueue(img.duplicate(),notes_dir.path_join(label+".png"),true)

func coord(row:Array)->Vector3:
	return Vector3(row[0],row[1],row[2])

func capture():
	await RenderingServer.frame_post_draw
	var instant:=Time.get_ticks_usec()
	var sim:float=g.state.get("time",0.0)
	var image:=root.get_texture().get_image()
	var view_name: String=("tactical" if g.rig.chase_tactical else "shoulder") if g.rig.chase_active else "cockpit"
	if is_instance_valid(spectator):view_name="side diagnostic"
	clocks.append([instant-beginning,sim,view_name])
	var camera:Camera3D=root.get_camera_3d()
	for e in g.state.fx:
		if seen.has(e.id):continue
		seen[e.id]=true
		var world:Vector3=coord(e.position)
		var projected:Vector3=g.rig.cabin_image_point(world) if view_name=="cockpit" else world
		var vis:=camera.unproject_position(projected)
		var copy:Dictionary=e.duplicate()
		copy.screen=[vis.x,vis.y]
		copy.camera_m=coord(e.position).distance_to(camera.global_position)
		copy.target_range_m=g.state.distance
		events.append([seq,copy])
		if e.get("shellId")!=null:
			var id:=int(e.shellId)
			var prefix:="shell-%d-"%id
			if e.kind=="muzzle":
				fired[id]={"from":coord(e.position)}
				record_still(prefix+"before",previous,seq-1,e)
				record_still(prefix+"exit",image,seq,e)
			elif e.kind=="surface" and fired.has(id):
				fired[id].impact=sim
				copy.outlet_to_contact_m=coord(e.position).distance_to(fired[id].from)
				record_still(prefix+"contact",image,seq,copy)
		if e.kind=="shed":
			var dkey:String=e.owner+("-disable" if e.get("disabled",false) else "-damage")
			if not damage.has(dkey):
				damage[dkey]={"clock":sim,"wall":instant,"data":copy}
				record_still(dkey+"-at",image,seq,copy)
		if e.kind=="surface" and e.get("device","")=="光束步枪":
			record_still("rifle-"+str(e.get("owner","world")),image,seq,copy)
	for shell in g.state.shells:
		var id:=int(shell[2])
		if not fired.has(id):continue
		var d=coord(shell[0]).distance_to(fired[id].from)
		if d>=17:
			record_still("shell-%d-flight"%id,image,seq,{"shellId":id,"distance_from_outlet_m":d,"position":shell[0]})
	for id in fired:
		if fired[id].has("impact") and sim-fired[id].impact>=.16:
			record_still("shell-%d-after"%id,image,seq,{"shellId":id,"elapsed_since_contact":sim-fired[id].impact})
	for dkey in damage:
		var terminal:bool=dkey.ends_with("disable")
		var delay:int=530000 if terminal else 1700000
		if g.running and instant-damage[dkey].wall>=delay:
			record_still(dkey+("-settled" if terminal else "-cooled"),image,seq,{"elapsed_wall_s":(instant-damage[dkey].wall)*.000001,"part":damage[dkey].data.part,"persistent_marks":g.rig.effects.stains.size(),"detached":g.rig.effects.hidden_panels.size()})
	enqueue(image,folder.path_join("%05d.jpg"%seq))
	previous=image
	seq+=1

func take(label:String):
	take_name=label
	var rockets:=label.begins_with("rocket")
	var reef:=label.begins_with("reef")
	await select("training" if reef else "custom","reef" if reef else "station","encounter" if reef else "ma" if rockets else "ms",1 if rockets else 0)
	while g.configuring or not g.running:await process_frame
	if g.deck.enabled:g.deck.skip()
	if g.rig.chase_requested:g.rig.set_chase(false)
	g.rig.chase_distance=26
	g.rig.chase_tactical=label.contains("tactical")
	if not label.contains("cockpit"):camera_key()
	if label=="rocket-side":
		spectator=Camera3D.new()
		g.rig.add_child(spectator)
		spectator.cull_mask=g.rig.chase_eye.cull_mask
		var origin:Vector3=g.rig.pilot.global_position
		var target:Vector3=g.rig._vector(g.state.target[1])
		var aim:Vector3=origin.lerp(target,.45)
		var side:Vector3=(target-origin).cross(g.rig.pilot.global_basis.y).normalized()
		spectator.global_position=aim+side*65+g.rig.pilot.global_basis.y*6
		spectator.look_at(aim,g.rig.pilot.global_basis.y)
		spectator.fov=48
		spectator.make_current()
		g.hud.hide()
	if not reef:key(KEY_L)
	if rockets:key(KEY_5)
	var scratch:=OS.get_environment("REGZ_COMBAT_FRAMES")
	folder=scratch.path_join(label)
	notes_dir=output.path_join(label)
	DirAccess.make_dir_recursive_absolute(folder)
	DirAccess.make_dir_recursive_absolute(notes_dir)
	beginning=Time.get_ticks_usec()
	var tape:=AudioEffectRecord.new()
	AudioServer.add_bus_effect(0,tape)
	tape.set_recording_active(true)
	var near_pass:=label.contains("near")
	var next_shot:=2.30 if rockets or near_pass else 4.1 if reef and label!="reef-cover-cockpit" else .48
	var last_time:=0.0
	var drift:=false
	if near_pass:held(KEY_W,true);held(KEY_SHIFT,true)
	if reef and label not in ["reef-player","reef-cover-cockpit"]:
		held(KEY_D,true)
		drift=true
	while true:
		var wall:float=(Time.get_ticks_usec()-beginning)*.000001
		var sim:float=g.state.time
		if reef and label not in ["reef-player","reef-cover-cockpit"] and sim>=4.1:
			var eye:Vector3=g.rig.head_sensor.global_position
			var inv:Basis=g.rig.pilot.global_basis.inverse()
			var sight:Vector3=inv*(g.rig._vector(g.state.aimPoint)-eye).normalized()
			var goal:Vector3=inv*(g.rig._vector(g.state.target[1])-eye).normalized()
			var yaw:=wrapf(atan2(goal.x,-goal.z)-atan2(sight.x,-sight.z),-PI,PI)
			var mouse:=InputEventMouseMotion.new()
			mouse.screen_relative=Vector2(yaw,asin(sight.y)-asin(goal.y)).limit_length(.2)*70*clampf((sim-last_time)/.05,0,2)
			g._input(mouse)
		var hold_after_hit:bool=reef and damage.has("enemy-damage") and Time.get_ticks_usec()-damage["enemy-damage"].wall<1930000
		if label!="reef-player" and sim>=next_shot and not hold_after_hit:
			var trigger:=InputEventMouseButton.new()
			trigger.button_index=MOUSE_BUTTON_LEFT
			trigger.pressed=true
			g._input(trigger)
			next_shot=sim+(1.70 if rockets else .13)
		if near_pass and sim>=2.15:
			held(KEY_W,false);held(KEY_SHIFT,false);held(KEY_X,true);near_pass=false
		if drift and sim>=1.8:held(KEY_D,false);held(KEY_X,true);drift=false
		if is_instance_valid(spectator):spectator.make_current()
		await capture()
		if label=="reef-player" and damage.has("player-damage") and wall-damage["player-damage"].wall*.000001+beginning*.000001>=1.82:break
		if reef and damage.has("enemy-disable") and Time.get_ticks_usec()-damage["enemy-disable"].wall>=1850000:break
		if wall>= (4.2 if label=="reef-cover-cockpit" else 13.0 if reef else 6.65 if rockets else 4.8):break
		last_time=sim
	if is_instance_valid(spectator):
		spectator.queue_free()
		spectator=null
		g.hud.show()
	held(KEY_D,false);held(KEY_X,false);held(KEY_W,false);held(KEY_SHIFT,false)
	tape.set_recording_active(false)
	var wav:=tape.get_recording()
	if wav:wav.save_to_wav(folder.path_join("mix.wav"))
	AudioServer.remove_bus_effect(0,AudioServer.get_bus_effect_count(0)-1)
	for job in queue:WorkerThreadPool.wait_for_task_completion(job)
	queue.clear()
	var file:=FileAccess.open(notes_dir.path_join("capture.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify({"native_size":[root.size.x,root.size.y],"audio_seconds":wav.get_length() if wav else 0,"clock":"wall microseconds; simulation seconds; live camera","frames":clocks,"events":events,"stills":receipts}))
	file.close()
	print("LIVE WEAPONS ",label," frames ",seq," stills ",receipts.size()," last state ",g.state.time)
	seq=0;previous=null;clocks.clear();events.clear();receipts.clear();seen.clear();fired.clear();marked.clear();damage.clear()

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	root.size=Vector2i(1440,900)
	Engine.max_fps=75
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	var cases:=OS.get_environment("REGZ_WEAPON_CASES")
	for label in cases.split(",",false):await take(label)
	g._quit_game()
