extends Node3D

const INTERIOR := 1
const EXTERIOR := 2
const AIRFRAME := 4
const CARRIED := 8
const SENSOR_HOUSING := 16
const PANEL_SIZE := Vector2i(480,226)
const GLASSES := {"navigation":"navigationDisplayGlass","actuator":"actuatorDisplayGlass",
	"limb":"limbDisplayGlass","fire":"fireDisplayGlass"}

var camera: Camera3D
var sun:DirectionalLight3D
var reef_shadows:=true
var head_sensor: Node3D
var optical_view := Transform3D.IDENTITY
var forward_framing := Quaternion(Vector3.RIGHT,deg_to_rad(-12.0))
var grip_bearing := Quaternion.IDENTITY
var inspection_weight := 0.0
var surround: SubViewport
var surround_eye: Camera3D
var pilot: Node3D
var face: Font
var diagnostic: SubViewport
var chase_eye: Camera3D
var chase_requested := false
var chase_active := false
var chase_tactical := true
var chase_distance := 26.0
var chase_arm := 26.0
var disabled_flight:Dictionary={}
var effects := preload("res://combat_effects.gd").new()
var diagnostic_eye: Camera3D
var diagnostic_image: TextureRect
var layout_names: Dictionary
var retro: Array = []
var service_station: Node3D
var legacy_panorama := false
var large_type := false
var high_contrast := false
var simplified_hud := false
var scene_scale := 1.0
var texture_filter := BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
var current_sortie := ""
var active_cabin := ""
var active_map := ""
var active_enemy := ""
var active_loadout := ""
var wall_dark := false
var panels: Dictionary = {}
var monitors: Array = []
var marks: Array[Node3D] = []
var beams: Array[MeshInstance3D] = []
var shells: Array[MeshInstance3D] = []
var stage: Node3D
var sky: Node3D
var planet: MeshInstance3D
var cabin_instance: Node3D
var hull_instance: Node3D
var weapon_mount: Node3D
var primary_handle: Node3D
var support_handle: Node3D
var support_palm: Node3D
var capacitor_a: Node3D
var capacitor_b: Node3D
var hammer_head: Node3D
var blade_trail := ImmediateMesh.new()
var enemy_instance: Node3D
var escort_ship: Node3D
var wing_unit: Node3D
var wing_plumes:Array[Node3D]=[]
var wing_velocity:=Vector3.ZERO
var wing_burn:=0.0
var patrol_scene: Node3D
var cabin_nodes: Dictionary
var hull_nodes: Dictionary
var enemy_nodes: Dictionary
var enemy_lens: Node3D
var lens_light: MeshInstance3D
var impact_light: MeshInstance3D
var colored_materials: Dictionary = {}
var canvas_clock := 0.0
var panel_clock := 0.0
var wall: MeshInstance3D
var next_frame: Dictionary = {}
var scenes: Dictionary = {}
var sortie_assets:=preload("res://sortie_assets.gd").new()
var first_draw:=preload("res://first_flight_draw.gd").new()


