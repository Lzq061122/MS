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

var plume := SphereMesh.new()
var shoulder_ring := TorusMesh.new()
var fracture := ArrayMesh.new()
var shell_last:Dictionary={}
var stains:Array=[]

func exhaust_paint(color:Color)->StandardMaterial3D:
	var m:=material(color,true)
	m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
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
	plume.radius=.5
	plume.height=1
	plume.radial_segments=10
	plume.rings=5
	# A fractured edge around a surface strike remains visible after its emissive center has cooled.
	var scar_surface:=SurfaceTool.new()
	scar_surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 17:
		var a:=TAU*i/17.0
		var b:=TAU*(i+1)/17.0
		var ra:=.70+.20*sin(i*2.04)+.10*cos(i*.81)
		var rb:=.70+.20*sin(((i+1)%17)*2.04)+.10*cos(((i+1)%17)*.81)
		var pa:=Vector3(cos(a)*ra,.01,sin(a)*ra*.72)
		var pb:=Vector3(cos(b)*rb,.01,sin(b)*rb*.72)
		scar_surface.add_vertex(Vector3.ZERO)
		scar_surface.add_vertex(pa)
		scar_surface.add_vertex(pb)
	scar_surface.generate_normals()
	scar_surface.commit(fracture)
	shoulder_ring.inner_radius=.31
	shoulder_ring.outer_radius=.42
	shoulder_ring.rings=12
	shoulder_ring.ring_segments=5
	paints.core=exhaust_paint(Color(1,.91,.68,.92))
	paints.halo=exhaust_paint(Color(.59,.79,.92,.40))
	paints.wake=exhaust_paint(Color(.48,.62,.70,.42))
	paints.propellant=exhaust_paint(Color(.95,.46,.15,.66))
	paints.beam=exhaust_paint(Color(.53,.81,1.0,.59))
	paints.impact=exhaust_paint(Color(.99,.64,.30,.9))
	paints.scar=material(Color("#252c31"),false)
	paints.scar.cull_mode=BaseMaterial3D.CULL_DISABLED
	paints.charred=material(Color("#776752"),false)
	paints.charred.cull_mode=BaseMaterial3D.CULL_DISABLED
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
	shell_last.clear()
	for stain in stains:
		if is_instance_valid(stain.node):stain.node.queue_free()
	stains.clear()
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

