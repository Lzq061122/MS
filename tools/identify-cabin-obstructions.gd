extends SceneTree
# At a real side glance classify the nearest visible mesh by intersecting its rendered triangles.
func _initialize():call_deferred("run")
func run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var g=current_scene
	while g.state.is_empty():await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	g.mode_choice.current_tab=g.MODES.find("free")
	g.cabin_choice.select(2)
	g._select_session()
	while g.configuring:await process_frame
	g._start()
	g.deck.stow()
	g.menu.hide()
	var r=g.rig
	r.show()
	r.camera.make_current()
	var result:Dictionary={}
	for side in [-1.,1.]:
		var state:Array=g.state.camera[1]
		g.bridge.send({"kind":"tick","dt":.05,"control":{"x":0,"y":0,"z":0,"roll":0},"mouse":[(state[1]-side*1.57)/.0025,state[0]/.0025],"commands":[],"look":true,"shot":false})
		await g.bridge.received
		r.update_displays(.05,false,false)
		var rows:Dictionary={}
		var screen:Vector2=root.get_visible_rect().size
		for fx in [.28,.44,.52,.60,.72]:
			for fy in [.39,.53,.65,.76]:
				var p:=Vector2(fx,fy)*screen
				var cam:Camera3D=r.camera
				var eye=cam.project_ray_origin(p)
				var ray=cam.project_ray_normal(p)
				var nearest=INF
				var winner=""
				for mesh in r.cabin_instance.find_children("*","MeshInstance3D",true,false):
					if not mesh.layers & r.INTERIOR or not mesh.is_visible_in_tree() or mesh==r.wall or not mesh.mesh:continue
					var inv=mesh.global_transform.affine_inverse()
					var pos=inv*eye
					var dir=inv.basis*ray
					if mesh.get_aabb().intersects_ray(pos,dir)==null:continue
					var f:PackedVector3Array=mesh.mesh.get_faces()
					for i in range(0,f.size(),3):
						var norm=(f[i+2]-f[i]).cross(f[i+1]-f[i])
						if norm.dot(dir)>=0:continue
						var hit=Geometry3D.ray_intersects_triangle(pos,dir,f[i],f[i+1],f[i+2])
						if hit==null:continue
						var z=(mesh.to_global(hit)-eye).dot(ray)
						if z<cam.near or z>=nearest:continue
						nearest=z
						winner=str(r.cabin_instance.get_path_to(mesh))+" @"+str(snappedf(z,.001))+"m"
				rows[str(Vector2(fx,fy))]=winner
		result[str(side)]=rows
	var f=FileAccess.open(OS.get_environment("GULL_OCCLUSION_OUT"),FileAccess.WRITE)
	f.store_string(JSON.stringify(result,"  "))
	f.close()
	g._quit_game()
