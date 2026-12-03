from pathlib import Path
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt
from matplotlib.patches import Ellipse,Rectangle
from matplotlib.font_manager import FontProperties
p=Path(__file__).resolve().parent
plt.rcParams['font.family']=FontProperties(fname='C:/Windows/Fonts/msyh.ttc').get_name()
plt.rcParams['axes.unicode_minus']=False
fig,axes=plt.subplots(1,2,figsize=(13.5,8.1),layout='constrained')
fig.suptitle('胸部驾驶舱空间草案  ·  待确认',fontsize=20)
c='#155a6a';b='#9d632d';m='#517988';g='#72947b'
def ellipse(ax,x,y,w,h,color):ax.add_patch(Ellipse((x,y),w,h,fc=color,ec='white',lw=1.3))
def line(ax,xy,color,lw):ax.plot(*zip(*xy),color=color,lw=lw,solid_capstyle='round')
def call(ax,xy,text,pos):ax.annotate(text,xy,xytext=pos,color='#1d3845',fontsize=10,va='center',arrowprops=dict(arrowstyle='-',color='#577281',lw=.9))
for ax in axes:
 ax.set_aspect('equal');ax.set(xlim=(-1.65,1.65),ylim=(-1.62,1.68));ax.grid(alpha=.17);ax.set_axisbelow(True)
a,z=axes
a.set(title='俯视  /  前方在上',xlabel='左右（米）',ylabel='前后（米，向前为正）')
a.add_patch(Ellipse((0,.06),2.46,2.46,fc='#eef3f2',ec=c,lw=8))
for sign in [-1,1]:
 line(a,[(sign*.50,-.08),(sign*.50,.40)],m,9)
 ellipse(a,sign*.39,.39,.14,.21,b);ellipse(a,sign*.28,.91,.19,.27,'#6f7f8f')
 line(a,[(sign*.17,.04),(sign*.25,.52),(sign*.28,.88)],'#a9b9b9',13)
 line(a,[(sign*.23,-.06),(sign*.36,.15),(sign*.39,.39)],b,7)
ellipse(a,0,-.18,.64,.70,'#758a92');ellipse(a,0,-.05,.31,.28,'#c79870')
line(a,[(-.63,.68),(-.38,.79),(.38,.79),(.63,.68)],g,9)
call(a,(.39,.39),'右杆 · 指向与武器',(.73,.46));call(a,(-.39,.39),'左杆 · 六向推进',(-1.56,.26));call(a,(0,.79),'低位显示带',(-.85,1.46));call(a,(-.96,-.43),'候选出入区',(-1.52,-1.16));call(a,(0,-.46),'悬置座盆',(.47,-1.12))
z.set(title='右侧剖面  /  前方在左',xlabel='前后（米，向后为正）',ylabel='高度（米）')
z.add_patch(Ellipse((-.06,.03),2.46,2.42,fc='#eef3f2',ec=c,lw=8))
line(z,[(.32,.15),(.40,-.31),(.23,-.66),(-.36,-.67)],'#758a92',13)
line(z,[(.05,-.22),(.12,-.48),(-.03,-.56),(-.53,-.39),(-.91,-.62)],'#c79870',14)
ellipse(z,.01,-.02,.24,.29,'#c79870');z.plot(0,0,'o',color='#a73b42',ms=6)
line(z,[(.05,-.21),(-.12,-.40),(-.39,-.33)],b,8)
line(z,[(-.96,-.71),(-.88,-.54)],'#6f7f8f',8);line(z,[(-.85,-.34),(-.74,-.54)],g,9)
call(z,(0,0),'眼位原点',(.18,.68));call(z,(-.84,-.38),'防眩仪表沿',(-1.55,.25));call(z,(.4,-.3),'靠背 / 约束带',(.73,.24));call(z,(-.93,-.63),'踏板',(-1.43,-1.19));call(z,(.24,-.69),'悬置接口',(.62,-1.23));call(z,(-1.,.68),'连续显示内衬',(-1.56,1.41))
fig.text(.5,.008,'尺寸为拟议的内表面包络。环幕依胸壳局部削平；图中人体为工位占用示意，进出路径与悬置行程尚待样舱检验。',ha='center',fontsize=10)
fig.savefig(p/'structure'/'proposed-plan.png',dpi=145)
