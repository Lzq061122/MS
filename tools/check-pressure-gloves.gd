extends "res://../tools/record-weapon-feedback.gd"
var base:=OS.get_environment("GULL_CREW_PROBE")
var ws:Dictionary={}
var seq:Array=[]
var frames:String
var cam:Camera3D

func observe(id:String,save:bool):
	await RenderingServer.frame_post_draw
	var st=g.rig.service_station
	var glove=st.gloves[0]
	var skinned:ArrayMesh=glove.skin.bake_mesh_from_current_skeleton_pose()
	var verts:PackedVector3Array=skinned.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
	var key:Node3D=st.devices.comms
	var contact:Vector3=key.to_global(Vector3(0,0,.0045))
	var dist:=INF
	var probe_dist:=INF
	var closest:=Vector3.ZERO
	var control:Node3D=st.get_part("leftTrigger")
	var trigger_dist:=INF
	var grab_dist:=INF
	var palm=st.get_part("leftGripCasing")
	var index=st.get_part("leftFinger0")
	var local_tip:Vector3=glove.skin.to_local(st.tip.global_position)
	for v in verts:
		var pos:Vector3=glove.skin.to_global(v)
		var d:=contact.distance_squared_to(pos)
		if d<dist:
			dist=d
			closest=pos
		probe_dist=minf(probe_dist,pos.distance_squared_to(st.tip.global_position))
		trigger_dist=minf(trigger_dist,pos.distance_squared_to(control.global_position))
		var cp:Vector3=palm.to_local(pos)-Vector3(0,.04,0)
		var a:=Vector3(cp.x/.033,cp.y/.076,cp.z/.04)
		grab_dist=minf(grab_dist,absf(a.length()-1.)*.033)
	ws[id]={"index_global_hand":str(st.left_hand.to_local(st.tip.global_position)),"index_grip":str(palm.to_local(st.tip.global_position)),
		"surface_to_grip_ellipsoid_m":grab_dist,"hand_local_engine":str(st.left_hand.transform),"digit_local":str(index.transform),"skin_local_index_tip":str(local_tip),"trigger_local":str(st.left_hand.to_local(control.global_position)),
		"time":g.state.time,"task":st.task,"elapsed":st.elapsed,"true_key_center_to_skin_m":sqrt(dist),
		"skin_to_index_probe_m":sqrt(probe_dist),"key_face_local":str(key.to_local(closest)),
		"skin_to_trigger_pivot_m":sqrt(trigger_dist),"arm_error_m":st.arm_errors.duplicate(),
		"weapon":g.state.weapon,"touched":st.active_touch_error,"active_grip":str(st.left_hand.global_position)}
	if save:
		root.get_texture().get_image().save_png(base.path_join(id+".png"))

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false);g.set_physics_process(false)
	root.mode=Window.MODE_WINDOWED;root.size=Vector2i(1440,900)
	g.wing_choice.set_pressed_no_signal(true)
	await select("custom","station","ms",0)
	if g.deck.enabled:g.deck.skip()
	g.rig.show();g.menu.hide()
	g.hud.hide()
	for i in 22:await tick({})
	var s=g.rig.service_station
	cam=Camera3D.new()
	g.rig.pilot.add_child(cam)
	cam.cull_mask=g.rig.INTERIOR
	cam.near=.008
	cam.fov=45
	cam.position=Vector3(-.62,-.13,-.22)
	cam.look_at(s.devices.comms.global_position.lerp(s.get_part("leftGrip").global_position,.49))
	cam.make_current()
	frames=OS.get_environment("GULL_GLOVE_MOVIE")
	var start:=Time.get_ticks_usec()
	for i in 86:
		var cmd:Array=[]
		if i==12:cmd.append(["wing","cover"])
		if i==39:cmd.append(["slot",1])
		if i==59:cmd.append(["wing","follow"])
		await tick({"trigger":i>=64 and i<69},cmd)
		var label:String={0:"grip",17:"leave",20:"press",30:"return",48:"swap",64:"interrupt",78:"recovered"}.get(i,"")
		if not label.is_empty():await observe(label,true)
		await RenderingServer.frame_post_draw
		if not frames.is_empty():
			var picture=root.get_texture().get_image()
			picture.resize(960,600,Image.INTERPOLATE_BILINEAR)
			picture.save_jpg(frames.path_join("%04d.jpg"%i),.89)
		seq.append([i,g.state.time,s.task,s.elapsed,s.active_touch_error])
		var due=start+int((i+1)*50000)
		while Time.get_ticks_usec()<due:await process_frame
	ws["passed"]=ws.press.true_key_center_to_skin_m<.0025 and ws.grip.surface_to_grip_ellipsoid_m<.002 and ws.press.surface_to_grip_ellipsoid_m>.010 and ws.recovered.surface_to_grip_ellipsoid_m<.002 and ws.swap.weapon!=ws.grip.weapon and ws.interrupt.elapsed>=.53
	ws["frames"]=seq
	ws["render_frames"]=seq.size()
	var f=FileAccess.open(base.path_join("skin-contact.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify(ws,"  "));f.close()
	if not ws.passed:push_error("Rendered glove contact/return failed")
	g._quit_game()
