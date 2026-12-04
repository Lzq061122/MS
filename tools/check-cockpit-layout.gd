extends SceneTree
# Render the actual berth and crew, then replace only glass materials to count visible exterior pixels.
var game
var rig
var dest:=OS.get_environment("GULL_LAYOUT_DIR")
var model:=OS.get_environment("GULL_LAYOUT_NAME")
var times:Array=[]
var output:Dictionary={}
func _initialize():call_deferred("run")

func tick(mouse:=Vector2.ZERO,look:=false,commands:=[]):
	game.bridge.send({"kind":"tick","dt":.05,"control":{"x":0,"y":0,"z":0,"roll":0},"mouse":[mouse.x,mouse.y],"commands":commands,"look":look,"shot":false})
	await game.bridge.received
	rig.update_displays(.05,false,false)

func shot(name:String):
	for n in 3:await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(dest.path_join(model+"-"+name+".png"))

func color_mat()->StandardMaterial3D:
	var m:=StandardMaterial3D.new()
	m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color=Color.MAGENTA
	m.cull_mode=BaseMaterial3D.CULL_FRONT
	return m

func frame_view(label:String):
	await shot(label)
	var m=rig.wall.material_override
	rig.wall.material_override=color_mat()
	game.hud.hide()
	await shot(label+"-mask")
	game.hud.show()
	rig.wall.material_override=m

func previous_cockpit(folder:String):
	var instrument:=GDScript.new()
	instrument.source_code=FileAccess.get_file_as_string(folder.path_join("cockpit_screen.gd"))
	assert(instrument.reload()==OK)
	var station:=GDScript.new()
	station.source_code=FileAccess.get_file_as_string(folder.path_join("service_cockpit.gd")).replace('const SCREEN=preload("res://cockpit_screen.gd")','var SCREEN:Script').replace("var screen:=SCREEN.new()","var screen=SCREEN.new()")
	assert(station.reload()==OK)
	for view in rig.panels.values():view.viewport.queue_free()
	rig.panels.clear()
	rig.legacy_panorama=false
	rig.wall.material_override.set_shader_parameter("show_seams",false)
	rig.service_station=station.new()
	rig.service_station.SCREEN=instrument
	rig.cabin_instance.add_child(rig.service_station)
	rig.service_station.build(rig)

func structure():
	game.hud.hide()
	var original=rig.wall.visible
	rig.wall.hide()
	var cam:=Camera3D.new()
	cam.cull_mask=rig.INTERIOR
	cam.projection=Camera3D.PROJECTION_ORTHOGONAL
	cam.size=2.47
	cam.near=.015
	rig.pilot.add_child(cam)
	cam.make_current()
	var cuts={}
	if rig.service_station:
		for part in rig.service_station.find_children("*","MeshInstance3D",true,false):
			if part.material_override is StandardMaterial3D and part.material_override.albedo_texture==null:
				cuts[part]=part.material_override
	var clip:=Shader.new()
	clip.code="shader_type spatial;render_mode cull_disabled;uniform vec3 split;uniform vec3 origin;uniform vec3 paint:source_color;varying vec3 world_point;void vertex(){world_point=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;}void fragment(){if(dot(world_point-origin,split)>0.075)discard;ALBEDO=paint;ROUGHNESS=.62;}"
	for label in ["section","side","top"]:
		var pos:Vector3={"section":Vector3(2.3,.9,-2.9),"side":Vector3(3.5,.03,-.13),"top":Vector3(.001,3.5,-.15)}[label]
		for part in cuts:
			var design:StandardMaterial3D=cuts[part]
			var active:bool=label!="top" and part.global_position.distance_to(rig.pilot.global_position)>.24
			if active:
				var mat:=ShaderMaterial.new()
				mat.shader=clip
				mat.set_shader_parameter("split",rig.pilot.global_basis.x)
				mat.set_shader_parameter("origin",rig.pilot.global_position)
				mat.set_shader_parameter("paint",design.albedo_color)
				part.material_override=mat
			else:part.material_override=design
		cam.position=pos
		cam.look_at(rig.pilot.to_global(Vector3(0,-.20,-.22)),Vector3.FORWARD if label=="top" else Vector3.UP)
		await shot(label)
	for part in cuts:part.material_override=cuts[part]
	rig.camera.make_current()
	cam.queue_free()
	rig.wall.visible=original
	game.hud.show()

func run():
	root.unfocusable=true
	DirAccess.make_dir_recursive_absolute(dest)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty():await process_frame
	root.mode=Window.MODE_WINDOWED
	root.size=Vector2i(1440,900)
	rig=game.rig
	game.set_process(false)
	game.set_physics_process(false)
	game.mode_choice.set_block_signals(true)
	game.mode_choice.current_tab=game.MODES.find("free")
	game.mode_choice.set_block_signals(false)
	for i in game.maps.size():
		if game.maps[i][0]=="reef":game.map_choice.select(i)
	game.opponent_choice.select(0)
	game.cabin_choice.select(1 if model=="ring" else 2)
	var prior:=OS.get_environment("GULL_PREVIOUS_CABIN") if model=="first" else ""
	rig.legacy_panorama=model=="original" or not prior.is_empty()
	rig.active_cabin=""
	game._select_session()
	while game.configuring:await process_frame
	if not prior.is_empty():previous_cockpit(prior)
	game._start()
	game.deck.stow()
	rig.camera.make_current()
	game.menu.hide()
	rig.show()
	game.hud.show()
	await tick()
	for i in 20:await tick()
	for label in ["front","left","right","up","down","panel"]:
		var angle:=Vector2.ZERO
		match label:
			"left":angle.x=1.57
			"right":angle.x=-1.57
			"up":angle.y=.98
			"down":angle.y=-1.35
			"panel":
				var surface:Node3D
				if rig.service_station:
					surface=rig.service_station.get_node("FireControl")
				else:surface=rig._named("cab-"+rig.active_cabin,rig.cabin_nodes,rig.GLASSES.fire)
				var q:Vector3=rig.pilot.to_local(surface.global_position)
				if surface is MeshInstance3D:q=rig.pilot.to_local(surface.to_global(surface.get_aabb().get_center()))
				angle=Vector2(atan2(-q.x,-q.z),asin(q.normalized().y))
		var state: Array=game.state.camera[1]
		await tick(Vector2((state[1]-angle.x)/.0025,(state[0]-angle.y)/.0025),true)
		await frame_view(label)
		output[label]=game.state.camera[1]
	await structure()
	var f:=FileAccess.open(dest.path_join(model+"-views.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify(output,"  "))
	f.close()
	quit()
