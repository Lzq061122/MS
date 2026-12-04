extends "res://../tools/check-combat-view.gd"
# Identical worker input sequence and physical camera for each rendering backend.
var root_dir:String=OS.get_environment("GULL_RENDER_PAIR")
var meta:Dictionary
var backend:String

func measure(label:String,view:SubViewport=null):
	var cpu:Array=[]
	var gpu:Array=[]
	var secondary:Array=[]
	var ms:Array=[]
	var last:=Time.get_ticks_usec()
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(),true)
	if view:RenderingServer.viewport_set_measure_render_time(view.get_viewport_rid(),true)
	for i in 44:
		await RenderingServer.frame_post_draw
		var now:=Time.get_ticks_usec()
		if i>=12:
			ms.append((now-last)*.001)
			cpu.append(RenderingServer.viewport_get_measured_render_time_cpu(root.get_viewport_rid()))
			gpu.append(RenderingServer.viewport_get_measured_render_time_gpu(root.get_viewport_rid()))
			if view:secondary.append(RenderingServer.viewport_get_measured_render_time_gpu(view.get_viewport_rid()))
		last=now
	meta[label]={"worker_s":g.state.time,"pose":g.state.body,"view":str(g.deck.camera.global_transform if label=="hangar" else root.get_camera_3d().global_transform),
		"fps_interval_ms":ms,"root_cpu_ms":cpu,"root_gpu_ms":gpu,"secondary_gpu_ms":secondary,
		"vram_bytes":RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED),
		"draw_calls":RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)}

func snap(id:String):
	for i in 2:await RenderingServer.frame_post_draw
	var image=root.get_texture().get_image()
	image.save_png(root_dir.path_join(backend+"-"+id+".png"))

func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty() or g.configuring:await process_frame
	g.set_process(false)
	g.set_physics_process(false)
	root.mode=Window.MODE_WINDOWED
	root.size=Vector2i(1440,900)
	root.scaling_3d_scale=1.
	backend=RenderingServer.get_current_rendering_method()
	meta={"driver":RenderingServer.get_current_rendering_driver_name(),"gpu":RenderingServer.get_video_adapter_name(),"api":RenderingServer.get_video_adapter_api_version(),"resolution":[1440,900],"aa":root.msaa_3d,"berth_aa":g.deck.scene_view.msaa_3d,"optics_aa":g.rig.surround.msaa_3d,"scene_scale":root.scaling_3d_scale,"berth_tonemap":g.deck.world.get_world_3d().environment.tonemap_mode,"exposure":g.deck.world.get_world_3d().environment.tonemap_exposure}
	var signatures:Dictionary={}
	for file in ["generated/hull-close.glb","generated/cab-panorama.glb","generated/map-reef.glb","generated/enemy-ms.glb","art/service_berth.glb","art/crew_glove_left.glb","art/crew_glove_right.glb","panorama.gdshader","berth_panels.gdshader","reef_enamel.gdshader"]:
		signatures[file]=FileAccess.get_sha256("res://"+file)
	meta["sha256"]=signatures
	g.deck.set_process(false)
	g.deck._process(2.2)
	g.deck._pose_console()
	await snap("hangar")
	await measure("hangar",g.deck.scene_view)
	g.deck.panel_view.get_texture().get_image().save_png(root_dir.path_join(backend+"-tablet-feed.png"))
	await select("custom","reef","ms",0)
	if g.deck.enabled:g.deck.skip()
	g.rig.show();g.rig.camera.make_current();g.menu.hide();g.hud.show()
	for i in 22:await tick({},[["lock",null]] if i==0 else [])
	await snap("pilot")
	await measure("pilot",g.rig.surround)
	g.rig.surround.get_texture().get_image().save_png(root_dir.path_join(backend+"-optics-feed.png"))
	var station=g.rig.service_station
	var nav:SubViewport=station.screens[0][1]
	nav.get_texture().get_image().save_png(root_dir.path_join(backend+"-nav-feed.png"))
	var surface:MeshInstance3D=station.screen_glass[0]
	var w:float=surface.mesh.size.x
	var left:Vector2=g.rig.camera.unproject_position(surface.to_global(Vector3(-w/2.,0,0)))
	var right:Vector2=g.rig.camera.unproject_position(surface.to_global(Vector3(w/2.,0,0)))
	meta["nav"]={"surface_px":left.distance_to(right),"texture_px":str(nav.size),"small_normal_px":20.*left.distance_to(right)/512.}
	g.rig.large_type=true
	for i in 4:await tick({})
	await snap("large")
	nav.get_texture().get_image().save_png(root_dir.path_join(backend+"-large-nav-feed.png"))
	root.scaling_3d_scale=.67
	g.rig.scene_scale=.67
	await tick({})
	await snap("large-67")
	root.scaling_3d_scale=1
	g.rig.scene_scale=1
	g.rig.large_type=false
	g.rig.chase_tactical=false
	camera_key()
	for i in 14:await tick({})
	await snap("shoulder")
	await measure("chase")
	for i in 32:
		await tick({"trigger":true})
		if g.state.fx.any(func(f):return f.kind=="muzzle" and f.get("owner","")!="enemy"):
			meta["flash"]={"time":g.state.time,"fx":g.state.fx}
			await snap("discharge")
			break
	var f=FileAccess.open(root_dir.path_join(backend+".json"),FileAccess.WRITE)
	f.store_string(JSON.stringify(meta,"  "))
	f.close()
	g._quit_game()
