extends Control

signal inspection_closed
signal animation_skipped
signal mechanism_cue(clip: String)
const SCREEN_SIZE := Vector2(1.94,1.66)
const UI_SIZE := Vector2i(490,420)
const CRADLE_LIGHT_LAYER := 1 << 12
const EYE := Vector3(-1.1,8.6,33.2)
const PAL := {
	"deck":"60747d", "plate":"6b7e87", "lightplate":"bfcbc7", "structure":"2e404c",
	"canvas":"a4864e", "coverall":"424e53", "webbing":"384440", "visor":"24363f", "recess":"1b252b", "edge":"9aabae", "copper":"9d7751", "rail":"d8ad4c", "glass":"233946"
}
var scene_view := SubViewport.new()
var panel_view := SubViewport.new()
var world := Node3D.new()
var berth_model: Node3D
var detail_view := false
var focus_amount := 0.0
var camera := Camera3D.new()
var tablet_anchor := Node3D.new()
var tablet := Node3D.new()
var craft_berth := Node3D.new()
var turntable:=Node3D.new()
var craft: Node3D
var craft_id := ""
var materials := {}
var meshes := {}
var face: Font
var service_lamps: Array[MeshInstance3D] = []
var service_arm:Node3D
var wrench_joint:Node3D
var maintenance_time:=0.0
var ventilation:AudioStreamPlayer
var berth_lamp: OmniLight3D
var returned := false
var gangway_shutters: Array[MeshInstance3D] = []
var terminal_requested := true
var arm_links: Array[MeshInstance3D] = []
var cable: Array[MeshInstance3D] = []
var hinge: Node3D
var screen: MeshInstance3D
var screen_material: StandardMaterial3D
var skip_hint := Label.new()
var inspection_hint := Label.new()
var inspection := false
var boarding := false
var open_fraction := 0.0
var orbit_angle := .32
var orbit_radius := 28.0
var orbit_pitch := .12
var orbit_target := Vector3(6.6,8.90,-2.6)
var transition_time := 0.0
var orbit_drag := false
var enabled := false
var powered := false
var pointer_on := false

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	scene_view.own_world_3d = true
	scene_view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	scene_view.msaa_3d = Viewport.MSAA_2X
	add_child(scene_view)
	scene_view.add_child(world)
	var image := TextureRect.new()
	image.texture = scene_view.get_texture()
	image.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	image.stretch_mode = TextureRect.STRETCH_SCALE
	image.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(image)
	image.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	panel_view.size = UI_SIZE
	panel_view.disable_3d = true
	panel_view.gui_embed_subwindows = true
	panel_view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(panel_view)
	world.add_child(camera)
	camera.fov = 44
	camera.near = .12
	camera.far = 145
	camera.make_current()
	for key in PAL:
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(PAL[key])
		mat.roughness = .50 if key in ["edge","lightplate"] else .78
		mat.metallic = .42 if key in ["edge","plate","structure"] else .17
		materials[key] = mat
	for pair in [["white","e1f3e5"],["amber","ffa44c"],["cyan","92dacf"]]:
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(pair[1])
		mat.emission_enabled = true
		mat.emission = Color(pair[1])
		mat.emission_energy_multiplier = 1.45
		materials[pair[0]] = mat
	_build_bay()
	_build_console()
	for widget in [skip_hint,inspection_hint]:
		add_child(widget)
		widget.mouse_filter = Control.MOUSE_FILTER_IGNORE
		widget.add_theme_font_override("font",face)
		widget.add_theme_font_size_override("font_size",15)
		widget.add_theme_color_override("font_color",Color("#e8ede5"))
		widget.add_theme_color_override("font_shadow_color",Color("#18252c"))
		widget.add_theme_constant_override("shadow_offset_x",1)
		widget.add_theme_constant_override("shadow_offset_y",2)
		widget.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
		widget.offset_top=-35
		widget.offset_bottom=-9
		widget.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	skip_hint.text = "空格 / Esc 跳过"
	inspection_hint.text = "拖动转台　滚轮调整距离　Esc 返回平板"
	inspection_hint.hide()
	resized.connect(_resize_view)
	_resize_view()
	open_deck()

