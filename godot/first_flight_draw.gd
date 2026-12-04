extends RefCounted
# Warm actual scene surfaces in small batches while the opaque service deck owns the screen.
const PREVIEW_LAYER:=1<<18
const EXTERIOR_PREVIEW:=1<<19
const BATCH:=20
var active:=false
var pane_mask:=0
var optical_mask:=0
var complete:Dictionary={}
var timings:Array=[]

func boundary(name:String):
	var t:=Time.get_ticks_usec()
	timings.append([name,t])

func reveal(rig)->void:
	if not active:return
	rig.camera.cull_mask=pane_mask
	rig.surround_eye.cull_mask=optical_mask
	rig.set_wall_dark(rig.wall_dark)

func prepare(rig,deck,still_current:Callable)->void:
	if DisplayServer.get_name()=="headless" or not deck.enabled:return
	while active:
		await rig.get_tree().process_frame
		if not still_current.call():return
	var dims:=Vector2i(rig.get_viewport().get_texture().get_size()*rig.scene_scale).max(Vector2i(2,2))
	var profile:String=str(dims)+"/"+str(rig.surround.msaa_3d)
	var keys:Array=[]
	var sources:Array=[]
	for piece in [[rig.cabin_instance,"cab:"+rig.active_cabin+str(rig.legacy_panorama),true],[rig.sky,"sky",false],[rig.planet,"planet",false],[rig.stage,"map:"+rig.active_map,false],[rig.hull_instance,"hull:"+rig.active_loadout,false],[rig.enemy_instance,"enemy:"+rig.active_enemy,false],[rig.wing_unit,"wing",false],[rig.escort_ship,"transport",false],[rig.patrol_scene,"patrol",false]]:
		var key:String=profile+"/"+str(piece[1])
		if is_instance_valid(piece[0]) and not complete.has(key):
			sources.append(piece)
			keys.append(key)
	if sources.is_empty():return
	for i in rig.marks.size():
		var key:String=profile+"/mark:"+rig.active_map+"/"+str(i)
		if not complete.has(key):
			sources.append([rig.marks[i],"mark"+str(i),false])
			keys.append(key)
	active=true
	timings.clear()
	boundary("begin")
	var cam:Camera3D=rig.camera
	var sensor:Camera3D=rig.surround_eye
	var vp:SubViewport=rig.surround
	pane_mask=cam.cull_mask
	optical_mask=sensor.cull_mask
	var prior_visibility:bool=rig.visible
	cam.cull_mask=0
	sensor.cull_mask=0
	rig.show()
	vp.size=dims
	vp.render_target_update_mode=SubViewport.UPDATE_ONCE
	await RenderingServer.frame_post_draw
	boundary("empty buffers")
	var valid:bool=still_current.call()
	var tagged:Array[MeshInstance3D]=[]
	for src in sources:
		if not valid:break
		var optics:Camera3D=cam if src[2] else sensor
		var original:int=pane_mask if src[2] else optical_mask
		var preview:int=PREVIEW_LAYER if src[2] else EXTERIOR_PREVIEW
		var candidates:Array=src[0].find_children("*","MeshInstance3D",true,false)
		if src[0] is MeshInstance3D:candidates.push_front(src[0])
		# Sector meshes merge thousands of triangles and multiple material families into a few nodes.
		var count:=3 if src[0]==rig.stage else BATCH
		for offset in range(0,candidates.size(),count):
			var group:Array=candidates.slice(offset,offset+count)
			for mesh in group:
				if mesh.is_visible_in_tree() and (mesh.layers & original)!=0:
					mesh.layers|=preview
					tagged.append(mesh)
			optics.cull_mask=preview
			if optics==sensor:vp.render_target_update_mode=SubViewport.UPDATE_ONCE
			await RenderingServer.frame_post_draw
			boundary(str(src[1])+"."+str(offset))
			valid=still_current.call()
			if not valid:break
	if valid:
		# Exercise the real full-size optical buffers once after their surfaces have been drawn.
		sensor.cull_mask=optical_mask
		vp.render_target_update_mode=SubViewport.UPDATE_ONCE
		await RenderingServer.frame_post_draw
		boundary("complete exterior")
		valid=still_current.call()
	if valid:
		cam.cull_mask=pane_mask
		await RenderingServer.frame_post_draw
		valid=still_current.call()
	if valid:
		for key in keys:complete[key]=true
	cam.cull_mask=pane_mask
	sensor.cull_mask=optical_mask
	for mesh in tagged:
		if is_instance_valid(mesh):mesh.layers&=~(PREVIEW_LAYER|EXTERIOR_PREVIEW)
	vp.render_target_update_mode=SubViewport.UPDATE_ALWAYS if (valid or not deck.enabled) and rig.wall and not rig.wall_dark else SubViewport.UPDATE_DISABLED
	rig.visible=prior_visibility
	boundary("complete station")
	active=false
