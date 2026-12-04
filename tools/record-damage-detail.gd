extends "res://../tools/record-weapon-feedback.gd"

var lens:Camera3D
var rows:Array=[]
var tracking:=Vector3.ZERO
var outward:=Vector3.ZERO
var hit_node:String
var fields:Dictionary

func outfit(owner:String)->Node3D:
	return g.rig.enemy_instance if owner=="enemy" else g.rig.hull_instance

func bearing(owner:String)->Node3D:
	var hostile:=owner=="enemy"
	var part:Node3D=g.rig._named("enemy-"+g.rig.active_enemy if hostile else "hull-"+g.rig.active_loadout,g.rig.enemy_nodes if hostile else g.rig.hull_nodes,hit_node)
	return part if is_instance_valid(part) else outfit(owner)

func direction(values:Array)->Vector3:
	return Vector3(values[0],values[1],values[2])

func mark(owner:String,label:String):
	var part:=bearing(owner)
	var center:=part.to_global(tracking)
	var axis:Vector3=(part.global_basis.inverse().transposed()*outward).normalized()
	var up:Vector3=(g.rig.enemy_nodes[0].global_basis.y if owner=="enemy" else g.rig.pilot.global_basis.y).normalized()
	if absf(axis.dot(up))>.91:up=Vector3.RIGHT
	lens.global_position=center+axis*6.5+axis.cross(up).normalized()*.75
	lens.look_at(center,up)
	lens.make_current()
	g.hud.hide()
	await process_frame
	await RenderingServer.frame_post_draw
	var img:=root.get_texture().get_image()
	img.save_png(output.path_join(owner+"-"+label+".png"))
	rows.append({"owner":owner,"frame":label,"simulation_s":g.state.time,"wall_us":Time.get_ticks_usec(),"part":hit_node,"impact_world":fields.position,"mark_count":g.rig.effects.stains.size(),"plates_detached":g.rig.effects.hidden_panels.size()})

func one_contact(owner:String)->void:
	var hit_step:=-1
	for pass_number in 2:
		await select("training","reef","encounter",0)
		if g.deck.enabled:g.deck.skip()
		for i in 240:
			var attack:=owner=="enemy"
			var inputs:Dictionary={"x":1 if attack and i<36 else 0,"brake":attack and i>=56,"trigger":attack}
			await tick(inputs,[["lock",null]] if attack and i==0 else [])
			if pass_number==1 and i==hit_step-1:await mark(owner,"before")
			for e in g.state.fx:
				if e.kind!="shed" or e.get("owner","")!=owner:continue
				if pass_number==0:
					hit_step=i
					hit_node=str(e.get("node",""))
					fields=e.duplicate()
					var part:=bearing(owner)
					tracking=part.to_local(direction(e.position))
					outward=part.global_basis.transposed()*direction(e.direction)
				else:
					await mark(owner,"contact")
					# Release the trigger and advance both the flight worker and the renderer at wall time.
					# Otherwise a frozen ray would remain painted across a supposedly cooled contact.
					var start:=Time.get_ticks_msec()
					for j in 34:
						await tick({})
						while Time.get_ticks_msec()<start+(j+1)*50:await process_frame
					await mark(owner,"cooled")
				break
			if hit_step>=0 and i>=hit_step:break
		if hit_step<0:push_error("No qualified hit for "+owner);break

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	root.size=Vector2i(1440,900)
	g.set_process(false)
	g.set_physics_process(false)
	lens=Camera3D.new()
	g.rig.add_child(lens)
	lens.cull_mask=g.rig.EXTERIOR|g.rig.AIRFRAME|g.rig.CARRIED|g.rig.SENSOR_HOUSING
	lens.near=.08
	lens.fov=50
	var inspection_lamp:=OmniLight3D.new()
	lens.add_child(inspection_lamp)
	inspection_lamp.position=Vector3(1.8,1.2,-1)
	inspection_lamp.omni_range=13
	inspection_lamp.light_color=Color("#e7e9e2")
	inspection_lamp.light_energy=1.2
	inspection_lamp.light_cull_mask=lens.cull_mask
	for owner in ["enemy","player"]:await one_contact(owner)
	var file:=FileAccess.open(output.path_join("detail.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify(rows,"  "))
	file.close()
	if rows.size()==6:g._quit_game()
	else:quit(1)
