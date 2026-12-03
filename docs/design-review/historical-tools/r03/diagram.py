from pathlib import Path
import sys, matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt
from matplotlib.patches import FancyBboxPatch
from matplotlib.font_manager import FontProperties
plt.rcParams['font.family']=FontProperties(fname='C:/Windows/Fonts/msyh.ttc').get_name()
fig,ax=plt.subplots(figsize=(12.6,8.2))
fig.subplots_adjust(left=.025,right=.975,bottom=.025,top=.98)
ax.axis('off');ax.set(xlim=(0,1),ylim=(0,1))
ink='#1a3445';blue='#eaf2f9';green='#e6f4ee'; gold='#fff1dc'
def note(x,y,t,size=11,align='center',bold=False):
 ax.text(x,y,t,ha=align,va='center',fontsize=size,weight='bold' if bold else 'normal',color=ink,linespacing=1.45)
def box(x,y,w,h,t,color=blue):
 ax.add_patch(FancyBboxPatch((x,y),w,h,boxstyle='round,pad=0.006,rounding_size=.008',fc=color,ec='#8297a4',lw=1))
 note(x+w/2,y+h/2,t)
def arrow(x,y,X,Y):
 ax.annotate('',xy=(X,Y),xytext=(x,y),arrowprops=dict(arrowstyle='-|>',color='#516b78',lw=1.4,mutation_scale=14))
note(.025,.956,'鼠标、观察与胸向如何交接',20,'left',True)
note(.026,.905,'输入包分流鼠标；每个物理步再以当前状态计算胸向、四肢和喷力。',11,'left')
box(.035,.723,.31,.105,'正常瞄准\n鼠标更新空间要求线；视线逐渐回中')
box(.655,.723,.31,.105,'自由观察\n鼠标转视线；手动要求线保留',green)
arrow(.352,.792,.648,.792);note(.5,.810,'按住 Alt 或打开 F',10)
arrow(.648,.746,.352,.746);note(.5,.718,'Alt 已松且 F 关闭',10)
note(.50,.646,'I 可在两种状态下混入手部取景；L 捕获后也可在两种状态下持续改写武器要求线。',11)
ax.plot([.035,.965],[.604,.604],color='#bccbd2')
note(.035,.568,'每步胸向选择',13,'left',True)
note(.035,.523,'按以下优先级检查。释放保持或对正时，重新读取仍存在的要求方向与按键。',11,'left')
box(.032,.383,.24,.09,'① C / 中键按着\n保持按下时的胸前向',gold)
box(.382,.383,.24,.09,'② 否则，右键按着\n胸正面对准要求线',gold)
box(.731,.383,.235,.09,'③ 两者均未按\n依手臂余量自动选择',gold)
arrow(.28,.431,.374,.431);note(.326,.46,'无保持',9)
arrow(.63,.431,.724,.431);note(.677,.46,'无对正',9)

box(.731,.230,.235,.090,'自动跟转\n给枪口腾出行程')
box(.032,.230,.24,.090,'臂内瞄准\n保留胸位，手臂追赶')
arrow(.28,.294,.723,.294);note(.50,.314,'使用行程 ≥75% 或净空误差 >0.055 弧度',9)
arrow(.723,.246,.28,.246);note(.50,.220,'使用行程 ≤50.5% 且净空误差 <0.03 弧度',9)
note(.50,.164,'第③项从上一步记住的跟随状态出发；未越阈值时维持原状态。',10)
box(.036,.037,.925,.073,'选定胸向 → 关节运动与限位 → 更新惯量和内部角动量 → 分配喷口 → 积分胸姿、速度及真实枪向',green)
fig.savefig(Path(sys.argv[1])/'mouse-control.png',dpi=145)
