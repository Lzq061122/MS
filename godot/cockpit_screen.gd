extends Control

const MINT=Color("#9bdbc2")
const GOLD=Color("#ffc477")
const CYAN=Color("#75bed4")
const DIM=Color("#a4b7ba")
const PAPER=Color("#edf0e3")
const GRID=Color("#39505a")
const RED=Color("#ff8770")
var face:Font
var panel:=0
var frame:Dictionary={}
var large:=false
var contrast:=false

func say(x:float,y:float,value:String,px:int,tint:Color,width:float=-1):
	draw_string(face,Vector2(x,y),value,HORIZONTAL_ALIGNMENT_LEFT,width,roundi(px*(1.13 if large else 1.)),tint)

func line(points:Array,tint:Color,w:=2.):
	draw_polyline(PackedVector2Array(points),tint,w,true)

func bar(rect:Rect2,amount:float,tint:Color):
	draw_rect(rect,GRID)
	if amount>0:draw_rect(Rect2(rect.position,Vector2(rect.size.x*clampf(amount,0,1),rect.size.y)),tint)

static func warning(s:Dictionary)->String:
	var sys=s.get("sortie")
	if s.get("contact",false):return "机身接触"
	if sys is Dictionary:
		if sys.hull<=32:return "胸体严重受损"
		if sys.fuel<12:return "推进剂不足"
		if sys.drive<45:return "主推能力下降"
		if sys.wrist<45:return "持械腕受损"
		if sys.energy<14:return "能源不足"
	if s.get("covered",false):return "枪线受阻"
	return ""

func _draw():
	draw_rect(Rect2(Vector2.ZERO,size),Color("#020507") if contrast else Color("#101c23"))
	if frame.is_empty() or face==null:return
	say(15,33,["航迹   NAV","机况   SYS","火控   FCS"][panel],26,PAPER)
	say(360,31,["场区惯性","机体参考","设备状态"][panel],19,MINT)
	draw_line(Vector2(14,45),Vector2(498,45),GRID,2)
	match panel:
		0:navigation()
		1:systems()
		2:fire_control()

func navigation():
	var s:=frame
	var t:Dictionary=s.cockpitInstruments
	var c:=Vector2(104,151)
	var radius:=78.
	draw_circle(c,radius,Color("#192a32"),true,-1,true)
	draw_arc(c,radius,0,TAU,64,DIM,1.8,true)
	for i in 24:
		var n:=Vector2.from_angle(i*PI/12.)
		draw_line(c+n*(radius-8 if i%3==0 else radius-4),c+n*radius,DIM,1.6,true)
	var q:Array=s.body[1]
	var up:=Basis(Quaternion(q[0],q[1],q[2],q[3])).inverse()*Vector3.UP
	var vert:=Vector2(up.x,-up.y)
	if vert.length()>.02:
		vert=vert.normalized()
		var pitch:=clampf(up.z,-1,1)*42.
		var h:=vert.orthogonal()
		line([c+vert*pitch-h*40,c+vert*pitch+h*40],DIM)
		for i in [-1.,1.]:
			line([c+vert*(pitch+i*19)-h*17,c+vert*(pitch+i*19)+h*17],GRID)
	var v:Array=t.drift
	var velocity:=Vector3(v[0],v[1],v[2]).normalized()
	line([c+Vector2(-19,3),c+Vector2(-9,3),c,c+Vector2(9,3),c+Vector2(19,3)],PAPER,2.8)
	if s.speed>.05:
		var tip:=c+Vector2(velocity.x,-velocity.y)*61.
		draw_line(c,tip,CYAN,2.7,true)
		draw_arc(tip,6.,0,TAU,20,CYAN,3,true)
		if velocity.z>0:line([tip-Vector2(4,4),tip+Vector2(4,4)],CYAN)
	say(19,263,"胸向",20,PAPER)
	say(101,263,"航迹",20,CYAN)
	say(212,96,"%.1f"%s.speed,46,PAPER)
	say(372,96,"m/s",22,DIM)
	var known:bool=not s.track is Dictionary or s.track.source=="optical"
	say(212,141,"距离",22,DIM)
	say(306,141,"%.0f m"%s.distance if known else "待观测",26,PAPER)
	say(212,181,"接近",22,DIM)
	say(306,181,"%+.1f m/s"%s.closing if known else "—",25,CYAN)
	draw_line(Vector2(213,197),Vector2(491,197),GRID,2)
	var stop=t.get("stop")
	say(212,229,"保胸制动",20,GOLD)
	say(212,266,"%.0f m  /  %.1f s"%[stop.distance,stop.time] if stop is Dictionary else "推力或燃料不足",25,PAPER)

func poly(raw:Array,color:Color):
	var p:=PackedVector2Array()
	for j in range(0,raw.size(),2):p.append(Vector2(raw[j],raw[j+1]))
	draw_colored_polygon(p,color)
	p.append(p[0])
	draw_polyline(p,Color("#a7bbc2"),1.2,true)

func health(v:float)->Color:
	if v<0:return GRID
	if v<40:return RED
	if v<99.5:return GOLD
	return Color("#658f90")

