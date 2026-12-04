extends Control

signal inspection_closed
signal animation_skipped
signal mechanism_cue(clip: String)
const SCREEN_SIZE := Vector2(2.35,2.76)
const UI_SIZE := Vector2i(600,704)
const EYE := Vector3(.65,9.07,27.5)
const PAL := {
	"deck":"344047", "plate":"495a5f", "lightplate":"a4b0a7", "structure":"232f34",
	"recess":"131e23", "edge":"687678", "copper":"bc6842", "rail":"c18a45", "glass":"162529"
}
var scene_view := SubViewport.new()
var panel_view := SubViewport.new()
var world := Node3D.new()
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
var berth_lamp: OmniLight3D
var returned := false
var gangway_shutters: Array[MeshInstance3D] = []
var terminal_requested := true
var arm_links: Array[MeshInstance3D] = []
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
	piece.look_at_from_position((a+b)*.5,b,Vector3.RIGHT if absf((b-a).normalized().y)>.96 else Vector3.UP)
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
	sky.background_color=Color("#25333a")
	sky.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	sky.ambient_light_color=Color("#bbc9cb")
	sky.ambient_light_energy=.70
	env.environment=sky
	world.add_child(env)
	var key:=DirectionalLight3D.new()
	world.add_child(key)
	key.rotation_degrees=Vector3(-51,-32,0)
	key.light_color=Color("#fae7d0")
	key.light_energy=1.75
	key.shadow_enabled=true
	key.directional_shadow_max_distance=65
	for pair in [[Vector3(11,14,-2),Color("#a0d5dc"),2.8],[Vector3(-6,9,2),Color("#efb384"),2.2]]:
		var light:=OmniLight3D.new()
		world.add_child(light)
		light.position=pair[0]
		light.light_color=pair[1]
		light.light_energy=pair[2]
		light.omni_range=23
	var floor_panel:=box(world,Vector3(64,1,74),Vector3(0,-.56,0),"deck")
	var tread:=ShaderMaterial.new()
	tread.shader=preload("res://hangar_deck.gdshader")
	floor_panel.material_override=tread
	box(world,Vector3(60,25,.6),Vector3(0,11.6,-18.6),"structure")
	box(world,Vector3(60,.5,58),Vector3(0,23.1,1),"structure")
	for x in [-24.,-16.,-8.,0.,8.,16.,24.]:
		box(world,Vector3(7.78,17.2,.30),Vector3(x,9.2,-18.12),"plate")
		box(world,Vector3(7.54,.64,.32),Vector3(x,4.45,-17.91),"copper")
		box(world,Vector3(.22,22,.60),Vector3(x-4,11,-17.8),"edge")
		for y in [2.0,7.2,13.5]:
			box(world,Vector3(7.5,.075,.13),Vector3(x,y,-17.88),"structure")
	for z in [-16.,-8.,0.,8.,16.,24.]:
		for side in [-1.,1.]:
			var x:float=side*20.8
			box(world,Vector3(.52,22,.6),Vector3(x,10.9,z),"plate")
			rod(world,Vector3(x,16,z),Vector3(side*15.7,21.1,z),.41,"edge",.52)
			box(world,Vector3(.52,1.8,7.7),Vector3(x,14,z),"structure")
			box(world,Vector3(.34,.11,6.9),Vector3(side*19.9,13.9,z),"white")
		box(world,Vector3(42,.46,.48),Vector3(0,20.94,z),"plate")
		box(world,Vector3(42,.29,.48),Vector3(0,22.30,z),"plate")
		for k in range(-5,5):
			rod(world,Vector3(k*4,20.99,z),Vector3(k*4+2,22.26,z),.18,"edge")
			rod(world,Vector3(k*4+2,22.26,z),Vector3(k*4+4,20.99,z),.18,"edge")
		for lamp in [-11.,0.,11.]:
			box(world,Vector3(5,.30,.82),Vector3(lamp,20.53,z),"recess")
			box(world,Vector3(4.78,.095,.54),Vector3(lamp,20.34,z),"white")
	for x in [-10.,15.]:
		box(world,Vector3(1.65,.24,29),Vector3(x,5.38,-4),"edge")
		box(world,Vector3(.08,.08,29),Vector3(x-.76,6.48,-4),"rail")
		box(world,Vector3(.08,.08,29),Vector3(x-.76,5.94,-4),"edge")
		for z in range(-16,11,3):
			box(world,Vector3(.07,1.13,.07),Vector3(x-.76,5.97,z),"rail")
			rod(world,Vector3(x+1.9,3.5,z),Vector3(x-.72,5.30,z),.15,"structure")
	# The service lift is built to a 1.80 m crew member's reach; handrails rise 1.05 m.
	for z in range(-12,7,3):
		box(world,Vector3(33,.018,.09),Vector3(.5,-.037,z),"edge")
	for x in [-6.,13.1]:
		box(world,Vector3(.13,.028,21),Vector3(x,-.018,-2.5),"rail")
	world.add_child(turntable)
	turntable.position=Vector3(6.6,0,-2.6)
	cylinder(turntable,Vector3(0,.11,0),7.3,.28,"recess")
	cylinder(turntable,Vector3(0,.30,0),6.88,.18,"edge")
	cylinder(turntable,Vector3(0,.415,0),6.58,.10,"plate")
	for i in 32:
		var a:=TAU*i/32
		var tab:=box(turntable,Vector3(.12,.02,.37),Vector3(6.72*sin(a),.401,6.72*cos(a)),"rail" if i%4==0 else "recess")
		tab.rotation.y=a
	# Berth door crossed by pressure battens; the copper perimeter is the door seal.
	for side in [-1.,1.]:
		var x:float=4.0+side*4.15
		box(world,Vector3(8.17,16.4,.42),Vector3(x,8.25,-17.45),"structure")
		for bay in range(5):
			var y:=1.6+3.18*bay
			box(world,Vector3(7.79,2.91,.22),Vector3(x,y,-17.10),"plate")
			box(world,Vector3(6.96,.09,.18),Vector3(x,y-.97,-16.92),"edge")
			box(world,Vector3(.41,.41,.18),Vector3(x-side*3.39,y,-16.92),"recess")
		box(world,Vector3(.19,16.6,.28),Vector3(4.0+side*8.42,8.25,-17.04),"copper")
		for latch_y in [2.1,6.4,11.8]:
			box(world,Vector3(.8,.31,.47),Vector3(4.0+side*.69,latch_y,-16.90),"edge")
	for x in [-5.8,14.4]:
		box(world,Vector3(.9,17,1.1),Vector3(x,8.5,-7.8),"plate")
		box(world,Vector3(.24,15.8,.19),Vector3(x,8.4,-7.16),"edge")
		box(world,Vector3(2.0,2.7,2.1),Vector3(x,13.0,-7.8),"rail")
		box(world,Vector3(1.68,.18,4.1),Vector3(x,11.76,-6.42),"structure")
		box(world,Vector3(.11,.085,3.55),Vector3(x-.7,11.61,-6.4),"amber")
		for side in [-1.,1.]:
			var p:=Vector3(x+side*.95,12.9,-7.8)
			var reel:=cylinder(world,p,.85,.25,"structure")
			reel.rotation.z=PI/2
			var hub:=cylinder(world,p+Vector3(side*.17,0,0),.52,.16,"edge")
			hub.rotation.z=PI/2
			for i in 6:
				var a:=TAU*i/6
				box(world,Vector3(.023,.12,.12),p+Vector3(side*.27,.35*cos(a),.35*sin(a)),"rail")
		for lamp_y in [9.0,10.2,11.4]:
			service_lamps.append(box(world,Vector3(.27,.86,.10),Vector3(x+.63,lamp_y,-6.94),"amber"))
		for rib in range(5):
			box(world,Vector3(1.40,.12,.13),Vector3(x,12.37+.29*rib,-6.69),"structure")
		var cable_x:float=x-.48
		rod(world,Vector3(cable_x,12,-6.0),Vector3(cable_x,8.0,-6.0),.06,"structure")
		rod(world,Vector3(cable_x+.38,12,-6.0),Vector3(cable_x+.38,8.0,-6.0),.06,"structure")
		box(world,Vector3(.95,.40,.51),Vector3(cable_x+.19,8.01,-6),"copper")
		for y in range(1,17):
			box(world,Vector3(.6,.06,.09),Vector3(x,y,-7.12),"lightplate")
	inscription(world,"B   /   04",Vector3(13.8,16.10,-17.07),1.80,Color("#b4c6bf"))
	inscription(world,"砾港   ·   重装整备区",Vector3(13.8,14.63,-17.06),.46,Color("#d1dcd6"))
	inscription(world,"EQUIPMENT  LOCK",Vector3(-11.9,6.12,-17.70),.48,Color("#e0cfac"))
	for x in [-15.,-12.,-9.]:
		box(world,Vector3(2.78,3.55,.45),Vector3(x,2.5,-17.53),"recess")
		box(world,Vector3(2.47,3.22,.18),Vector3(x,2.47,-17.24),"plate")
		box(world,Vector3(.39,.3,.12),Vector3(x+.7,2.5,-17.06),"edge")
	# Portable work station and a helmeted service technician give the parked rig a scale.
	var cart:=Node3D.new()
	world.add_child(cart)
	cart.position=Vector3(12.35,0,4.8)
	box(cart,Vector3(2.3,1,.94),Vector3(0,.71,0),"copper")
	box(cart,Vector3(2.43,.12,1.04),Vector3(0,1.28,0),"edge")
	for y in [.57,.81,1.05]:
		box(cart,Vector3(1.8,.16,.03),Vector3(0,y,.483),"recess")
		box(cart,Vector3(1.55,.035,.06),Vector3(0,y+.025,.505),"edge")
	for x in [-.85,.85]:
		for z in [-.33,.33]:
			var wheel:=cylinder(cart,Vector3(x,.22,z),.19,.14,"recess")
			wheel.rotation.z=PI/2
	var worker:=Node3D.new()
	world.add_child(worker)
	worker.position=Vector3(10.4,0,5.3)
	worker.rotation.y=-.48
	var jacket:=capsule(worker,Vector3(0,1.20,0),.216,.60,"rail")
	jacket.scale.z=.72
	box(worker,Vector3(.35,.07,.27),Vector3(0,1.03,0),"lightplate")
	box(worker,Vector3(.33,.064,.25),Vector3(0,.94,0),"structure")
	var helmet:=capsule(worker,Vector3(0,1.61,0),.15,.34,"lightplate")
	helmet.scale.z=1.06
	box(worker,Vector3(.24,.105,.10),Vector3(0,1.61,.115),"glass")
	for side in [-1.,1.]:
		box(worker,Vector3(.045,.21,.02),Vector3(side*.10,1.26,.147),"lightplate")
		var knee:=Vector3(side*.13,.48,.03)
		rod(worker,Vector3(side*.10,.94,0),knee,.16,"structure")
		rod(worker,knee,Vector3(side*.16,.16,.005),.14,"plate")
		var elbow:=Vector3(side*.27,1.08,.07)
		rod(worker,Vector3(side*.18,1.38,0),elbow,.13,"rail")
		var hand:=Vector3(side*.19,.94,.25)
		rod(worker,elbow,hand,.12,"rail")
		capsule(worker,hand,.066,.15,"structure")
		box(worker,Vector3(.18,.13,.30),Vector3(side*.16,.08,.045),"recess")
	box(worker,Vector3(.32,.035,.22),Vector3(0,.95,.25),"plate")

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
	craft_berth.rotation.y=PI-.56

