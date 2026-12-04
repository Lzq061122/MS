extends Node3D

const SCREEN=preload("res://cockpit_screen.gd")
const INK=Color("#27363f")
const PAINT=Color("#8498a3")
const STEEL=Color("#526166")
const SEAL=Color("#152326")
const AMBER=Color("#d79a4c")
var rig
var fabric:=ShaderMaterial.new()
var screen_glass:Array=[]
var indicators:Dictionary={}
var screens:Array=[]
var devices:Dictionary={}
var arms:Array=[]
var gloves:Array=[]
var legs:Array=[]
var flight_hat:Node3D
var hat_rest:=Vector3.ZERO
var head_mount:Node3D
var short_press:=0.
var arm_errors:Dictionary={}
var task:=""
var last_event:=""
var elapsed:=0.
var previous:Dictionary={}
var last_serial:=-1
var hand_rest:=Transform3D.IDENTITY
var left_hand:Node3D
var left_carrier:Node3D
var tip:Node3D
var active_touch_error:=-1.
var colors:Dictionary={}
var look_indicator:Node3D
var hatch:Node3D
var armed:=false
var last_page:=0.

func material(c:Color,metal:=false)->StandardMaterial3D:
	var key:=str(c)+str(metal)
	if colors.has(key):return colors[key]
	var m:=StandardMaterial3D.new()
	m.albedo_color=c
	m.metallic=.57 if metal else .20
	m.roughness=.4 if metal else .64
	colors[key]=m
	return m

func part(owner:Node3D,mesh:Mesh,paint:StandardMaterial3D,point:Vector3)->MeshInstance3D:
	var node:=MeshInstance3D.new()
	node.layers=1
	node.mesh=mesh
	node.material_override=paint
	node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	owner.add_child(node)
	node.position=point
	return node

func box(owner:Node3D,point:Vector3,dim:Vector3,color:Color)->MeshInstance3D:
	var m:=BoxMesh.new()
	m.size=dim
	return part(owner,m,material(color),point)

func rod(owner:Node3D,a:Vector3,b:Vector3,r:float,col:Color)->MeshInstance3D:
	var tube:=CylinderMesh.new()
	tube.radial_segments=10
	tube.rings=0
	tube.top_radius=r
	tube.bottom_radius=r
	tube.height=a.distance_to(b)
	var n:=part(owner,tube,material(col,true),(a+b)*.5)
	n.quaternion=Quaternion(Vector3.UP,(b-a).normalized())
	return n

# Extruded chamfered body with an inset front and a sloping shoulder.
func housing(owner:Node3D,point:Vector3,w:float,h:float,z:float,c:Color)->MeshInstance3D:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var layers:Array=[]
	for j in 3:
		var inset:=minf(.012,minf(w,h)*.14) if j==2 else 0.
		var x:=w*.5-inset
		var y:=h*.5-inset
		var a:=minf(.044,minf(x,y)*.23)
		var contour:=[Vector2(-x+a,-y),Vector2(x-a,-y),Vector2(x,-y+a),Vector2(x,y-a),Vector2(x-a,y),Vector2(-x+a,y),Vector2(-x,y-a),Vector2(-x,-y+a)]
		var vertices:Array[Vector3]=[]
		for p in contour:vertices.append(Vector3(p.x,p.y,[-z*.5,z*.5-minf(.012,z*.25),z*.5][j]))
		layers.append(vertices)
	for j in 2:
		for k in 8:
			var n:=(k+1)%8
			tri(st,layers[j][k],layers[j+1][k],layers[j+1][n])
			tri(st,layers[j][k],layers[j+1][n],layers[j][n])
	for i in range(1,7):
		tri(st,layers[2][0],layers[2][i+1],layers[2][i])
		tri(st,layers[0][0],layers[0][i],layers[0][i+1])
	return part(owner,st.commit(),material(c),point)

func tri(st:SurfaceTool,a:Vector3,b:Vector3,c:Vector3)->void:
	var normal:=(c-a).cross(b-a).normalized()
	for p in [a,b,c]:
		st.set_normal(normal)
		st.add_vertex(p)

