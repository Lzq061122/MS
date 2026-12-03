extends SceneTree

# Run against the real scene and flight worker. Keep the scene paused so desktop
# keyboard/mouse events cannot contaminate the input comparisons.
const STEP := .05
var game
var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		push_error(message)

func select_sortie(opponent: String, cabin: int, loadout: int) -> void:
	for i in game.foes.size():
		if game.foes[i][0] == opponent:
			game.opponent_choice.select(i)
			break
	game.cabin_choice.select(cabin)
	game.arm_choice.select(loadout)
	game._select_session()
	while game.configuring:
		await process_frame

func step(controls := {}, commands := [], mouse := Vector2.ZERO, dt := STEP) -> void:
	var input := {"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"brake":false,"boost":false,"trigger":false}
	input.merge(controls,true)
	game.bridge.send({"kind":"tick","dt":dt,"control":input,"commands":commands,
		"mouse":[mouse.x,mouse.y],"look":false,"shot":false})
	await game.bridge.received

func aim_at_chest() -> Vector2:
	var s: Dictionary = game.state
	var inv: Basis = game.rig.pilot.global_basis.inverse()
	var eye: Vector3 = game.rig.head_sensor.global_position
	var sight: Vector3 = inv * (game.rig._vector(s.aimPoint)-eye).normalized()
	var goal: Vector3 = inv * (game.rig._vector(s.target[1])-eye).normalized()
	var yaw := wrapf(atan2(goal.x,-goal.z)-atan2(sight.x,-sight.z),-PI,PI)
	return Vector2(yaw,asin(sight.y)-asin(goal.y)).limit_length(.2)*70

func configure(mode, mapid, enemy, wing=false, cabin=2, loadout=0):
	game.mode_choice.set_block_signals(true)
	game.mode_choice.current_tab=game.MODES.find(mode)
	game.mode_choice.set_block_signals(false)
	game.wing_choice.set_pressed_no_signal(wing)
	for i in game.maps.size():
		if game.maps[i][0]==mapid: game.map_choice.select(i)
	await select_sortie(enemy,cabin,loadout)

var out: FileAccess

func trial(mode, mapid, enemy, tactic, delay, limit):
	await configure(mode,mapid,enemy)
	var s: Dictionary = game.state
	var before := game.rig._vector(s.velocity) as Vector3
	var previous: Vector3 = game.rig._vector(s.body[0])
	var start := previous
	var path := 0.
	var open := 0.
	var first := -1.
	var first_lock := -1.
	var range_min: float = s.distance
	var range_max: float = s.distance
	var initial: float = s.distance
	var events := []
	var old_points := 0.
	var old_hp := 100.
	var old_last := ""
	for i in int(limit*10):
		var t := i*.1
		var strafe: bool = tactic in ["coast","stop"]
		var commands := []
		if i==0: commands.append(["lock",null])
		if tactic=="near" and i==32: commands.append(["slot",1])
		await step({"x":int(strafe and t<1.8),"brake":tactic=="stop" and t>=2.8,"z":int(tactic=="near" and t<3.2),"trigger":t+.000001>=delay},commands,Vector2.ZERO,.1)
		s=game.state
		var here: Vector3=game.rig._vector(s.body[0])
		path+=here.distance_to(previous)
		previous=here
		range_min=minf(range_min,s.distance)
		range_max=maxf(range_max,s.distance)
		if s.fireControl.status=="locked" and first_lock<0: first_lock=s.time
		if not s.covered and mode=="training":
			open+=.1
			if first<0: first=s.time
		var last: String = s.drill.get("encounter").last if s.drill.get("encounter") else ""
		var hp: float = s.sortie.hull if s.sortie else 100.
		if s.drill.playerPoints!=old_points or hp!=old_hp or last!=old_last:
			events.append([s.time,s.shots,s.hits,s.drill.playerPoints,hp,last])
		old_points=s.drill.playerPoints
		old_last=last
		old_hp=hp
		if s.battleResult!="" or (s.drill.get("encounter") and s.drill.get("encounter").outcome!=""): break
	var row={"engine":"Godot/worker","map":mapid,"mode":mode,"enemy":enemy,"tactic":tactic,"delay":delay,"t":s.time,"initial_m":initial,"min_m":range_min,"max_m":range_max,"body_origin_path_m":path,"net_m":previous.distance_to(start),"initial_v":str(before),"fuel":s.sortie.fuel if s.sortie else null,"energy":s.sortie.energy if s.sortie else null,"hull":s.sortie.hull if s.sortie else null,"trigger_shots":s.shots,"registered_hits":s.hits,"score":s.drill.playerPoints,"incoming_score":s.drill.enemyPoints,"exposures":s.drill.exposures,"enemy_parts":s.drill.get("encounter").enemy if s.drill.get("encounter") else null,"own_parts":s.drill.get("encounter").player if s.drill.get("encounter") else null,"first_lock":first_lock,"first_clear":first,"clear_s":open if mode=="training" else null,"result":s.drill.get("encounter").outcome if s.drill.get("encounter") else s.battleResult,"reason":s.drill.get("encounter").reason if s.drill.get("encounter") else "","switches":int(tactic=="near"),"blocks":s.sortie.blocks if s.sortie else 0,"events":events}
	out.store_line(JSON.stringify(row))
	out.flush()
	print("ROW ",mapid," ",enemy," ",tactic," ",delay," ",row.result)

func _run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_process(false)
	game.set_physics_process(false)
	out=FileAccess.open(OS.get_environment("REGZ_REVIEW")+"/native.jsonl",FileAccess.WRITE)
	for mapid in ["station","reef","cylinder","bastion","yard"]:
		for enemy in ["pod","ms","skate","drone","heavy","ma","boat"]:
			await trial("custom",mapid,enemy,"still",0.,40)
	for tactic in ["still","stop","coast","near"]:
		for delay in [0.,.1,.4]:
			await trial("training","reef","encounter",tactic,delay,91)
	out.close()
	quit()