func _resize_view() -> void:
	if size.x<2 or size.y<2: return
	scene_view.size = Vector2i(get_viewport().get_texture().get_size())
	if panel_view.size_2d_override==Vector2i.ZERO:
		panel_view.size_2d_override=UI_SIZE
		panel_view.size_2d_override_stretch=true
	var pixel_ratio:=clampf(scene_view.size.y/840.0,1.0,2.8)
	panel_view.size=Vector2i((Vector2(UI_SIZE)*pixel_ratio).round())
	_pose_console()

func box(parent: Node3D, dimensions: Vector3, point: Vector3, finish: String) -> MeshInstance3D:
	var key := str(dimensions)
	if not meshes.has(key):
		var shape := BoxMesh.new()
		shape.size = dimensions
		meshes[key] = shape
	var piece := MeshInstance3D.new()
	piece.mesh = meshes[key]
	piece.material_override = materials[finish]
	parent.add_child(piece)
	piece.position = point
	return piece

func rod(parent: Node3D,a:Vector3,b:Vector3,width:float,finish:String,depth:float=0.0) -> MeshInstance3D:
	var piece := box(parent,Vector3(width,width if depth==0 else depth,a.distance_to(b)),(a+b)*.5,finish)
	piece.basis=Basis.looking_at(b-a,Vector3.RIGHT if absf((b-a).normalized().y)>.96 else Vector3.UP)
	return piece

func cylinder(parent:Node3D, p:Vector3,r:float,h:float,finish:String) -> MeshInstance3D:
	var key := "cyl%f:%f"%[r,h]
	if not meshes.has(key):
		var shape:=CylinderMesh.new()
		shape.top_radius=r
		shape.bottom_radius=r
		shape.height=h
		shape.radial_segments=20
		meshes[key]=shape
	var item:=MeshInstance3D.new()
	item.mesh=meshes[key]
	item.material_override=materials[finish]
	parent.add_child(item)
	item.position=p
	return item

func capsule(parent:Node3D,p:Vector3,r:float,h:float,finish:String)->MeshInstance3D:
	var shape:=CapsuleMesh.new()
	shape.radius=r
	shape.height=h
	shape.radial_segments=12
	shape.rings=4
	var part:=MeshInstance3D.new()
	part.mesh=shape
	part.material_override=materials[finish]
	parent.add_child(part)
	part.position=p
	return part

func suit_limb(parent:Node3D,a:Vector3,b:Vector3,r:float,finish:String)->MeshInstance3D:
	var limb:=capsule(parent,(a+b)*.5,r,a.distance_to(b)+r*.88,finish)
	limb.quaternion=Quaternion(Vector3.UP,(b-a).normalized())
	return limb

func inscription(parent:Node3D,line:String,p:Vector3,height:float,color:Color) -> Label3D:
	var label:=Label3D.new()
	label.font=face
	label.text=line
	label.font_size=96
	label.pixel_size=height/96.0
	label.modulate=color
	label.outline_size=0
	label.double_sided=false
	parent.add_child(label)
	label.position=p
	return label

