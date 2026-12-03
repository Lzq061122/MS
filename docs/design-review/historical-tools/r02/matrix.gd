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

func _run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	while game.state.is_empty(): await process_frame
	game.set_physics_process(false)
	game.set_process(false)
	for mapid in ["station","reef"]:
		for enemy in ["pod","ms","skate","drone","heavy","ma","boat"]:
			for drift in [false,true]:
				await configure("custom",mapid,enemy)
				var st=game.state
				var near=st.distance
				var minr=near
				var maxr=near
				var first_lock=-1.
				var first_open=-1.
				for i in 400:
					var t=i*.1
					await step({"x":int(drift and t<1.8),"brake":drift and t>=2.8 and t<4.1,"trigger":true},[["lock",null]] if i==0 else [],Vector2.ZERO,.1)
					st=game.state
					minr=minf(minr,st.distance)
					maxr=maxf(maxr,st.distance)
					if not st.covered and first_open<0: first_open=st.time
					if st.fireControl.status=="locked" and first_lock<0: first_lock=st.time
					if st.battleResult!="": break
				print("MATCH ",JSON.stringify([mapid,enemy,drift,near,minr,maxr,first_open,first_lock,st.time,st.battleResult,st.shots,st.hits,st.drill.playerPoints,st.drill.enemyPoints,st.sortie.hull,st.drill.exposures]))
	for tactic in ["still","cross","stop","still-delay"]:
		await configure("training","reef","encounter")
		var first_open=-1.
		var first_shot=[]
		for i in 440:
			var t=i*.05
			var drift=tactic in ["cross","stop"]
			var shoot_at=7.0 if tactic in ["stop","still-delay"] else 4.1
			var brake=drift and t>=2.8 and (t<4.1 or tactic=="stop")
			await step({"x":int(drift and t<1.8),"brake":brake,"trigger":t>=shoot_at},[],aim_at_chest() if t>=shoot_at else Vector2.ZERO)
			var st=game.state
			if not st.covered and first_open<0: first_open=st.time
			if st.shots>0 and first_shot.is_empty(): first_shot=[st.time,st.speed,st.covered,st.position]
			if st.drill.encounter.outcome!="": break
		var st=game.state
		print("BRIDGE ",JSON.stringify([tactic,first_open,first_shot,st.time,st.shots,st.hits,st.drill.encounter.outcome,st.drill.encounter.enemy,st.drill.encounter.player]))
	quit()