func _ready() -> void:
	var light := DirectionalLight3D.new()
	sun=light
	sun.directional_shadow_max_distance=115
	sun.shadow_bias=.045
	light.layers = INTERIOR | EXTERIOR | AIRFRAME | CARRIED | SENSOR_HOUSING
	light.rotation_degrees = Vector3(-38,-126,0)
	light.light_color = Color("#fff1d6")
	light.light_energy = 1.42
	add_child(light)
	var rim := DirectionalLight3D.new()
	rim.rotation_degrees = Vector3(18,50,0)
	rim.light_color = Color("#a5c8dc")
	rim.light_energy = .42
	rim.light_cull_mask = EXTERIOR | AIRFRAME | CARRIED | SENSOR_HOUSING
	rim.layers = rim.light_cull_mask
	add_child(rim)
	var environment := WorldEnvironment.new()
	var ambience := Environment.new()
	ambience.background_mode = Environment.BG_COLOR
	ambience.background_color = Color("#040810")
	ambience.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambience.ambient_light_color = Color("#a9b9d6")
	ambience.ambient_light_energy = .54
	var reflected:=ShaderMaterial.new()
	reflected.shader=preload("res://orbital_reflection.gdshader")
	var orbital_sky:=Sky.new()
	orbital_sky.radiance_size=Sky.RADIANCE_SIZE_128
	orbital_sky.sky_material=reflected
	ambience.sky=orbital_sky
	ambience.reflected_light_source=Environment.REFLECTION_SOURCE_SKY
	environment.environment = ambience
	add_child(environment)
	pilot = Node3D.new()
	pilot.name = "PilotFrame"
	add_child(pilot)
	camera = Camera3D.new()
	camera.fov = 69.0
	camera.near = .035
	camera.far = 5500
	pilot.add_child(camera)
	camera.make_current()
	camera.cull_mask = INTERIOR
	camera.rotation_order = EULER_ORDER_YXZ
	chase_eye = Camera3D.new()
	chase_eye.name = "FlightChaseCamera"
	chase_eye.fov = 62.0
	chase_eye.near = .16
	chase_eye.far = camera.far
	chase_eye.cull_mask = EXTERIOR | AIRFRAME | SENSOR_HOUSING | CARRIED
	add_child(chase_eye)
	add_child(effects)
	surround = _viewport(Vector2i(2,2))
	surround_eye = Camera3D.new()
	surround_eye.cull_mask = EXTERIOR | AIRFRAME
	surround_eye.fov = camera.fov
	surround_eye.near = .12
	surround_eye.far = camera.far
	surround.add_child(surround_eye)
	surround_eye.make_current()
	var data := FileAccess.get_file_as_string("res://generated/nodes.json")
	var parsed = JSON.parse_string(data)
	if parsed is Dictionary:
		layout_names = parsed
	sky = _spawn("sky",self,EXTERIOR)
	if sky != null:
		var space := _indexed(sky)
		if space.get(1) is MeshInstance3D:
			var dome: MeshInstance3D = space[1]
			var original := dome.get_active_material(0) as StandardMaterial3D
			if original != null:
				var material := original.duplicate() as StandardMaterial3D
				material.cull_mode = BaseMaterial3D.CULL_FRONT
				material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				dome.material_override = material
	planet = MeshInstance3D.new()
	var ball := SphereMesh.new()
	ball.radius = 350
	ball.height = 700
	ball.radial_segments = 96
	ball.rings = 48
	planet.mesh = ball
	var gas := ShaderMaterial.new()
	gas.shader = preload("res://planet.gdshader")
	planet.material_override = gas
	planet.layers = EXTERIOR
	planet.visible = false
	add_child(planet)
	lens_light = _signal_light(.32,Color("#ffac58"))
	impact_light = MeshInstance3D.new()
	var flash := QuadMesh.new()
	flash.size = Vector2(1.8,1.8)
	var sparks := ShaderMaterial.new()
	sparks.shader = preload("res://impact.gdshader")
	impact_light.mesh = flash
	impact_light.material_override = sparks
	impact_light.layers = EXTERIOR
	impact_light.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	impact_light.hide()
	add_child(impact_light)
	var trail := MeshInstance3D.new()
	trail.mesh = blade_trail
	trail.layers = EXTERIOR | CARRIED
	trail.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var afterglow := StandardMaterial3D.new()
	afterglow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	afterglow.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	afterglow.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	afterglow.vertex_color_use_as_albedo = true
	afterglow.cull_mode = BaseMaterial3D.CULL_DISABLED
	trail.material_override = afterglow
	add_child(trail)
	for i in 5:
		var beam := MeshInstance3D.new()
		var cylinder := CylinderMesh.new()
		cylinder.top_radius = .048
		cylinder.bottom_radius = .048
		cylinder.height = 1
		cylinder.radial_segments = 8
		beam.mesh = cylinder
		beam.layers = EXTERIOR
		var glow := StandardMaterial3D.new()
		glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		glow.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		beam.material_override = glow
		var sheath:=MeshInstance3D.new()
		sheath.mesh=cylinder
		sheath.material_override=glow.duplicate()
		sheath.scale=Vector3(3.3,.999,3.3)
		sheath.layers=EXTERIOR
		sheath.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		beam.add_child(sheath)
		add_child(beam)
		beam.visible = false
		beams.append(beam)
	diagnostic = _viewport(Vector2i(400,225))
	diagnostic.transparent_bg = true
	diagnostic_eye = Camera3D.new()
	diagnostic_eye.cull_mask = AIRFRAME | SENSOR_HOUSING
	diagnostic_eye.fov = 42
	diagnostic.add_child(diagnostic_eye)
	diagnostic_eye.make_current()


func _exit_tree() -> void:
	sortie_assets.keep([])
	for view in panels.values():
		if is_instance_valid(view.viewport):
			view.viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED


func _vector(a: Array) -> Vector3:
	return Vector3(a[0],a[1],a[2])


func _quaternion(a: Array) -> Quaternion:
	return Quaternion(a[0],a[1],a[2],a[3]).normalized()


func _viewport(dimensions: Vector2i) -> SubViewport:
	var viewport := SubViewport.new()
	viewport.size = dimensions
	viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(viewport)
	viewport.world_3d = get_viewport().world_3d
	return viewport


func _indices(node: Node, result: Dictionary) -> void:
	var n := String(node.name)
	if node is Node3D and n.begins_with("gull_") and n.substr(5).is_valid_int():
		result[n.substr(5).to_int()] = node
	for child in node.get_children():
		_indices(child,result)


func _indexed(root: Node3D) -> Dictionary:
	var result := {}
	_indices(root,result)
	if not result.has(0):
		result[0] = root
	return result


func _set_layer(node: Node, layer: int) -> void:
	if node is VisualInstance3D:
		node.layers = layer
	for child in node.get_children():
		_set_layer(child,layer)


func _toggle_layer(node: Node, layer: int, enabled: bool) -> void:
	if node is VisualInstance3D:
		node.layers = (node.layers | layer) if enabled else (node.layers & ~layer)
	for child in node.get_children():
		_toggle_layer(child,layer,enabled)


func _signal_light(radius: float, tint: Color) -> MeshInstance3D:
	var marker := MeshInstance3D.new()
	var ball := SphereMesh.new()
	ball.radius = radius
	ball.height = radius * 2
	var paint := StandardMaterial3D.new()
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.albedo_color = tint
	marker.mesh = ball
	marker.material_override = paint
	marker.layers = EXTERIOR
	marker.hide()
	add_child(marker)
	return marker


func style_sector(region:Node3D,id:String)->void:
	sun.shadow_enabled=(id=="reef" and reef_shadows)
	if id=="reef" and region:
		region.add_child(preload("res://reef_lighting.gd").new())