func _build_bay()->void:
	var env := WorldEnvironment.new()
	var sky := Environment.new()
	sky.background_mode=Environment.BG_COLOR
	sky.background_color=Color("#384651")
	var interior_sky:=Sky.new()
	var radiance:=PanoramaSkyMaterial.new()
	radiance.panorama=preload("res://art/berth_radiance.hdr")
	interior_sky.sky_material=radiance
	sky.sky=interior_sky
	sky.reflected_light_source=Environment.REFLECTION_SOURCE_SKY
	sky.fog_enabled=true
	sky.fog_density=.00185
	sky.fog_light_color=Color("#45565e")
	sky.fog_aerial_perspective=0.0
	sky.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	sky.ambient_light_color=Color("#b9c7d4")
	sky.ambient_light_energy=.83
	env.environment=sky
	world.add_child(env)
	# Work lights focus on the parked aircraft; the darker structural bay
	# leaves its pale armour readable against the rear pressure closures.
	var wash:=DirectionalLight3D.new()
	world.add_child(wash)
	wash.rotation_degrees=Vector3(-32,-36,0)
	wash.light_color=Color("#fce9cb")
	wash.light_energy=1.04
	wash.light_cull_mask=CRADLE_LIGHT_LAYER
	var raking:=DirectionalLight3D.new()
	raking.name="BayRakingLight"
	world.add_child(raking)
	raking.rotation_degrees=Vector3(-41,-39,0)
	raking.light_color=Color("#dce7ed")
	raking.light_energy=.57
	raking.shadow_enabled=true
	raking.shadow_bias=.060
	raking.shadow_normal_bias=.78
	raking.directional_shadow_max_distance=110
	for setup in [[Vector3(-2,19,13),Vector3(6.2,8.5,-2.8),Color("#ffedd2"),2.0,44.0,false],
			[Vector3(15.8,16,9),Vector3(6.6,8.0,-2.6),Color("#d9eaf3"),1.35,49.0,false],
			[Vector3(3,17,-10),Vector3(7.4,9,-2.6),Color("#dde8f6"),1.5,52.0,false]]:
		var light:=SpotLight3D.new()
		world.add_child(light)
		light.position=setup[0]
		light.look_at(setup[1])
		light.light_color=setup[2]
		light.light_energy=setup[3]
		light.spot_angle=setup[4]
		light.spot_attenuation=.66
		light.spot_range=44
		light.shadow_enabled=setup[5]
	berth_model=preload("res://art/service_berth.glb").instantiate()
	world.add_child(berth_model)
	for part in berth_model.find_children("*","MeshInstance3D",true,false):
		for i in part.mesh.get_surface_count():
			var original=part.get_active_material(i)
			if not original is StandardMaterial3D:continue
			var id:String=original.resource_name.to_lower()
			if id not in ["spine","liner","armor","piston","ochre","edge","deck"]:continue
			var panel:=ShaderMaterial.new()
			panel.shader=preload("res://berth_panels.gdshader")
			panel.set_shader_parameter("coating",original.albedo_color)
			panel.set_shader_parameter("metallic_base",original.metallic)
			panel.set_shader_parameter("rough_base",original.roughness)
			panel.set_shader_parameter("plate",id in ["liner","armor","deck"])
			panel.set_shader_parameter("brushed",id in ["edge","piston"])
			part.set_surface_override_material(i,panel)
	var floor_panel:=box(world,Vector3(53,.8,97),Vector3(0,-.45,-7),"deck")
	var tread:=ShaderMaterial.new()
	tread.shader=preload("res://hangar_deck.gdshader")
	floor_panel.material_override=tread
	for placement in [[Vector3(-5,12,-23),Color("#d7e5ed"),1.2,23.],
			[Vector3(4,8,-44),Color("#d0dbe1"),.9,25.]]:
		var fixture:=OmniLight3D.new()
		world.add_child(fixture)
		fixture.position=placement[0]
		fixture.light_color=placement[1]
		fixture.light_energy=placement[2]
		fixture.omni_range=placement[3]
	world.add_child(turntable)
	turntable.position=Vector3(6.6,0,-2.6)
	cylinder(turntable,Vector3(0,.11,0),7.3,.28,"recess")
	cylinder(turntable,Vector3(0,.30,0),6.88,.18,"edge")
	var lift_surface:=cylinder(turntable,Vector3(0,.415,0),6.58,.10,"plate")
	var lift_finish:=tread.duplicate() as ShaderMaterial
	lift_finish.set_shader_parameter("lift_surface",true)
	lift_surface.material_override=lift_finish
	for side in [-1.,1.]:
		for i in range(4):
			var point:=Vector3(side*(4.0+.28*i),.479,3.40-.34*i)
			var stop:=box(turntable,Vector3(.13,.025,.45),point,"rail")
			stop.rotation.y=-side*.6
	for i in 32:
		var a:=TAU*i/32
		var tab:=box(turntable,Vector3(.12,.02,.37),Vector3(6.72*sin(a),.401,6.72*cos(a)),"rail" if i%4==0 else "recess")
		tab.rotation.y=a
	# Separately wired status lamps are fixed to the service lift asset.
	for x in [-3.65,14.05]:
		for i in range(3):
			service_lamps.append(box(world,Vector3(.10,.19,.09),Vector3(x+.89,11.89+.29*i,-5.96),"amber"))
	inscription(world,"04",Vector3(-15.85,13.0,-11.98),1.78,Color("#edf1df"))
	inscription(world,"03",Vector3(-15.85,13.0,-27.08),1.78,Color("#e2e7df"))
	inscription(world,"02",Vector3(15.85,11.2,-42.28),1.78,Color("#e2e7df"))
	inscription(world,"勤务调度",Vector3(-7.2,10.82,-17.55),.44,Color("#e0e7db"))
	inscription(world,"04    整备升降台",Vector3(14.05,1.31,-6.10),.19,Color("#edeadd"))
	var worker:=Node3D.new()
	world.add_child(worker)
	worker.name="DeckTechnician"
	worker.position=Vector3(3.25,0,7.25)
	worker.rotation.y=.6
	var jacket:=capsule(worker,Vector3(0,1.20,0),.216,.60,"canvas")
	jacket.scale.z=.72
	box(worker,Vector3(.35,.07,.27),Vector3(0,1.03,0),"lightplate")
	box(worker,Vector3(.33,.064,.25),Vector3(0,.94,0),"structure")
	var helmet:=capsule(worker,Vector3(0,1.61,0),.15,.34,"lightplate")
	helmet.scale.z=1.06
	var visor:=capsule(worker,Vector3(0,1.604,.046),.148,.30,"visor")
	visor.scale=Vector3(.99,.40,.96)
	var collar:=cylinder(worker,Vector3(0,1.464,0),.143,.052,"webbing")
	collar.scale.z=.90
	for side in [-1.,1.]:
		var strap:=box(worker,Vector3(.035,.315,.025),Vector3(side*.102,1.212,.14),"webbing")
		strap.rotation.z=side*.20
		box(strap,Vector3(.041,.043,.014),Vector3(0,-.037,.017),"edge")
		box(worker,Vector3(.085,.072,.031),Vector3(side*.116,1.09,.155),"canvas")
		var hearing:=capsule(worker,Vector3(side*.142,1.598,.006),.054,.118,"structure")
		hearing.scale.x=.41
		box(worker,Vector3(.025,.056,.035),Vector3(side*.158,1.603,.012),"canvas")
	for side in [-1.,1.]:
		box(worker,Vector3(.045,.21,.02),Vector3(side*.10,1.26,.147),"lightplate")
		var knee:=Vector3(side*.13,.48,.03)
		suit_limb(worker,Vector3(side*.10,.94,0),knee,.095,"coverall")
		suit_limb(worker,knee,Vector3(side*.16,.16,.005),.079,"coverall")
		capsule(worker,knee+Vector3(0,0,.046),.077,.152,"webbing").scale.z=.54
		var elbow:=Vector3(side*.27,1.08,.07)
		suit_limb(worker,Vector3(side*.18,1.38,0),elbow,.075,"canvas")
		var hand:=Vector3(side*.19,.94,.25)
		suit_limb(worker,elbow,hand,.063,"canvas")
		capsule(worker,hand,.066,.15,"structure")
		box(worker,Vector3(.18,.13,.30),Vector3(side*.16,.08,.045),"recess")
	box(worker,Vector3(.32,.035,.22),Vector3(0,.95,.25),"plate")
	var second:=worker.duplicate(0) as Node3D
	world.add_child(second)
	second.position=Vector3(15.3,5.5,-1.1)
	second.rotation.y=-1.7
	# A tethered service driver over the foreground cart. Only the shoulder and
	# forearm move: the technician's boots remain planted on the flight deck.
	for item in worker.get_children():
		if item is MeshInstance3D and item.position.x>.16 and item.position.y>.9 and item.position.y<1.38:
			item.hide()
	service_arm=Node3D.new()
	worker.add_child(service_arm)
	service_arm.position=Vector3(.18,1.38,0)
	suit_limb(service_arm,Vector3.ZERO,Vector3(.095,-.24,.075),.075,"canvas")
	wrench_joint=Node3D.new()
	service_arm.add_child(wrench_joint)
	wrench_joint.position=Vector3(.095,-.24,.075)
	suit_limb(wrench_joint,Vector3.ZERO,Vector3(-.022,-.11,.186),.063,"canvas")
	capsule(wrench_joint,Vector3(-.022,-.11,.186),.056,.115,"structure")
	var tool:=box(wrench_joint,Vector3(.075,.085,.19),Vector3(-.022,-.107,.235),"plate")
	rod(tool,Vector3(0,0,.05),Vector3(0,0,.18),.028,"edge")
	# Set the service coupling from the extended driver's actual endpoint.
	service_arm.rotation=Vector3(-.31,.10,0)
	wrench_joint.rotation=Vector3(-.14,0,0)
	var drive_tip:=tool.to_global(Vector3(0,0,.18))
	var fitting:=Node3D.new()
	worker.add_child(fitting)
	fitting.global_transform=Transform3D(tool.global_basis,drive_tip)
	box(fitting,Vector3(.32,.22,.055),Vector3(0,0,.061),"plate")
	box(fitting,Vector3(.064,.064,.032),Vector3(0,0,.018),"rail")
	for sign in [-1.,1.]:
		box(fitting,Vector3(.025,.15,.014),Vector3(sign*.127,.0,.027),"recess")
		for row in [0,1]:box(fitting,Vector3(.02,.012,.017),Vector3(sign*.127,-.062+.124*row,.023),"edge")
	box(fitting,Vector3(.10,.012,.010),Vector3(.0,.071,.029),"rail")
	rod(fitting,Vector3(0,0,.034),Vector3(0,0,.0),.037,"recess")
	var rack_foot:=worker.to_local(drive_tip)
	for sign in [-1.,1.]:
		var foot:=Vector3(rack_foot.x+sign*.12,.09,rack_foot.z+.042)
		rod(worker,foot,Vector3(foot.x,rack_foot.y-.068,foot.z),.032,"structure")
		box(worker,Vector3(.09,.07,.11),foot,"recess")
	service_arm.rotation=Vector3.ZERO
	wrench_joint.rotation=Vector3.ZERO
	# Local work light belongs to the inspection cart, below cockpit and craft eyelines.
	var lamp:=box(worker,Vector3(.23,.11,.08),Vector3(-.33,.91,.47),"edge")
	box(lamp,Vector3(.193,.073,.014),Vector3(0,.005,.045),"lightplate")
	var work:=OmniLight3D.new()
	work.name="FittingWorkLamp"
	lamp.add_child(work)
	work.light_color=Color("#ffe8bd")
	work.light_energy=.72
	work.omni_range=2.4

	# The boarding sleeve is stowed above the service platform and lowers during transfer.
	var seal:=Node3D.new()
	seal.name="BoardingSleeve"
	world.add_child(seal)
	seal.position=Vector3(4.9,13.15,8.7)
	for side in [-1.,1.]:
		var gate:=box(seal,Vector3(.94,2.17,.13),Vector3(side*1.62,0,0),"structure")
		gangway_shutters.append(gate)
		box(gate,Vector3(.1,2.12,.065),Vector3(-side*.405,0,.095),"rail")
		box(gate,Vector3(.17,.07,.045),Vector3(side*.09,.76,.10),"amber")
		box(gate,Vector3(.57,.15,.045),Vector3(0,-.55,.10),"plate")
	seal.hide()
	berth_lamp=OmniLight3D.new()
	world.add_child(berth_lamp)
	berth_lamp.position=Vector3(10,10,3)
	berth_lamp.omni_range=12.0
	berth_lamp.light_energy=.45
	berth_lamp.light_color=Color("#e9ac6a")
	turntable.add_child(craft_berth)
	craft_berth.position=Vector3(0,14.6,0)
	craft_berth.rotation.y=PI-.38

