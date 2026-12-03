extends SceneTree
# Isolated diagnosis. Geometry overlays live only in this runtime SceneTree.
var g
var r
var dest=OS.get_environment("REGZ_REVIEW_DIR")
var wire: ImmediateMesh
var overlay: MeshInstance3D
var outputs={}
var names={}
func _initialize():
	call_deferred("run")
func step(control,commands=[],dx=0.):
	var complete={"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"boost":false,"brake":false,"trigger":false,"shield":false}
	complete.merge(control,true)
	g.bridge.send({"kind":"tick","dt":.05,"control":complete,"commands":commands,"mouse":[dx,0],"look":false,"shot":false})
	await g.bridge.received
func name_path(n):
	var bits=[]
	while n and n!=r.hull_instance:
		if names.has(n):bits.append(names[n])
		n=n.get_parent()
	return "/".join(bits)
func a(v):
	return [v.x,v.y,v.z]
func bounds(pose):
	var archive={}
	var player=r.pilot.global_transform.affine_inverse()
	var basis=r.pilot.global_basis
	for m in r.hull_instance.find_children("*","MeshInstance3D",true,false):
		if not m.is_visible_in_tree() or m.mesh==null:continue
		var tags=name_path(m)
		if "plume:" in tags:continue
		var part="shell"
		if "missionShield" in tags:part="shield"
		elif "module-rifle" in tags:part="rifle"
		elif "module-bazooka" in tags:part="bazooka"
		elif "Shoulder" in tags:part="shoulder"
		elif "propulsionPack" in tags or "equipmentRack" in tags or "equipmentTransferCarrier" in tags:part="backpack"
		elif "Leg" in tags:part="leg"
		elif "Arm" in tags:part="arm"
		elif "Chest" in tags or "crewCell" in tags:part="chest"
		var transform=player*m.global_transform
		var ext=archive.get(part,[Vector3(INF,INF,INF),Vector3(-INF,-INF,-INF),Vector3(INF,INF,INF),Vector3(-INF,-INF,-INF)])
		for j in m.mesh.get_surface_count():
			var vs=m.mesh.surface_get_arrays(j)[Mesh.ARRAY_VERTEX]
			if vs==null:continue
			for v in vs:
				var p=transform*v
				var q=basis*p
				ext[0]=ext[0].min(p)
				ext[1]=ext[1].max(p)
				ext[2]=ext[2].min(q)
				ext[3]=ext[3].max(q)
		archive[part]=ext
	var result={}
	for part in archive:
		result[part]=archive[part].map(func(v):return a(v))
	outputs[pose]={"parts":result,"speed":g.state.speed,"body":g.state.body,"gun":g.state.held}
func line(p,q):
	wire.surface_add_vertex(p)
	wire.surface_add_vertex(q)
func decoration(gate:bool):
	wire.clear_surfaces()
	var mat=StandardMaterial3D.new()
	mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.no_depth_test=true
	mat.albedo_color=Color("#55eaca")
	wire.surface_begin(Mesh.PRIMITIVE_LINES,mat)
	for k in 3:
		for i in 96:
			var p=Vector3(cos(TAU*i/96.),sin(TAU*i/96.),0)*2.6
			var q=Vector3(cos(TAU*(i+1)/96.),sin(TAU*(i+1)/96.),0)*2.6
			var rot=Basis(Vector3.UP,PI/2) if k==1 else (Basis(Vector3.RIGHT,PI/2) if k==2 else Basis.IDENTITY)
			line(rot*p,rot*q)
	wire.surface_end()
	if gate:
		var gold=mat.duplicate()
		gold.albedo_color=Color("#ffb447")
		wire.surface_begin(Mesh.PRIMITIVE_LINES,gold)
		for side in [-3.,3.]:
			line(Vector3(side,-15,0),Vector3(side,6,0))
		wire.surface_end()
func photo(n,offset,gate):
	decoration(gate)
	r.diagnostic.size=Vector2i(1440,900)
	r.diagnostic.transparent_bg=false
	r.diagnostic_eye.cull_mask=r.AIRFRAME|r.SENSOR_HOUSING|r.CARRIED|32
	r.diagnostic_eye.projection=Camera3D.PROJECTION_ORTHOGONAL
	r.diagnostic_eye.size=24.
	r.diagnostic_eye.global_position=r.pilot.to_global(offset)
	r.diagnostic_eye.look_at(r.pilot.to_global(Vector3(0,-5,0)),r.pilot.global_basis.y.normalized())
	r.diagnostic.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	for i in 3:await RenderingServer.frame_post_draw
	r.diagnostic.get_texture().get_image().save_png(dest.path_join(n+".png"))
func setup(remote=false):
	g.arm_choice.select(1 if remote else 0)
	g._select_session()
	while g.configuring:await process_frame
	names.clear()
	var lookup=r.layout_names["hull-"+r.active_loadout]
	for id in lookup:
		if r.hull_nodes.has(int(id)):names[r.hull_nodes[int(id)]]=lookup[id]
func run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	r=g.rig
	g.mode_choice.current_tab=g.MODES.find("custom")
	while g.configuring:await process_frame
	await setup()
	overlay=MeshInstance3D.new()
	wire=ImmediateMesh.new()
	overlay.mesh=wire
	overlay.layers=32
	r.pilot.add_child(overlay)
	bounds("front")
	await photo("collision-front",Vector3(0,-5,-38),true)
	await photo("collision-side",Vector3(38,-5,0),false)
	for i in 65:await step({"shield":true,"hold":true})
	bounds("guard")
	for i in 35:await step({"x":1,"roll":1})
	for i in 14:await step({"roll":1})
	bounds("rolling-drift")
	await setup(true)
	await step({},[["slot",1]])
	for i in 65:await step({})
	bounds("launcher")
	await photo("collision-launcher",Vector3(38,-5,0),false)
	await setup()
	await step({},[["slot",1]])
	for i in 48:await step({})
	for i in 8:await step({"trigger":i==0})
	bounds("swing")
	await photo("collision-extended",Vector3(9,-4,-38),true)
	var env=r.get_world_3d().environment
	var lamps=[]
	for light in r.find_children("*","Light3D",true,false):lamps.append([str(light.get_class()),light.light_energy,light.shadow_enabled])
	outputs["render"]={"root_msaa":root.msaa_3d,"monitor_msaa":r.surround.msaa_3d,"diagnostic_msaa":r.diagnostic.msaa_3d,"screen_aa":root.screen_space_aa,"taa":root.use_taa,"glow":env.glow_enabled,"tone_map":env.tonemap_mode,"exposure":env.tonemap_exposure,"reflections":env.reflected_light_source,"ssr":env.ssr_enabled,"adjustment":env.adjustment_enabled,"ssao":env.ssao_enabled,"ambient":env.ambient_light_energy,"lights":lamps}
	var file=FileAccess.open(dest.path_join("mesh-extents.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify(outputs,"  "))
	file.close()
	print("GEOMETRY ",outputs.keys())
	quit()