func _use_mesh_colors(root: Node3D) -> void:
	var reef_finish:ShaderMaterial
	for instance in root.find_children("*","MeshInstance3D",true,false):
		var mesh := instance.mesh as ArrayMesh
		if mesh == null:
			continue
		for i in mesh.get_surface_count():
			if not (mesh.surface_get_format(i) & Mesh.ARRAY_FORMAT_COLOR):
				continue
			var original := instance.get_active_material(i) as BaseMaterial3D
			if original!=null and original.resource_name=="Reef hull enamel":
				if reef_finish==null:
					reef_finish=ShaderMaterial.new()
					reef_finish.shader=preload("res://reef_enamel.gdshader")
				instance.set_surface_override_material(i,reef_finish)
				continue
			if original == null or original.vertex_color_use_as_albedo:
				continue
			if not colored_materials.has(original):
				var colored := original.duplicate() as BaseMaterial3D
				colored.vertex_color_use_as_albedo = true
				colored_materials[original] = colored
			instance.set_surface_override_material(i,colored_materials[original])


func prime_selection(map_id:String,preset:String,loadout:String,foe:String,wing:bool,escort:bool,patrol:bool)->void:
	var ids:=["map-"+map_id,"cab-"+preset,"hull-"+loadout]
	if not foe.is_empty():ids.append("enemy-"+("ms" if foe=="encounter" else foe))
	if wing:ids.append("wing-skate")
	if escort:ids.append("escort-transport")
	if patrol:ids.append("patrol-scenery")
	sortie_assets.request(ids,scenes)

func prepare_sortie(frame:Dictionary,still_current:Callable)->void:
	if DisplayServer.get_name()=="headless":return
	var plan:Dictionary={}
	if frame.preset!=active_cabin:plan["cab-"+frame.preset]=INTERIOR
	if frame.map!=active_map:
		plan["map-"+frame.map]=EXTERIOR
		for i in frame.marks.size():plan["mark-%s-%d"%[frame.map,i]]=EXTERIOR
	if frame.loadout!=active_loadout:plan["hull-"+frame.loadout]=AIRFRAME
	if frame.enemyId!=active_enemy and not frame.enemyId.is_empty():plan["enemy-"+frame.enemyId]=EXTERIOR
	if frame.get("wing") is Dictionary and wing_unit==null:plan["wing-skate"]=EXTERIOR
	if frame.get("mission") is Dictionary and escort_ship==null:plan["escort-transport"]=EXTERIOR
	if frame.get("route")=="patrol" and patrol_scene==null:plan["patrol-scenery"]=EXTERIOR
	sortie_assets.keep(plan.keys())
	sortie_assets.request(plan.keys(),scenes)
	for id in plan:
		while not sortie_assets.collect(id,scenes):
			await get_tree().process_frame
			if not still_current.call():return
		if sortie_assets.staged.has(id):continue
		var begin:=Time.get_ticks_usec()
		var instance:=_make_model(id,plan[id])
		if instance!=null:sortie_assets.staged[id]=instance
		if sortie_assets.timings.size()>=100:sortie_assets.timings.pop_front()
		sortie_assets.timings.append([id,(Time.get_ticks_usec()-begin)/1000.])
		await get_tree().process_frame
		if not still_current.call():return

func _spawn(asset:String,parent:Node3D,layer:int)->Node3D:
	var model:Node3D=sortie_assets.staged.get(asset)
	if model:sortie_assets.staged.erase(asset)
	else:model=_make_model(asset,layer)
	if model:parent.add_child(model)
	return model

func _make_model(asset:String,layer:int)->Node3D:
	var path := "res://generated/" + asset + ".glb"
	if not scenes.has(asset):
		var imported := path + ".import"
		var valid_import := not FileAccess.file_exists(imported) or not FileAccess.get_file_as_string(imported).contains("valid=false")
		var scene: PackedScene
		if valid_import and ResourceLoader.exists(path,"PackedScene"):
			scene = load(path) as PackedScene
		if scene == null:
			var doc := GLTFDocument.new()
			var state := GLTFState.new()
			if doc.append_from_file(path,state) != OK:
				push_error("无法加载模型 " + path)
				return null
			var model := doc.generate_scene(state)
			scene = PackedScene.new()
			scene.pack(model)
			model.free()
		scenes[asset] = scene
	var root: Node3D = scenes[asset].instantiate()
	_set_layer(root,layer)
	_use_mesh_colors(root)
	_filter_branch(root)
	return root


func set_surface_filter(value: int) -> void:
	if texture_filter == value: return
	texture_filter = value
	_filter_branch(self)

func _filter_branch(node: Node) -> void:
	if node is MeshInstance3D and node.mesh:
		for surface in node.mesh.get_surface_count():
			var mat = node.get_active_material(surface)
			if mat is StandardMaterial3D: mat.texture_filter = texture_filter
	for child in node.get_children():
		if child is Node3D: _filter_branch(child)


func _pose(changes: Array, nodes: Dictionary) -> void:
	for row in changes:
		var node: Node3D = nodes.get(int(row[0]))
		if node == null:
			continue
		if row.size() > 12:
			var parent: Node3D = nodes.get(int(row[12]))
			if parent != null and node.get_parent() != parent:
				node.reparent(parent,false)
			if row.size() > 14 and int(node.get_meta("in_hand_view",-1)) != int(row[14]):
				_toggle_layer(node,CARRIED,bool(row[14]))
				node.set_meta("in_hand_view",int(row[14]))
			var exterior := int(row[13])
			if exterior >= 0 and int(node.get_meta("exterior_feed",-1)) != exterior:
				_toggle_layer(node,EXTERIOR,exterior != 0)
				node.set_meta("exterior_feed",exterior)
		var q := Quaternion(row[4],row[5],row[6],row[7]).normalized()
		var s := Vector3(row[8],row[9],row[10])
		if s.x == 0 or s.y == 0 or s.z == 0:
			node.visible = false
			continue
		node.transform = Transform3D(Basis(q).scaled_local(s),Vector3(row[1],row[2],row[3]))
		node.visible = bool(row[11])