func set_craft(source:Node3D,id:String)->void:
	if not is_instance_valid(source) or (is_instance_valid(craft) and craft_id==id): return
	if is_instance_valid(craft):
		craft.hide()
		craft.queue_free()
	craft=source.duplicate(0) as Node3D
	craft_berth.add_child(craft)
	craft.transform=source.transform
	craft.visible=true
	craft_id=id

func _build_console()->void:
	world.add_child(tablet_anchor)
	tablet_anchor.add_child(tablet)
	var s:=SCREEN_SIZE
	box(tablet,Vector3(s.x+.19,s.y+.20,.16),Vector3(0,0,-.085),"structure")
	box(tablet,Vector3(s.x+.12,.051,.20),Vector3(0,s.y*.5+.055,-.025),"edge")
	box(tablet,Vector3(s.x+.12,.09,.20),Vector3(0,-s.y*.5-.048,-.025),"edge")
	for side in [-1.,1.]:
		box(tablet,Vector3(.065,s.y+.27,.225),Vector3(side*(s.x*.5+.095),0,-.045),"rail")
		for y in [-1.,1.]:
			var stud:=cylinder(tablet,Vector3(side*(s.x*.5+.091),y*(s.y*.5+.04),.064),.027,.018,"recess")
			stud.rotation.x=PI/2
	box(tablet,Vector3(.34,.013,.033),Vector3(-s.x*.42,-s.y*.5-.035,.081),"cyan")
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
	for i in 2:
		var link:=box(tablet_anchor,Vector3(.19,.25,1),Vector3.ZERO,"plate" if i==0 else "edge")
		arm_links.append(link)
	box(tablet_anchor,Vector3(1.06,.30,1.8),Vector3(0,4.18,-.62),"structure")
	box(tablet_anchor,Vector3(1.38,.16,4.30),Vector3(0,4.47,-1.3),"edge")

