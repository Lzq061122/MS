"""On Windows, run the Godot cycle and sample its working set and flight worker.
Requires Python 3 and psutil. Arguments: Godot executable, project root, evidence folder, resolution label.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import time
import psutil

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('godot', type=Path)
parser.add_argument('project', type=Path)
parser.add_argument('evidence', type=Path)
parser.add_argument('resolution', choices=('4k','4k-67','1080'))
args = parser.parse_args()
project = args.project.resolve()
dest = args.evidence.resolve()
dest.mkdir(exist_ok=True, parents=True)
label = args.resolution
env = dict(os.environ, GULL_CAB_EVIDENCE=str(dest), GULL_BENCH_RESOLUTION=label)
command = [str(args.godot.resolve()), '--windowed', '--disable-vsync', '--path', str(project/'godot'),
           '--log-file', str(dest/f'cycle-{label}.log'), '--script', str(project/'tools/check-display-cycle.gd')]
info = subprocess.STARTUPINFO()
info.dwFlags |= subprocess.STARTF_USESHOWWINDOW
info.wShowWindow = subprocess.SW_HIDE
start = time.perf_counter()
child = subprocess.Popen(command, env=env, cwd=project, startupinfo=info)
engine = psutil.Process(child.pid)
rows = []
timeout = max(0, int(env.get('GULL_STEADY_SECONDS', '0'))) + 120
while child.poll() is None:
    try:
        readings = []
        for process in [engine, *engine.children(recursive=True)]:
            try:
                cpu = process.cpu_times()
                readings.append([process.name(), process.memory_info().rss, cpu.user+cpu.system])
            except psutil.NoSuchProcess:
                pass
        rows.append([round(time.perf_counter()-start, 3), readings])
        if time.perf_counter()-start > timeout:
            for owned in reversed(engine.children(recursive=True)):
                owned.terminate()
            engine.terminate()
            child.wait()
            break
    except psutil.NoSuchProcess:
        pass
    time.sleep(.2)
data = dict(columns=['wall_s','processes [name, working_set_bytes, total_cpu_s]'],
            duration_s=time.perf_counter()-start, exit_code=child.returncode, rows=rows)
(dest/f'process-{label}.json').write_text(json.dumps(data), encoding='utf8')
raise SystemExit(child.returncode)
