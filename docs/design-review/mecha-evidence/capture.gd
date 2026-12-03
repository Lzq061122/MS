extends SceneTree
# Isolated diagnostic camera. Run from the Godot project using --script, with R05_OUT and R05_FRAMES.
var g
var r
var view
var eye
var dst=OS.get_environment("R05_OUT")
var tmp=OS.get_environment("R05_FRAMES")
var metrics={"groups":{},"ports":{},"pivots":{},"fleet":{},"screens":{}}
var names={}
var index=0
var trace:FileAccess
func _initialize():call_deferred("run")
func vec(p):return [p.x,p.y,p.z]
func named(s):return r._named("hull-"+r.active_loadout,r.hull_nodes,s)
func camera(center,direction,span):
	eye.size=span
	eye.global_position=center+direction.normalized()*105
	eye.look_at(center,Vector3.UP)
func png(key):
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	view.get_texture().get_image().save_png(dst.path_join(key+".png"))
func limits(root_node,reference):
	var lo=Vector3(INF,INF,INF)
	var hi=-lo
	for m in root_node.find_children("*","MeshInstance3D",true,false):
		if not m.is_visible_in_tree() or not m.mesh:continue
		var transform=reference*m.global_transform
		for i in m.mesh.get_surface_count():
			var vertices=m.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]
			if vertices==null:continue
			for v in vertices:
				var p=transform*v
				lo=lo.min(p)
				hi=hi.max(p)
	return [lo,hi]
func record():
	var body=r.pilot.global_transform.affine_inverse()
	for id in r.layout_names["hull-close"]:
		var n=r.hull_nodes.get(int(id))
		if n==null:continue
		var s=r.layout_names["hull-close"][id]
		if s.begins_with("nozzle:") and not " • " in s:
			var t=body*n.global_transform
			metrics.ports[s.trim_prefix("nozzle:")]={"p":vec(t.origin),"exhaust":vec(t.basis.y.normalized())}
		if s in ["leftLeg","rightLeg","leftArm","rightArm","leftArmElbow","rightArmElbow","leftArmWrist","rightArmWrist","leftLegKnee","rightLegKnee","leftLegAnkle","rightLegAnkle","primaryHandle","supportHandle","missionEquipmentRack","equipmentTransferClamp","relayChargingCradle","pairedRangefinder","powerCassette","avionicsTray","ventralAccessHatch"]:
			var t=body*n.global_transform
			metrics.pivots[s]={"p":vec(t.origin),"axes":[vec(t.basis.x.normalized()),vec(t.basis.y.normalized()),vec(t.basis.z.normalized())],"local":vec(n.position)}
		if s in ["headOptics","sensorHood","crewCell","propulsionPack","pelvisAndSkirts","powerCassette","avionicsTray","rightArmShoulderGuard","rightArmUpperGuard","rightArmOutputFrame","rightArmForearmShield","rightArmWrist","rightArmPalm","rightLegThighPlate","rightLegKneeAbutment","rightLegShinPlate","rightLegAnkle","rightLegSole","missionEquipmentRack","missionShield","module-rifle"]:
			var bb=limits(n,body)
			if bb[0].is_finite():metrics.groups[s]=[vec(bb[0]),vec(bb[1]),vec(bb[1]-bb[0])]
func setup(remote):
	g.arm_choice.select(1 if remote else 0)
	g._select_session()
	while g.configuring:await process_frame