func _pose_console()->void:
	if not is_instance_valid(hinge):return
	var aspect:=maxf(1.0,size.x/maxf(1.0,size.y))
	# Keep the work tablet and craft in frame on common monitor aspect ratios.
	var dz:=4.30
	var x:= -tan(deg_to_rad(22.0))*dz*aspect*.50
	tablet_anchor.position=EYE+Vector3(x,0,-dz)
	var f:=smoothstep(0.0,1.0,open_fraction)
	tablet.position=Vector3(0,(1-f)*4.05,-(1-f)*.65)
	tablet.rotation=Vector3((1-f)*deg_to_rad(-70),deg_to_rad(4.0),0)
	var p0:=Vector3(0,4.19,-.53)
	var p2:=tablet.position+tablet.basis*Vector3(0,SCREEN_SIZE.y*.5+.08,-.04)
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
	var previous_power:=powered
	powered=open_fraction>=.975 and not inspection and not boarding and terminal_requested
	if powered and not previous_power:mechanism_cue.emit("latch")
	screen.visible=powered
	skip_hint.visible=not inspection and open_fraction<.975 and enabled and terminal_requested
	inspection_hint.visible=inspection

func mark_return(value:bool)->void:
	returned=value
	for lamp in service_lamps:
		lamp.material_override=materials["cyan" if returned else "amber"]
	berth_lamp.light_energy=1.9 if returned else .45
	berth_lamp.light_color=Color("#9cddc8" if returned else "#e9ac6a")

func open_deck()->void:
	if enabled and not boarding:return
	enabled=true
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
