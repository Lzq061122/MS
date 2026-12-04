extends RefCounted

# All dimensions are metres in the pilot frame. Each console section is a closed extrusion.
const GRAPHITE=Color("#27353c")
const STEEL=Color("#697983")
const ARMOR=Color("#889ca7")
const SEAM=Color("#141d24")
const GOLD=Color("#d6a541")
const IVORY=Color("#d5d8ce")
var cab

func _init(owner):
	cab=owner

func loft(parent:Node3D,rings:Array,color:Color,name:String)->MeshInstance3D:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var count:int=rings[0].size()
	for i in range(rings.size()-1):
		for j in count:
			var k:=(j+1)%count
			cab.tri(st,rings[i][j],rings[i+1][j],rings[i+1][k])
			cab.tri(st,rings[i][j],rings[i+1][k],rings[i][k])
	for j in range(1,count-1):
		cab.tri(st,rings[0][0],rings[0][j],rings[0][j+1])
		cab.tri(st,rings[-1][0],rings[-1][j+1],rings[-1][j])
	var paint=cab.material(color).duplicate()
	paint.cull_mode=BaseMaterial3D.CULL_DISABLED
	var obj=cab.part(parent,st.commit(),paint,Vector3.ZERO)
	obj.name=name
	return obj

func rail(parent:Node3D,points:Array,r:float,col:Color)->void:
	for i in range(points.size()-1):cab.rod(parent,points[i],points[i+1],r,col)