func set_craft(source:Node3D,id:String)->void:
	if not is_instance_valid(source) or (is_instance_valid(craft) and craft_id==id): return
	if is_instance_valid(craft):
		craft.hide()
		craft.queue_free()
	craft=source.duplicate(0) as Node3D
	craft_berth.add_child(craft)
	craft.transform=source.transform
	craft.visible=true
	# The flight preview retains its real leg pose. Set the lowest visible sole
	# vertex on the lift rather than guessing from a rotated mesh bounding box.
	var sole:=INF
	for part in craft.find_children("*","MeshInstance3D",true,false):
		if not part.is_visible_in_tree() or not part.mesh:continue
		if part.layers!=0:part.layers|=CRADLE_LIGHT_LAYER
		var bounds:AABB=part.global_transform*part.get_aabb()
		if bounds.position.y>1.75:continue
		for i in part.mesh.get_surface_count():
			var vertices:PackedVector3Array=part.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]
			for vertex in vertices:
				sole=minf(sole,part.to_global(vertex).y)
	if is_finite(sole):
		craft.position.y+=.465-sole
	craft_id=id

func _build_console()->void:
	world.add_child(tablet_anchor)
	tablet_anchor.add_child(tablet)
	var s:=SCREEN_SIZE
	# Recessed glass, die-cast lip, four corner pads and a protected status lamp.
	box(tablet,Vector3(s.x+.115,s.y+.13,.135),Vector3(0,0,-.093),"structure")
	box(tablet,Vector3(s.x+.035,s.y+.034,.072),Vector3(0,0,-.047),"recess")
	for side in [-1.,1.]:
		box(tablet,Vector3(.030,s.y+.039,.076),Vector3(side*(s.x*.5+.027),0,-.006),"edge")
		for y in [-1.,1.]:
			var p:=Vector3(side*(s.x*.5+.043),y*(s.y*.5-.007),-.046)
			box(tablet,Vector3(.08,.13,.17),p,"recess")
			var stud:=cylinder(tablet,p+Vector3(0,0,.093),.012,.012,"edge")
			stud.rotation.x=PI/2
		box(tablet,Vector3(s.x+.035,.028,.059),Vector3(0,side*(s.y*.5+.019),-.003),"edge")
	box(tablet,Vector3(.13,.016,.027),Vector3(-s.x*.42,-s.y*.5-.062,.011),"cyan")
	screen=MeshInstance3D.new()
	var quad:=QuadMesh.new()
	quad.size=s
	screen.mesh=quad
	screen_material=StandardMaterial3D.new()
	screen_material.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	screen_material.albedo_texture=panel_view.get_texture()
	screen_material.texture_filter=BaseMaterial3D.TEXTURE_FILTER_LINEAR
	screen.material_override=screen_material
	tablet.add_child(screen)
	screen.position.z=.014
	hinge=cylinder(tablet_anchor,Vector3.ZERO,.145,.68,"copper")
	hinge.rotation.z=PI/2
	for side in [-1.,1.]:
		var hub:=cylinder(hinge,Vector3(0,side*.361,0),.116,.072,"edge")
		cylinder(hub,Vector3(0,side*.041,0),.064,.025,"recess")
	for i in 2:
		var link:=box(tablet_anchor,Vector3(.112,.137,1),Vector3.ZERO,"structure")
		box(link,Vector3(.044,.09,.85),Vector3(.080,.0,.015),"edge")
		box(link,Vector3(.039,.038,.92),Vector3(-.095,-.006,-.015),"recess")
		arm_links.append(link)
	for i in range(10):
		cable.append(cylinder(tablet_anchor,Vector3.ZERO,.022,1.0,"recess"))
	box(tablet_anchor,Vector3(1.06,.30,1.8),Vector3(0,4.18,-.62),"structure")
	box(tablet_anchor,Vector3(1.38,.16,4.30),Vector3(0,4.47,-1.3),"edge")

