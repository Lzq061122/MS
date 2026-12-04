"""Add time boundaries to a disposable fd99753 checkout. No capture changes to simulation or view logic."""
from pathlib import Path
import sys
root=Path(sys.argv[1])/'godot'
def change(file,fn,targets):
    p=root/file
    s=p.read_text('utf8');at=s.index('func '+fn+'(');z=s.find('\nfunc ',at+6)
    if z<0:z=len(s)
    zone=s[at:z]
    for expr,title in targets:
        rows=zone.splitlines(True)
        hits=[i for i,row in enumerate(rows) if row.strip()==expr]
        assert len(hits)==1,(file,fn,expr,hits)
        i=hits[0]; indent=rows[i][:len(rows[i])-len(rows[i].lstrip())]
        rows.insert(i,indent+'get_tree().call_group("flight_trace", "stamp", "'+title+'")\n')
        zone=''.join(rows)
    p.write_text(s[:at]+zone+s[z:],'utf8')
change('game.gd','_start',[
('if not started:','start.enter'),('sortie_name = MODE_NAMES[mode_choice.current_tab]','start.identity'),('running = true','start.state'),
('_selection_locked()','start.selection'),('rig.set_wall_dark(false)','start.glass'),('deck.board()','start.deck'),
('_terminal_mount()','start.ui'),('rig.show()','start.show'),('Input.mouse_mode = Input.MOUSE_MODE_CAPTURED','start.mouse'),
('_play("button")','start.audio'),('for tone in ambience.values():','start.loops')])
change('game.gd','_ready',[('rig = RenderRig.new()','boot.rig'),('add_child(rig)','boot.rig.enter'),('var layers := CanvasLayer.new()','boot.rig.ready'),('layers.add_child(deck)','boot.deck.enter'),('menu = Control.new()','boot.deck.ready'),('_load_audio()','boot.sound'),('add_child(bridge)','worker.start')])
change('game.gd','_received',[('maps = packet.maps','worker.handshake'),('await rig.prepare_sortie(packet,func():return is_inside_tree() and selection==request_id)','prepare.start'),('configuring = false','prepare.dispatched'),('rig.apply_frame(packet)','apply.start'),('deck.set_craft(rig.hull_instance,packet.loadout)','deck.craft'),('hud.state = packet','apply.done')])
change('render_rig.gd','prepare_sortie',[('sortie_assets.request(plan.keys(),scenes)','resources.request'),('var begin:=Time.get_ticks_usec()','resources.collected'),('if instance!=null:sortie_assets.staged[id]=instance','instance.built')])
change('render_rig.gd','_spawn',[('if model:parent.add_child(model)','instance.enter'),('return model','instance.entered')])
change('render_rig.gd','update_displays',[('update_chase(delta)','view.update')])

# This disposable copy must not assign a native mouse mode or pause on OS pointer state.
p=root/'game.gd'
import re
s=p.read_text('utf8')
s=re.sub(r'(?m)^(\s*)Input\.mouse_mode\s*=.*$', r'\1pass  # OS input is not used by this replay.', s)
s=re.sub(r'(?m)^\tif running and Input\.mouse_mode != Input\.MOUSE_MODE_CAPTURED:\n\t\t_pause\(\)\n','',s)
p.write_text(s,'utf8')