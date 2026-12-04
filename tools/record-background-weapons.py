"""Record combat and the two imported weapons on a Windows desktop that is never activated."""
import argparse
import json
import os
from pathlib import Path
import time

from isolated_flight_process import IsolatedProcess

parser=argparse.ArgumentParser()
parser.add_argument('engine',type=Path)
parser.add_argument('scratch',type=Path)
parser.add_argument('stills',type=Path)
options=parser.add_mutually_exclusive_group()
options.add_argument('--inspect',action='store_true')
options.add_argument('--damage',action='store_true')
parser.add_argument('--kit',type=Path,help='Run the shipped project and worker, with the external inspection script')
parser.add_argument('--cases',default='rocket-tactical,rocket-side,rifle-near-shoulder,rifle-cockpit,reef-shoulder,reef-player,reef-cover-cockpit')
opts=parser.parse_args()
root=Path(__file__).resolve().parents[1]
opts.stills.mkdir(exist_ok=True,parents=True)
opts.scratch.mkdir(exist_ok=True,parents=True)
script='record-weapon-inspection' if opts.inspect else 'record-damage-detail' if opts.damage else 'record-live-weapon-sequence'
log=opts.scratch/(script+'.log')
env=dict(os.environ,REGZ_ISOLATED_TEST="1",REGZ_COMBAT_FRAMES=str(opts.scratch),REGZ_COMBAT_EVIDENCE=str(opts.stills),REGZ_WEAPON_CASES=opts.cases)
project=opts.kit.resolve() if opts.kit else root
if opts.kit:env['GULL_NODE']=str(project/'runtime/node.exe')
args=[opts.engine.resolve(),'--path',project/'godot','--resolution','1440x900','--audio-driver','Dummy',
      '--log-file',log,'--script',root/'tools'/(script+'.gd')]
p=IsolatedProcess(args,project,env)
checks=0
saw_window=False
start=time.monotonic()
try:
    while p.poll() is None:
        intact,windows=p.check_windows()
        if not intact:raise RuntimeError('Input desktop changed during capture')
        checks+=1
        saw_window|=any(w>=900 and h>=600 for w,h in windows)
        if time.monotonic()-start>135:raise TimeoutError('Capture exceeded 135 wall seconds')
        time.sleep(.075)
    if p.poll()!=0 or not saw_window:raise RuntimeError(f'Isolated render exit {p.poll()}, observed window {saw_window}')
finally:
    if p.poll() is None:p.kill()
    p.close()
(opts.stills/(script+'-isolation.json')).write_text(json.dumps({'private_desktop_window':saw_window,
    'unchanged_input_desktop_checks':checks,'wall_seconds':round(time.monotonic()-start,3),'audio':'Godot master mix, silent output device'}),'utf8')
