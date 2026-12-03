extends SceneTree
var r
var tmp=OS.get_environment("REGZ_PROBE_DIR")
func _initialize():call_deferred("run")
func pic(s):
	for i in 4:await RenderingServer.frame_post_draw
	r.diagnostic.get_texture().get_image().save_png(tmp.path_join(s+".png"))
func run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	r=g.rig
	r.diagnostic.size=Vector2i(1440,900)
	r.diagnostic_eye.projection=Camera3D.PROJECTION_ORTHOGONAL
	r.diagnostic_eye.size=23
	r.diagnostic_eye.cull_mask=r.AIRFRAME|r.SENSOR_HOUSING|r.CARRIED
	r.diagnostic_eye.global_position=r.pilot.to_global(Vector3(15,1,-32))
	r.diagnostic_eye.look_at(r.pilot.to_global(Vector3(0,-5,0)),Vector3.UP)
	r.diagnostic.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	var key=r.find_children("*","DirectionalLight3D",true,false)[0]
	await pic("light-baseline")
	var original=key.rotation
	key.rotate_y(deg_to_rad(55.))
	await pic("light-rotated")
	key.rotation=original
	key.shadow_enabled=true
	await pic("light-shadow")
	key.shadow_enabled=false
	r.diagnostic.msaa_3d=Viewport.MSAA_2X
	await pic("light-msaa")
	quit()
