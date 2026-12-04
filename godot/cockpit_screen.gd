extends Control

const MINT := Color("#8ce9c6")
const GOLD := Color("#ffb963")
const CYAN := Color("#6ac1df")
const DIM := Color("#8ba3a3")
const PAPER := Color("#edf3e9")
var face: Font
var panel := 0
var frame := {}
var large := false
var contrast := false

func say(x:float,y:float,value:String,px:int,tint:Color,width:float=-1) -> void:
	draw_string(face,Vector2(x,y),value,HORIZONTAL_ALIGNMENT_LEFT,width,roundi(px*(1.13 if large else 1.)),tint)

func rule(y:float) -> void:
	draw_line(Vector2(16,y),Vector2(496,y),Color("#405962"),2)

func bar(x:float,y:float,v:float,tint:Color,w:float) -> void:
	draw_rect(Rect2(x,y,w,8),Color("#2d434b"))
	if v>0: draw_rect(Rect2(x,y,w*clampf(v,0,1),8),tint)

func _draw():
	draw_rect(Rect2(Vector2.ZERO,size),Color("#020807") if contrast else Color("#0c1b22"))
	if frame.is_empty() or face==null: return
	var s:=frame
	var t:Dictionary=s.get("cockpitInstruments",{})
	var sys=s.get("sortie")
	say(16,37,["NAV  /  航行","SYS  /  机况","FCS  /  火控"][panel],32,PAPER)
	say(350,34,["场区参考","资源监视","设备状态"][panel],20,MINT)
	rule(50)
	if panel==0:
		say(16,123,"%.1f"%s.speed,68,PAPER)
		say(20,152,"m/s   场区速度",21,DIM)
		var disc:=Vector2(403,126)
		draw_arc(disc,58,0,TAU,52,DIM,2,true)
		draw_line(disc-Vector2(64,0),disc+Vector2(64,0),DIM,1)
		draw_line(disc-Vector2(0,64),disc+Vector2(0,64),DIM,1)
		draw_polyline(PackedVector2Array([disc+Vector2(-9,5),disc+Vector2(0,-7),disc+Vector2(9,5)]),PAPER,2,true)
		var v:Array=t.get("drift",[0,0,0])
		var direction:=Vector3(v[0],v[1],v[2]).normalized()
		if s.speed>.05:
			var point:=disc+Vector2(direction.x,-direction.y)*54
			draw_line(disc,point,CYAN,2,true)
			draw_arc(point,6,0,TAU,16,CYAN,3,true)
			if direction.z>0: draw_line(point-Vector2(4,4),point+Vector2(4,4),CYAN,2,true)
		var track=s.get("track")
		var known:bool=not track is Dictionary or track.source=="optical"
		say(16,190,"距离   %s"%("%.0f m"%s.distance if known else "待观测"),24,PAPER)
		say(16,222,"接近   %s"%("%+.1f m/s"%s.closing if known else "—"),24,PAPER)
		rule(235)
		var stop=t.get("stop")
		say(16,272,"保胸制动估算   "+("%.0f m   %.1f s"%[stop.distance,stop.time] if stop is Dictionary else "不可用"),25,GOLD)
	elif panel==1:
		var parts:Array=[sys.hull,sys.wrist,sys.drive] if sys is Dictionary else [-1,-1,-1]
		for i in 3:
			var y:=77+i*35
			say(16,y+10,["胸体","右腕","主推"][i],23,DIM)
			var val:float=parts[i]
			bar(80,y,val/100.,MINT if val>50 else GOLD,108)
			say(204,y+9,"%02d"%roundi(val) if val>=0 else "—",22,PAPER)
		var ports:Array=t.get("ports",[])
		say(272,88,"喷口出力",22,PAPER)
		for i in ports.size():
			var tint:=Color("#38535f").lerp(GOLD,clampf(ports[i]/100.,0,1))
			draw_rect(Rect2(274+(i%9)*23,102+floori(i/9.)*23,17,17),tint)
		say(272,164,"肢体调姿  %d%%"%roundi(s.ambac*100),20,CYAN)
		rule(181)
		for i in 2:
			var y:=205+i*42
			var val:float=[sys.fuel,sys.energy][i] if sys is Dictionary else -1
			say(16,y+11,["推进剂","能源"][i],25,PAPER)
			bar(120,y,val/100.,MINT if val>22 else GOLD,243)
			say(380,y+10,"%d%%"%roundi(val) if val>=0 else "训练",24,GOLD)
	else:
		say(16,100,s.gun,33,PAPER,250)
		say(280,97,{"TRACK":"腕部瞄准","ALIGN":"主动对正","FOLLOW":"自动跟胸","HOLD":"保持胸向"}.get(s.mode,s.mode),24,MINT)
		var track=s.get("track")
		var status:String=s.fireControl.label
		if track is Dictionary and track.source in ["none","memory","wing"]:
			status={"none":"无接触","memory":"记忆 %.1f s"%track.age,"wing":"僚机报告"}.get(track.source,status)
		say(16,140,status,26,CYAN,241)
		say(281,140,s.ammo,26,GOLD,210)
		say(16,178,s.gunStatus,25,PAPER,477)
		rule(191)
		if s.weapon=="funnels":
			for i in s.units.size():
				var u:Dictionary=s.units[i]
				say(16+i*157,229,"U%d   %d%%"%[u.id,roundi(u.energy*100)],22,MINT)
				say(16+i*157,270,str(u.get("commandState",u.phase)),18,PAPER,153)
		else:
			var m=s.get("mission")
			var wing=s.get("wing")
			say(16,227,m.objective if m is Dictionary else {"custom":"自主交战","training":"驾驶训练","free":"自由航行"}.get(s.sortieMode,"航行"),23,PAPER,475)
			var channel:String="僚机  "+str({"follow":"跟随","search":"搜索","cover":"掩护"}.get(wing.order,wing.order)) if wing is Dictionary else "无僚机通信"
			if s.covered: channel="枪口射界受阻"
			if sys is Dictionary and sys.hitSerial>0: channel=sys.lastHit
			say(16,268,channel,23,GOLD,477)
