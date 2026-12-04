"""Sample game engine, Windows working set and PresentMon display events for completed sorties."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time

import psutil

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('godot', type=Path)
    parser.add_argument('presentmon', type=Path)
    parser.add_argument('project', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('label', choices=['smoke','native','67'])
    args = parser.parse_args()
    output, project, label = args.output.resolve(), args.project.resolve(), args.label
    output.mkdir(exist_ok=True,parents=True)
    env = {**os.environ,'GULL_BATTLE_DIR':str(output),'GULL_BATTLE_CASE':label}
    info = subprocess.STARTUPINFO()
    info.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    info.wShowWindow = subprocess.SW_HIDE
    arguments = [str(args.godot.resolve()),'--path',str(project/'godot'),'--script',str(project/'tools/check-battle-performance.gd'),
                 '--log-file',str(output/f'{label}.log')]
    with (output/f'{label}-present.log').open('w') as trace:
        etw = subprocess.Popen([str(args.presentmon.resolve()),'--process_name',args.godot.name,'--session_name',f'RegzGraphics{os.getpid()}',
            '--output_file',str(output/f'{label}-present.csv'),'--v1_metrics','--qpc_time_ms','--no_console_stats',
            '--no_track_gpu','--no_track_input','--set_circular_buffer_size','65536',
            '--timed','55' if label!='smoke' else '24','--terminate_after_timed'],stdout=trace,stderr=trace,startupinfo=info)
        time.sleep(1.5)
        game = subprocess.Popen(arguments,cwd=project,env=env,startupinfo=info if label=='smoke' else None,creationflags=subprocess.CREATE_NO_WINDOW)
        proc = psutil.Process(game.pid)
        start = time.perf_counter()
        utc_delta_s = time.time()-start
        rows=[]
        while game.poll() is None:
            readings=[]
            try:
                for p in [proc,*proc.children(recursive=True)]:
                    try:
                        t=p.cpu_times()
                        readings.append([p.name(),p.memory_info().rss,t.user+t.system])
                    except psutil.Error:
                        pass
            except psutil.NoSuchProcess:
                pass
            rows.append([time.perf_counter()-start,readings])
            if time.perf_counter()-start>235:
                for p in reversed(proc.children(recursive=True)):
                    p.terminate()
                proc.terminate()
                game.wait()
                break
            time.sleep(.25)
        try:
            etw.wait(timeout=65)
        except subprocess.TimeoutExpired:
            etw.terminate()
            etw.wait()
        result={'pid':game.pid,'exit':game.returncode,'presentmon_exit':etw.returncode,'qpc_to_unix_s':utc_delta_s,
            'presentmon_sha256':hashlib.sha256(args.presentmon.read_bytes()).hexdigest(),
            'columns':['elapsed_s','processes [name, rss_bytes, cumulative_cpu_s]'],'rows':rows}
        (output/f'{label}-process.json').write_text(json.dumps(result),encoding='utf8')
    return game.returncode

if __name__=='__main__':
    raise SystemExit(main())
