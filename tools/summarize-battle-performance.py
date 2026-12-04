"""Summarize Godot draw cycles and Windows display changes independently for battle phases."""
import argparse
import csv
import json
import math
from pathlib import Path
from statistics import mean,median

def metrics(xs):
    if not xs:return {'n':0}
    ys=sorted(xs)
    return {'n':len(ys),'mean_ms':mean(ys),'p99_ms':ys[math.ceil(len(ys)*.99)-1],
            'peak_ms':ys[-1], 'average_fps':1000/mean(ys),'over_16_67ms':sum(t>16.67 for t in ys),
            'over_33_3ms':sum(t>33.3 for t in ys),'over_100ms':sum(t>100 for t in ys), 'worst_1pct_fps':1000/mean(ys[-max(1,math.ceil(len(ys)*.01)):])}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('label')
    a=parser.parse_args()
    d,tag=a.directory,a.label
    engine=json.loads((d/f'{tag}-engine.json').read_text(encoding='utf8'))
    process=json.loads((d/f'{tag}-process.json').read_text(encoding='utf8'))
    presents=[]
    source = d/f'{tag}-present.csv'
    if source.is_file():
        with source.open(encoding='utf8') as file:
            presents=[r for r in csv.DictReader(file) if r.get('QPCTime') and r.get('Dropped') in ('0','1') and str(process.get('pid',r['ProcessID']))==r['ProcessID']]
    offset=process['qpc_to_unix_s']
    # In --v1_metrics the column is QPCTime in seconds; select the unit by comparing UTC anchors.
    scale=min([1.,.001], key=lambda s:abs(float(presents[0]['QPCTime'])*s+offset-engine['start_utc'])) if presents else 1.
    changes=[]
    for p in presents:
        if p['Dropped']=='0' and float(p['msBetweenDisplayChange'])>0:
            shown=float(p['QPCTime'])*scale+offset+float(p['msUntilDisplayed'])/1000
            changes.append((shown,float(p['msBetweenDisplayChange'])))
    segments=[]
    stage_display={}
    phases=[['startup',0.,engine['start_utc']],*engine['phases']]
    for (name,start,utc),(_,end,utc_end) in zip(phases,phases[1:]):
        rows=[r for r in engine['rows'] if r[0]==name]
        intervals=[ms for when,ms in changes if utc<=when-ms/1000 and when<utc_end]
        per_phase=[p for p in presents if utc<=float(p['QPCTime'])*scale+offset<utc_end]
        count=len(per_phase)
        dropped=sum(p['Dropped']=='1' for p in per_phase)
        reading={'phase':name,'wall_s':end-start,'draw':metrics([r[2] for r in rows]),'present':metrics(intervals),
            'tracked_duration_s':sum(intervals)/1000,'display_coverage_fraction':sum(intervals)/1000/(end-start) if end>start else None,
            'all_present_calls':count,'displayed_calls':count-dropped,'dropped_calls':dropped}
        if name.startswith('battle') and rows:
            reading['median_viewport_times_ms']=[median(r[i] for r in rows) for i in (3,4,5,6)]
            reading['graphics_peak_mib']=max(r[8] for r in rows)/1048576
            segments.append(reading)
        else:
            stage_display[name]=reading
    load={}
    for (name,start,_),(_,end,_) in zip(engine['phases'],engine['phases'][1:]):
        if name.startswith(('board','load','return')):load[name]=end-start
    rss={}
    for _,all_processes in process['rows']:
        for name,size,_ in all_processes:rss[name]=max(size/1048576,rss.get(name,0))
    events=engine.get('timeline_us',[])
    trigger_delays=[]
    trigger=None
    for t,event in events:
        if event=='action.trigger':trigger=t
        elif event=='action.first_shot' and trigger is not None:
            trigger_delays.append(round((t-trigger)/1000,3))
            trigger=None
    cpu={}
    runtime=process['rows'][-1][0]-process['rows'][0][0]
    for _,procs in process['rows']:
        for name,_,time_s in procs:
            cpu[name]=max(cpu.get(name,0),time_s)
    launch=process.get('launch_utc')
    first_draw=next((us for us,event in events if event=='render.after'),None)
    dock=next((utc for name,_,utc in engine['phases'] if name=='hangar'),None)
    startup={'launch_to_first_game_draw_s':None if launch is None or first_draw is None else engine['start_utc']+first_draw/1e6-launch,
             'launch_to_operable_terminal_s':None if launch is None or dock is None else dock-launch,
             'launch_to_first_observed_display_change_s':None if launch is None or not changes or 'separate_desktop_windows' in process else min(t for t,_ in changes)-launch}
    summary={'startup':startup,'presentation_condition':process.get('presentation_condition','visible desktop trial'),
             'physical_display_available':'separate_desktop_windows' not in process,
             'trigger_to_ack_ms':trigger_delays,'average_process_cpu_cores':{n:t/runtime for n,t in cpu.items()},
             'label':tag,'refresh_hz':engine['screen_hz'],'report_errors':engine['errors'],'fights':engine['fights'],
             'windows_present_mode':sorted(set(r['PresentMode'] for r in presents if r['PresentMode'])),
             'gpu':engine['gpu'],'stage_display':stage_display,'segments':segments,'load_seconds':load,'peak_working_set_mib':rss}
    (d/f'{tag}-summary.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(summary,ensure_ascii=False))

if __name__=='__main__':main()
