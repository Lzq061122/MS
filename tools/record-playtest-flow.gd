extends "res://../tools/check-godot-hangar.gd"

var raw:=OS.get_environment("REGZ_COMBAT_FRAMES")
var dest:=OS.get_environment("REGZ_COMBAT_EVIDENCE")
var times:Array=[]
var phases:Array=[]
var events:Array=[]
var seen:Dictionary={}
var stop_capture:=false
var capture_done:=false
var start_ms:int
var tape:=AudioEffectRecord.new()
var current_stage:="启动"

func bookmark(label:String):
	current_stage=label
	phases.append([float(Time.get_ticks_msec()-start_ms)/1000.,label])

func frames():
	var next:=Time.get_ticks_msec()
	while not stop_capture:
		await RenderingServer.frame_post_draw
		var now:=Time.get_ticks_msec()
		if now<next:continue
		next=now+46
		var im:=root.get_texture().get_image()
		var t:float=float(now-start_ms)/1000.
		if game and not game.state.is_empty():
			for e in game.state.get("fx",[]):
				if seen.has(e.id):continue
				seen[e.id]=true
				events.append([t,current_stage,game.state.time,e])
		im.resize(960,600,Image.INTERPOLATE_LANCZOS)
		im.save_jpg(raw.path_join("%05d.jpg"%times.size()),.91)
		times.append(t)
	capture_done=true

func real_key(code:int,down:bool):
	var e:=InputEventKey.new()
	e.physical_keycode=code
	e.keycode=code
	e.pressed=down
	Input.parse_input_event(e)
	await process_frame

func press(code:int):
	await real_key(code,true)
	await real_key(code,false)

func trigger(on:bool):
	var e:=InputEventMouseButton.new()
	e.button_index=MOUSE_BUTTON_LEFT
	e.pressed=on
	Input.parse_input_event(e)
	await process_frame

func until(predicate:Callable,seconds_limit:float)->bool:
	var end:=Time.get_ticks_msec()+int(seconds_limit*1000.)
	while Time.get_ticks_msec()<end:
		if predicate.call():return true
		await process_frame
	return predicate.call()

func run()->void:
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	deck=game.deck
	AudioServer.add_bus_effect(0,tape)
	tape.set_recording_active(true)
	start_ms=Time.get_ticks_msec()
	frames()
	bookmark("启动与整备机库")
	await wait_state()
	await until(func():return deck.powered and game.home_page.visible,4)
	await seconds(1.0)
	var fitting=button("机体与装备")
	await click_control(fitting)
	await seconds(.5)
	await click_control(game.mission_field)
	var popup:PopupMenu=game.mission_field.get_popup()
	if popup.visible:
		mouse_press(deck.screen_point(Vector2(popup.position)+Vector2(popup.size.x*.5,popup.size.y*.76)))
	await wait_state()
	verify(game.state.loadout=="remote","actual remote fitting")
	bookmark("任务界面与挂载")
	await press(KEY_ESCAPE)
	var tasks=button("任务调度")
	await click_control(tasks)
	var tabrect:Rect2=game.mode_choice.get_tab_rect(game.MODES.find("custom"))
	mouse_press(deck.screen_point(game.mode_choice.get_global_rect().position+tabrect.get_center()))
	await wait_state()
	verify(game.state.sortieMode=="custom","custom selected")
	for pick in [[game.map_choice,game.maps,"station"],[game.opponent_choice,game.foes,"ms"]]:
		var option:OptionButton=pick[0]
		for i in pick[1].size():
			if pick[1][i][0]!=pick[2] or i==option.selected:continue
			await click_control(option)
			var list:PopupMenu=option.get_popup()
			if list.visible:
				mouse_press(deck.screen_point(Vector2(list.position)+Vector2(list.size.x*.5,(i+.5)*list.size.y/list.item_count)))
				await process_frame
			verify(option.selected==i,"physical selector "+str(pick[2]))
	await wait_state()
	await seconds(1)
	bookmark("登机与出击")
	await click_control(game.start_button)
	verify(await until(func():return game.running and not deck.enabled,5),"boarding reached live flight")
	await seconds(.45)
	await press(KEY_L)
	verify(await until(func():return game.state.fireControl.status=="locked",4),"optical lock")
	bookmark("首人称步枪")
	await trigger(true)
	await seconds(1.15)
	await trigger(false)
	await press(game.combat_camera_key)
	if game.rig.chase_tactical:await press(KEY_F8)
	verify(await until(func():return game.rig.chase_active,2),"shoulder camera became active")
	bookmark("近肩与浮游离架")
	await press(KEY_J)
	verify(await until(func():return game.state.units.any(func(u):return u.fireCount>0),6),"relay discharged without trigger")
	await press(KEY_F8)
	bookmark("远战术与回收")
	await seconds(.6)
	await press(KEY_J)
	verify(await until(func():return game.state.units.all(func(u):return u.phase in ["docked","charging"]),6),"relay recovered")
	bookmark("持续交火至结算")
	await trigger(true)
	var won:=await until(func():return not game.sortie_report.is_empty(),25)
	await trigger(false)
	verify(won and game.state.battleResult=="success","completed actual battle")
	bookmark("返港与战报")
	await seconds(1.1)
	if won:await click_control(game.service_button)
	await wait_state()
	verify(await until(func():return not game.started and deck.powered,4),"returned to hangar")
	await seconds(1)
	stop_capture=true
	await until(func():return capture_done,2)
	tape.set_recording_active(false)
	var wav:=tape.get_recording()
	wav.save_to_wav(raw.path_join("native-audio.wav"))
	var log=FileAccess.open(dest.path_join("movie-timeline.json"),FileAccess.WRITE)
	log.store_string(JSON.stringify({"frames":times,"audio_seconds":wav.get_length(),"phases":phases,"events":events,"checks":log_rows,"failed":failed},"  "))
	quit(1 if failed else 0)
