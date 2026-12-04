extends Control

var rig: Node3D
var state: Dictionary = {}
var face: Font
var toast := ""
var toast_time := 0.0
var teal := Color("#a6e9d4")
var amber := Color("#ffce83")
var white := Color("#f1f5e9")


func _ready() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)


func _process(delta: float) -> void:
	toast_time = maxf(0, toast_time - delta)
	if visible:
		queue_redraw()


func _say(text: String, at: Vector2, color: Color, font_size: int, center := false) -> void:
	if rig.large_type: font_size = roundi(font_size*1.14)
	if rig.high_contrast: color = color.lightened(.24)
	if center:
		at.x -= face.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size).x * .5
	draw_string_outline(face,at,text,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size,3,Color("#0a1118"))
	draw_string(face,at,text,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size,color)


func _vector(values: Array) -> Vector3:
	return Vector3(values[0],values[1],values[2])


func _point(world: Vector3, safe: Rect2) -> Dictionary:
	var camera: Camera3D = rig.chase_eye if rig.chase_active else rig.camera
	var image: Vector3 = world if rig.chase_active else rig.cabin_image_point(world)
	var middle := safe.get_center()
	var local := camera.to_local(image)
	var behind := local.z >= -0.001
	var p := camera.unproject_position(image) if not behind else middle + Vector2(local.x,-local.y) * 900.0
	if behind and p.distance_squared_to(middle) < 1.0:
		p.y = safe.end.y
	var edge := behind or not safe.has_point(p)
	if edge:
		var direction := p - middle
		var reach := maxf(absf(direction.x) / (safe.size.x * .5),absf(direction.y) / (safe.size.y * .5))
		if reach > 0:
			p = middle + direction / reach
	return {"p":p, "rear":behind,"edge":edge}


