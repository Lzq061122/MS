extends "res://../tools/record-weapon-feedback.gd"

var studio:SubViewport
var display:Node3D
var lens:Camera3D
var specimen:Node3D
var poses:Dictionary={}
var images:PackedStringArray=[]
var full:=OS.get_environment("REGZ_4K")=="1"

func save_view(view:Viewport,tag:String):
	for i in 3:await RenderingServer.frame_post_draw
	var im:=view.get_texture().get_image()
	if im.save_png(output.path_join(tag+".png"))!=OK:
		push_error("Image write failed");quit(2);return
	images.append(tag)

func inspect_mount():
	if is_instance_valid(specimen):
		display.remove_child(specimen);specimen.free()
	specimen=Node3D.new()
	display.add_child(specimen)
	var ship:Node3D=g.rig.hull_instance
	for piece in ship.find_children("*","MeshInstance3D",true,false):
		var original:=piece as MeshInstance3D
		if not original.mesh or not original.is_visible_in_tree():continue
		var clone:=MeshInstance3D.new()
		clone.mesh=original.mesh;clone.layers=original.layers;clone.material_override=original.material_override
		for i in original.get_surface_override_material_count():clone.set_surface_override_material(i,original.get_surface_override_material(i))
		specimen.add_child(clone);clone.transform=ship.global_transform.affine_inverse()*original.global_transform
	var ports:=0
	for n in g.rig.hull_nodes:
		var label:String=g.rig.layout_names["hull-"+g.state.loadout].get(str(n),"")
		if label.begins_with("nozzle:") and " " not in label:ports+=1
	poses[str(g.state.time)]={"nozzle_mounts":ports,"shield":g.state.sortie.get("shieldFraction",0) if g.state.sortie is Dictionary else null,"loadout":g.state.loadout,"weapon":g.state.weapon,"flight_time":g.state.time}

func set_studio():
	studio=SubViewport.new();studio.own_world_3d=true;studio.size=Vector2i(1440,900);studio.msaa_3d=Viewport.MSAA_4X
	studio.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(studio)
	display=Node3D.new();studio.add_child(display)
	var world:=WorldEnvironment.new()
	var env:=Environment.new()
	env.background_mode=Environment.BG_COLOR;env.background_color=Color("#313e47")
	env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color=Color("#c4d7dd");env.ambient_light_energy=.50;world.environment=env
	display.add_child(world)
	for pos in [Vector3(-14,16,-11),Vector3(11,8,9)]:
		var light:=DirectionalLight3D.new();display.add_child(light);light.position=pos;light.look_at(Vector3(0,-3,0))
		light.light_color=Color("#fff1d3") if pos.x<0 else Color("#c6e4ff");light.light_energy=1.04 if pos.x<0 else .67
		light.shadow_enabled=pos.x<0;light.layers=2|4|8|16;light.light_cull_mask=2|4|8|16
	lens=Camera3D.new();display.add_child(lens);lens.cull_mask=2|4|8|16;lens.current=true
	lens.projection=Camera3D.PROJECTION_ORTHOGONAL;lens.size=19.9;lens.far=160

func angle(tag:String,dir:Vector3,centre:Vector3,size:float):
	lens.size=size;lens.position=centre+dir.normalized()*33.0;lens.look_at(centre)
	await save_view(studio,tag)

func run():
	DirAccess.make_dir_recursive_absolute(output)
	root.unfocusable=true
	change_scene_to_file("res://game.tscn");await scene_changed;g=current_scene
	while g.state.is_empty() or not g.deck.powered:await process_frame
	DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
	root.size=Vector2i(3840,2160) if full else Vector2i(1440,900)
	await create_timer(.4).timeout
	await save_view(root,"hangar")
	g.set_process(false);g.set_physics_process(false)
	await select("custom","station","ms",0)
	if g.deck.enabled:g.deck.skip()
	for i in 20:await tick({"hold":true})
	await save_view(root,"cockpit")
	g.rig.set_chase(true);g.rig.chase_tactical=false
	for i in 16:
		await tick({"hold":true,"trigger":i>8},[["lock",null]] if i==0 else [])
		g.rig.update_chase(.05)
	await save_view(root,"combat-shoulder")
	g.rig.chase_tactical=true
	for i in 20:
		await tick({"hold":true});g.rig.update_chase(.05)
	await save_view(root,"combat-tactical")
	set_studio();inspect_mount()
	var center:=Vector3(0,-4.50,0)
	await angle("front",Vector3(0,.025,-1),center,20.6)
	await angle("rear",Vector3(.015,.03,1),center,20.6)
	await angle("side",Vector3(-1,.02,0),center,20.6)
	await angle("rifle",Vector3(-.68,.24,-1),center,20.6)
	await angle("breast",Vector3(-.44,.13,-1),Vector3(0,.75,0),8.5)
	for i in 23:await tick({"shield":true,"hold":true})
	inspect_mount()
	await angle("guard",Vector3(-.66,.18,-1),center,20.6)
	for i in 29:await tick({"roll":1,"boost":true,"z":1})
	inspect_mount()
	await angle("tuck",Vector3(.90,.13,.64),center,20.6)
	var f:=FileAccess.open(output.path_join("run.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"views":images,"pose":poses,"4k_output":full,"renderer":RenderingServer.get_current_rendering_method()}, "  "))
	print("GULL_RENDER ",output," ",images.size())
	studio.queue_free()
	g._quit_game()