func engraved(owner:Node3D,at:Vector3,text:String,size_m:float,color:Color)->void:
	var sign:=Label3D.new()
	sign.text=text
	sign.font=rig.face
	sign.font_size=40
	sign.pixel_size=size_m/40.
	sign.outline_size=0
	sign.modulate=color
	sign.layers=1
	owner.add_child(sign)
	sign.position=at

func glass(owner:Node3D,code:int,at:Vector3,yaw:float,pitch:float,w:float)->void:
	var pod:=Node3D.new()
	pod.name=["Navigation","Power","FireControl"][code]
	owner.add_child(pod)
	pod.position=at
	pod.rotation=Vector3(pitch,yaw,0)
	var h:=w*288./512.
	housing(pod,Vector3(0,-.006,-.019),w+.047,h+.048,.095,PAINT)
	housing(pod,Vector3(0,0,.013),w+.018,h+.018,.031,INK)
	var vp:=SubViewport.new()
	vp.size=Vector2i(512,288)
	vp.size_2d_override=vp.size
	vp.size_2d_override_stretch=true
	vp.disable_3d=true
	vp.render_target_update_mode=SubViewport.UPDATE_ONCE
	add_child(vp)
	var screen:=SCREEN.new()
	screen.face=rig.face
	screen.panel=code
	screen.size=Vector2(vp.size)
	vp.add_child(screen)
	var m:=StandardMaterial3D.new()
	m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_texture=vp.get_texture()
	m.texture_filter=BaseMaterial3D.TEXTURE_FILTER_LINEAR
	var q:=QuadMesh.new()
	q.size=Vector2(w,h)
	screen_glass.append(part(pod,q,m,Vector3(0,0,.032)))
	screens.append([screen,vp])
	for side in [-1,1]:
		for y in [-1.,1.]:
			rod(pod,Vector3(side*(w*.5+.011),y*h*.42,.014),Vector3(side*(w*.5+.011),y*h*.42,.033),.0043,STEEL)
	engraved(pod,Vector3(0,-h*.5-.022,.024),["航迹  •  NAV","配电  •  SYS","火控  •  FCS"][code],.011,Color("#d4dece"))

