extends SceneTree
# Locate the original pin end-ring vertices on the actually imported, batched Godot mesh.
var dst=OS.get_environment("R05_OUT")
func _initialize():call_deferred("run")
func arr(v):return [v.x,v.y,v.z]
func xy(v):return [v.x,v.y]
func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	g.arm_choice.select(0)
	g._select_session()
	while g.configuring:await process_frame
	var r=g.rig
	var eyes=r.diagnostic_eye
	var viewport=r.diagnostic
	var source=JSON.parse_string(FileAccess.get_file_as_string(dst.path_join("bearings.json")))
	var result=[]
	for sample in source:
		var node=r._named("hull-close",r.hull_nodes,sample.node)
		var fore=r._named("hull-close",r.hull_nodes,sample.node.replace("Elbow","OutputFrame").replace("Knee","OutputFrame"))
		var verts=PackedVector3Array()
		var body=r.pilot.global_transform.affine_inverse()
		for mesh in fore.find_children("*","MeshInstance3D",true,false):
			if not mesh.mesh or not mesh.is_visible_in_tree():continue
			var t=body*mesh.global_transform
			for j in mesh.mesh.get_surface_count():
				for v in mesh.mesh.surface_get_arrays(j)[Mesh.ARRAY_VERTEX]:verts.append(t*v)
		var centers=[]
		var worst=0.
		for ring in sample.probes:
			var centroid=Vector3.ZERO
			for p in ring:
				var target=Vector3(p[0],p[1],p[2])
				var best=INF
				var found=Vector3.ZERO
				for v in verts:
					var dist=v.distance_squared_to(target)
					if dist<best:
						best=dist
						found=v
				centroid+=found/ring.size()
				worst=maxf(worst,sqrt(best))
			centers.append(centroid)
		var visible_axis=(centers[1]-centers[0]).normalized()
		var drive_axis=(body.basis*node.global_basis.x).normalized()
		if visible_axis.dot(drive_axis)<0:visible_axis=-visible_axis
		var entry={"node":sample.node,"max_vertex_error_m":worst,"ends":[arr(centers[0]),arr(centers[1])],"visible_axis":arr(visible_axis),"drive_axis":arr(drive_axis),"axis_error_deg":rad_to_deg(visible_axis.angle_to(drive_axis)),"checked_vertices":64}
		if "Elbow" in sample.node:
			viewport.size=Vector2i(800,620)
			viewport.transparent_bg=true
			viewport.render_target_update_mode=SubViewport.UPDATE_ALWAYS
			eyes.projection=Camera3D.PROJECTION_ORTHOGONAL
			eyes.size=4.8
			var pin=(centers[0]+centers[1])*.5
			var normal=drive_axis.cross(visible_axis).normalized()
			if normal.z>0:normal=-normal
			eyes.global_position=r.pilot.to_global(pin+normal*20)
			eyes.look_at(r.pilot.to_global(pin),Vector3.UP)
			r._toggle_layer(fore,32,true)
			for lamp in r.find_children("*","DirectionalLight3D",true,false):
				lamp.light_cull_mask|=32
				lamp.layers|=32
			eyes.cull_mask=32
			var pts=[]
			for point in [pin, pin+drive_axis*1.35, pin+visible_axis*1.35]:
				pts.append(xy(eyes.unproject_position(r.pilot.to_global(point))))
			entry["pixels"]=pts
			for i in 3:await RenderingServer.frame_post_draw
			viewport.get_texture().get_image().save_png(dst.path_join(sample.node+"-bearing.png"))
			r._toggle_layer(fore,32,false)
		result.append(entry)
	var file=FileAccess.open(dst.path_join("bearing-native.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify(result,"  "))
	file.close()
	print("R05 joint bearings ",result.size())
	quit()
