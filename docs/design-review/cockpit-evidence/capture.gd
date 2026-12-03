extends SceneTree
var g
var r
var dest=OS.get_environment("REGZ_REVIEW_DIR")
var tmp=OS.get_environment("REGZ_PROBE_DIR")
var findings={}
var projections={}
func _initialize(): call_deferred("run")
func v(p):return [p.x,p.y,p.z]
func pv(p):return [p.x,p.y]
func write_json(file,data):
	var f=FileAccess.open(file,FileAccess.WRITE)
	f.store_string(JSON.stringify(data,"  "))
func tick(ctrl={},mouse=Vector2.ZERO,look=false,dt=.05,cmd=[]):
	var control={"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"brake":false,"boost":false,"trigger":false,"shield":false}
	control.merge(ctrl,true)
	g.bridge.send({"kind":"tick","dt":dt,"control":control,"mouse":[mouse.x,mouse.y],"look":look,"commands":cmd,"shot":false})
	await g.bridge.received
	r.update_displays(dt,false,false)
func select_cab(ix,mode="free"):
	g.running=false
	g.started=false
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find(mode)
	g.mode_choice.set_block_signals(false)
	for i in g.maps.size():
		if g.maps[i][0]=="reef":g.map_choice.select(i)
	g.opponent_choice.select(0)
	if mode=="custom":
		for i in g.foes.size():
			if g.foes[i][0]=="pod":g.opponent_choice.select(i)
	g.cabin_choice.select(ix)
	g._select_session()
	while g.configuring:await process_frame
	g._start()
	g.hud.visible=true
	await tick()
func draw_wait():
	for k in 4:await RenderingServer.frame_post_draw
func take(path):
	await draw_wait()
	root.get_texture().get_image().save_png(path)
func color_mat(col,inside=false):
	var m=StandardMaterial3D.new()
	m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode=BaseMaterial3D.CULL_FRONT if inside else BaseMaterial3D.CULL_DISABLED
	m.albedo_color=col
	return m
func measure_view(label):
	var id=r.active_cabin+"-"+label
	g.hud.visible=true
	await take(dest.path_join("views/"+id+".png"))
	var bak={}
	g.hud.visible=false
	if r.wall!=null:
		bak[r.wall]=r.wall.material_override
		r.wall.material_override=color_mat(Color.MAGENTA,true)
	for m in r.monitors:
		bak[m.glass]=m.glass.material_override
		m.glass.material_override=color_mat(Color.MAGENTA)
	for k in r.GLASSES:
		var n=r._named("cab-"+r.active_cabin,r.cabin_nodes,r.GLASSES[k])
		if n:
			bak[n]=n.material_override
			n.material_override=color_mat(Color.GREEN)
	await take(tmp.path_join("mask/"+id+".png"))
	for n in bak:n.material_override=bak[n]
	g.hud.visible=true
func points(n):
	var bb=n.get_aabb()
	return r.pilot.to_local(n.to_global(bb.get_center()))
func snap_projection():
	var s=g.state
	var eye=r.head_sensor.global_position
	var box=Rect2(Vector2.ZERO,Vector2(1440,900))
	var p={}
	for k in ["aim","chest","actual","velocity","forward","target","roll_up"]:
		var q:Vector3
		match k:
			"aim":q=eye+r._vector(s.aim)*100.
			"chest":q=eye+r._vector(s.bodyTarget)*100.
			"actual":q=r._vector(s.aimPoint)
			"velocity":q=eye+r._vector(s.velocity).normalized()*100.
			"forward":q=eye-r.head_sensor.global_basis.z*100.
			"roll_up":q=eye-r.head_sensor.global_basis.z*100.+r.head_sensor.global_basis.y*20.
			"target":q=r._vector(s.track.position) if s.track is Dictionary and s.track.position is Array else r._vector(s.target[1])
		var pt=g.hud._point(q,box)
		p[k]=[pt.rear,pt.edge,pv(pt.p)]
	var data={}
	for key in ["time","map","preset","body","aim","bodyTarget","velocity","speed","closing","distance","acceleration","mode","thrust","jet","ambac","track","fireControl","sortie","wing","mission","weapon","gun","gunStatus","ammo","grip","units","target","held","covered"]:
		data[key]=s.get(key)
	data["sensor"]=v(eye)
	var corners={}
	for k in r.GLASSES:
		var surface=r._named("cab-"+r.active_cabin,r.cabin_nodes,r.GLASSES[k])
		if surface==null:continue
		var bb=surface.get_aabb()
		var quad=[]
		for xy in [Vector2(bb.position.x,bb.end.y),Vector2(bb.end.x,bb.end.y),Vector2(bb.end.x,bb.position.y),Vector2(bb.position.x,bb.position.y)]:
			quad.append(pv(r.camera.unproject_position(surface.to_global(Vector3(xy.x,xy.y,bb.get_center().z)))))
		corners[k]=quad
	data["panels"]=corners
	data["screen"]=p
	return data
func geometry():
	var spec=r.active_cabin
	var named={}
	var positions={}
	for id in r.layout_names["cab-"+spec]:
		if r.cabin_nodes.has(int(id)):
			var n=r.cabin_nodes[int(id)]
			var nm=r.layout_names["cab-"+spec][id]
			named[n]=nm
			positions[nm]=v(points(n) if n is MeshInstance3D else r.pilot.to_local(n.global_position))
	var bounds={}
	var rays={}
	var axes=[Vector3.RIGHT,Vector3.LEFT,Vector3.UP,Vector3.DOWN,Vector3.FORWARD,Vector3.BACK]
	var mnames=["right","left","up","down","front","back"]
	var categories={}
	var shades={}
	for n in r.cabin_instance.find_children("*","MeshInstance3D",true,false):
		if n.mesh==null or not n.is_visible_in_tree():continue
		var names=[]
		var parent=n
		while parent and parent!=r.pilot:
			if named.has(parent):names.append(str(named[parent]))
			parent=parent.get_parent()
		var tag="/".join(names)
		var cat="shell"
		if n==r.wall:cat="wall"
		elif "DisplayGlass" in tag or "Display" in tag and not "Wall" in tag:cat="instrument"
		elif "opticalGlass" in tag:cat="picture"
		elif "pilot" in tag:cat="crew"
		elif "seatCushions" in tag or "eadrest" in tag or "eatPan" in tag:cat="seat"
		var t=r.pilot.global_transform.affine_inverse()*n.global_transform
		var bb=AABB()
		var first=true
		for si in n.mesh.get_surface_count():
			var vertices=n.mesh.surface_get_arrays(si)[Mesh.ARRAY_VERTEX]
			for vertex in vertices:
				var pos=t*vertex
				if first:bb=AABB(pos,Vector3.ZERO);first=false
				else:bb=bb.expand(pos)
		if cat not in bounds:bounds[cat]=bb
		else:bounds[cat]=bounds[cat].merge(bb)
		if not (n==r.wall and spec=="linear"):
			if "physical" not in bounds:bounds.physical=bb
			else:bounds.physical=bounds.physical.merge(bb)
		var candidates=[]
		for i in axes.size():
			if bb.grow(.001).intersects_segment(Vector3.ZERO,axes[i]*5.)!=null:candidates.append(i)
		if not candidates.is_empty():
			var tri=n.mesh.get_faces()
			for j in range(0,tri.size(),3):
				var a=t*tri[j];var b=t*tri[j+1];var cc=t*tri[j+2]
				for i in candidates:
					var hit=Geometry3D.ray_intersects_triangle(Vector3.ZERO,axes[i],a,b,cc)
					if hit!=null and hit.length()>.005:
						var k=mnames[i]
						if not rays.has(k) or hit.length()<rays[k][0]:rays[k]=[hit.length(),cat,tag.left(100)]
		categories[n]=cat
		shades[n]=n.material_override
	var bjson={}
	for k in bounds:bjson[k]=[v(bounds[k].position),v(bounds[k].end)]
	findings[spec]={"boxes":bjson,"eye_rays":rays,"nodes":positions,"sensor":v(r.pilot.to_local(r.head_sensor.global_position))}
	var sh=Shader.new()
	sh.code="shader_type spatial;render_mode unshaded,cull_disabled;uniform vec3 cut;uniform vec3 origin;uniform float threshold;uniform vec3 paint:source_color;varying vec3 wp;void vertex(){wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;}void fragment(){if(dot(wp-origin,cut)>threshold)discard;ALBEDO=paint*(0.36+0.64*abs(dot(normalize(NORMAL),normalize(vec3(-0.35,0.65,0.7)))));}"
	var colors={"shell":Color("#8696a4"),"wall":Color("#677d89"),"picture":Color("#719cad"),"crew":Color("#d59c63"),"seat":Color("#847563"),"instrument":Color("#53baad")}
	r.diagnostic.transparent_bg=false
	r.diagnostic.size=Vector2i(1440,900)
	r.diagnostic_eye.cull_mask=r.INTERIOR
	r.diagnostic_eye.projection=Camera3D.PROJECTION_ORTHOGONAL
	r.diagnostic_eye.size=5.05 if spec=="linear" else 3.8
	r.diagnostic.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	for label in ["section","top","side"]:
		var axis=Vector3(.83,.43,-.69).normalized() if label=="section" else (Vector3.UP if label=="top" else Vector3.RIGHT)
		var mats={}
		for k in colors:
			var mat=ShaderMaterial.new()
			mat.shader=sh;mat.set_shader_parameter("paint",colors[k])
			mat.set_shader_parameter("origin",r.pilot.global_position)
			mat.set_shader_parameter("cut",(r.pilot.global_basis*axis).normalized())
			mat.set_shader_parameter("threshold",10. if k in ["crew","seat","instrument"] else (.0 if label=="section" else .08))
			mats[k]=mat
		for n in categories:n.material_override=mats[categories[n]]
		r.diagnostic_eye.global_position=r.pilot.to_global(axis*6.)
		r.diagnostic_eye.look_at(r.pilot.global_position,Vector3.FORWARD if label=="top" else Vector3.UP)
		await draw_wait()
		r.diagnostic.get_texture().get_image().save_png(dest.path_join("structure/"+spec+"-"+label+".png"))
	for n in shades:n.material_override=shades[n]
	r.diagnostic.render_target_update_mode=SubViewport.UPDATE_DISABLED
func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	r=g.rig
	g.set_process(false)
	g.set_physics_process(false)
	for ix in 3:
		await select_cab(ix)
		for label in ["front","left","right","up","down","panel","rear-quarter"]:
			var yaw=0.;var pitch=0.
			match label:
				"left":yaw=1.57
				"right":yaw=-1.57
				"rear-quarter":yaw=-2.25
				"up":pitch=.98
				"down":pitch=-1.35
				"panel":
					var q=points(r._named("cab-"+r.active_cabin,r.cabin_nodes,r.GLASSES.fire))
					yaw=atan2(-q.x,-q.z);pitch=asin(q.normalized().y)
			await tick({},Vector2((g.state.camera[1][1]-yaw)/.0025,(g.state.camera[1][0]-pitch)/.0025),true)
			await measure_view(label)
		await geometry()
		print("CABIN ",r.active_cabin)
	write_json(dest.path_join("space.json"),findings)
	await select_cab(2,"custom")
	for i in 45:await tick({"z":1})
	for i in 7:await tick({"x":1})
	await tick({"hold":true},Vector2(29,2))
	projections["prior"]=snap_projection()
	for i in 4:await tick({"hold":true})
	projections["combat"]=snap_projection()
	g.hud.visible=false
	await take(dest.path_join("layouts/combat-base.png"))
	await select_cab(2,"escort")
	for i in 36:await tick({"z":1})
	projections["escort"]=snap_projection()
	g.hud.visible=false
	await take(dest.path_join("layouts/escort-base.png"))
	write_json(dest.path_join("frames.json"),projections)
	quit()