func _pose_console()->void:
	if not is_instance_valid(hinge):return
	var aspect:=maxf(1.0,size.x/maxf(1.0,size.y))
	# Keep the work tablet and craft in frame on common monitor aspect ratios.
	var dz:=lerpf(4.65,3.05,focus_amount)
	var half_height:=tan(deg_to_rad(22.0))*dz
	var max_x:=maxf(0.0,half_height*aspect-SCREEN_SIZE.x*.55)
	var x:=-minf(max_x,half_height*aspect*lerpf(.62,.46,focus_amount))
	var y:=-half_height*lerpf(.36,.12,focus_amount)
	tablet_anchor.position=EYE+Vector3(x,y,-dz)
	var f:=smoothstep(0.0,1.0,open_fraction)
	tablet.position=Vector3(0,(1-f)*4.05,-(1-f)*.65)
	tablet.rotation=Vector3(deg_to_rad(-4.0-(1-f)*66),deg_to_rad(7.0),deg_to_rad(-1.1))
	var p0:=Vector3(-.85,4.19,-.53)
	var p2:=tablet.position+tablet.basis*Vector3(-.71,SCREEN_SIZE.y*.5+.047,-.04)
	var p1:=p0.lerp(p2,.54)+Vector3(0,-.02,-.70-.46*f)
	hinge.position=p1
	var ends:=[p0,p1,p2]
	for i in 2:
		var a:Vector3=ends[i]
		var b:Vector3=ends[i+1]
		var l:=arm_links[i]
		l.transform=Transform3D.IDENTITY
		l.position=(a+b)*.5
		l.look_at(tablet_anchor.to_global(b),Vector3.RIGHT)
		l.scale.z=a.distance_to(b)
	# The service loop bends around the knuckle as the arm folds.
	var side:=Vector3(-.165,0,.025)
	var top:=p0+side
	var middle:=p1+side+Vector3(-.02,-.13,.04)
	var end:=p2+side
	var last:=top
	for i in cable.size():
		var t:=float((i%5)+1)/5.0
		var next:=top.bezier_interpolate(top+Vector3(.02,-.25,.08),middle+Vector3(-.04,.18,-.16),middle,t) if i<5 else middle.bezier_interpolate(middle+Vector3(-.04,-.34,.03),end+Vector3(-.10,.16,.18),end,t)
		var delta:=next-last
		if delta.length_squared()>.00001:
			cable[i].transform=Transform3D(Basis(Quaternion(Vector3.UP,delta.normalized())).scaled_local(Vector3(1,delta.length(),1)),(next+last)*.5)
		last=next
	var previous_power:=powered
	powered=open_fraction>=.975 and not inspection and not boarding and terminal_requested
	if powered and not previous_power:mechanism_cue.emit("latch")
	screen.visible=powered
	skip_hint.visible=not inspection and open_fraction<.975 and enabled and terminal_requested
	inspection_hint.visible=inspection

