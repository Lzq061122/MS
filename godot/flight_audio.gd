extends RefCounted

const CONFIG := "user://flight_audio.cfg"
const GROUPS := {"Drive":"机体与推进","Weapons":"武器与命中","Cockpit":"座舱与提示"}
var enabled := true
var levels := {"Drive":100,"Weapons":100,"Cockpit":100}

func prepare() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(CONFIG)==OK:
		enabled=bool(cfg.get_value("audio","enabled",true))
		for group in GROUPS:
			levels[group]=clampi(int(cfg.get_value("audio",group,100)),0,100)
	for group in GROUPS:
		if AudioServer.get_bus_index(group)<0:
			AudioServer.add_bus()
			var index:=AudioServer.bus_count-1
			AudioServer.set_bus_name(index,group)
			AudioServer.set_bus_send(index,&"Master")
		apply_group(group)

func bus_for(clip:String) -> StringName:
	match clip:
		"rocket","turbine","hull-hit","latch","valve","air":
			return &"Drive"
		"rifle","bazooka","shell-contact","saber","saber-on","saber-hit","hammer","retract","strike","funnels","drill":
			return &"Weapons"
		_:
			return &"Cockpit"

func apply_group(group:String) -> void:
	var index:=AudioServer.get_bus_index(group)
	var level:int=levels[group]
	AudioServer.set_bus_mute(index,not enabled or level==0)
	AudioServer.set_bus_volume_db(index,linear_to_db(maxf(.0001,level*.01)))

func persist() -> void:
	var cfg:=ConfigFile.new()
	cfg.set_value("audio","enabled",enabled)
	for group in GROUPS:cfg.set_value("audio",group,levels[group])
	cfg.save(CONFIG)

func set_enabled(on:bool) -> void:
	enabled=on
	for group in GROUPS:apply_group(group)
	persist()

func add_controls(holder:VBoxContainer) -> void:
	for group in GROUPS:
		var row:=HBoxContainer.new()
		var title:=Label.new()
		title.text=GROUPS[group]
		title.size_flags_horizontal=Control.SIZE_EXPAND_FILL
		var slider:=HSlider.new()
		slider.name=group+"Volume"
		slider.custom_minimum_size.x=145
		slider.step=5
		slider.value=levels[group]
		slider.tooltip_text=title.text
		var amount:=Label.new()
		amount.custom_minimum_size.x=48
		amount.horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT
		amount.text="%d%%"%levels[group]
		slider.value_changed.connect(func(value):
			levels[group]=roundi(value)
			amount.text="%d%%"%levels[group]
			apply_group(group)
			persist())
		row.add_child(title)
		row.add_child(slider)
		row.add_child(amount)
		holder.add_child(row)
