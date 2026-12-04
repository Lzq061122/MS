extends SceneTree

# Inspect three installed structures under the game's sector lighting.
func _initialize():
	call_deferred("record")

func record():
	root.unfocusable = true
	root.size = Vector2i(1440, 900)
	var rig = load("res://render_rig.gd").new()
	root.add_child(rig)
	var sector = rig._spawn("map-reef", rig, 2)
	rig.style_sector(sector, "reef")
	var camera := Camera3D.new()
	rig.add_child(camera)
	camera.cull_mask = 2
	camera.near = 0.2
	camera.far = 4000
	camera.fov = 54
	camera.make_current()
	var ferry := Transform3D(Basis(Vector3.RIGHT, 0.26) * Basis(Vector3.UP, -0.87) * Basis(Vector3.BACK, -0.44), Vector3(44, -0.4, -85))
	var views := [
		[Vector3(-8, 9, -16), Vector3(-21, 6, -30), Vector3(-27, 1.2, -42)],
		[ferry * Vector3(-29, 11, 33), ferry * Vector3(-34, 8, 14), ferry.origin],
		[ferry * Vector3(-25, 4, 13), ferry * Vector3(-16, 2, 3), ferry * Vector3(-7, -0.2, 0.6)]]
	var output := OS.get_environment("REGZ_FRAMES")
	var frame := 0
	for view in views:
		for step in 60:
			camera.global_position = view[0].lerp(view[1], float(step) / 59.0)
			camera.look_at(view[2])
			await RenderingServer.frame_post_draw
			if root.get_texture().get_image().save_png(output.path_join("yard-%03d.png" % frame)) != OK:
				quit(1)
				return
			frame += 1
	print("Recorded ", frame, " shipyard inspection frames")
	quit()