func _draw() -> void:
	if state.is_empty() or rig == null or face == null:
		return
	var zoom := clampf(size.y / 850.0,.65,1.65)
	var small := maxi(12,roundi(16*zoom))
	var large := roundi(20*zoom)
	var center := size * .5
	var inset := Vector2(size.x*.18,size.y*.15)
	var safe := Rect2(inset,size-inset*2)
	var eye: Vector3 = rig.head_sensor.global_position
	var mode: String = state.get("sortieMode","training")
	var tactical := mode in ["escort","custom"]
	var mission = state.get("mission")
	var lesson = state.get("lesson")
	var track = state.get("track")
	if rig.chase_active:
		_draw_chase(safe,eye,zoom,small)
		return
	if rig.simplified_hud and rig.service_station != null and rig.get("chase_requested") != true and not (lesson is Dictionary):
		var desired: Vector2 = _point(eye+_vector(state.aim)*100.0,safe).p
		var muzzle: Vector2 = _point(_vector(state.aimPoint),safe).p
		draw_arc(desired,7*zoom,0,TAU,28,white,1.5,true)
		draw_circle(muzzle,2.8*zoom,amber)
		if tactical and track is Dictionary and track.source=="optical":
			var contact_mark: Vector2 = _point(_vector(track.position),safe).p
			draw_arc(contact_mark,13*zoom,PI+.25,PI*1.5-.25,12,teal,1.8,true)
			draw_arc(contact_mark,13*zoom,.25,PI*.5-.25,12,teal,1.8,true)
		if state.speed>.15:
			var drift_pos: Vector2=_point(eye+_vector(state.velocity).normalized()*100.,safe).p
			draw_arc(drift_pos,5*zoom,0,TAU,16,teal,1.5,true)
			draw_line(drift_pos-Vector2(13,0)*zoom,drift_pos-Vector2(5,0)*zoom,teal,1.4)
			draw_line(drift_pos+Vector2(5,0)*zoom,drift_pos+Vector2(13,0)*zoom,teal,1.4)
		var warning:String=preload("res://cockpit_screen.gd").warning(state)
		if not warning.is_empty():_say(warning,Vector2(size.x*.50,size.y*.16),amber,small,true)
		if mission is Dictionary and mission.navigation.radius>0:
			var wp:Vector2=_point(_vector(mission.navigation.position),safe).p
			draw_arc(wp,9*zoom,PI*.25,TAU+PI*.25,4,teal,2,true)
		if toast_time>0 and warning.is_empty(): _say(toast,Vector2(size.x*.5,size.y*.17),white,small,true)
		return
	var readout_y := maxf(inset.y,14*zoom+3*(small+4)+small+12) if tactical else inset.y
	_say("场区速度", Vector2(inset.x,readout_y),teal,small)
	_say("%.1f m/s" % state.speed,Vector2(inset.x,readout_y+25*zoom),white,large)
	if not tactical or (track is Dictionary and track.source in ["optical","wing"]):
		_say("接近速度",Vector2(size.x-inset.x,readout_y),teal,small,true)
		_say("%+.1f m/s" % state.closing,Vector2(size.x-inset.x,readout_y+25*zoom),white,large,true)
	if mode == "training" or mode == "custom" or (mission is Dictionary and mission.threat.active):
		_draw_target(safe,zoom,small,tactical)
	if tactical:
		_draw_tactical(safe,zoom,small,mission)
	elif lesson is Dictionary:
		var lesson_text: Array = ["首飞课　%d / %d　%s" % [int(lesson.stage),int(lesson.total),lesson.title],lesson.hint]
		var edge := maxf(8,14*zoom)
		_hud_lines(lesson_text,Vector2(edge,edge),minf(size.x-2*edge,maxf(350,530*zoom)),small)
	var requested := _point(eye+_vector(state.aim)*100.0,safe)
	var aim: Vector2 = requested.p
	var actual: Vector2 = _point(_vector(state.aimPoint),safe).p
	draw_arc(aim,8*zoom,0,TAU,28,white,1.4,true)
	draw_circle(actual,3*zoom,amber)
	var chest: Vector2 = _point(eye+_vector(state.bodyTarget)*100.0,safe).p
	if chest.distance_to(center) > 16*zoom:
		draw_polyline(PackedVector2Array([chest+Vector2(-7,4),chest-Vector2(0,3),chest+Vector2(7,4)]),teal,1.8,true)
	if requested.edge:
		_say("请求指向在后方" if requested.rear else "请求指向在屏外",aim-Vector2(0,14)*zoom,white,small,true)
	if state.gunPhase in ["switching","reloading"]:
		_say(state.gunStatus,center+Vector2(0,40)*zoom,white,small,true)
	var forward := _point(eye-rig.head_sensor.global_basis.z*100.0,safe)
	if not forward.edge:
		var bore: Vector2 = forward.p
		draw_line(bore-Vector2(10,0),bore-Vector2(3,0),white,1.2,true)
		draw_line(bore+Vector2(3,0),bore+Vector2(10,0),white,1.2,true)
	if state.speed > .1:
		var drift: Vector2 = _point(eye+_vector(state.velocity).normalized()*100.0,safe).p
		draw_arc(drift,6*zoom,0,TAU,24,teal,1.4,true)
		draw_line(drift-Vector2(15,0)*zoom,drift-Vector2(6,0)*zoom,teal,1.4)
		draw_line(drift+Vector2(6,0)*zoom,drift+Vector2(15,0)*zoom,teal,1.4)
	if not state.units.is_empty():
		for unit in state.units:
			if unit.phase in ["docked","charging"]:
				continue
			var relay := _point(_vector(unit.position),safe)
			var p: Vector2 = relay.p
			var tint := teal if unit.link else amber
			draw_arc(p,7*zoom,PI,TAU,12,tint,1.5,true)
			var label := "%02d" % int(unit.id)
			if relay.rear:
				label += " 后"
			else:
				label += " "+str(unit.get("commandState","就绪" if unit.ready else "转向"))
			_say(label,p+Vector2(10,-5)*zoom,tint,small)
	var drill = state.get("drill")
	if mode == "training" and drill is Dictionary:
		_draw_drill(drill,inset,zoom,small,large)
	elif mode == "training" and state.course is Dictionary:
		var c: Dictionary = state.course
		_say("停泊完成" if c.finished else "%d / 3  %s" % [int(c.stage)+1,c.goal],
			Vector2(inset.x,inset.y+55*zoom),teal,small)
	if state.contact:
		_say("机身接触场景",Vector2(center.x,inset.y+99*zoom),amber,small,true)
	if toast_time > 0:
		_say(toast,Vector2(center.x,size.y*.82),white,small,true)