func _named(asset: String, nodes: Dictionary, source: String) -> Node3D:
	var names: Dictionary = layout_names.get(asset,{})
	for key in names:
		if names[key] == source:
			return nodes.get(int(key))
	return null


func _texture(mesh: MeshInstance3D, viewport: SubViewport) -> void:
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_texture = viewport.get_texture()
	material.uv1_scale = Vector3(1,-1,1)
	material.uv1_offset = Vector3(0,1,0)
	mesh.material_override = material


func _switch_cabin(preset: String) -> void:
	active_cabin = preset
	service_station = null
	if cabin_instance != null:
		cabin_instance.hide()
		cabin_instance.queue_free()
	for view in panels.values():
		view.viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
		view.viewport.queue_free()
	for view in monitors:
		view.viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
		view.viewport.queue_free()
	panels.clear()
	monitors.clear()
	var asset := "cab-" + preset
	cabin_instance = _spawn(asset,pilot,INTERIOR)
	if cabin_instance == null:
		return
	cabin_nodes = _indexed(cabin_instance)
	wall = _named(asset,cabin_nodes,"panoramicDisplayWall") as MeshInstance3D
	if preset == "linear":
		# The authored segmented dome has transparent picture panels between opaque ribs.
		wall = MeshInstance3D.new()
		var lining := SphereMesh.new()
		lining.radius = 2.3
		lining.height = 4.6
		wall.mesh = lining
		wall.layers = INTERIOR
		wall.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		cabin_instance.add_child(wall)
	if wall != null:
		var film := ShaderMaterial.new()
		film.shader = preload("res://panorama.gdshader")
		film.set_shader_parameter("feed",surround.get_texture())
		film.set_shader_parameter("show_seams",preset == "panorama" and legacy_panorama)
		wall.material_override = film
	if preset == "panorama" and not legacy_panorama:
		service_station = preload("res://service_cockpit.gd").new()
		cabin_instance.add_child(service_station)
		service_station.build(self)
		_set_monitor_power()
		return
	for key in GLASSES:
		var surface := _named(asset,cabin_nodes,GLASSES[key]) as MeshInstance3D
		if surface != null:
			_create_panel(key,surface)
	if preset == "analog":
		for spec in retro:
			var glass := _named(asset,cabin_nodes,"opticalGlass-"+spec.id) as MeshInstance3D
			if glass != null:
				_create_monitor(spec,glass)
	_set_monitor_power()


func _create_panel(key: String, surface: MeshInstance3D) -> void:
	var viewport := _viewport(PANEL_SIZE)
	viewport.disable_3d = key != "limb"
	var backing := ColorRect.new()
	backing.color = Color("#0d1720") if active_cabin != "panorama" else Color("#19182a")
	backing.size = Vector2(PANEL_SIZE)
	if key == "limb":
		backing.size.y = 43
	viewport.add_child(backing)
	var title := Label.new()
	title.position = Vector2(20,9)
	title.add_theme_font_override("font",face)
	title.add_theme_color_override("font_color",Color("#9bdcca"))
	title.add_theme_font_size_override("font_size",26)
	backing.add_child(title)
	panels[key] = {"viewport":viewport,"title":title}
	if key == "limb":
		var eye := Camera3D.new()
		eye.cull_mask = CARRIED
		eye.fov = 41
		eye.near = .1
		var monitor_env := Environment.new()
		monitor_env.background_mode = Environment.BG_COLOR
		monitor_env.background_color = Color("#172431")
		monitor_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		monitor_env.ambient_light_color = Color("#d9e3ec")
		monitor_env.ambient_light_energy = .85
		eye.environment = monitor_env
		viewport.add_child(eye)
		eye.make_current()
		panels[key].eye = eye
	else:
		var value := Label.new()
		value.position = Vector2(20,53)
		value.add_theme_font_override("font",face)
		value.add_theme_color_override("font_color",Color("#e4eef3"))
		value.add_theme_font_size_override("font_size",27)
		backing.add_child(value)
		panels[key].value = value
	_texture(surface,viewport)


func _create_monitor(spec: Dictionary, glass: MeshInstance3D) -> void:
	var width := 768 if spec.id=="front" else 360
	var viewport := _viewport(Vector2i(width,roundi(width*float(spec.h)/float(spec.w))))
	var optical_eye := Camera3D.new()
	optical_eye.cull_mask = EXTERIOR | AIRFRAME
	optical_eye.keep_aspect = Camera3D.KEEP_HEIGHT
	var center := Vector3(spec.x,spec.y,spec.z).rotated(Vector3.UP,-float(spec.yaw))
	var near := .12
	var scale := near / -center.z
	optical_eye.set_frustum(spec.h*scale,Vector2(center.x,center.y)*scale,near,5500)
	viewport.add_child(optical_eye)
	optical_eye.make_current()
	_texture(glass,viewport)
	var bounds := glass.get_aabb()
	var corners: Array[Vector3] = []
	for x in [bounds.position.x,bounds.end.x]:
		for y in [bounds.position.y,bounds.end.y]:
			corners.append(Vector3(x,y,bounds.get_center().z))
	monitors.append({"viewport":viewport,"eye":optical_eye,"glass":glass,"spec":spec,"corners":corners,"drawn":false})


func set_wall_dark(dark: bool) -> void:
	wall_dark = dark
	_set_monitor_power()