func make_deck():
	var rings:Array=[]
	for row in [[-1.04,-.38,-.65],[-.84,-.386,-.88],[-.56,-.415,-1.015],[-.31,-.455,-1.08],[0.,-.466,-1.11],[.31,-.455,-1.08],[.56,-.415,-1.015],[.84,-.386,-.88],[1.04,-.38,-.65]]:
		var x:float=row[0];var y:float=row[1]-.094;var z:float=row[2]
		rings.append([Vector3(x,y,z-.12),Vector3(x,y+.039,z-.077),Vector3(x,y+.045,z+.012),Vector3(x,y-.035,z+.14),Vector3(x,y-.198,z+.16),Vector3(x,y-.29,z+.05),Vector3(x,y-.25,z-.105)])
	loft(cab,rings,Color("#475c68"),"InstrumentBackplane")
	pressure_cell()
	var lip:Array=[]
	for ring in rings:lip.append(ring[3]+Vector3(0,-.018,.003))
	rail(cab,lip,.012,SEAM)
	for s in [-1.,1.]:
		for slot in [0,1,2]:
			var x:float=s*(.194+slot*.264)
			var z:float=-.93+.19*slot*.42
			var latch=cab.housing(cab,Vector3(x,-.604+.02*slot,z),.078,.038,.019,SEAM)
			latch.rotation.y=-s*.18*slot
			cab.box(latch,Vector3(0,.003,.010),Vector3(.042,.012,.007),STEEL)
		var cheek:Array=[]
		for v in [[-.87,.57,-.43],[-.69,.62,-.45],[-.47,.58,-.45],[-.18,.52,-.45],[.12,.48,-.43],[.27,.45,-.38]]:
			var z:float=v[0];var x:float=v[1];var y:float=v[2]
			cheek.append([Vector3(s*(x-.15),y+.02,z),Vector3(s*(x-.13),y+.049,z),Vector3(s*(x+.17),y+.078,z),Vector3(s*(x+.20),y+.04,z),Vector3(s*(x+.21),y-.18,z),Vector3(s*(x+.13),y-.27,z),Vector3(s*(x-.13),y-.14,z)])
		loft(cab,cheek,GRAPHITE,"ConsoleCheek")
		rail(cab,[cheek[1][2],cheek[2][2],cheek[3][2],cheek[4][2]],.010,STEEL)
		var seam:Array=[]
		for k in [1,2,3,4]:seam.append(cheek[k][0]+Vector3(0,.006,0))
		rail(cab,seam,.006,GOLD)
		# Guarded under-console pipe and floor-to-console support.
		rail(cab,[Vector3(s*.48,-.52,.12),Vector3(s*.50,-.63,-.08),Vector3(s*.54,-.67,-.60),Vector3(s*.65,-.49,-.84)],.026,STEEL)
		rail(cab,[Vector3(s*.52,-.54,.06),Vector3(s*.56,-.62,-.10),Vector3(s*.59,-.64,-.60)],.010,SEAM)
		var vent=cab.housing(cab,Vector3(s*.69,-.427,-.69),.143,.066,.038,SEAM)
		vent.rotation.x=-.9
		for k in 6:cab.box(vent,Vector3(-.05+k*.02,0,.021),Vector3(.007,.041,.010),STEEL)
		var hoop:Array=[]
		for p in [[1.05,-.55,.28],[1.03,.19,.33],[.88,.62,.44],[.50,.81,.45],[.0,.84,.44]]:
			hoop.append(Vector3(s*p[0],p[1],p[2]))
		rail(cab,hoop,.037,AGE_STEEL)
		var overhead=[Vector3(s*.99,.36,-.79),Vector3(s*.94,.543,-.887),Vector3(s*.772,.702,-.989),Vector3(s*.50,.747,-.984),Vector3(0,.76,-.969)]
		rail(cab,overhead,.019,GRAPHITE)
		rail(cab,[overhead[2]+Vector3(0,.012,.015),overhead[3]+Vector3(0,.012,.015)],.009,IVORY)
		var sill=cab.housing(cab,Vector3(s*.91,.57,-.894),.135,.053,.074,STEEL)
		sill.rotation.z=s*.57
		cab.box(sill,Vector3(0,-.006,.038),Vector3(.084,.011,.006),GOLD)
		rail(cab,[Vector3(s*.39,.18,.31),Vector3(s*.45,-.42,.34),Vector3(s*.36,-.68,.05),Vector3(s*.37,-.66,-.36)],.029,STEEL)
		var bolster=cab.housing(cab,Vector3(s*.315,-.32,.17),.096,.43,.27,SEAM)
		bolster.rotation.z=-s*.14
		rail(cab,[Vector3(s*.24,-.55,.18),Vector3(s*.17,.12,.35),Vector3(s*.11,.285,.31)],.026,GRAPHITE)
		var armrest=cab.housing(cab,Vector3(s*.343,-.42,-.14),.133,.075,.39,SEAM)
		armrest.rotation.z=s*.09
		for k in 4:cab.box(armrest,Vector3(s*.050,.037,-.1+k*.065),Vector3(.004,.005,.041),STEEL)
		var runner=cab.housing(cab,Vector3(s*.28,-.832,-.797),.185,.040,.59,GRAPHITE)
		cab.box(runner,Vector3(s*.072,.026,0),Vector3(.009,.006,.51),STEEL)