func build(target)->void:
	rig=target
	var old:Node3D=rig.cabin_instance
	rig._set_layer(old,0)
	for n in ["pilot","seatCushions","panoramicDisplayWall"]:
		var obj:Node3D=rig._named("cab-panorama",rig.cabin_nodes,n)
		if obj:rig._set_layer(obj,1)
	fabric.shader=preload("res://cockpit_fabric.gdshader")
	head_mount=Node3D.new()
	add_child(head_mount)
	var fittings=preload("res://cockpit_fittings.gd").new(self)
	fittings.make_deck()
	hatch=housing(self,Vector3(0,.12,.84),.76,.90,.085,PAINT)
	hatch.rotation.y=PI
	engraved(hatch,Vector3(0,.24,.045),"CREW ACCESS",.042,INK)
	box(hatch,Vector3(0,.03,.065),Vector3(.25,.03,.025),AMBER)
	for s in [-1.,1.]:
		box(hatch,Vector3(s*.29,0,.052),Vector3(.024,.61,.022),STEEL)
	glass(self,0,Vector3(-.456,-.362,-1.045),.31,-.40,.44)
	glass(self,1,Vector3(0,-.411,-1.105),0.,-.38,.432)
	glass(self,2,Vector3(.456,-.362,-1.045),-.31,-.40,.44)
	var keyboard:=housing(self,Vector3(-.373,-.338,-.558),.237,.085,.044,INK)
	keyboard.rotation.x=-.68
	for i in 4:
		var cap:=box(keyboard,Vector3(-.072+.048*i,0,.026),Vector3(.035,.031,.009),AMBER if i==0 else PAINT)
		devices[["power","comms","fault","pin"][i]]=cap
		var key=devices.keys()[-1]
		indicators[key]=box(keyboard,Vector3(-.072+.048*i,-.023,.027),Vector3(.021,.005,.005),STEEL)
	engraved(keyboard,Vector3(0,.029,.029),"电源    通信    告警    导航",.012,PAPER_COLOR)
	var bus:=housing(self,Vector3(.568,-.392,-.63),.177,.088,.055,INK)
	bus.rotation=Vector3(-.68,-.31,0)
	engraved(bus,Vector3(0,.028,.03),"火控    主推",.013,PAPER_COLOR)
	for i in 2:
		var key:String=["fire_bus","drive_bus"][i]
		var x:float=-.04+.08*i
		box(bus,Vector3(x,0,.031),Vector3(.059,.025,.013),SEAL)
		indicators[key]=box(bus,Vector3(x,.001,.04),Vector3(.042,.011,.006),STEEL)
		for j in [-1.,1.]:rod(bus,Vector3(x+j*.031,-.02,.04),Vector3(x+j*.031,.018,.04),.0034,STEEL)
	var tasksign:=box(self,Vector3(.69,-.245,-.74),Vector3(.036,.013,.019),AMBER)
	tasksign.rotation.y=-.3
	look_indicator=tasksign
	for side in [-1.,1.]:
		var annunciator=housing(self,Vector3(side*.852,.610,-.938),.148,.056,.045,INK)
		annunciator.rotation=Vector3(.17,-side*.46,0.)
		var key:="sensor" if side<0 else "actuator"
		engraved(annunciator,Vector3(-.019,.0,.027),"光学" if side<0 else "机动",.016,PAPER_COLOR)
		indicators[key]=box(annunciator,Vector3(.050,0,.029),Vector3(.015,.025,.005),STEEL)
	flight_hat=get_part("rightThumbRocker")
	if flight_hat:hat_rest=flight_hat.position
	for side in [-1,1]:
		var stem:String="left" if side<0 else "right"
		fittings.pilot(side,stem)
		var grip:Node3D=get_part(stem+"ControlBase")
		if grip:grip.position=Vector3(side*.345,-.46,-.44)
		var shoulder:Node3D=get_part(stem+"UpperArm")
		var fore:Node3D=get_part(stem+"Forearm")
		var wrist:Node3D=get_part(stem+"WristAnchor")
		arms.append([side,shoulder,fore,wrist,grip])
		legs.append([side,get_part(stem+"Thigh"),get_part(stem+"Shin"),get_part(stem+"AnkleAnchor"),get_part(stem+"Knee"),get_part(stem+"Pedal"),get_part(stem+"PedalBase")])
		if side<0:
			var hand:Node3D=get_part("leftHand")
			tip=get_part("leftIndexContact")
			left_hand=hand
			hand_rest=hand.transform
			left_carrier=Node3D.new()
			hand.get_parent().add_child(left_carrier)
			hand.reparent(left_carrier,false)
			left_carrier.name="InterruptionReach"
	# The old panel key belongs to the legacy station.
	for old_name in ["instrumentHoldBracket","instrumentHoldMount"]:
		var old_key:Node3D=get_part(old_name)
		if old_key:rig._set_layer(old_key,0)

const PAPER_COLOR=Color("#d8ded2")

func get_part(n:String)->Node3D:
	return rig._named("cab-panorama",rig.cabin_nodes,n)

