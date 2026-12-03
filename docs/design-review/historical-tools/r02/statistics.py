import csv,collections,sys
from pathlib import Path
p=Path(sys.argv[1]);rows=list(csv.DictReader((p/'timeline.csv').open(encoding='utf-8-sig')));groups=collections.defaultdict(lambda:[0]*5);chain=record=allchain=allrecord=changes=0; prev=None
for i,r in enumerate(rows):
 dt=(float(rows[i+1]['t']) if i+1<len(rows) else 663.95833)-float(r['t'])
 sign=tuple(float(r[k]) for k in ('x','y','z')); still=not any(sign) and r['trigger']=='false' and float(r['mouse'])==0 and r['commands']=='[]';k=r['phase'];g=groups[k];g[0]+=dt;g[1]+=dt*still;g[2]+=dt*(still and float(r['speed'])<.1);g[3]+=dt*(not any(sign));g[4]+=dt*(r['trigger']=='true');chain=chain+dt if still else 0;record=max(record,chain);allchain=allchain+dt if sign==prev else dt;allrecord=max(allrecord,allchain);changes+=prev is not None and sign!=prev;prev=sign
for k,g in groups.items():print(k,[round(x,3) for x in g])
print('longest no input',round(record,3),'longest same thrust axes',round(allrecord,3),'axis changes',changes,'ticks',len(rows))
print('final 1.2s of docking',[(r['t'],r['speed'],r['nav_m']) for r in rows[-10:]])