func _chase_strip(box:Rect2) -> void:
	draw_rect(box,Color(.035,.061,.078,.86))
	draw_line(box.position,box.position+Vector2(box.size.x,0),Color("#8298a3"),1.2)

func _chase_bracket(p:Vector2,r:float,tint:Color) -> void:
	for x in [-1.,1.]:
		for y in [-1.,1.]:
			var corner:=p+Vector2(x,y)*r
			draw_polyline(PackedVector2Array([corner-Vector2(x*r*.54,0),corner,corner-Vector2(0,y*r*.54)]),tint,2,true)

func _draw_chase(safe:Rect2,eye:Vector3,z:float,small:int)->void:
	var accent:=Color("#f9ce69")
	var ink:=Color("#e6eff1")
	var quiet:=Color("#a7b9c3")
	var panel:=Rect2(Vector2(18*z,size.y-103*z),Vector2(263,85)*z)
	_chase_strip(panel)
	var x:=panel.position.x+13*z
	var y:=panel.position.y
	var flight_mode:Dictionary={"HOLD":"保持","TRACK":"随瞄","ALIGN":"对正","FOLLOW":"随瞄"}
	_say(("远战术" if rig.chase_tactical else "近肩")+"  /  "+str(flight_mode.get(state.mode,state.mode)),Vector2(x,y+22*z),quiet,small)
	_say("%.1f m/s"%state.speed,Vector2(x,y+53*z),ink,roundi(26*z))
	var res=state.get("sortie")
	if res is Dictionary:
		_say("推剂",Vector2(x,y+76*z),quiet,small)
		_say("电源",Vector2(x+128*z,y+76*z),quiet,small)
		for j in 2:
			var value:float=res.fuel if j==0 else res.energy
			var bar:=Rect2(Vector2(x+(44+128*j)*z,y+66*z),Vector2(62,5)*z)
			draw_rect(bar,Color("#495b65"))
			bar.size.x*=clampf(value*.01,0,1)
			draw_rect(bar,accent if value<25 else quiet)
	elif state.contact:_say("机体接触",Vector2(x,y+76*z),accent,small)
	var right:=Rect2(Vector2(size.x-300*z,panel.position.y),Vector2(282,85)*z)
	_chase_strip(right)
	x=right.position.x+13*z
	_say(str(state.gun)+"   "+str(state.ammo),Vector2(x,y+25*z),ink,roundi(19*z))
	var track=state.get("track")
	var source:String=str(track.source) if track is Dictionary else ("optical" if state.get("opticalVisible",false) else "none")
	var point=track.position if track is Dictionary else state.target[1]
	if point is Array and source in ["optical","wing","memory"]:
		var contact:=_point(_vector(point),safe)
		var ink_target:=accent if source=="optical" else quiet
		_chase_bracket(contact.p,13*z,ink_target)
		var lock_data=state.get("fireControl")
		if lock_data is Dictionary and lock_data.status=="locked" and source=="optical":
			draw_arc(contact.p,18*z,-PI*.65,PI*.07,13,ink_target,1.2,true)
		var line:="上次接触  %.1f s"%track.age if source=="memory" else "%s  %.0f m   %+.1f m/s"%["目视" if source=="optical" else "僚机",eye.distance_to(_vector(point)),state.closing]
		_say(line,Vector2(x,y+52*z),ink_target,small)
	else:_say("无有效目标接触",Vector2(x,y+52*z),quiet,small)
	var units:Array=state.get("units",[])
	var relay:=""
	for u in units:
		if not relay.is_empty():relay+="  "
		var short_states={"自主射击":"射击","已获射界":"就绪","转移阵位":"移位","等待光学":"待目视","航道受阻":"受阻"}
		var label:String="在架"
		if u.phase=="returning":
			label="断链" if not u.link else "低电" if u.energy<.20 else "回收"
		elif u.phase=="charging":label="充电"
		elif u.phase=="launching":label="离架"
		elif u.phase=="deployed":label=short_states.get(u.commandState,"就绪")
		relay+="%d %s"%[u.id,label]
	_say(relay if not relay.is_empty() else str(state.gunStatus),Vector2(x,y+76*z),quiet,small)
	var desired:Vector2=_point(eye+_vector(state.aim)*100.0,safe).p
	var muzzle:Vector2=_point(_vector(state.aimPoint),safe).p
	draw_arc(desired,6*z,0,TAU,24,ink,1.5,true)
	draw_circle(muzzle,2.6*z,accent)
	if float(state.speed)>.5:
		var drift:Vector2=_point(eye+_vector(state.velocity).normalized()*100,safe).p
		draw_arc(drift,5*z,0,TAU,20,quiet,1.5,true)
		draw_line(drift+Vector2(-13,0)*z,drift+Vector2(-5,0)*z,quiet,1.5)
		draw_line(drift+Vector2(5,0)*z,drift+Vector2(13,0)*z,quiet,1.5)
	var mission=state.get("mission")
	var drill=state.get("drill")
	var goal:String=str(mission.objective) if mission is Dictionary else "击败对手" if state.sortieMode=="custom" else "近接演练" if drill is Dictionary and drill.get("encounter") is Dictionary else "驾驶训练" if state.sortieMode=="training" else "自由航行"
	if drill is Dictionary and drill.get("encounter") is Dictionary:
		var damage:Dictionary=drill.encounter.player
		if damage.chest or damage.wrist or damage.drive:
			goal+="   /   "+("胸甲" if damage.chest else "持械腕" if damage.wrist else "推进匣")+"受损"
	if res is Dictionary and float(res.hull)<99:
		goal+="   /   机体 %d%%"%roundi(res.hull)
	if state.contact:goal+="   /   净空不足"
	var width:=face.get_string_size(goal,HORIZONTAL_ALIGNMENT_LEFT,-1,small).x
	_chase_strip(Rect2(Vector2(18,16)*z,Vector2(width+28*z,32*z)))
	_say(goal,Vector2(31,39)*z,accent if state.contact else ink,small)