func _set_monitor_power() -> void:
	var powered := wall != null and (active_cabin != "panorama" or not wall_dark)
	surround.render_target_update_mode = SubViewport.UPDATE_ALWAYS if powered else SubViewport.UPDATE_DISABLED
	if wall != null:
		wall.material_override.set_shader_parameter("display_on",powered)


func _mount_head_sensor(asset: String) -> void:
	_set_layer(_named(asset,hull_nodes,"headOptics"),SENSOR_HOUSING)
	var optics := _named(asset,hull_nodes,"pairedRangefinder")
	var glass := _named(asset,hull_nodes,"pairedRangefinder • 防护玻璃") as MeshInstance3D
	var chips := _named(asset,hull_nodes,"pairedRangefinder • 成像芯片") as MeshInstance3D
	var window_center := glass.to_global(glass.get_aabb().get_center())
	var chip_center := chips.to_global(chips.get_aabb().get_center())
	head_sensor = Node3D.new()
	optics.add_child(head_sensor)
	head_sensor.global_transform = Transform3D(Basis.looking_at(window_center-chip_center,optics.global_basis.y),window_center)


func _sync_optics() -> void:
	optical_view = head_sensor.global_transform * Transform3D(Basis(forward_framing.slerp(grip_bearing,inspection_weight)),Vector3.ZERO)
	surround_eye.global_transform = optical_view * Transform3D(camera.basis,Vector3.ZERO)
	for monitor in monitors:
		monitor.eye.global_transform = optical_view * Transform3D(Basis(Vector3.UP,monitor.spec.yaw),Vector3.ZERO)


# Project the sensor's ray into the pilot's view. In the three-screen cabin the
# picture stays attached to each piece of glass while the pilot moves in the seat.
func cabin_image_point(world: Vector3) -> Vector3:
	var ray := (optical_view.affine_inverse() * world).normalized()
	for monitor in monitors:
		var spec: Dictionary = monitor.spec
		var basis := Basis(Vector3.UP,spec.yaw)
		var center := Vector3(spec.x,spec.y,spec.z)
		var along := ray.dot(basis.z)
		if along >= -.0001:
			continue
		var hit := ray * (center.dot(basis.z) / along)
		var offset := basis.inverse() * (hit-center)
		if absf(offset.x) <= spec.w*.5 and absf(offset.y) <= spec.h*.5:
			return pilot.to_global(hit)
	return camera.global_position + pilot.global_basis * ray


