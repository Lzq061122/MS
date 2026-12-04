extends Node3D

# All world positions originate in the simulation. This bounded pool is presentation only.
const CAP := 72
var pieces: Array[Dictionary] = []
var flashes: Array[OmniLight3D] = []
var hidden_panels: Array[WeakRef] = []
var cursor := 0
var spark := BoxMesh.new()
var plate := PrismMesh.new()
var burst := SphereMesh.new()
var paints := {}
var local_clock := 0.0

func material(tint: Color, glowing: bool) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color=tint
	m.metallic=.63 if not glowing else .1
	m.roughness=.43
	if glowing:
		m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
		m.emission_enabled=true
		m.emission=tint
		m.emission_energy_multiplier=1.8
	return m

func _ready() -> void:
	spark.size=Vector3(.055,.055,.4)
	plate.size=Vector3(.56,.10,.34)
	burst.radius=.21
	burst.height=.42
	burst.radial_segments=10
	burst.rings=5
	paints={"spark":material(Color("#ffb76a"),true),"plate":material(Color("#82929b"),false),
		"shield":material(Color("#84dbe1"),true),"muzzle":material(Color("#ffb9cb"),true),"relay":material(Color("#88e7dc"),true)}
	for i in CAP:
		var node:=MeshInstance3D.new()
		node.layers=2
		node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(node)
		node.hide()
		pieces.append({"node":node,"life":0.0,"velocity":Vector3.ZERO,"spin":Vector3.ZERO})
	for i in 3:
		var lamp:=OmniLight3D.new()
		lamp.light_cull_mask=2|4|8|16
		lamp.layers=2
		lamp.shadow_enabled=false
		lamp.omni_range=10
		add_child(lamp)
		lamp.hide()
		flashes.append(lamp)

func reset() -> void:
	for weak in hidden_panels:
		var old=weak.get_ref()
		if is_instance_valid(old): old.show()
	hidden_panels.clear()
	for p in pieces:
		p.node.hide()
		p.life=0.0
	for lamp in flashes: lamp.hide()

func _vec(a: Array) -> Vector3:
	return Vector3(a[0],a[1],a[2])

func particle(pos:Vector3, velocity:Vector3, spin:Vector3, life:float, mesh:Mesh, paint:Material, b:Basis=Basis.IDENTITY) -> MeshInstance3D:
	var p:Dictionary=pieces[cursor]
	cursor=(cursor+1)%CAP
	var node:MeshInstance3D=p.node
	node.mesh=mesh
	node.material_override=paint
	node.transform=Transform3D(b,pos)
	node.show()
	p.life=life
	p.velocity=velocity
	p.spin=spin
	return node

func light(pos:Vector3,color:Color,id:int,energy:float) -> void:
	var lamp:=flashes[id%flashes.size()]
	lamp.position=pos
	lamp.light_color=color
	lamp.light_energy=energy
	lamp.set_meta("until",local_clock+.095)
	lamp.show()

func receive(e:Dictionary,craft:Node3D,observed:bool=true) -> void:
	if not observed and e.kind!="shed":return
	var pos:=_vec(e.position)
	var axis:=_vec(e.get("direction",[0,1,0])).normalized()
	var id:=int(e.id)
	var random:=RandomNumberGenerator.new()
	random.seed=id*101+13
	if e.kind=="muzzle":
		var relay:bool=e.get("device","")=="浮游光束"
		var color:=Color("#83e3d7") if relay else Color("#f9a5c2")
		var f:Basis=Basis.looking_at(axis,Vector3.UP if abs(axis.y)<.9 else Vector3.RIGHT)
		particle(pos+axis*.48,axis*1.7,Vector3.ZERO,.10,burst,paints.relay if relay else paints.muzzle,f.scaled_local(Vector3(1.3,1.3,4.2)))
		light(pos,color,id,2.8)
	elif e.kind=="surface" or e.kind=="shield":
		var guarded:bool=e.kind=="shield"
		for i in (7 if guarded else 5):
			var scatter:=Vector3(random.randf_range(-.8,.8),random.randf_range(-.8,.8),random.randf_range(-.8,.8))
			var dir:Vector3=(axis+scatter).normalized()
			var b:=Basis.looking_at(dir,Vector3.UP if absf(dir.y)<.93 else Vector3.RIGHT)
			particle(pos+dir*.07,dir*random.randf_range(4,11),Vector3.ZERO,random.randf_range(.12,.27),spark,paints.shield if guarded else paints.spark,b)
		if guarded:light(pos,Color("#92d8df"),id,1.6)
	elif e.kind=="shed":
		var v:=_vec(e.velocity)
		var omega:=_vec(e.angular)
		var base:=_vec(e.center) if e.get('center') is Array else pos
		v+=omega.cross(pos-base)
		var nearest:MeshInstance3D
		var distance:=4.0
		if craft!=null:
			for c in craft.find_children("*","MeshInstance3D",true,false):
				var extras:Dictionary=c.get_meta("extras",{})
				if not c.visible or not (c.get_meta("breakaway_panel",false) or extras.get("breakaway_panel",false)):
					continue
				if c.get_meta("combatPart",extras.get("combatPart",""))!=e.part:
					continue
				var box:AABB=c.get_aabb()
				var near_local:Vector3=c.to_local(pos).clamp(box.position,box.end)
				var d:float=c.to_global(near_local).distance_to(pos)
				if d<distance:
					distance=d
					nearest=c
		if nearest!=null:
			var pose:=nearest.global_transform
			if observed:
				var paint:Material=nearest.get_active_material(0) if nearest.mesh.get_surface_count()==1 else nearest.material_override
				particle(pose.origin,_vec(e.velocity)+omega.cross(pose.origin-base)+axis*2,omega+Vector3(.8,.3,.2),1.8,nearest.mesh,paint,pose.basis)
			nearest.hide()
			hidden_panels.append(weakref(nearest))
		if not observed:return
		for i in (7 if e.disabled else 3):
			var d:=Vector3(random.randf_range(-1,1),random.randf_range(-1,1),random.randf_range(-1,1)).normalized()
			particle(pos+d*.24,v+d*random.randf_range(1,4),omega+d*2,random.randf_range(.65,1.9),plate,paints.plate,Basis(d,random.randf_range(0,TAU)))
		light(pos,Color("#f8a25b"),id,4.8 if e.disabled else 2.0)

func _process(dt:float) -> void:
	local_clock+=dt
	for p in pieces:
		if p.life<=0:continue
		p.life-=dt
		if p.life<=0:p.node.hide()
		else:
			p.node.position+=p.velocity*dt
			var spin:Vector3=p.spin
			if spin.length_squared()>.001:p.node.global_rotate(spin.normalized(),spin.length()*dt)
	for lamp in flashes:
		if lamp.visible and local_clock>=float(lamp.get_meta("until",0)):lamp.hide()