func _draw_target(safe: Rect2, zoom: float, font_size: int, tactical: bool) -> void:
	var position_data: Array = state.target[1]
	var source := ""
	var age := 0.0
	if tactical:
		var track = state.get("track")
		if not track is Dictionary or track.source == "none" or not track.position is Array:
			return
		position_data = track.position
		source = track.source
		age = float(track.age)
	var world := _vector(position_data)
	var target := _point(world,safe)
	var p: Vector2 = target.p
	var control = state.get("fireControl")
	var show_lock: bool = tactical or state.get("lesson") is Dictionary
	var tracking: bool = show_lock and source != "memory" and control is Dictionary and control.status in ["acquiring","locked"]
	var ink := teal if tracking and control.status == "locked" else amber
	if source == "memory":
		ink = Color("#bac3cc")
	var side := 11 * zoom
	draw_rect(Rect2(p-Vector2.ONE*side,Vector2.ONE*side*2),ink,false,1.5)
	if tracking:
		draw_arc(p,side*1.65,-PI*.5,TAU*clampf(control.progress,0,1)-PI*.5,28,ink,1.6,true)
		if control.status == "locked" and control.get("lead") is Array:
			var lead := _point(_vector(control.lead),safe)
			if not lead.edge:
				var q: Vector2 = lead.p
				var d := 6*zoom
				draw_polyline(PackedVector2Array([q+Vector2.UP*d,q+Vector2.RIGHT*d,q+Vector2.DOWN*d,q+Vector2.LEFT*d,q+Vector2.UP*d]),teal,1.3,true)
	var pos := p+Vector2(side+5,3)
	var name_line := ("后方 · " if target.rear else "") + str(state.target[0])
	var info_line := "%.0f m" % state.distance
	if tactical:
		var tags := {"optical":"目视","wing":"僚机共享","memory":"最后目击"}
		name_line += " · " + str(tags.get(source,""))
		info_line = "%.1f 秒前" % age if source == "memory" else "%.0f m" % rig.head_sensor.global_position.distance_to(world)
	var caption_width := face.get_string_size(name_line,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size).x
	pos.x = minf(pos.x,size.x-caption_width-5)
	_say(name_line,pos,ink,font_size)
	_say(info_line,pos+Vector2(0,18*zoom),ink,font_size)
	if not tactical and state.drill is Dictionary and state.drill.get("encounter") is Dictionary:
		_say("胸板受遮挡" if state.covered else "胸板射界开放",pos+Vector2(0,36*zoom),white,font_size)