func apply_frame(frame: Dictionary) -> void:
	if frame.preset != active_cabin:
		_switch_cabin(frame.preset)
	if frame.map != active_map:
		if stage != null:
			stage.hide()
			stage.queue_free()
		for mark in marks:
			mark.hide()
			mark.queue_free()
		marks.clear()
		active_map = frame.map
		stage = _spawn("map-"+active_map,self,EXTERIOR)
		style_sector(stage,active_map)
		for i in frame.marks.size():
			marks.append(_spawn("mark-%s-%d" % [active_map,i],self,EXTERIOR))
	if frame.loadout != active_loadout:
		if hull_instance != null:
			hull_instance.hide()
			hull_instance.queue_free()
		active_loadout = frame.loadout
		hull_instance = _spawn("hull-"+active_loadout,pilot,AIRFRAME)
		hull_nodes = _indexed(hull_instance)
		var asset := "hull-" + active_loadout
		_mount_head_sensor(asset)
		# Small authored armour surfaces on the original Gull, inherited by both loadouts.
		var surfaces:Dictionary={"chest":["portChestCheek • blue_hi","starboardChestCheek • blue_hi"],"drive":["portDriveCover • blue","starboardDriveCover • blue"],"wrist":["rightArmForearmShield • bone"]}
		for part in surfaces:
			for label in surfaces[part]:
				var panel:=_named(asset,hull_nodes,label)
				if panel:
					panel.set_meta("breakaway_panel",true)
					panel.set_meta("combatPart",part)
		weapon_mount = _named(asset,hull_nodes,"trainingDevice")
		primary_handle = _named(asset,hull_nodes,"primaryHandle")
		support_handle = _named(asset,hull_nodes,"supportHandle")
		support_palm = _named(asset,hull_nodes,"leftArmPalm")
		capacitor_a = _named(asset,hull_nodes,"rifleCapacitorA")
		capacitor_b = _named(asset,hull_nodes,"rifleCapacitorB")
		hammer_head = _named(asset,hull_nodes,"hammerHead")
		for part in [weapon_mount,_named(asset,hull_nodes,"leftArm"),_named(asset,hull_nodes,"rightArm"),
				_named(asset,hull_nodes,"equipmentTransferCarrier")]:
			_toggle_layer(part,CARRIED,true)
	if frame.enemyId != active_enemy:
		if enemy_instance != null:
			enemy_instance.hide()
			enemy_instance.queue_free()
		active_enemy = frame.enemyId
		enemy_instance = null if active_enemy.is_empty() else _spawn("enemy-"+active_enemy,self,EXTERIOR)
		enemy_nodes = {} if enemy_instance == null else _indexed(enemy_instance)
		enemy_lens = _named("enemy-"+active_enemy,enemy_nodes,"tagLens") if enemy_instance != null else null
	pilot.transform = Transform3D(Basis(_quaternion(frame.body[1])),_vector(frame.body[0]))
	camera.position = _vector(frame.camera[0])
	camera.rotation = Vector3(frame.camera[1][0],frame.camera[1][1],0)
	if sky != null:
		sky.position = _vector(frame.sky)
	planet.visible = frame.planet != null
	if planet.visible:
		planet.position = _vector(frame.planet)
	_pose(frame.cabPose,cabin_nodes)
	if service_station != null:
		var started: bool = get_parent().started
		var id: String = get_parent().sortie_id
		if started and not id.is_empty() and id != current_sortie:
			current_sortie = id
			service_station.begin("power")
		service_station.armed = started
		service_station.update_frame(frame)
	_pose(frame.hullPose,hull_nodes)
	if panels.has("limb") or service_station != null:
		var eye: Camera3D = panels.limb.eye if panels.has("limb") else null
		var grip := head_sensor.to_local(primary_handle.global_position)
		if frame.held in ["rifle","bazooka"]:
			if frame.grip and service_station!=null and support_palm!=null:
				# Bisect the two actual sightlines to keep both hands inside the inspection view.
				grip=grip.normalized().slerp(head_sensor.to_local(support_palm.global_position).normalized(),.5)
			else:grip = grip.lerp(head_sensor.to_local(support_handle.global_position),.40)
			if frame.held == "rifle" and frame.rifleReload > 0 and capacitor_a != null and capacitor_b != null:
				var pack_center := capacitor_a.global_position.lerp(capacitor_b.global_position,.5)
				var progress := float(frame.rifleReload)
				var follow := smoothstep(0,.16,progress) * (1.0-smoothstep(.84,1.0,progress))
				grip = grip.lerp(head_sensor.to_local(pack_center),.72*follow)
		var melee: bool = frame.held in ["saber","hammer"]
		var exchanging := frame.get("exchange") is Array
		if melee and not exchanging:
			var reach := Vector3(0,-.27,-1)
			if frame.held == "saber" and frame.blade is Array:
				var half_blade := _vector(frame.blade[0]).lerp(_vector(frame.blade[1]),.50)
				reach = head_sensor.to_local(half_blade).normalized()
			elif frame.held == "hammer":
				reach = head_sensor.to_local(hammer_head.global_position).normalized()
			# Split the angle between wrist and working end. A little lead room keeps the sweep legible.
			grip = grip.normalized().slerp(reach,.56).slerp(Vector3(0,-.35,-1).normalized(),.16)
		var bearing := Basis.looking_at(grip,Vector3.UP).get_rotation_quaternion()
		var elapsed := float(frame.time) - float(next_frame.get("time",frame.time))
		if (exchanging or melee or next_frame.get("exchange") is Array) and elapsed > 0:
			grip_bearing = grip_bearing.slerp(bearing,1.0-exp(-9.0*elapsed))
		else:
			grip_bearing = bearing
		if eye != null:
			eye.global_transform = head_sensor.global_transform * Transform3D(Basis(grip_bearing),Vector3.ZERO)
			panels.limb.viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
	_sync_optics()
	_pose(frame.enemyPose,enemy_nodes)
	var warning := float(frame.drill.warning) if frame.drill is Dictionary else 0.0
	lens_light.visible = enemy_lens != null and warning > 0
	if lens_light.visible:
		lens_light.global_position = enemy_lens.to_global(Vector3(0,0,-.12))
		lens_light.scale = Vector3.ONE * (.6 + 1.5 * warning)
	impact_light.visible = frame.impact is Array
	if impact_light.visible:
		impact_light.position = _vector(frame.impact[0])
		impact_light.material_override.set_shader_parameter("age",clampf(float(frame.impact[1])/.22,0,1))
	for i in marks.size():
		marks[i].position = _vector(frame.marks[i][0])
		marks[i].visible = frame.marks[i][1]
	for i in beams.size():
		var beam := beams[i]
		beam.visible = i < frame.beams.size()
		if beam.visible:
			var data: Array = frame.beams[i]
			beam.transform = Transform3D(Basis(_quaternion(data[1])).scaled_local(Vector3(1,data[2],1)),_vector(data[0]))
			var rgb := int(data[3])
			var tint:=Color((rgb>>16)/255.0,((rgb>>8)&255)/255.0,(rgb&255)/255.0,data[4])
			var halo:MeshInstance3D=beam.get_child(0)
			halo.material_override.albedo_color=Color(tint.r,tint.g,tint.b,tint.a*.19)
			beam.material_override.albedo_color=tint.lerp(Color(1,1,1,tint.a),.48)
	_sync_shells(frame.shells)
	_draw_blade_trail(frame.bladeTrail)
	_update_friendly_craft(frame)
	if float(frame.time)<float(next_frame.get("time",0)) or float(frame.time)==0:
		effects.reset()
		disabled_flight.clear()
	for event in frame.get("fx",[]):
		var hostile:bool=event.get("owner")=="enemy"
		var hit_part:Node3D
		if event.kind=="shed" and not str(event.get("node","")).is_empty():
			hit_part=_named("enemy-"+active_enemy if hostile else "hull-"+active_loadout,enemy_nodes if hostile else hull_nodes,event.node)
		effects.receive(event,enemy_instance if hostile else hull_instance,not chase_requested or not hostile or frame.get("opticalVisible",false),hit_part)
		if event.kind=="shed" and event.disabled and (event.owner=="player" or enemy_nodes.has(0)):
			var craft:Node3D=pilot if event.owner=="player" else enemy_nodes[0]
			disabled_flight[event.owner]={"node":weakref(craft),"start":craft.global_transform,"time":Time.get_ticks_msec(),"velocity":_vector(event.velocity),"omega":_vector(event.angular)}
	next_frame = frame
	update_chase(0.0)


func set_chase(enabled: bool) -> void:
	chase_requested = enabled
	update_chase(0.0)


