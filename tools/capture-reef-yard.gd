extends SceneTree

# Fixed inspection cameras in the same world, with the runtime scene importer and lighting.
func _initialize():
	call_deferred("run")

func run():
	var dest:=OS.get_environment("REGZ_FRAMES")
	var suffix:=OS.get_environment("REGZ_VARIANT")
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	var rig=load("res://render_rig.gd").new()
	root.add_child(rig)
	var stage=rig._spawn("map-reef",rig,2)
	if rig.has_method("style_sector"):rig.style_sector(stage,"reef")
	var cam:=Camera3D.new()
	rig.add_child(cam)
	cam.cull_mask=2;cam.near=.20;cam.far=4000;cam.fov=54;cam.make_current()
	var ferry:=Transform3D(Basis(Vector3.RIGHT,.26)*Basis(Vector3.UP,-.87)*Basis(Vector3.BACK,-.44),Vector3(44,-.4,-85))
	for pose in [
		["bridge",Vector3(-12,8,-18),Vector3(-27,1.2,-42)],
		["ferry",ferry*Vector3(-29,11,33),ferry*Vector3(0,0,0)],
		["service-lock",ferry*Vector3(-20,3.3,7),ferry*Vector3(-7,-.2,.6)]]:
		cam.global_position=pose[1];cam.look_at(pose[2])
		for i in 5:await RenderingServer.frame_post_draw
		var im:=root.get_texture().get_image()
		if im.save_png(dest.path_join(suffix+"-reef-"+pose[0]+".png"))!=OK:
			push_error("Cannot save reef view");quit(1);return
	print("REEF REVIEW ",suffix," complete")
	quit()
