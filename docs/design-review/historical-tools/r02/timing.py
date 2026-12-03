from pathlib import Path
import sys,json,csv
p,ev=map(Path,sys.argv[1:]);(ev/'bridge-window.txt').write_bytes((p/'physical.log').read_bytes())
with (ev/'bridge-timing.csv').open('w',encoding='utf8',newline='') as f:
 w=csv.writer(f);w.writerow(['observation_horizon_s','frame_dt','L_at_start','first_trigger_delay','initial_mode_map_enemy_covered_body','first_open_s','last_time','shots','mesh_hits','outcome','reason','shot_and_surface_events'])
 for fn,horizon in [('boundary',20),('limit',91)]:
  for s in (p/(fn+'.log')).read_text(encoding='utf-8-sig').splitlines():
   if not s.startswith('BOUNDARY '):continue
   r=json.loads(s[9:]);w.writerow([horizon]+[json.dumps(v,ensure_ascii=False) if isinstance(v,list) else v for v in r])
   if fn=='limit':print(r[:3],r[5],ascii(r[8]))