func update_chase(dt: float) -> void:
	if next_frame.is_empty() or not is_instance_valid(camera):
		return
	var available := maxf(0.0,float(next_frame.get("chaseClear",0.0))-.65)
	var desired := minf(chase_distance*(1.58 if chase_tactical else .77),available)
	chase_eye.fov=58.0 if chase_tactical else 65.0
	chase_arm = minf(available,lerpf(chase_arm,desired,1.0-exp(-8.0*dt)))
	var active:bool = chase_requested and next_frame.get("chaseChecked",false) and minf(available,chase_arm)>8.0
	if active!=chase_active:
		chase_active=active
		if active: chase_eye.make_current()
		else: camera.make_current()
	for owner_id in disabled_flight.keys():
		var flight:Dictionary=disabled_flight[owner_id]
		var craft=flight.node.get_ref()
		if is_instance_valid(craft):
			var dt_since:=minf(.8,(Time.get_ticks_msec()-int(flight.time))*.001)
			var pose:Transform3D=flight.start
			var omega:Vector3=flight.omega
			pose.origin+=Vector3(flight.velocity)*dt_since
			if omega.length()>.0001:pose.basis=pose.basis.rotated(omega.normalized(),omega.length()*dt_since)
			craft.global_transform=pose
		else:disabled_flight.erase(owner_id)
	if enemy_instance!=null:
		enemy_instance.visible=not chase_active or next_frame.get("opticalVisible",false)
		if not enemy_instance.visible:lens_light.hide()
	if not chase_active:return
	var up := pilot.global_basis.y.normalized()
	var anchor := pilot.to_global(Vector3(0,-2.1,0))
	var aft := (pilot.global_basis * _vector(next_frame.get("cameraPath",[.18,.44,1])).normalized()).normalized()
	chase_eye.global_position = anchor + aft*chase_arm
	var focus := anchor-pilot.global_basis.z.normalized()*(25.0 if chase_tactical else 36.0)-up*(4.0 if chase_tactical else 1.2)
	chase_eye.look_at(focus,up)


func _position_craft(craft: Node3D, info: Dictionary, dt: float) -> void:
	craft.position = _vector(info.position)
	var facing := _vector(info.get("direction",info.velocity))
	if facing.length_squared() < .01:
		return
	facing = facing.normalized()
	var up := Vector3.BACK if absf(facing.y) > .985 else Vector3.UP
	var wanted := Basis.looking_at(facing,up).get_rotation_quaternion()
	craft.quaternion = craft.quaternion.slerp(wanted,1.0-exp(-5.0*dt))


func _update_friendly_craft(frame: Dictionary) -> void:
	var mission = frame.get("mission")
	var wing = frame.get("wing")
	if frame.get("route","") == "patrol" and mission is Dictionary:
		if patrol_scene == null:
			patrol_scene = _spawn("patrol-scenery",self,EXTERIOR)
		patrol_scene.show()
	elif patrol_scene != null:
		patrol_scene.hide()
	var dt := clampf(float(frame.time)-float(next_frame.get("time",0)),0,.16)
	if mission is Dictionary:
		if escort_ship == null:
			escort_ship = _spawn("escort-transport",self,EXTERIOR)
		escort_ship.show()
		_position_craft(escort_ship,mission.transport,dt)
	elif escort_ship != null:
		escort_ship.hide()
	if wing is Dictionary and wing.get("active",true):
		if wing_unit == null:
			wing_unit = _spawn("wing-skate",self,EXTERIOR)
			var nodes:=_indexed(wing_unit)
			for k in layout_names.get("wing-skate",{}):
				if layout_names["wing-skate"][k]!="exhaust":continue
				var old:Node3D=nodes.get(int(k))
				if old==null:continue
				var port:=Node3D.new()
				old.get_parent().add_child(port)
				port.transform=old.transform
				old.hide()
				for i in 2:
					var layer:=MeshInstance3D.new()
					layer.mesh=effects.plume
					layer.material_override=effects.paints.core if i==0 else effects.paints.halo
					layer.scale=Vector3(.47,.47,1.15) if i==0 else Vector3(.77,.77,2.15)
					layer.position.z=.52 if i==0 else .93
					layer.layers=EXTERIOR
					layer.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
					port.add_child(layer)
				wing_plumes.append(port)
			for side in [-1,1]:
				var lamp := _signal_light(.15,Color("#6fffd5"))
				lamp.reparent(wing_unit,false)
				lamp.position = Vector3(side*1.8,1.3,-.8)
				lamp.show()
		wing_unit.show()
		_position_craft(wing_unit,wing,dt)
		var velocity:=_vector(wing.velocity)
		if dt>0:
			var burn:=clampf(velocity.distance_to(wing_velocity)/(3.5*dt),0,1)
			wing_burn=lerpf(wing_burn,burn,1.0-exp(-8.0*dt))
		wing_velocity=velocity
		for port in wing_plumes:
			port.visible=wing_burn>.035
			port.scale=Vector3(.65+.35*wing_burn,.65+.35*wing_burn,maxf(.04,wing_burn)*1.7)
	elif wing_unit != null:
		wing_unit.hide()


func _draw_blade_trail(samples: Array) -> void:
	blade_trail.clear_surfaces()
	if samples.size() < 2:
		return
	blade_trail.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for sample in samples:
		var base := _vector(sample[1])
		var tip := _vector(sample[2])
		var fade := float(sample[0])
		blade_trail.surface_set_color(Color(1,.16,.33,.035*fade))
		blade_trail.surface_add_vertex(base.lerp(tip,.35))
		blade_trail.surface_set_color(Color(1,.40,.52,.27*fade*fade))
		blade_trail.surface_add_vertex(base.lerp(tip,.99))
	blade_trail.surface_end()