func install_ventilation()->void:
	if DisplayServer.get_name()=="headless":return
	var path:="res://art/berth_ventilation.wav"
	var source:=load(path) as AudioStreamWAV if ResourceLoader.exists(path) else AudioStreamWAV.load_from_file(path)
	if not source:return
	source.loop_mode=AudioStreamWAV.LOOP_FORWARD
	source.loop_end=roundi(source.get_length()*source.mix_rate)
	ventilation=AudioStreamPlayer.new()
	ventilation.stream=source
	ventilation.bus=&"Drive"
	ventilation.pitch_scale=.78
	ventilation.volume_db=-24
	add_child(ventilation)
	if enabled:ventilation.play()

func _exit_tree()->void:
	silence_ventilation()

func silence_ventilation()->void:
	if ventilation:
		ventilation.stop()
		ventilation.stream=null

func mark_return(value:bool)->void:
	returned=value
	for lamp in service_lamps:
		lamp.material_override=materials["cyan" if returned else "amber"]
	berth_lamp.light_energy=1.9 if returned else .45
	berth_lamp.light_color=Color("#9cddc8" if returned else "#e9ac6a")

func open_deck()->void:
	if enabled and not boarding:return
	enabled=true
	if ventilation:ventilation.play()
	boarding=false
	inspection=false
	transition_time=0
	open_fraction=0
	show()
	camera.position=EYE
	camera.rotation=Vector3.ZERO
	scene_view.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	panel_view.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	_pose_console()

