extends SceneTree

func _initialize()->void:
	call_deferred("run")

func render_frame(tag:String)->void:
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(OS.get_environment("REGZ_BERTH_SAMPLES").path_join(tag+".png"))

func run()->void:
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var game=current_scene
	while game.state.is_empty() or game.configuring:
		await process_frame
	root.mode=Window.MODE_WINDOWED
	root.size=Vector2i(1440,900)
	var deck=game.deck
	await create_timer(1.2).timeout
	await render_frame("A-open-berth")
	var points:=[]
	for corner in [Vector2.ZERO,Vector2(deck.UI_SIZE)]:
		points.append(str(deck.screen_point(corner)))
	print("projected screen=",points," crew actual top=1.78m")
	var hull:AABB
	var first:=true
	for m in deck.craft.find_children("*","MeshInstance3D",true,false):
		if m.mesh and m.is_visible_in_tree():
			var box:AABB=m.global_transform*m.get_aabb()
			hull=box if first else hull.merge(box)
			first=false
	print("parked hull visible bounds=",hull)
	var document:=GLTFDocument.new()
	var data:=GLTFState.new()
	var code:=document.append_from_file(OS.get_environment("REGZ_BERTH_CLOSED"),data)
	if code!=OK:
		push_error("closed berth GLB unreadable");quit(1);return
	var closed:=document.generate_scene(data)
	deck.world.add_child(closed)
	deck.berth_model.hide()
	await render_frame("B-closed-berth")
	quit()