func update_frame(s:Dictionary)->void:
	active_touch_error=-1.
	var t:float=s.time
	var dt:=clampf(t-float(previous.get("time",t)),0,.1)
	var serial:int=int(s.sortie.hitSerial) if s.get("sortie") is Dictionary else 0
	var firing:bool=s.get("cockpitInstruments",{}).get("trigger",false)
	var wing=s.get("wing")
	var prev_wing=previous.get("wing")
	if armed and not previous.is_empty():
		if s.fireControl.status != previous.fireControl.status or s.weapon != previous.weapon: short_press=.24
	if flight_hat:
		short_press=maxf(0.,short_press-dt)
		flight_hat.position.y=hat_rest.y-.005*sin(short_press/.24*PI)
	if armed:
		if serial>last_serial and last_serial>=0: begin("fault")
		elif wing is Dictionary and prev_wing is Dictionary and wing.order!=prev_wing.order:begin("comms")
		elif s.get("mission") is Dictionary and previous.get("mission") is Dictionary and s.mission.phase!=previous.mission.phase and s.mission.phase=="return":begin("power")
	if not task.is_empty():elapsed+=dt
	# Control-base pose is authored by the legacy animation, change only its seating location.
	for pair in arms:pair[4].position=Vector3(pair[0]*.345,-.46,-.44)
	left_hand.transform=hand_rest
	left_carrier.position=Vector3.ZERO
	var weight:=0.
	var reaching:=task
	if not task.is_empty():
		if firing:
			elapsed=maxf(elapsed,.53)
		weight=smoothstep(.04,.32,elapsed)*(1.-smoothstep(.48,.78,elapsed))
		if elapsed>=.79:task=""
	var manual:float=s.get("cockpitInstruments",{}).get("panelPress",0.)
	if manual>0:
		reaching="pin"
		weight=manual
	# Open the gripped fingers as the left hand clears its control. Digit transforms
	# are refreshed from the worker first, so interruptions blend back to the live grip.
	if manual<=0:
		# Worker packets omit unchanged joints. Explicit neutral restores the grip
		# after a service reach even when the next packet only updates the eyes.
		left_hand.rotate_object_local(Vector3.UP,-.66*weight)
		for i in 4:
			var finger:Node3D=get_part("leftFinger"+str(i))
			finger.rotation.y=(1.0 if i==0 else .42)*weight
		var thumb:Node3D=get_part("leftThumb")
		var rocker:Node3D=get_part("leftThumbRocker")
		thumb.rotation.z=(rocker.rotation.z*.013/.22)+.24*weight
	for glove in gloves:glove.update_pose()
	for key in devices:
		devices[key].position.z=.026-.003*smoothstep(.82,1.,weight) if key==reaching else .026
	if weight>0 and tip:
		var cap:Node3D=devices[reaching]
		var location:=cap.to_global(Vector3(0,0,.0045))
		var offset:Vector3=location-tip.global_position
		left_carrier.position=left_carrier.get_parent().global_basis.inverse()*offset*weight
		left_carrier.position+=Vector3(-.050,.022,.012)*sin(PI*weight)
		if weight>.99:active_touch_error=tip.global_position.distance_to(location)
	for pair in arms:solve_arm(pair)
	for pair in legs:solve_leg(pair,s)
	# Helmet and ear defenders move with their wearer. An eye-only yaw put
	# the stationary ear cup 13 cm directly in front of both side views.
	head_mount.global_basis=rig.camera.global_basis
	for key in devices:
		devices[key].material_override=material(GOLD_COLOR if reaching==key and weight>.88 else (AMBER if key=="power" else PAINT))
	var sys=s.get("sortie")
	var active:Dictionary={"sensor":rig.wall.material_override.get_shader_parameter("display_on"),"actuator":sys is Dictionary and sys.drive>=70,"power":armed,"comms":wing is Dictionary,"fault":sys is Dictionary and serial>0 and (sys.drive<70 or sys.wrist<70 or sys.hull<95),"pin":s.get("pinned")!=null,"fire_bus":s.fireControl.status=="locked","drive_bus":s.thrust>.03}
	for key in indicators:indicators[key].material_override=material((GOLD_COLOR if key=="fault" else Color("#84debd")) if active[key] else Color("#39474a"))
	previous=s
	last_serial=serial
	last_page+=dt
	if last_page>=.09 or t<.03:
		last_page=0
		for i in screens.size():
			var pair:Array=screens[i]
			var glass_mesh:MeshInstance3D=screen_glass[i]
			# A display approached or rendered at 4K can exceed 512 physical pixels.
			# Step infrequently between exact multiples of its design canvas.
			var half:Vector2=glass_mesh.mesh.size*.5
			if not rig.camera.is_position_behind(glass_mesh.global_position):
				var a:Vector2=rig.camera.unproject_position(glass_mesh.to_global(Vector3(-half.x,0,0)))
				var b:Vector2=rig.camera.unproject_position(glass_mesh.to_global(Vector3(half.x,0,0)))
				var width:float=a.distance_to(b)*get_viewport().scaling_3d_scale
				var view:SubViewport=pair[1]
				if width>265 and view.size.x==512:view.size=Vector2i(1024,576)
				elif width<212 and view.size.x>512:view.size=Vector2i(512,288)
			pair[0].frame=s
			pair[0].large=rig.large_type
			pair[0].contrast=rig.high_contrast
			pair[0].queue_redraw()
			pair[1].render_target_update_mode=SubViewport.UPDATE_ONCE