func board()->void:
	if not enabled:return
	boarding=true
	inspection=false
	mechanism_cue.emit("valve")
	gangway_shutters[0].get_parent().show()
	transition_time=0
	skip_hint.show()

func stow()->void:
	gangway_shutters[0].get_parent().hide()
	powered=false
	enabled=false
	if ventilation:ventilation.stop()
	boarding=false
	inspection=false
	orbit_drag=false
	scene_view.render_target_update_mode=SubViewport.UPDATE_DISABLED
	panel_view.render_target_update_mode=SubViewport.UPDATE_DISABLED
	hide()

func skip()->bool:
	if not enabled:return false
	if boarding:
		stow()
	elif inspection:
		end_inspection()
	elif open_fraction<1.0 and terminal_requested:
		open_fraction=1
		_pose_console()
	else:return false
	animation_skipped.emit()
	return true

func inspect()->void:
	if not enabled:return
	inspection=true
	orbit_drag=false
	skip_hint.hide()
	inspection_hint.show()

func end_inspection()->void:
	inspection=false
	orbit_drag=false
	open_fraction=1.0
	camera.position=EYE
	camera.rotation=Vector3.ZERO
	_pose_console()
	inspection_closed.emit()

func _process(dt:float)->void:
	if not enabled:return
	transition_time+=dt
	if service_arm and wrench_joint:
		maintenance_time=fmod(maintenance_time+dt,7.6)
		var reach:=smoothstep(.20,1.55,maintenance_time)*(1.-smoothstep(4.55,6.15,maintenance_time))
		var ratchet:=sin((maintenance_time-1.55)*7.)*smoothstep(1.55,2.02,maintenance_time)*(1.-smoothstep(3.9,4.35,maintenance_time))
		service_arm.rotation=Vector3(-.31*reach,.10*reach,0)
		wrench_joint.rotation=Vector3(-.14*reach,.07*ratchet,.14*ratchet)
	if ventilation:
		ventilation.volume_db=-24.0-(16.0*smoothstep(.22,1.55,transition_time) if boarding else 0.0)
	focus_amount=move_toward(focus_amount,1.0 if detail_view else 0.0,dt*3.6)
	if inspection:
		open_fraction=move_toward(open_fraction,0,dt*2.5)
		# Rotate the real maintenance cradle. Keeping the inspection track in the clear
		# aisle prevents the camera from passing through the crane or the reactor-bay wall.
		turntable.rotation.y=lerp_angle(turntable.rotation.y,.32-orbit_angle,1-exp(-dt*10))
		var offset:=Vector3(.06*cos(orbit_pitch),sin(orbit_pitch),.998*cos(orbit_pitch))*orbit_radius
		camera.position=camera.position.lerp(orbit_target+offset,1.0-exp(-dt*9))
		camera.look_at(orbit_target)
	elif boarding:
		open_fraction=move_toward(open_fraction,0,dt*1.75)
		var travel:=smoothstep(.27,1.50,transition_time)
		camera.position=EYE.lerp(Vector3(4.9,13.15,10.16),travel)
		var final_basis:=Basis.looking_at(camera.position.direction_to(Vector3(4.9,13.15,-2.6)),Vector3.UP)
		camera.basis=Basis.IDENTITY.slerp(final_basis,travel)
		var seal:=smoothstep(1.22,1.65,transition_time)
		gangway_shutters[0].position.x=lerpf(-1.62,-.47,seal)
		gangway_shutters[1].position.x=lerpf(1.62,.47,seal)
		if transition_time>=1.68:
			mechanism_cue.emit("latch")
			stow()
	else:
		turntable.rotation.y=lerp_angle(turntable.rotation.y,0.0,1-exp(-dt*8))
		open_fraction=move_toward(open_fraction,1.0 if terminal_requested else 0.0,dt*1.25)
	_pose_console()