func receive(e:Dictionary,craft:Node3D,observed:bool=true,hit_part:Node3D=null) -> void:
	if not observed and e.kind!="shed":return
	var pos:=_vec(e.position)
	var axis:=_vec(e.get("direction",[0,1,0])).normalized()
	var id:=int(e.id)
	var random:=RandomNumberGenerator.new()
	random.seed=id*101+13
	if e.kind=="muzzle":
		var relay:bool=e.get("device","")=="浮游光束"
		var heavy:bool=e.get("device","")=="训练筒弹"
		var color:=Color("#b8e3ed") if relay else Color("#ffce87")
		var f:Basis=Basis.looking_at(axis,Vector3.UP if abs(axis.y)<.9 else Vector3.RIGHT)
		var size:float=1.55 if heavy else .85 if relay else 1.15
		particle(pos+axis*.65,axis*3,Vector3.ZERO,.08,plume,paints.core,f.scaled_local(Vector3(.64,.64,2.35)*size))
		particle(pos+axis*.92,axis*4,Vector3.ZERO,.12,plume,paints.propellant if heavy else paints.beam,f.scaled_local(Vector3(1.2,1.2,2.8)*size))
		particle(pos+axis*.54,axis*2.5,Vector3.ZERO,.095,shoulder_ring,paints.core,(f*Basis(Vector3.RIGHT,PI/2)).scaled_local(Vector3.ONE*size))
		light(pos,color,id,4.2 if heavy else 2.8)
	elif e.kind=="surface" or e.kind=="shield":
		var guarded:bool=e.kind=="shield"
		var f:=Basis.looking_at(axis,Vector3.UP if abs(axis.y)<.93 else Vector3.RIGHT)
		var hit_scale:=1.45 if e.get("device","")=="训练筒弹" else 1.0
		particle(pos+axis*.10,axis*1.8,Vector3.ZERO,.13,plume,paints.shield if guarded else paints.core,f.scaled_local(Vector3(.70,.70,1.3)*hit_scale))
		particle(pos+axis*.04,axis*.6,Vector3.ZERO,.10,shoulder_ring,paints.shield if guarded else paints.impact,(f*Basis(Vector3.RIGHT,-PI/2)).scaled_local(Vector3.ONE*hit_scale*1.7))
		for i in (9 if guarded else 8):
			var scatter:=Vector3(random.randf_range(-.8,.8),random.randf_range(-.8,.8),random.randf_range(-.8,.8))
			var dir:Vector3=(axis+scatter).normalized()
			var b:=Basis.looking_at(dir,Vector3.UP if absf(dir.y)<.93 else Vector3.RIGHT)
			particle(pos+dir*.07,dir*random.randf_range(5,16),Vector3.ZERO,random.randf_range(.16,.31),spark,paints.shield if guarded else paints.spark,b)
		light(pos,Color("#92d8df") if guarded else Color("#e9bc83"),id,1.8 if guarded else 2.2)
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
				if c.mesh==null or not c.visible or not (c.get_meta("breakaway_panel",false) or extras.get("breakaway_panel",false)):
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
		if craft:
			var stain:=MeshInstance3D.new()
			stain.mesh=fracture
			stain.material_override=paints.impact
			stain.layers=2
			stain.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var parent:Node3D=hit_part.get_parent_node_3d() if is_instance_valid(hit_part) else craft
			parent.add_child(stain)
			var f:=Basis.looking_at(axis,Vector3.UP if abs(axis.y)<.9 else Vector3.RIGHT)*Basis(Vector3.RIGHT,-PI/2)
			var mark_scale:=1.6 if e.disabled else 1.10
			stain.global_transform=Transform3D(f.scaled_local(Vector3.ONE*mark_scale),pos+axis*.046)
			var inner:=MeshInstance3D.new()
			inner.mesh=fracture
			inner.material_override=paints.scar
			inner.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			inner.layers=2
			stain.add_child(inner)
			inner.position.y=.016
			inner.scale=Vector3(.72,1,.66)
			stains.append({"node":stain,"until":local_clock+1.35})
			if stains.size()>10:stains.pop_front().node.queue_free()
		if not observed:return
		particle(pos+axis*.45,v+axis*3,omega,.18,plume,paints.core,Basis.IDENTITY.scaled(Vector3(1.6,1.6,1.6)))
		for i in (9 if e.disabled else 4):
			var d:=Vector3(random.randf_range(-1,1),random.randf_range(-1,1),random.randf_range(-1,1)).normalized()
			particle(pos+d*.24,v+d*random.randf_range(1,4),omega+d*2,random.randf_range(.65,1.9),plate,paints.plate,Basis(d,random.randf_range(0,TAU)))
		light(pos,Color("#f8a25b"),id,4.8 if e.disabled else 2.0)

func track_shells(rows:Array)->void:
	var active:Dictionary={}
	for data in rows:
		if data.size()<3:continue
		var id:int=int(data[2])
		var pos:=_vec(data[0])
		active[id]=true
		if not shell_last.has(id):
			shell_last[id]=pos
			continue
		var prev:Vector3=shell_last[id]
		var delta:=pos-prev
		if delta.length()<.85:continue
		var aft:Vector3=-delta.normalized()
		var along:=Basis.looking_at(aft,Vector3.UP if abs(aft.y)<.94 else Vector3.RIGHT)
		particle(pos.lerp(prev,.45),aft*1.1,Vector3.ZERO,.16,plume,paints.wake,along.scaled_local(Vector3(.44,.44,minf(delta.length()*1.18,4.8))))
		shell_last[id]=pos
	for id in shell_last.keys():
		if not active.has(id):shell_last.erase(id)

func _process(dt:float) -> void:
	local_clock+=dt
	for i in range(stains.size()-1,-1,-1):
		var stain:Dictionary=stains[i]
		if not is_instance_valid(stain.node):stains.remove_at(i)
		elif local_clock>=stain.until:stain.node.material_override=paints.charred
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