func _hud_lines(lines: Array, at: Vector2, width: float, font_size: int) -> void:
	var stride := font_size+4
	draw_rect(Rect2(at,Vector2(width,lines.size()*stride+7)),Color(0.018,0.05,0.065,.76))
	draw_rect(Rect2(at,Vector2(2,lines.size()*stride+7)),teal)
	var baseline := at+Vector2(8,font_size+2)
	for line in lines:
		var value: String = line
		if face.get_string_size(value,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size).x > width-14:
			while value.length() > 1 and face.get_string_size(value+"…",HORIZONTAL_ALIGNMENT_LEFT,-1,font_size).x > width-14:
				value = value.left(-1)
			value += "…"
		_say(value,baseline,white,font_size)
		baseline.y += stride


func _friendly_marker(world: Array, label: String, safe: Rect2, zoom: float, font_size: int, waypoint: bool, above: bool) -> void:
	var point := _point(_vector(world),safe)
	var p: Vector2 = point.p
	var radius := 8*zoom
	if waypoint:
		draw_arc(p,radius,0,TAU,24,teal,1.5,true)
	else:
		draw_polyline(PackedVector2Array([p+Vector2(-radius,0),p+Vector2(0,-radius*.7),p+Vector2(radius,0)]),teal,1.5,true)
	var caption := ("后方 · " if point.rear else "") + label
	if waypoint:
		caption += "  %.0f m" % rig.head_sensor.global_position.distance_to(_vector(world))
	var w := face.get_string_size(caption,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size).x
	var at := Vector2(clampf(p.x-w-8,5,maxf(5,size.x-w-5)),p.y+(-9 if above else font_size+5))
	_say(caption,at,teal,font_size)


func _draw_tactical(safe: Rect2, zoom: float, font_size: int, mission) -> void:
	var resources = state.get("sortie")
	if not resources is Dictionary:
		return
	var left: Array = []
	var wing = state.get("wing")
	var order: String = wing.get("order","") if wing is Dictionary else ""
	var heading := "自定义战斗"
	var formation := ""
	var objective := "击破对手"
	if state.get("drill") is Dictionary:
		objective += "　有效命中 %d / 3" % int(state.drill.playerPoints)
	if mission is Dictionary:
		heading = mission.get("routeName","护航 · 短程演练")
		if int(mission.get("legs",0)) > 1:
			heading += "　航段 %d / %d" % [int(mission.leg),int(mission.legs)]
		objective = mission.objective
		if mission.wing is Dictionary:
			wing = mission.wing
			order = mission.order
		if mission.navigation is Dictionary and (not mission.threat.active or mission.navigation.radius > 0):
			var nav: Dictionary = mission.navigation
			_friendly_marker(nav.position,nav.name,safe,zoom,font_size,true,true)
		var transport: Dictionary = mission.transport
		formation = "运输船 %d / %d" % [roundi(transport.hp),roundi(transport.maxHp)]
		_friendly_marker(transport.position,"运输船",safe,zoom,font_size,false,false)
	var wings: Dictionary = {"follow":"跟随","search":"搜索","cover":"掩护"}
	if wing is Dictionary:
		if wing.get("active",true):
			_friendly_marker(wing.position,"僚机",safe,zoom,font_size,false,true)
			formation += "　僚机" + str(wings.get(order,"伴飞"))
		else:
			formation += "　僚机失能"
	elif not mission is Dictionary:
		formation = "单机出击"
	if not mission is Dictionary:
		heading += "　" + formation.strip_edges()
	left.append(heading)
	left.append(objective)
	if mission is Dictionary:
		left.append(formation)
	var inset := maxf(8,14*zoom)
	_hud_lines(left,Vector2(inset,inset),minf(455*zoom,size.x*.55-inset),font_size)
	var control = state.get("fireControl")
	var lock_text: String = control.label if control is Dictionary else ""
	var shield := "举盾" if resources.shieldActive else ("盾就绪" if resources.shieldAvailable else "无盾可用")
	if resources.shieldAvailable and not resources.shieldActive and float(resources.shieldFraction) > .02:
		shield = "盾位 %d%%" % roundi(resources.shieldFraction*100)
	var right: Array = ["机体 %d%%　推进剂 %d%%　能量 %d%%" % [roundi(resources.hull),roundi(resources.fuel),roundi(resources.energy)],
		"%s　%s　%s%s" % [lock_text,shield,state.gun,(" "+state.ammo) if not state.ammo.is_empty() else ""]]
	if not state.gunStatus.is_empty() and (not resources.get("weaponsOnline",true) or state.gunStatus.contains("不足")):
		right.append(state.gunStatus)
	var width := minf(395*zoom,size.x*.43-inset)
	_hud_lines(right,Vector2(size.x-width-inset,inset),width,font_size)


