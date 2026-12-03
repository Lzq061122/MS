"""Export the review's flat results, excluding nested event streams which remain in JSON."""
import csv,json,collections
from pathlib import Path
p=Path(__file__).resolve().parent
def read(n):return json.loads((p/n).read_text('utf8'))
def table(name,rows):
    keys=[k for k,v in rows[0].items() if not isinstance(v,(list,dict))]
    with (p/(name+'.csv')).open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,keys,extrasaction='ignore');w.writeheader();w.writerows(rows)
n=[json.loads(x) for x in (p/'native.jsonl').read_text('utf8').splitlines()]
assert len(n)==47 and len({(a['map'],a['enemy']) for a in n[:35]})==35
for r in n:
    r['hit_fraction']=r['registered_hits']/r['trigger_shots'] if r['trigger_shots'] else None
    r['hull_loss']=None if r['hull'] is None else 100-r['hull']
table('native',n);b=read('bouts.json');assert len(b)==64;table('bouts',b)
d=read('mechanics.json');table('rifle',d['rifle']);table('escort',read('escort.json'))
q=read('runtime-inputs.json')
print(q['versions'],len(q['files']),collections.Counter(r['role'] for r in q['files']))
print('remote',collections.Counter('same' if any(v['match']!='different' for v in r['remote']) else 'older' if r['remote'] else 'absent' for r in q['files']))
print('modes',[(p,m,sum(r['result']=='success' for r in b if r['mode']==m and r['pilot']==p)) for m in 'ABCD' for p in ('still','coarse')])
for row in b:
 if row['mode']=='C':print(row['id'],row['pilot'],row['t'],row['result'],row['shots'],row['hits'],round(row['assistedS'],2),round(row['fuelUsed'],1),row['hullLost'])
print('exchanges',d['exchange'])
print('grid',collections.Counter((r['left']>r['right'])-(r['left']<r['right']) for r in d['grid']))
print('flanks',[(r['base'],[v['enemySurface'] for v in r['left']],[v['enemySurface'] for v in r['right']]) for r in d['flanks']])
o=read('boundaries.json');print('course',[(r['id'],r['maxCourseDifference'],r['maxFacingDifferenceDeg']) for r in o['course']])
for r in o['ownership']:print(r['kind'],round(max(x['gunStep'] for x in r['rows']),3),round(max(x['chestAngle'] for x in r['rows']),3),[i for i,x in enumerate(r['rows']) if x['active']][:9],round(max(x['eyeVsGun'] for x in r['rows']),3))
for r in read('contact-replay.json'):
 if not r['drift'] and r['startFire']==0:print('parts',r['enemy'],r['rule'],r['result'],r['state'],r['hits'],r['hullLost'])