func step(label,count,ctrl={},commands=[],dx=0.,shot=false):
	for i in count:
		var cmd={"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"boost":false,"brake":false,"trigger":false,"shield":false}
		cmd.merge(ctrl,true)
		g.bridge.send({"kind":"tick","dt":.05,"control":cmd,"commands":commands if i==0 else [],"mouse":[dx if i==0 else 0.,0],"look":false,"shot":shot and i==0})
		await g.bridge.received
		var center=r.pilot.to_global(Vector3(0,-4,0))
		var side=Vector3(1,.25,-1.7)
		if label in ["F-cast","G-launcher","C-shoulder","G-hammer","G-saber"]:side=Vector3(1,.14,-.40)
		if label in ["D-shield","B-support","B-release","B-braced-shot"]:side=Vector3(-1,.15,-1.15)
		if label in ["H-launch","H-recall","J-main","J-brake"]:side=Vector3(-1,.65,1.6)
		camera(center,side,34 if label.begins_with("H-") else 25)
		await RenderingServer.frame_post_draw
		var img=view.get_texture().get_image()
		img.save_png(tmp.path_join("%04d.png"%index))
		var s=g.state
		trace.store_line(JSON.stringify({"frame":index,"part":label,"t":s.time,"held":s.held,"selected":s.weapon,"grip":s.grip,"phase":s.gunPhase,"status":s.gunStatus,"shot":s.shots,"units":s.units,"exchange":s.exchange,"body":s.body,"speed":s.speed,"ambac":s.ambac,"thrust":s.thrust,"jet":s.jet,"blade":s.blade,"guard":s.sortie.shieldFraction if s.sortie is Dictionary else null,"right_knee":vec(named("rightLegKnee").rotation),"left_ankle":vec(named("leftLegAnkle").rotation),"left_hip":vec(named("leftLeg").rotation),"left_elbow":vec(named("leftArmElbow").rotation),"muzzle_axis":vec(r.pilot.global_basis.inverse()*(-r.weapon_mount.global_basis.z))}))
		index+=1
func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	r=g.rig
	view=r.diagnostic
	eye=r.diagnostic_eye
	view.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	view.transparent_bg=true
	view.size=Vector2i(960,960)
	eye.projection=Camera3D.PROJECTION_ORTHOGONAL
	eye.cull_mask=r.AIRFRAME|r.CARRIED|r.SENSOR_HOUSING
	await setup(false)
	record()
	var directions={"front":Vector3.FORWARD,"side":Vector3.RIGHT,"back":Vector3.BACK,"quarter":Vector3(1,.27,-1.7)}
	var center=r.pilot.to_global(Vector3(0,-5,0))
	for key in directions:
		camera(center,directions[key],23)
		await png("hull-"+key)
		var coords={}
		for group in ["pivots","ports"]:
			for label in metrics[group]:
				var a=metrics[group][label].p
				var uv=eye.unproject_position(r.pilot.to_global(Vector3(a[0],a[1],a[2])))
				coords[label]=[uv.x,uv.y]
		metrics.screens[key]=coords
	var keylight=r.find_children("*","DirectionalLight3D",true,false)[0]
	var original=keylight.rotation
	keylight.rotate_y(.69)
	keylight.shadow_enabled=true
	await png("light")
	keylight.rotation=original
	keylight.shadow_enabled=false
	var changed={}
	for m in r.hull_instance.find_children("*","MeshInstance3D",true,false):
		if m.mesh==null:continue
		for j in m.mesh.get_surface_count():
			var mat=m.get_active_material(j) as StandardMaterial3D
			if not mat:continue
			var tag=mat.resource_name.to_lower()
			var armor=tag in ["bone","gray","blue","blue_hi"] or "enamel" in tag
			var metal=tag in ["iron","steel","black"] or "machined" in tag or "graphite" in tag
			if not armor and not metal:continue
			if not changed.has(mat):
				var dupe=mat.duplicate()
				dupe.metallic=.20 if armor else .76
				dupe.roughness=.64 if armor else .32
				changed[mat]=dupe
			m.set_surface_override_material(j,changed[mat])
	metrics.material_overrides=changed.size()
	await png("material")
	keylight.rotate_y(.69)
	keylight.shadow_enabled=true
	await png("light-material")
	keylight.rotation=original
	keylight.shadow_enabled=false
	# A fresh original hull will be instantiated before recording.
	await setup(true)
	await setup(false)
	for lamp in r.find_children("*","DirectionalLight3D",true,false):
		lamp.light_cull_mask |= 32
		lamp.layers |= 32
	for asset in ["hull-close","enemy-pod","enemy-ms","enemy-heavy","enemy-skate","enemy-drone","enemy-ma","enemy-boat","wing-skate","escort-transport"]:
		var craft=r.hull_instance if asset=="hull-close" else r._spawn(asset,r,32)
		if craft!=r.hull_instance:
			craft.position=Vector3(370,70,300)
			var nodes=r._indexed(craft)
			for k in r.layout_names[asset]:
				var n=nodes.get(int(k))
				var tag=str(r.layout_names[asset][k]).to_lower()
				if n and ("plume" in tag or "jetflame" in tag):n.hide()
		eye.cull_mask=32 if craft!=r.hull_instance else r.AIRFRAME|r.CARRIED|r.SENSOR_HOUSING
		var bb=limits(craft,Transform3D.IDENTITY)
		var mid=(bb[0]+bb[1])*.5
		metrics.fleet[asset]=vec(bb[1]-bb[0])
		for pair in [["front",Vector3.FORWARD],["quarter",directions.quarter]]:
			camera(mid,pair[1],48)
			await png(asset+"-fleet-"+pair[0])
		if craft!=r.hull_instance:craft.hide()
	var file=FileAccess.open(dst.path_join("native-geometry.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify(metrics,"  "))
	file.close()
	print("R05 STATIC complete ",metrics.material_overrides)
	await setup(true)
	await setup(false)
	view.size=Vector2i(860,680)
	view.transparent_bg=false
	eye.cull_mask=r.AIRFRAME|r.CARRIED|r.SENSOR_HOUSING
	trace=FileAccess.open(dst.path_join("motion.jsonl"),FileAccess.WRITE)
	await step("A-left",19,{"hold":true},[],-390)
	await step("A-right",28,{"hold":true},[],780)
	await setup(false)
	await step("B-single-shot",12,{},[],0,true)
	await step("B-support",46,{},[["grip"]])
	await step("B-braced-shot",12,{},[],0,true)
	await step("B-release",24,{},[["grip"]])
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find("custom")
	g.mode_choice.set_block_signals(false)
	await setup(false)
	await step("D-shield",28,{"shield":true})
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find("free")
	g.mode_choice.set_block_signals(false)
	await setup(false)
	await step("G-saber",51,{},[["slot",1]])
	await step("E-stroke",30,{},[],0,true)
	await step("G-hammer",52,{},[["slot",2]])
	await step("F-cast",46,{},[],0,true)
	await setup(true)
	await step("G-launcher",52,{},[["slot",1]])
	await step("C-shoulder",13,{},[],0,true)
	await step("H-launch",53,{},[["remote"]])
	await step("H-recall",100,{},[["remote"]])
	await step("J-main",18,{"z":1})
	await step("J-brake",58,{"brake":true})
	await step("I-J-roll",70,{"x":1,"roll":1})
	g.assist_choice.select(1)
	await setup(false)
	await step("I-limbs",104,{"roll":1,"align":true})
	trace.close()
	print("R05 MOTION complete ",index)
	quit()
