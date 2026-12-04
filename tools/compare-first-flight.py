"""Combine original Windows display calls and instrumented game stages across alternating fresh processes."""
import csv
import json
import subprocess
import sys
from pathlib import Path

root = Path(sys.argv[1])
summary_tool = Path(__file__).with_name("summarize-battle-performance.py")
records = []
for path in sorted(root.glob("*/run-*/*-engine.json")):
    mode = path.name.split("-")[0]
    folder = path.parent
    if not (folder / (mode+"-process.json")).exists(): continue
    subprocess.run([sys.executable, str(summary_tool), str(folder), mode], stdout=subprocess.DEVNULL, check=True)
    engine = json.loads(path.read_text("utf8"))
    raw = json.loads((folder / (mode+"-summary.json")).read_text("utf8"))
    cpu_gpu = [s["median_viewport_times_ms"] for s in raw["segments"]]
    phases = {**raw["stage_display"], **{s["phase"]:s for s in raw["segments"]}}
    for name, stage in phases.items():
        record={"revision":folder.parent.name,"run":folder.name,"ratio":mode,"phase":name,
                "wall_s":round(stage["wall_s"],5),"presented":stage["displayed_calls"],
                "dropped":stage["dropped_calls"],"display_coverage":stage["display_coverage_fraction"],
                "tracked_s":stage["tracked_duration_s"],
                **stage["present"],"draw_max_ms":stage["draw"].get("peak_ms")}
        if name.startswith("battle"):
            idx=int(name[6:])-1
            record.update(shot_input_ack_ms=raw["trigger_to_ack_ms"][idx],
                          outcome=raw["fights"][idx]["result"], shots=raw["fights"][idx]["shots"],
                          main_cpu_ms=cpu_gpu[idx][0], main_gpu_ms=cpu_gpu[idx][1],
                          sensor_cpu_ms=cpu_gpu[idx][2], sensor_gpu_ms=cpu_gpu[idx][3],
                          peak_render_mib=stage["graphics_peak_mib"])
        if name=="board1":
            bo=next((t for t,event in engine["timeline_us"] if event=="phase.board1"),0)
            stamps=[(t,e) for t,e in engine["timeline_us"] if bo<=t and t-bo<550000]
            pairs=[(e,f,(j-i)*.001) for (i,e),(j,f) in zip(stamps,stamps[1:]) if e=="render.before" and f=="render.after"]
            record["initial_render_ms"]=pairs[0][2] if pairs else None
        records.append(record)
with (root/"flows.csv").open("w",encoding="utf8",newline="") as f:
    fields=list(dict.fromkeys(k for row in records for k in row))
    w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(records)
# The manifest names measured runs. Excluded screen or focus trials keep their original files.
manifest_path=root/"runs.json"
if manifest_path.exists():
    import math
    from statistics import mean,median
    manifest=json.loads(manifest_path.read_text("utf8"))
    groups={}
    engine_groups={}
    for version, paths in manifest.items():
        for relative in paths:
            folder=root/relative
            path=next(folder.glob("*-engine.json"))
            mode=path.name.split("-")[0]
            engine=json.loads(path.read_text("utf8"))
            process=json.loads((folder/(mode+"-process.json")).read_text("utf8"))
            summary=json.loads((folder/(mode+"-summary.json")).read_text("utf8"))
            source=folder/(mode+"-present.csv")
            rows=[]
            if source.exists():
                with source.open(encoding="utf8") as file:
                    rows=[r for r in csv.DictReader(file) if str(process['pid'])==r['ProcessID']]
            present=[]
            for row in rows:
                if row['Dropped']=='0' and float(row['msBetweenDisplayChange'])>0:
                    ms=float(row['msBetweenDisplayChange'])
                    shown=float(row['QPCTime'])+process['qpc_to_unix_s']+float(row['msUntilDisplayed'])/1000
                    present.append((shown,ms))
            phases=[['startup',0,engine['start_utc']],*engine['phases']]
            for (name,start,utc),(_,end,utc_end) in zip(phases,phases[1:]):
                cat='repeat' if name in ('board2','board3') else 'battle' if name.startswith('battle') else name
                if cat not in ('battle','load','board1','repeat','return','hangar','startup'):continue
                eg=engine_groups.setdefault((version,mode,cat),{'n':0,'ms':[],'wall':[]})
                eg['n']+=1
                eg['wall'].append(end-start)
                eg['ms'] += [r[2] for r in engine['rows'] if r[0]==name]
                group=groups.setdefault((version,mode,cat),{'n':0,'ms':[],'wall':[],'displayed':0,'dropped':0})
                reading=summary['stage_display'][name] if name in summary['stage_display'] else next(t for t in summary['segments'] if t['phase']==name)
                group['n']+=1
                group['wall'].append(end-start)
                group['displayed']+=reading['displayed_calls'];group['dropped']+=reading['dropped_calls']
                group['ms'].extend(ms for when,ms in present if utc<=when-ms/1000 and when<utc_end)
    together=[]
    for (version,mode,category),g in sorted(groups.items()):
        ms=sorted(g['ms'])
        if not ms:continue
        together.append(dict(revision=version,ratio=mode,phase=category,phases=g['n'],displayed=g['displayed'],dropped=g['dropped'],
            intervals=len(ms),coverage=sum(ms)/1000/sum(g['wall']),total_s=sum(g['wall']),median_phase_s=median(g['wall']),
            average_fps=1000/mean(ms),p99_ms=ms[math.ceil(len(ms)*.99)-1],one_percent_low_fps=1000/mean(ms[-math.ceil(len(ms)*.01):]),
            peak_ms=ms[-1],over_16_67ms=sum(x>16.67 for x in ms),over_33_3ms=sum(x>33.3 for x in ms),over_100ms=sum(x>100 for x in ms)))
    engines=[]
    for (version,mode,category),g in sorted(engine_groups.items()):
        ms=sorted(g['ms'])
        if not ms:continue
        engines.append(dict(revision=version,ratio=mode,phase=category,phases=g['n'],cycles=len(ms),total_s=sum(g['wall']),
            median_phase_s=median(g['wall']),average_fps=1000/mean(ms),p99_ms=ms[math.ceil(len(ms)*.99)-1],
            one_percent_low_fps=1000/mean(ms[-math.ceil(len(ms)*.01):]),peak_ms=ms[-1],
            over_16_67ms=sum(x>16.67 for x in ms),over_33_3ms=sum(x>33.3 for x in ms),over_100ms=sum(x>100 for x in ms)))
    (root/'weighted-engine.json').write_text(json.dumps(engines,indent=2),encoding='utf8')
    (root/'weighted.json').write_text(json.dumps(together,indent=2),encoding='utf8')
isolated={}
for p in sorted((root/"diagnosis").glob("*-engine.json")):
    data=json.loads(p.read_text("utf8"))
    mode=data["label"]
    isolated[mode]={}
    for stage in ["load","warm","board1"]:
        rows=[row for row in data['rows'] if row[0]==stage]
        if rows:isolated[mode][stage]={"peak_draw_ms":round(max(row[2] for row in rows),3),"mib_before":round(rows[0][8]/2**20,1),"mib_after":round(rows[-1][8]/2**20,1)}
(root/"isolation.json").write_text(json.dumps(isolated,indent=2),encoding="utf8")