func pressure_cell():
	# Aft pressure bulkhead and lower liner run outside the pilot's working envelope.
	# The half-hoops terminate at the instrument bed, leaving a clear forward display.
	for s in [-1.,1.]:
		var rim:Array=[]
		var rows:Array=[]
		for i in 13:
			var a:float=lerpf(-1.18,1.39,float(i)/12.)
			var x:float=s*cos(a)*.94
			var y:=sin(a)*.92-.04
			rim.append(Vector3(x,y,.605))
			rows.append([Vector3(x*.99,y,.79),Vector3(x,y,.68),Vector3(x*.982,y-.008,.54),Vector3(x*.94,y-.004,.55)])
		loft(cab,rows,Color("#627580"),"PressureBulkhead")
		rail(cab,rim,.025,SEAM)
		var floor:Array=[]
		for p in [[-.97,.53,-.715],[-.80,.54,-.744],[-.45,.56,-.75],[.08,.55,-.73],[.40,.49,-.66],[.60,.40,-.54]]:
			var z:float=p[0];var y:float=p[2]-.135;var x:float=p[1]
			floor.append([Vector3(s*.05,y+.014,z),Vector3(s*.05,y-.079,z),Vector3(s*(x+.15),y-.07,z),Vector3(s*(x+.23),y+.07,z),Vector3(s*(x+.18),y+.106,z),Vector3(s*x,y+.028,z)])
		loft(cab,floor,Color("#35464e"),"PressurePan")
		var rack=cab.housing(cab,Vector3(s*.53,-.13,.59),.23,.46,.12,STEEL)
		rack.rotation.y=-s*.26
		for i in 5:
			cab.box(rack,Vector3(0,-.16+i*.077,.067),Vector3(.145,.032,.012),GRAPHITE)
		rail(cab,[Vector3(s*.35,.32,.38),Vector3(s*.28,.40,.46),Vector3(s*.12,.42,.46)],.024,GRAPHITE)
		var head=cab.housing(cab,Vector3(s*.165,.11,.305),.145,.29,.13,SEAM)
		head.rotation.z=s*.17
	# Closed exterior-only helmet, with the pilot camera inside the visor volume.
	var helmet:=SphereMesh.new()
	helmet.radius=.128;helmet.height=.262;helmet.radial_segments=32;helmet.rings=16
	var head=cab.part(cab.head_mount,helmet,cab.material(ARMOR),Vector3(0,-.014,.006))
	head.scale=Vector3(1.,1.,1.10)
	var visor_mesh:=SphereMesh.new()
	visor_mesh.radius=.133;visor_mesh.height=.16;visor_mesh.radial_segments=32;visor_mesh.rings=14
	var visor=cab.part(cab.head_mount,visor_mesh,cab.material(Color("#273e49"),true),Vector3(0,-.017,-.013))
	visor.scale.z=1.07
	for s in [-1.,1.]:
		cab.rod(cab.head_mount,Vector3(s*.127,-.027,.005),Vector3(s*.141,-.027,.005),.047,GRAPHITE)
		cab.rod(cab.head_mount,Vector3(s*.14,-.027,.005),Vector3(s*.144,-.027,.005),.025,STEEL)
		cab.box(cab.head_mount,Vector3(s*.134,-.026,-.028),Vector3(.009,.012,.023),GOLD)
		rail(cab.head_mount,[Vector3(s*.116,-.066,.033),Vector3(s*.126,-.10,.067),Vector3(s*.118,-.15,.073)],.009,SEAM)

const AGE_STEEL=Color("#485c65")

func remove_skin(anchor):
	for child in anchor.get_children():
		if child is MeshInstance3D:child.layers=0

func sleeve(parent:Node3D,side:float):
	remove_skin(parent)
	var layers:Array=[]
	for p in [[0.,.059,.056],[.05,.066,.063],[.15,.075,.071],[.25,.075,.064],[.37,.064,.059],[.41,.065,.063],[.44,.062,.059],[.62,.052,.055],[.70,.054,.049],[.82,.045,.048],[.87,.047,.044],[.91,.043,.041],[1.,.040,.040]]:
		var row:Array=[]
		for j in 20:
			var t:=TAU*j/20.
			row.append(Vector3(cos(t)*p[1]+side*.008*(1.-p[0]),p[0],sin(t)*p[2]))
		layers.append(row)
	var arm=loft(parent,layers,Color("#52616a"),"PressureSleeve")
	arm.material_override=cab.fabric
	# Seams follow the bent, tapered sleeve. Local Y is later scaled to the solved bone length.
	for o in [-1.,1.]:
		var seam:Array=[]
		for i in range(2,10):seam.append(layers[i][3 if o>0 else 7]+Vector3(0,0,.0009))
		rail(parent,seam,.00125,IVORY)
	var cuff:Array=[]
	for p in [[.75,.054],[.77,.057],[.80,.057],[.825,.049]]:
		var row:Array=[]
		for j in 20:
			var t:=TAU*j/20.
			row.append(Vector3(cos(t)*p[1],p[0],sin(t)*p[1]))
		cuff.append(row)
	loft(parent,cuff,GRAPHITE,"WristSeal")
	var buckle=cab.box(parent,Vector3(side*.039,.78,.04),Vector3(.021,.039,.012),GOLD)
	buckle.rotation.z=side*.1