func _draw_drill(drill: Dictionary, inset: Vector2, zoom: float, small: int, large: int) -> void:
	var encounter = drill.get("encounter")
	var center_x := size.x*.5
	if float(drill.warning) > 0:
		var at := Vector2(center_x,inset.y+28*zoom)
		_say("准备发射 · 侧推避开" if encounter is Dictionary else "对手读标 · 侧推避开",at,amber,small,true)
		var bar := Rect2(at+Vector2(-54,7)*zoom,Vector2(108,4)*zoom)
		draw_rect(bar,Color("#544944"))
		bar.size.x *= float(drill.warning)
		draw_rect(bar,amber)
	if encounter is Dictionary:
		var match_state: Dictionary = encounter
		_say("砾鸥胸板 %d / 2" % maxi(0,2-int(match_state.player.chest)),Vector2(inset.x,inset.y+60*zoom),white,small)
		_say("折肩胸板 %d / 2" % maxi(0,2-int(match_state.enemy.chest)),Vector2(size.x-inset.x,inset.y+60*zoom),white,small,true)
		_draw_damage(match_state.player,Vector2(inset.x,inset.y+84*zoom),small,false)
		_draw_damage(match_state.enemy,Vector2(size.x-inset.x,inset.y+84*zoom),small,true)
		if match_state.outcome.is_empty():
			_say("%d 秒" % ceili(90-float(match_state.elapsed)),Vector2(center_x,inset.y),white,large,true)
			var message: String = match_state.last
			if message.is_empty():
				message = "A/D 横移绕开桁架 · 松手保留侧滑" if state.covered else "瞄准胸板 · 近身按 5 换军刀"
			_say(message,Vector2(center_x,inset.y+58*zoom),amber,small,true)
			if float(match_state.contactNotice) > 0:
				_say("机身擦碰",Vector2(center_x,inset.y+82*zoom),amber,small,true)
		else:
			_say(match_state.outcome+" · "+match_state.reason,Vector2(center_x,inset.y+27*zoom),teal,large,true)
			_say("回车重试 · P 暂停",Vector2(center_x,inset.y+55*zoom),white,small,true)
	else:
		_say("标记   我方 %d / 对手 %d" % [drill.playerPoints,drill.enemyPoints],Vector2(inset.x,inset.y+55*zoom),white,small)
		var status: String = drill.outcome if not drill.outcome.is_empty() else drill.notice
		if not status.is_empty() and float(drill.warning) <= 0:
			_say(status,Vector2(center_x,inset.y+30*zoom),amber,small,true)


func _draw_damage(parts: Dictionary, at: Vector2, font_size: int, center: bool) -> void:
	var messages: PackedStringArray = []
	if float(parts.wrist) > 0:
		messages.append("跟瞄减慢 %.1f 秒" % parts.wrist)
	if float(parts.drive) > 0:
		messages.append("前推减弱 %.1f 秒" % parts.drive)
	if not messages.is_empty():
		_say(" · ".join(messages),at,amber,font_size,center)
