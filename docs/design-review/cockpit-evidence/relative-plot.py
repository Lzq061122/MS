import json
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt
from matplotlib.font_manager import FontProperties
p=Path(__file__).resolve().parent
s=json.loads((p/'frames.json').read_text(encoding='utf8'))['combat']
a=json.loads((p/'prediction.json').read_text(encoding='utf8'))
track=a['contact'];b=a['combat-relative'];rot=Rotation.from_quat(s['body'][1])
# Parallel axes, translating at the contact estimate; origin is its extrapolated position now.
r=rot.inv().apply(np.array(s['sensor'])-np.array(s['track']['position'])-np.array(track['targetEstimatedVelocity'])*s['track']['age'])
v=rot.inv().apply(track['relativeVelocity'])
ts=np.linspace(0,3.5,160);line=r+ts[:,None]*v
near=r+track['t']*v
stop=r+v*(b['predicted_s']/2)
plt.rcParams['font.family']=FontProperties(fname='C:/Windows/Fonts/msyh.ttc').get_name()
plt.rcParams['axes.unicode_minus']=False
fig,ax=plt.subplots(1,2,figsize=(12.6,6.4),layout='constrained')
fig.suptitle('交会预测  /  铆钳最近两次目视推算',fontsize=19)
for i,(aidx,hlabel) in enumerate([(0,'右向偏移'),(1,'上向偏移')]):
 g=ax[i];g.axhline(0,color='#a3b5bb',lw=.8);g.axvline(0,color='#a3b5bb',lw=.8)
 g.plot(-line[:,2],line[:,aidx],color='#237e73',lw=2.6,label='松推等速 · 未来 3.5 s')
 g.scatter(-r[2],r[aidx],s=70,color='#23465a',label='自机光学原点 · 现在')
 g.scatter(0,0,marker='s',s=65,facecolors='none',edgecolors='#b54e38',lw=2,label='目标估计中心')
 g.scatter(-near[2],near[aidx],color='#df923c',s=70,marker='x',label='最近点 · 0.90 s')
 g.scatter(-stop[2],stop[aidx],marker='|',s=200,color='#665b8e',lw=3,label='若立即保胸配速 · 停点')
 g.set(xlabel='胸前方向（米）',ylabel=hlabel+'（米）',title='同一轨迹的'+('俯视' if i==0 else '侧视'),xlim=(-21,48),ylim=(-6,6))
 g.grid(alpha=.22);g.legend(loc='lower left',fontsize=9)
fig.text(.5,.005,'坐标轴固定于采样时胸向、原点随目标匀速平移。横纵刻度不同；点间距离不能从图上量。未计外形或敌方后续机动。',ha='center',fontsize=10)
fig.savefig(p/'layouts/06-relative-motion.png',dpi=140)