func systems():
	var s:=frame
	var sys=s.get("sortie")
	var v:Array=[sys.hull,sys.wrist,sys.drive] if sys is Dictionary else [-1,-1,-1]
	# Only the chest, right wrist and drive have damage channels. Inert plates stay neutral.
	poly([59,81,61,62,76,58,84,63,83,80,72,87],GRID)
	poly([40,91,57,83,87,83,102,91,95,116,84,129,57,127,45,117],health(v[0]))
	poly([40,89,24,88,19,103,31,112,41,108],GRID)
	poly([100,88,119,89,123,104,112,110,99,107],GRID)
	poly([30,109,40,111,35,134,23,132],GRID)
	poly([102,112,114,108,121,133,111,138],GRID)
	poly([23,135,35,138,29,157,19,157],health(v[1]))
	poly([111,140,121,135,127,157,118,161],GRID)
	poly([56,130,85,130,94,146,78,155,62,153,48,144],GRID)
	poly([51,148,66,156,58,182,46,189,40,181],GRID)
	poly([78,157,91,149,100,180,94,187,82,182],GRID)
	poly([44,189,57,184,51,209,32,212,32,206],GRID)
	poly([83,185,96,190,107,205,107,212,88,209],GRID)
	say(129,96,"胸体",19,DIM)
	say(189,97,"%d"%v[0] if v[0]>=0 else "—",22,PAPER)
	say(129,135,"右腕",19,DIM)
	say(189,136,"%d"%v[1] if v[1]>=0 else "—",22,PAPER)
	say(129,175,"主推",19,DIM)
	say(189,176,"%d"%v[2] if v[2]>=0 else "—",22,health(v[2]).lightened(.2))
	draw_line(Vector2(242,59),Vector2(242,214),GRID,2)
	say(266,80,"喷口出力",19,DIM)
	# Schematic top view of four lateral, four vertical, eight axial and two main outlets.
	var ports:Array=s.cockpitInstruments.ports
	var cells:=[Vector2(348,177),Vector2(388,177),Vector2(428,139),Vector2(310,139),Vector2(428,158),Vector2(310,158),Vector2(326,102),Vector2(326,119),Vector2(412,102),Vector2(412,119),Vector2(350,144),Vector2(387,144),Vector2(350,126),Vector2(387,126),Vector2(349,109),Vector2(387,109),Vector2(349,92),Vector2(387,92)]
	line([Vector2(317,147),Vector2(341,135),Vector2(346,105),Vector2(369,85),Vector2(391,105),Vector2(397,135),Vector2(420,147),Vector2(397,165),Vector2(390,182),Vector2(349,182),Vector2(341,164),Vector2(317,147)],GRID,2.)
	for i in mini(cells.size(),ports.size()):
		var level:=float(ports[i])/100.
		draw_rect(Rect2(cells[i]-Vector2(5,4),Vector2(10,8)),Color("#667f87").lerp(GOLD,clampf(level*1.4,0,1)))
		if level>.03:draw_line(cells[i],cells[i]+Vector2(0,13.*level),GOLD,2,true)
	say(259,209,"肢体调姿   %d%%"%roundi(s.ambac*100.),19,CYAN)
	for i in 2:
		var y:=239+i*33
		var value:float=[sys.fuel,sys.energy][i] if sys is Dictionary else -1.
		say(15,y+5,["推进剂","能源"][i],21,DIM)
		bar(Rect2(105,y-8,255,9),value*.01,MINT if value>22 else GOLD)
		say(382,y+5,"%d%%"%value if value>=0 else "训练",22,PAPER)

func fire_control():
	var s:=frame
	var t:Dictionary=s.cockpitInstruments
	say(15,83,s.gun,31,PAPER,253)
	say(281,79,{"TRACK":"腕部瞄准","ALIGN":"主动对正","FOLLOW":"自动跟胸","HOLD":"保持胸向"}.get(s.mode,s.mode),21,MINT)
	var selected:String=s.weapon
	if selected=="rifle" or selected=="bazooka":
		var c=CYAN if selected=="rifle" else GOLD
		poly([19,118,42,105,72,105,82,112,141,112,141,124,86,124,79,132,70,133,65,144,55,144,56,131,34,130,22,137],c.darkened(.36))
		if selected=="bazooka":draw_rect(Rect2(101,104,47,27),GOLD.darkened(.35))
	elif selected=="saber":
		line([Vector2(21,142),Vector2(52,128)],DIM,7)
		line([Vector2(53,128),Vector2(141,97)],CYAN,4)
	else:
		draw_arc(Vector2(55,122),14,0,TAU,25,DIM,3,true)
		line([Vector2(69,122),Vector2(110,113),Vector2(143,124)],CYAN,2)
	say(170,133,s.ammo,29,GOLD,307)
	var prog:float=clampf(s.get("rifleReload",0.),0,1)
	if prog>0 and prog<1:bar(Rect2(168,144,256,6),prog,GOLD)
	var track=s.get("track")
	var status:String=s.fireControl.label
	if track is Dictionary and track.source in ["none","memory","wing"]:
		status={"none":"无接触","memory":"记忆 %.1f s"%track.age,"wing":"僚机报告"}.get(track.source,status)
	say(15,179,status,22,CYAN,244)
	say(258,179,s.gunStatus,21,PAPER,241)
	draw_line(Vector2(15,194),Vector2(494,194),GRID,2)
	if selected=="funnels":
		for i in s.units.size():
			var u:Dictionary=s.units[i]
			var x:int=15+i*159
			say(x,225,"U%d   %02d%%"%[u.id,u.energy*100],21,PAPER)
			bar(Rect2(x,235,130,6),u.energy,MINT if u.link else GOLD)
			say(x,273,u.get("commandState",u.phase),19,CYAN,149)
	else:
		var wing=s.get("wing")
		var mission=s.get("mission")
		say(15,227,mission.objective if mission is Dictionary else {"custom":"自主交战","training":"驾驶训练","free":"自由航行"}.get(s.sortieMode,"任务航行"),21,PAPER,469)
		var channel:String="僚机   "+str({"follow":"跟随","search":"搜索","cover":"掩护"}.get(wing.order,wing.order)) if wing is Dictionary else "无僚机通信"
		say(15,269,channel,22,DIM,469)
