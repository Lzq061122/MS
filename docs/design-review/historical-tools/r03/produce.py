import csv,json,sys,itertools
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties
from matplotlib.patches import FancyBboxPatch
p=Path(sys.argv[1]);d=json.loads((p/'measurements.json').read_text());rs=d['runs'];font=FontProperties(fname='C:/Windows/Fonts/msyh.ttc')
plt.rcParams['font.family']=font.get_name()
plt.rcParams['axes.unicode_minus']=False
rows=list(csv.DictReader((p/'curves.csv').open()));trace=list(csv.DictReader((p/'mouse-trace.csv').open()))
fig,ax=plt.subplots(2,2,figsize=(12.5,8),layout='constrained')
def series(a,k,x,y,label,sign=1):
 r=[l for l in rows if l['run']==k];a.plot([float(l[x]) for l in r],[sign*float(l[y]) for l in r],label=label,linewidth=2)
for k,l in [('z-1','前推 W'),('z--1','反向 S'),('x-1','横推 D'),('y-1','上推 空格')]:series(ax[0,0],'acc-'+k+'-40','t','speed',l)
for a,k,l in [(ax[0,1],'X-20','X 自动制动'),(ax[0,1],'flip-X-20','转胸、主推、X 收余速'),(ax[1,0],'X-20','X 自动制动'),(ax[1,0],'flip-X-20','转胸、主推、X 收余速')]:series(a,k,'t','speed' if a==ax[0,1] else 'z',l,1 if a==ax[0,1] else -1)
for k,l in [('limbs','仅肢体'),('jets','仅喷口'),('both','协同'),('wrist-hit','协同、腕中一发')]:series(ax[1,1],'yaw-'+k+'-180','t','aim_error_deg',l)
for a,title,ylab in zip(ax.flat,['从静止加速到 40 米/秒','从 20 米/秒停下','开始制动之后向前漂了多远','要求胸口掉头 180°'],['速度 (m/s)','速度 (m/s)','沿原航向距离 (m)','胸向误差 (°)']):
 a.set(title=title,xlabel='游戏时间 (s)',ylabel=ylab);a.grid(alpha=.23);a.legend(fontsize=9)
fig.savefig(p/'flight-curves.png',dpi=150);plt.close(fig)
fig,ax=plt.subplots(figsize=(12.2,7.3));ax.axis('off');ax.set(xlim=(0,1),ylim=(0,1));fig.patch.set_facecolor('white')
def box(x,y,w,h,label,fill='#e9f1f6'):
 ax.add_patch(FancyBboxPatch((x,y),w,h,boxstyle='round,pad=0.009',fc=fill,ec='#657d88',lw=1.2));ax.text(x+w/2,y+h/2,label,ha='center',va='center',fontsize=10)
def arrow(x,y,X,Y):ax.annotate('',xy=(X,Y),xytext=(x,y),arrowprops=dict(arrowstyle='->',color='#405865',lw=1.4))
ax.text(.02,.96,'当前鼠标控制如何分配',fontsize=19,weight='bold')
box(.31,.79,.37,.09,'本次输入包的鼠标位移')
arrow(.40,.78,.22,.69);arrow(.60,.78,.79,.69)
box(.02,.54,.44,.14,'Alt 按住或 F 开关开启\n增量交给观察相机；武器保留旧要求','#e1f1e7')
box(.53,.54,.45,.14,'其他情况\n头部观察回中；增量累加到武器要求方向','#e4ecfc')
arrow(.24,.53,.24,.43);arrow(.75,.53,.75,.43)
box(.02,.29,.44,.13,'I 独立覆盖外景取景（朝手部）\n松开返回；不会取消观察或改变速度','#e1f1e7')
box(.53,.29,.45,.13,'每物理步：如已光学锁定，先修正要求\n腕肩追赶，实际枪口受关节和净空限制','#e4ecfc')
arrow(.75,.28,.75,.21)
box(.06,.045,.88,.15,'每步选择胸向模式（优先级从左到右）\nC / 中键保持 → 否则右键对正 → 否则到达边界自动跟转 → 余量恢复后局部跟瞄\n选定胸向再分配四肢与喷口。任何一条观察或瞄准路径都允许独立漂移。','#fff0dc')
fig.savefig(p/'mouse-control.png',dpi=130,bbox_inches='tight');plt.close(fig)
def tb(h,body):return '| '+' | '.join(h)+' |\n|'+'|'.join(['---']*len(h))+'|\n'+''.join('| '+' | '.join(map(str,r))+' |\n' for r in body)
def tr(v):return ', '.join(f'{x:.2f}' for x in v)
text='# 飞控实测与参数明细\n\n数值来自本工作树飞控，1/120 秒物理步。X 向右、Y 向上、−Z 向机头。位置以胸内驾驶员基准点为原点；质量 kg、距离 m、推力 N、时间 s。角速度为机体局部量。推进剂、能源用百分比点。参数没有现实型号背书。\n\n## 质量分布\n\n同一行是初始安装姿态。I 表示质量抵抗绕轴转动的程度，惯性张量的六个独立分量按 xx / yy / zz / xy / xz / yz 排列，单位 kg·m²，其余三个由对称性得到。几何与位置每物理步重新参与计算。\n\n'
labels=['基础训练','近接步枪','近接军刀','近接持锤','远端步枪满架','远端持筒满架','远端步枪三枚离架','远端油能和备弹清零']
tab=[]
for label,v in zip(labels,d['configurations'].values()):
 m=v['inertiaColumnMajor'];tab.append([label,v['mass'],tr(v['center']),tr([m[i] for i in (0,4,8,1,2,5)])])
