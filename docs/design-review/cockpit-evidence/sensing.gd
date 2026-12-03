extends SceneTree
var g
var r
var dest=OS.get_environment("REGZ_REVIEW_DIR")
var results=[]
var old:Vector3
func _initialize():call_deferred("run")
func tick(mouse=Vector2.ZERO,looking=false,align=false):
	var c={"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":align,"shield":false,"trigger":false}
	var direction=-r.surround_eye.global_basis.z
	c["opticalDirection"]=[direction.x,direction.y,direction.z]
	g.bridge.send({"kind":"tick","dt":.05,"control":c,"commands":[],"mouse":[mouse.x,mouse.y],"look":looking,"shot":false})
	await g.bridge.received
	r.update_displays(.05,false,false)
func record(label):
	var s=g.state
	if s.track.source=="optical":old=r._vector(s.track.position)
	var to=(old-r.head_sensor.global_position).normalized()
	results.append({"sample":label,"time":s.time,"source":s.track.source,"age":s.track.age,"angle_from_chest_to_last_contact":rad_to_deg((-r.head_sensor.global_basis.z).angle_to(to)),"angle_from_view_to_last_contact":rad_to_deg((-r.surround_eye.global_basis.z).angle_to(to)),"wall_dark":r.wall_dark,"hp":s.sortie.hull})
func run():
	change_scene_to_file("res://game.tscn");await scene_changed;g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false);g.set_physics_process(false);r=g.rig
	g.mode_choice.set_block_signals(true);g.mode_choice.current_tab=g.MODES.find("custom");g.mode_choice.set_block_signals(false)
	var with_wing=OS.get_environment("REGZ_REVIEW_WING")=="1"
	g.wing_choice.button_pressed=with_wing
	g.cabin_choice.select(2)
	for i in g.foes.size():
		if g.foes[i][0]=="pod":g.opponent_choice.select(i)
	g._select_session()
	while g.configuring:await process_frame
	for i in 5:await tick()
	record("front")
	await tick(Vector2(899.,0),true)
	for i in 9:await tick(Vector2.ZERO,true)
	record("look 129 degrees off front")
	r.set_wall_dark(true)
	for i in 5:await tick(Vector2.ZERO,true)
	record("panoramic wall switched off")
	r.set_wall_dark(false)
	await tick(Vector2(654.5,0),false,true)
	for i in 80:await tick(Vector2.ZERO,false,true)
	record("chest turned 90 degrees")
	var ray=r.head_sensor.global_basis.inverse()*(old-r.head_sensor.global_position).normalized()
	var angle=atan2(-ray.x,-ray.z)
	await tick(Vector2((float(g.state.camera[1][1])-angle)/.0025,0),true)
	for i in 7:await tick(Vector2.ZERO,true)
	record("look back toward previous fix without turning chest")
	var file=FileAccess.open(dest.path_join("sensor-wing.json" if with_wing else "sensor-test.json"),FileAccess.WRITE);file.store_string(JSON.stringify(results,"  "));file.close()
	quit()
