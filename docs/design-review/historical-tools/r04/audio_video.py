from pathlib import Path
import json,sys,wave
import numpy as np
t,e=map(Path,sys.argv[1:])
d=json.loads((e/'drive-timeline.json').read_text());ts=d['frame_times'];w=wave.open(str(t/'drive.wav'));sr=w.getframerate();a=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,2)/32768
lines=['ffconcat version 1.0']
for i,x in enumerate(ts):
 delta=(ts[i+1]-x) if i+1<len(ts) else max(.025,len(a)/sr-x)
 if i==0:delta+=x
 lines.extend([f"file 'frames/{i:05d}.jpg'","option framerate 1000",f"duration {delta:.6f}"])
lines.extend([f"file 'frames/{len(ts)-1:05d}.jpg'","option framerate 1000"])
(t/'frames.ffconcat').write_text('\n'.join(lines)+'\n')
for x in [0.4,1,2.4,3.70,6.47,7.85]:
 sl=a[int(sr*x):int(sr*(x+.2))]
 print(x,'rmsDb',round(float(10*np.log10((sl**2).mean())),1),'peakDb',round(float(20*np.log10(abs(sl).max())),1))