text+=tb(['安装状态','质量','质心 x,y,z','Ixx, Iyy, Izz, Ixy, Ixz, Iyz'],tab)
text+='\n## 18 个单向出口\n\n总数含 2 个主喷。轴向向量描述机体受力；羽流方向即该向量取反。表中推力是单口容量上界，实际还扣去配平、其他轴分配及缺油的影响。\n\n'
text+=tb(['编号','所在部位','位置 x,y,z','受力轴','普通上界 N','高推上界 N'],[[x['id'],x['label'],tr(x['position']),str(x['forceAxis']),round(x['normal_N'],1),round(x['boost_N'],1)] for x in d['ports']])
text+='\n## 从静止在六个方向加速\n\n普通推力。每个速度独立起步，末步有不足一个物理步的超量。三列依次写「时间 / 沿行进方向位移 / 耗油」。\n\n'
tab=[]
for axis,sg,title in [('z',1,'前 W'),('z',-1,'后 S'),('x',-1,'左 A'),('x',1,'右 D'),('y',1,'上 空格'),('y',-1,'下 Ctrl')]:
 rr=[rs['acc-%s-%s-%s'%(axis,sg,n)] for n in (10,20,40)];tab.append([title,'%.3f'%rr[-1]['peakAccel']]+['%.2f / %.2f / %.2f'%(r['t'],max(map(abs,r['delta'])),r['fuel']) for r in rr])
text+=tb(['方向','普通实测峰值 m/s²','10 m/s','20 m/s','40 m/s'],tab)
text+='\n## 制动与折返\n\n精确给定初速；直停阈值低于 0.05 m/s，转胸到误差 5°内才开主推，主推抵消原轴来速后再用 X 收余速。仅主推行记录原轴过零附近；末速仍非零。折返终点为向相反方向达到原速，位移为净值。\n\n'
tab=[]
for speed in [10,20,40]:
 for k,label in [('back','S 保胸向'),('X','X'),('jets-X','关摆肢，X'),('flip','转胸+W 至原轴过零'),('flip-X','转胸+W+X 停稳'),('reverse','保胸向 S 折返')]:
  r=rs[k+'-'+str(speed)];tab.append([speed,label,r['t'],tr(r['delta']),r['speed'],r['fuel']])
text+=tb(['初速','方式','用时','净位移 x,y,z','末速','耗油'],tab)
text+='\n## 各轴转动的实际峰值\n\n同一完好近接步枪初态。偏航、俯仰输入约 90°目标，横滚持续 8 秒。每物理步对局部角速度做相邻差分，取该轴绝对峰值。短尖峰包含内部角动量重分配；表中的最高值只是这些试验中的最高值。\n\n'
text+=tb(['轴 / 符号 / 高推开关','角加速度 °/s²','角速度 °/s','横滚过90° s','横滚过180° s'],[[k,*[v[a] if v[a]!=None else '—' for a in ('deg_s2','deg_s','t90','t180')]] for k,v in d['angularPeaks'].items()])
text+='\n## 相同偏航指令、辅助与装备对照\n\n初始由静止指向 15 / 90 / 180 度，持续要求胸向对正 12 秒。「收稳」表示胸向误差 ≤1°且角速度 <0.02 rad/s 连续半秒的起点。「—」为 12 秒内未达。能源列为净变化的消耗量。\n\n'
tab=[]
for k,r in rs.items():
 if k.startswith('yaw-'):tab.append([k[4:],r['first5'] if r['first5']!=None else '—',r['stable'] if r['stable']!=None else '—',r['err1'],r['err'],r['fuel5'],r['fuel'],r['energyNet']])
text+=tb(['状态 / 目标角','进入5° s','收稳 s','1 s误差 °','12 s误差 °','前5 s耗油','全程耗油','全程耗能'],tab)
text+='\n原始逐步试验还包括损伤后的枪口、反复往返摆臂、不同侧滑速度和复合机动。[完整结果](measurements.json) · [运动曲线原始数据](curves.csv) · [鼠标逐帧输入结果](mouse-trace.csv) · [复现工具](measure.mjs)\n'
(p/'PARAMETERS.md').write_text(text,encoding='utf8')
for k,group in itertools.groupby(trace,key=lambda x:x['segment']):
 a=list(group);s=a[-1];start=a[0];first=next((r['frame'] for r in a if abs((float(r['aim_world_deg'])-float(r['weapon_world_deg'])+180)%360-180)<5),'--')
 print(k,start['frame'],s['frame'],round(float(s['eye_relative_yaw_deg']),1),round(float(s['chest_world_deg']),1),round(float(s['weapon_world_deg']),1),first)