func screen_point(pixel:Vector2)->Vector2:
	var uv:=pixel/panel_view.get_visible_rect().size
	var centered:=Vector2(uv.x-.5,.5-uv.y)
	return camera.unproject_position(screen.to_global(Vector3(centered.x*SCREEN_SIZE.x,centered.y*SCREEN_SIZE.y,0)))*size/Vector2(scene_view.size)

func _panel_pixel(p:Vector2)->Vector2:
	var plane:=Plane(screen.global_basis.z,screen.global_position)
	var physical:=p*Vector2(scene_view.size)/size
	var hit=plane.intersects_ray(camera.project_ray_origin(physical),camera.project_ray_normal(physical))
	if hit==null:return Vector2(-1,-1)
	var local:=screen.to_local(hit)
	return Vector2(.5+local.x/SCREEN_SIZE.x,.5-local.y/SCREEN_SIZE.y)*Vector2(UI_SIZE)

func _gui_input(event:InputEvent)->void:
	if not enabled:return
	if inspection:
		if event is InputEventMouseButton:
			if event.button_index==MOUSE_BUTTON_LEFT:orbit_drag=event.pressed
			if event.pressed and event.button_index==MOUSE_BUTTON_WHEEL_UP:orbit_radius=maxf(13,orbit_radius-1.6)
			if event.pressed and event.button_index==MOUSE_BUTTON_WHEEL_DOWN:orbit_radius=minf(32,orbit_radius+1.6)
		elif event is InputEventMouseMotion and orbit_drag:
			orbit_angle-=event.relative.x*.008
			orbit_pitch=clampf(orbit_pitch+event.relative.y*.006,-.27,.66)
		accept_event()
		return
	if not powered or not event is InputEventMouse:return
	var p:=_panel_pixel(event.position)
	if Rect2(Vector2.ZERO,Vector2(UI_SIZE)).has_point(p):
		if not pointer_on:panel_view.notify_mouse_entered()
		pointer_on=true
		var forwarded:=event.duplicate() as InputEventMouse
		var ui_position:=p*panel_view.get_visible_rect().size/Vector2(UI_SIZE)
		forwarded.position=ui_position
		forwarded.global_position=ui_position
		panel_view.push_input(forwarded,true)
		accept_event()
	elif pointer_on:
		pointer_on=false
		panel_view.notify_mouse_exited()