func _sync_shells(data: Array) -> void:
	effects.track_shells(data)
	while shells.size() < data.size():
		var projectile := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = .23
		mesh.height = .46
		var paint := StandardMaterial3D.new()
		paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		paint.albedo_color = Color("#d3c1a3")
		projectile.mesh = mesh
		projectile.material_override = paint
		projectile.layers = EXTERIOR
		for layer in 2:
			var tail:=MeshInstance3D.new()
			tail.mesh=effects.plume
			tail.material_override=effects.paints.core if layer==0 else effects.paints.propellant
			tail.scale=Vector3(.26,.26,1.15) if layer==0 else Vector3(.46,.46,1.9)
			tail.position.z=.76 if layer==0 else 1.06
			tail.layers=EXTERIOR
			tail.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			projectile.add_child(tail)
		add_child(projectile)
		shells.append(projectile)
	for i in shells.size():
		shells[i].visible = i < data.size()
		if shells[i].visible:
			shells[i].transform = Transform3D(Basis(_quaternion(data[i][1])).scaled_local(Vector3(1,1,3.6)),_vector(data[i][0]))


func update_displays(delta: float, diagnostic_on: bool, rear: bool, inspect_hand := false) -> void:
	if next_frame.is_empty():
		return
	update_chase(delta)
	var weight := move_toward(inspection_weight,1.0 if inspect_hand else 0.0,delta*5.0)
	if weight != inspection_weight:
		inspection_weight = weight
		_sync_optics()
	if wall != null and surround.render_target_update_mode != SubViewport.UPDATE_DISABLED:
		var dimensions := Vector2i(get_viewport().get_texture().get_size() * scene_scale).max(Vector2i(2,2))
		if surround.size != dimensions:
			surround.size = dimensions
	panel_clock += delta
	if panel_clock >= .075:
		panel_clock = 0
		_update_panels(next_frame)
	canvas_clock += delta
	var sides_due := canvas_clock >= 1.0/24
	for m in monitors:
		var spec: Dictionary = m.spec
		if m.drawn and spec.id!="front" and not sides_due:
			continue
		var seen: bool = not m.drawn or camera.is_position_in_frustum(m.glass.global_position)
		for corner in m.corners:
			if seen or camera.is_position_in_frustum(m.glass.to_global(corner)):
				seen = true
				break
		if seen:
			m.viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
			m.drawn = true
	if sides_due:
		canvas_clock = 0
	if diagnostic_on:
		var offset := Vector3(14,8,26 if rear else -26)
		diagnostic_eye.global_position = pilot.to_global(offset)
		diagnostic_eye.look_at(pilot.to_global(Vector3(0,-2,0)),pilot.global_basis.y.normalized())
		diagnostic.render_target_update_mode = SubViewport.UPDATE_WHEN_VISIBLE
	else:
		diagnostic.render_target_update_mode = SubViewport.UPDATE_DISABLED


func _update_panels(s: Dictionary) -> void:
	var details := {
		"navigation": ["航行监视","速度 %.1f m/s     %s\n距离 %.0f m     接近 %+.1f m/s\n加速 %.1f m/s²" % [s.speed,s.target[0],s.distance,s.closing,s.acceleration]],
		"actuator": ["机动出力","推进 %d%%     调姿 %d%%\n肢体贡献 %d%%" % [int(s.thrust*100),int(s.jet*100),int(s.ambac*100)]],
		"limb": ["持械 · %s  |  %s" % ["双手" if s.grip else "单手",
			{"TRACK":"手臂指向","HOLD":"保持胸向","ALIGN":"主动对正","FOLLOW":"机身跟转"}.get(s.mode,s.mode)], ""],
		"fire": ["火控设备",s.gun+"    "+s.ammo+"\n"+s.gunStatus],
	}
	var report = s.get("track")
	if report is Dictionary and report.source in ["memory","none"]:
		details.navigation[1] = "速度 %.1f m/s     %s\n%s\n加速 %.1f m/s²" % [s.speed,s.target[0],
			"上次接触 %.0f m" % s.distance if report.source == "memory" else "光学与友方均无新回报",s.acceleration]
	if s.get("sortie") is Dictionary:
		details.actuator[1] += "\n推进剂 %d%%     能量 %d%%" % [roundi(s.sortie.fuel),roundi(s.sortie.energy)]
	var mission = s.get("mission")
	if mission is Dictionary and mission.threat.active and mission.navigation.radius > 0:
		var waypoint: Dictionary = mission.navigation
		details.navigation[1] = "速度 %.1f m/s     %s\n引导航点 %.0f m\n%s" % [s.speed,waypoint.name,
			head_sensor.global_position.distance_to(_vector(waypoint.position)),s.target[0]]
	if s.rangeEcho != null:
		details.fire[1] += "\n测距 %.1f m" % s.rangeEcho
	elif s.weapon == "funnels":
		var charges: PackedStringArray = []
		for unit in s.units:
			charges.append("%d%%" % roundi(float(unit.energy)*100))
		details.fire[1] += "\n电量  " + " / ".join(charges)
	if s.pinned is String and details.has(s.pinned):
		details[s.pinned][0] += " · 保持"
	for key in panels:
		panels[key].title.text = details[key][0]
		if panels[key].has("value"):
			panels[key].value.text = details[key][1]
		panels[key].viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
