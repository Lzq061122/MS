extends SceneTree
func _initialize()->void:call_deferred("go")
func go()->void:
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty() or g.configuring:await process_frame
	root.mode=Window.MODE_WINDOWED
	root.size=Vector2i(1440,900)
	await create_timer(1.15).timeout
	var d=g.deck
	d.set_process(false)
	d.tablet_anchor.visible=false
	d.camera.position=Vector3(-1.1,8.6,33.2)
	d.camera.rotation=Vector3.ZERO
	d.camera.fov=44
	d.turntable.rotation.y=0
	d.craft_berth.rotation.y=PI-.38
	for i in range(4):await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(OS.get_environment("REGZ_STAGE_PHOTO"))
	quit()