const GOLD_COLOR:=Color("#ffd79c")
func begin(event:String)->void:
	task=event
	elapsed=0.
	last_event=event

func solve_arm(p:Array)->void:
	var upper:Node3D=p[1]
	var lower:Node3D=p[2]
	var wrist:Node3D=p[3]
	if upper==null or lower==null or wrist==null:return
	var space:Node3D=upper.get_parent()
	var a:=Vector3(p[0]*.235,-.174,.074)
	var b:=space.to_local(wrist.global_position)
	var ray:=b-a
	var length:=maxf(ray.length(),.001)
	var axis:=ray/length
	var upper_m:=.32
	var lower_m:=.30
	var d:=clampf(length,absf(upper_m-lower_m)+.001,upper_m+lower_m-.001)
	var along:float=(upper_m*upper_m-lower_m*lower_m+d*d)/(2*d)
	var pole:=Vector3(p[0]*.7,-1,.45)
	var ortho:Vector3=(pole-axis*pole.dot(axis)).normalized()
	var elbow:Vector3=a+axis*along+ortho*sqrt(maxf(0,upper_m*upper_m-along*along))
	segment(upper,a,elbow,upper_m)
	segment(lower,elbow,b,lower_m)
	arm_errors[str(p[0])]=maxf(absf(a.distance_to(elbow)-upper_m),absf(elbow.distance_to(b)-lower_m))

func solve_leg(p:Array,s:Dictionary)->void:
	var side:int=p[0]
	var thigh:Node3D=p[1]
	var shin:Node3D=p[2]
	var ankle:Node3D=p[3]
	var knee_pad:Node3D=p[4]
	var pedal:Node3D=p[5]
	var base:Node3D=p[6]
	if not ankle or not pedal:return
	var press:float=side*float(s.get("cockpitInstruments",{}).get("input",[0,0,0,0])[3])
	pedal.position=Vector3(side*.28,-.738-press*.013,-.926-press*.052)
	base.position=Vector3(side*.28,-.788,-.916)
	var hip:=Vector3(side*.177,-.536,-.005)
	var end:=thigh.get_parent_node_3d().to_local(ankle.global_position)
	var axis:Vector3=(end-hip).normalized()
	var gap:=hip.distance_to(end)
	var upper:=.465
	var lower:=.455
	var along:=clampf((upper*upper-lower*lower+gap*gap)/(2.*maxf(gap,.001)),-upper,upper)
	var pole:=Vector3(side*.24,1.,0.)
	var knee:=hip+axis*along+(pole-axis*pole.dot(axis)).normalized()*sqrt(maxf(0,upper*upper-along*along))
	segment(thigh,hip,knee,upper)
	segment(shin,knee,end,lower)
	knee_pad.position=knee
	arm_errors["leg"+str(side)]=maxf(absf(hip.distance_to(knee)-upper),absf(knee.distance_to(end)-lower))


func segment(node:Node3D,a:Vector3,b:Vector3,meters:float)->void:
	var dir:=(b-a).normalized()
	node.transform=Transform3D(Basis(Quaternion(Vector3.UP,dir)).scaled_local(Vector3(1,meters,1)),a)
