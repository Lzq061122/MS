extends SceneTree
var g
var r
var dest=OS.get_environment("REGZ_REVIEW_DIR")
func _initialize():call_deferred("run")
func pt(k):
	var n=r._named("cab-"+r.active_cabin,r.cabin_nodes,k)
	return r.pilot.to_local(n.global_position)
func run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_physics_process(false)
	g.set_process(false)
	r=g.rig
	var result={}
	for i in 3:
		g.cabin_choice.select(i)
		g._select_session()
		while g.configuring:await process_frame
		var records=[]
		for j in 49:
			var co={"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"shield":false,"trigger":false}
			g.bridge.send({"kind":"tick","dt":.025,"control":co,"commands":[["pin",null]] if j==1 else [],"mouse":[0,0],"look":false,"shot":false})
			await g.bridge.received
			var key_node=r._named("cab-"+r.active_cabin,r.cabin_nodes,"instrumentHoldKey")
			var gap=pt("leftIndexContact").distance_to(r.pilot.to_local(key_node.to_global(Vector3(0,0,.0003))))
			records.append([j*.025,pt("leftUpperArm").distance_to(pt("leftForearm")),pt("leftForearm").distance_to(pt("leftWristAnchor")),gap,g.state.pinned])
		result[r.active_cabin]=records
	var file=FileAccess.open(dest.path_join("reach.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify(result,""))
	file.close()
	quit()
