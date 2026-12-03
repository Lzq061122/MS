extends SceneTree
var g
var path:=OS.get_environment("MS_REVIEW_PATH")
func _initialize():
	call_deferred("run")
func picture(name):
	for i in 6: await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(path.path_join(name+".png"))
func run():
	create_timer(40).timeout.connect(func(): quit(2))
	if not current_scene:
		change_scene_to_file("res://game.tscn")
		await scene_changed
	g=current_scene
	while g.state.is_empty(): await process_frame
	for i in g.maps.size():
		g.map_choice.select(i)
		g.map_choice.item_selected.emit(i)
		while g.configuring: await process_frame
		g.start_button.pressed.emit()
		await create_timer(.35).timeout
		await picture("map-"+str(g.state.map))
		g._pause()
		g.reset_button.pressed.emit()
		g.service_button.pressed.emit()
		while g.configuring: await process_frame
	# A second capture of the same on-board camera with more output pixels.
	var preview=g.menu.find_children("*","Button",true,false).filter(func(c): return c.text=="机体预览")[0]
	preview.pressed.emit()
	g.rig.diagnostic.size=Vector2i(1280,720)
	for i in 10: await RenderingServer.frame_post_draw
	g.rig.diagnostic.get_texture().get_image().save_png(path.path_join("hull-detail.png"))
	print("map views and diagnostic camera saved")
	quit(0)