func pilot(side:float,stem:String):
	var knee=cab.get_part(stem+"Knee")
	if knee:
		remove_skin(knee)
		var cap:Array=[]
		for v in [[-.069,.030,.001],[-.055,.048,.021],[-.019,.054,.040],[.021,.052,.043],[.049,.041,.033],[.071,.020,.012]]:
			var h:float=v[2];var w:float=v[1];var z:float=v[0]
			cap.append([Vector3(-w,h-.032,z),Vector3(-w,h-.009,z),Vector3(-w*.62,h+.010,z),Vector3(w*.54,h+.013,z),Vector3(w,h-.003,z),Vector3(w,h-.032,z)])
		loft(knee,cap,Color("#62747d"),"PatellaGuard")
		for i in [-1.,1.]:
			rail(knee,[Vector3(i*.033,.019,-.053),Vector3(i*.045,.038,-.018),Vector3(i*.041,.038,.021),Vector3(i*.030,.024,.05)],.0032,GRAPHITE)
		cab.box(knee,Vector3(side*.01,.047,-.016),Vector3(.024,.002,.009),IVORY)
	var fore=cab.get_part(stem+"Forearm")
	sleeve(fore,side)
	var casing=cab.get_part(stem+"GripCasing")
	var knuckles=cab.get_part(stem+"Palm")
	var grip=cab.get_part(stem+"Grip")
	if not grip or not knuckles or not casing:return
	for j in 3:
		var band=cab.housing(casing,Vector3(-side*.025,.017+.019*j,.019),.029,.010,.029,GRAPHITE)
		band.rotation.y=side*.46
	var thumb=cab.get_part(stem+"Thumb")
	for skin_mesh in thumb.get_children():
		if skin_mesh is MeshInstance3D:skin_mesh.material_override=cab.material(Color("#47545c"))
	var guard=[Vector3(-side*.018,-.006,-.024),Vector3(-side*.038,.017,-.063),Vector3(-side*.037,.075,-.066),Vector3(-side*.018,.093,-.038)]
	rail(grip,guard,.0045,STEEL)
	var base=cab.get_part(stem+"ControlBase")
	var boot=cab.get_part(stem+"BootShell")
	for skin_mesh in boot.get_children():
		if skin_mesh is MeshInstance3D and skin_mesh.mesh:
			for surf in skin_mesh.mesh.get_surface_count():
				var mat=skin_mesh.get_active_material(surf)
				if mat is StandardMaterial3D and mat.albedo_color.v>.65:skin_mesh.set_surface_override_material(surf,cab.material(STEEL))
	var bed=cab.housing(base,Vector3(.0,-.016,.0),.207,.060,.211,GRAPHITE)
	cab.box(bed,Vector3(side*.086,.031,.018),Vector3(.007,.005,.116),GOLD)
	var rim:Array=[]
	for k in 17:
		var a:=TAU*k/16.
		rim.append(Vector3(.077*cos(a),.018,.078*sin(a)))
	rail(base,rim,.0036,AGE_STEEL)
	var palm_layers:Array=[]
	for v in [[-.036,.016,.024],[-.026,.023,.032],[.006,.027,.035],[.031,.022,.03],[.043,.016,.019]]:
		var row:Array=[]
		for j in 16:
			var t:=TAU*j/16.
			row.append(Vector3(side*.006+cos(t)*v[1],v[0],.006+sin(t)*v[2]))
		palm_layers.append(row)
	remove_skin(knuckles)
	var skin=loft(knuckles,palm_layers,SEAM,"GlovePalm")
	skin.material_override=cab.fabric
	for j in 4:
		var finger=cab.get_part(stem+"Finger"+str(j))
		if finger:
			for skin_mesh in finger.get_children():
				if skin_mesh is MeshInstance3D:skin_mesh.material_override=cab.material(Color("#48545b"))
			var ridged=cab.housing(finger,Vector3(-side*.009,.006,-.018),.014,.013,.022,GRAPHITE)
			ridged.rotation.y=side*.35
		var seam=[Vector3(side*.018,-.028+j*.016,-.02),Vector3(side*.027,-.027+j*.016,.005),Vector3(side*.022,-.021+j*.016,.023)]
		rail(knuckles,seam,.0016,STEEL)
