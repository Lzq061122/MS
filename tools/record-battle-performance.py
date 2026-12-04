"""Sample a private non-input Windows desktop. This tool never presents a window on the active desktop."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time

import psutil
from isolated_flight_process import IsolatedProcess

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('godot',type=Path)
    parser.add_argument('presentmon',type=Path)
    parser.add_argument('project',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('label',choices=['smoke','native','67'])
    args=parser.parse_args()
    project,output,label=args.project.resolve(),args.output.resolve(),args.label
    output.mkdir(exist_ok=True,parents=True)
    env={**os.environ,'REGZ_ISOLATED_TEST':'1','GULL_BATTLE_DIR':str(output),'GULL_BATTLE_CASE':label}
    monitor=subprocess.STARTUPINFO()
    monitor.dwFlags|=subprocess.STARTF_USESHOWWINDOW
    monitor.wShowWindow=subprocess.SW_HIDE
    arguments=[str(args.godot.resolve()),'--audio-driver','Dummy','--path',str(project/'godot'),'--script',str(project/'tools/check-battle-performance.gd'),'--log-file',str(output/f'{label}.log')]
    with (output/f'{label}-present.log').open('w') as trace:
        etw=subprocess.Popen([str(args.presentmon.resolve()),'--process_name',args.godot.name,'--session_name',f'RegzGraphics{os.getpid()}',
            '--output_file',str(output/f'{label}-present.csv'),'--v1_metrics','--qpc_time_ms','--no_console_stats',
            '--no_track_gpu','--no_track_input','--set_circular_buffer_size','65536',
            '--terminate_on_proc_exit','--timed','42' if label!='smoke' else '24','--terminate_after_timed'],
            stdout=trace,stderr=trace,startupinfo=monitor,creationflags=subprocess.CREATE_NO_WINDOW)
        game=None
        try:
            time.sleep(1.5)
            start=time.perf_counter()
            launch=time.time()
            game=IsolatedProcess(arguments,project,env)
            proc=psutil.Process(game.pid)
            readings=[]
            snapshots=[]
            while game.poll() is None:
                snapshots.append([time.perf_counter()-start,game.check_windows()])
                rs=[]
                try:
                    for child in [proc,*proc.children(recursive=True)]:
                        try:
                            t=child.cpu_times()
                            rs.append([child.name(),child.memory_info().rss,t.user+t.system])
                        except psutil.Error:pass
                except psutil.NoSuchProcess:pass
                readings.append([time.perf_counter()-start,rs])
                if time.perf_counter()-start>115:
                    game.kill()
                    break
                time.sleep(.25)
            code=game.poll()
            etw.wait(timeout=62)
            result={'launch_utc':launch,'pid':game.pid,'exit':code,'presentmon_exit':etw.returncode,'qpc_to_unix_s':launch-start,
                'presentation_condition':'separate desktop never activated; compositor submission is not physical display confirmation',
                'separate_desktop_windows':snapshots,'window_columns':['input_desktop_unchanged','private_window_client_sizes'],
                'presentmon_sha256':hashlib.sha256(args.presentmon.read_bytes()).hexdigest(),
                'columns':['elapsed_s','processes [name, rss_bytes, cumulative_cpu_s]'],'rows':readings}
            (output/f'{label}-process.json').write_text(json.dumps(result),encoding='utf8')
            return code if code is not None else 2
        finally:
            if game:
                if game.poll() is None:game.kill()
                game.close()
            if etw.poll() is None:
                etw.terminate()
                etw.wait()

if __name__=='__main__':raise SystemExit(main())
