extends RefCounted

const PATH:="user://flight_display_v1.cfg"
const SIZES:=[Vector2i(1440,900),Vector2i(1920,1080),Vector2i(2560,1440),Vector2i(3840,2160)]
const SCALES:=[.5,.67,.83,1.]
const MSAA:=[Viewport.MSAA_DISABLED,Viewport.MSAA_2X,Viewport.MSAA_4X]
const FILTERS:=[BaseMaterial3D.TEXTURE_FILTER_NEAREST,BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS,BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC]
const CAMERA_KEYS:=[KEY_TAB,KEY_BACKSLASH,KEY_F9]
const DEFAULTS:={"size":0,"window":0,"quality":1,"scale":3,"msaa":1,"filter":1,"ui":0,"contrast":false,"large":false,"simple":true,"legacy":false}

static func load_values()->Dictionary:
	var cfg:=ConfigFile.new()
	var v:=DEFAULTS.duplicate()
	if cfg.load(PATH)==OK:
		for k in v:v[k]=cfg.get_value("display",k,v[k])
	return v

static func apply_saved(g:Node)->void:
	apply(g,load_values())

static func apply(g:Node,v:Dictionary)->void:
	var w:Window=g.get_window()
	var size_id:=clampi(int(v["size"]),0,SIZES.size()-1)
	var mode:=1 if OS.get_environment("REGZ_ISOLATED_TEST")=="1" else clampi(int(v.window),0,2)
	if DisplayServer.get_name()!="headless":
		w.mode=Window.MODE_FULLSCREEN if mode==2 else Window.MODE_WINDOWED
		if mode!=2:
			w.borderless=mode==1
			if w.size!=SIZES[size_id]:w.size=SIZES[size_id]
	var ui_scale:float=[1.,1.25,1.5][clampi(int(v.ui),0,2)]
	w.content_scale_factor=ui_scale
	if "deck" in g and g.deck:
		g.deck.panel_view.size_2d_override=Vector2i((Vector2(g.deck.UI_SIZE)/ui_scale).round())
		g.deck.panel_view.size_2d_override_stretch=true
	var ratio:float=SCALES[clampi(int(v.scale),0,3)]
	w.scaling_3d_scale=ratio
	g.rig.scene_scale=ratio
	g.rig.reef_shadows=int(v.quality)>0
	g.rig.sun.shadow_enabled=(g.rig.active_map=="reef" and g.rig.reef_shadows)
	if "deck" in g and g.deck:g.deck.scene_view.scaling_3d_scale=ratio
	var aa:int=MSAA[clampi(int(v.msaa),0,2)]
	w.msaa_3d=aa
	g.rig.surround.msaa_3d=aa
	g.rig.set_surface_filter(FILTERS[clampi(int(v.filter),0,2)])
	g.rig.large_type=v.large
	g.rig.high_contrast=v.contrast
	g.rig.simplified_hud=v.simple
	if g.rig.legacy_panorama!=bool(v.legacy):
		g.rig.legacy_panorama=v.legacy
		if g.rig.active_cabin=="panorama":g.rig.active_cabin=""
	g.hud.queue_redraw()

static func save(g:Node,v:Dictionary)->void:
	var cfg:=ConfigFile.new()
	for k in v:cfg.set_value("display",k,v[k])
	cfg.save(PATH)
	apply(g,v)

static func line(holder:VBoxContainer,title:String,names:Array,initial:int,changed:Callable)->OptionButton:
	var row:=HBoxContainer.new()
	holder.add_child(row)
	var nameplate:=Label.new()
	nameplate.text=title
	nameplate.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	row.add_child(nameplate)
	var opt:=OptionButton.new()
	for n in names:opt.add_item(str(n))
	opt.select(clampi(initial,0,names.size()-1))
	opt.item_selected.connect(changed)
	row.add_child(opt)
	return opt

static func build(holder:VBoxContainer,g:Node)->void:
	var v:=load_values()
	var choices:Dictionary={}
	var controls=[
		["size","窗口分辨率",["1440 × 900","1920 × 1080","2560 × 1440","3840 × 2160"]],
		["window","显示模式",["窗口","无边框窗口","全屏 / 桌面分辨率"]],
		["scale","三维渲染比例",["50%","67%","83%","100% 原生"]],
		["msaa","多重采样抗锯齿",["关闭","2×","4×"]],
		["filter","表面纹理过滤",["最近点","线性 / Mip","各向异性"]],
		["ui","界面缩放",["100%","125%","150%"]]]
	for spec in controls:
		var key:String=spec[0]
		choices[key]=line(holder,spec[1],spec[2],v[key],func(i):v[key]=i;save(g,v))
	line(holder,"画质预设",["性能","标准","高质量"],v.quality,func(i):
		v.quality=i
		var recipe:Array=[[1,0,1],[3,1,1],[3,2,2]][i]
		var keys:=["scale","msaa","filter"]
		for k in 3:
			v[keys[k]]=recipe[k]
			choices[keys[k]].select(recipe[k])
		save(g,v))
	for spec in [["large","大字仪表"],["contrast","高对比仪表"],["simple","精简第一人称 HUD"],["legacy","使用原全景诊断舱对照"]]:
		var key:String=spec[0]
		var box:=CheckButton.new()
		box.text=spec[1]
		box.button_pressed=v[key]
		box.toggled.connect(func(on):v[key]=on;save(g,v))
		holder.add_child(box)
	if g.has_method("set_combat_camera_key"):
		var key_slot:=CAMERA_KEYS.find(g.combat_camera_key)
		line(holder,"战斗视角键",["Tab","\\","F9"],maxi(0,key_slot),func(i):g.set_combat_camera_key(CAMERA_KEYS[i]))
		line(holder,"跟随构图 · F8",["近肩","远战术"],int(g.rig.chase_tactical),func(i):g.set_chase_composition(i==1))
		var stops:=[13.,19.,26.,34.,42.]
		line(holder,"跟随距离",["13 m","19 m","26 m","34 m","42 m"],maxi(0,stops.find(g.rig.chase_distance)),func(i):g.set_chase_distance(stops[i]))
