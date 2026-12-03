extends SceneTree
var g
var tmp=OS.get_environment("REGZ_PROBE_DIR")
var dest=OS.get_environment("REGZ_REVIEW_DIR")
var start_usec:int
var events=[]
var timing=[]
var hit=false
func _initialize():call_deferred("run")
func key(k,down):
	var e=InputEventKey.new()
	e.keycode=k
	e.physical_keycode=k
	e.pressed=down
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func button(k,down):
	var e=InputEventMouseButton.new()
	e.button_index=k
	e.pressed=down
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func move(dx):
	var e=InputEventMouseMotion.new()
	e.relative=Vector2(dx,0)
	e.screen_relative=e.relative
	Input.parse_input_event(e)
	Input.flush_buffered_events()
func wall_time():return (Time.get_ticks_usec()-start_usec)/1000000.
func collect(s):
	if s.get("kind")!="frame":return
	var system=s.get("sortie")
	if not system is Dictionary:return
	if system.hitSerial>0:hit=true
	events.append([wall_time(),s.time,s.speed,s.mode,s.thrust,s.jet,s.shots,system.hull,system.hitSerial,s.sounds])
func run():
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	g=current_scene
	while g.state.is_empty():await process_frame
	g.mode_choice.set_block_signals(true)
	g.mode_choice.current_tab=g.MODES.find("custom")
	g.mode_choice.set_block_signals(false)
	for i in g.maps.size():
		if g.maps[i][0]=="station":g.map_choice.select(i)
	for i in g.foes.size():
		if g.foes[i][0]=="ms":g.opponent_choice.select(i)
	g.cabin_choice.select(2)
	g._select_session()
	while g.configuring:await process_frame
	var rec=AudioEffectRecord.new()
	AudioServer.add_bus_effect(0,rec)
	g.sound=true
	start_usec=Time.get_ticks_usec()
	rec.set_recording_active(true)
	g._start()
	g.bridge.received.connect(collect)
	var step=0
	var n=0
	var next=0.
	while wall_time()<32.:
		await RenderingServer.frame_post_draw
		var t=wall_time()
		if step==0 and t>.45:key(KEY_W,true);step=1
		if step==1 and t>1.60:key(KEY_W,false);step=2
		if step==2 and t>2.0:key(KEY_X,true);step=3
		if step==3 and t>2.65:move(120.);button(MOUSE_BUTTON_RIGHT,true);step=4
		if step==4 and t>3.65:button(MOUSE_BUTTON_RIGHT,false);button(MOUSE_BUTTON_LEFT,true);step=5
		if step==5 and t>3.84:button(MOUSE_BUTTON_LEFT,false);step=6
		if step==6 and t>5.4:key(KEY_X,false);step=7
		if t>=next:
			timing.append(t)
			root.get_texture().get_image().save_jpg(tmp.path_join("frames/%05d.jpg"%n),.93)
			n+=1
			next=t+1./29
		if (hit and t>9.) or (g.state.get("battleResult","")!="" and t>6.):break
	rec.set_recording_active(false)
	var audio=rec.get_recording()
	if audio:audio.save_to_wav(tmp.path_join("drive.wav"))
	var f=FileAccess.open(dest.path_join("drive-timeline.json"),FileAccess.WRITE)
	f.store_string(JSON.stringify({"columns":["wall_s","game_s","speed","chest_mode","linear_thrust","jet","shots","hull","hit_serial","sounds"],"events":events,"frame_times":timing,"recorded_s":wall_time(),"driver":AudioServer.get_driver_name()}, ""))
	f.close()
	print("MOVIE ",n," hit=",hit," audio=",audio!=null," game=",g.state.time)
	quit()
