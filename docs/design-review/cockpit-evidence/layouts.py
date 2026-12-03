"""Draw candidate displays over two saved, HUD-free Godot frames. No game files are written."""
from pathlib import Path
import json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
p=Path(__file__).resolve().parent
f=json.loads((p/'frames.json').read_text(encoding='utf8'))
q=json.loads((p/'prediction.json').read_text(encoding='utf8'))
base=p/'layouts'
ink='#e6f2f2'; muted='#a0bdca'; cyan='#77f2df'; gold='#ffd17c'; grey='#a9bac1'; night='#101f2b'; red='#ffab97'; blue='#9fc5ff'
fontfile='C:/Windows/Fonts/msyh.ttc'
def ft(n):return ImageFont.truetype(fontfile,n)
def txt(d,xy,s,n=20,c=ink,anchor=None,stroke=0):d.text(xy,s,font=ft(n),fill=c,anchor=anchor,stroke_width=stroke,stroke_fill='#182832')
def card(d,box,title,sub=''):
 x,y,X,Y=box;d.rounded_rectangle(box,radius=11,fill=night,outline='#456370',width=2);d.line((x+15,y+13,x+15,y+34),fill=cyan,width=3);txt(d,(x+27,y+9),title,20)
 if sub:txt(d,(X-14,y+14),sub,14,muted,'ra')
def shape(d,pt,k):
 x,y=pt; c={'aim':ink,'actual':gold,'velocity':cyan,'forward':blue,'target':grey}[k]
 if k=='aim':d.ellipse((x-9,y-9,x+9,y+9),outline=c,width=2)
 if k=='actual':d.ellipse((x-4,y-4,x+4,y+4),fill=c);d.line((x-11,y,x-6,y),fill=c,width=2)
 if k=='velocity':
  d.ellipse((x-5,y-5,x+5,y+5),outline=c,width=2);d.line((x-17,y,x-5,y),fill=c,width=2);d.line((x+5,y,x+17,y),fill=c,width=2);d.line((x,y-12,x,y-5),fill=c,width=2)
 if k=='forward':d.line([(x-15,y+4),(x,y-4),(x+15,y+4)],fill=c,width=2)
 if k=='target':
  for dx in [-1,1]:
   for dy in [-1,1]:d.line([(x+dx*18,y+dy*11),(x+dx*18,y+dy*18),(x+dx*11,y+dy*18)],fill=c,width=2)
def overlay_symbols(im,s):
 d=ImageDraw.Draw(im)
 for k in ['target','forward','velocity','aim','actual']:
  rear,edge,pt=s['screen'][k]
  if not(rear or edge):shape(d,pt,k)
def panel(d,pad,x=15):
 for i,(k,lab) in enumerate([('forward','胸前'),('velocity','航迹'),('aim','要求'),('actual','枪口')]):
  y=pad+i*31;shape(d,(x+16,y+12),k);txt(d,(x+44,y),lab,17,ink)
def glass(im,quad,sheet):
 w,h=sheet.size
 src=[(0,0),(w,0),(w,h),(0,h)]
 a=[];b=[]
 for (x,y),(u,v) in zip(quad,src):
  a.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]]);b.extend([u,v])
 co=np.linalg.solve(a,b)
 layer=sheet.convert('RGBA').transform(im.size,Image.Transform.PERSPECTIVE,co,Image.Resampling.BICUBIC)
 im.paste(layer,(0,0),layer)
def surface(size,title):
 im=Image.new('RGB',size,night);d=ImageDraw.Draw(im);txt(d,(20,9),title,23,cyan);d.line((19,47,size[0]-19,47),fill='#426177',width=2);return im,d
s=f['combat']; stop=q['combat-relative']; contact=q['contact']; own=q['combat']
def marks(im):overlay_symbols(im,s)
def legend_file(im,name):im.save(base/(name+'.png'))
def brakebar(d,x,y,w,avail,need):
 d.line((x,y,x+w,y),fill='#536974',width=6)
 frac=min(1,avail/need)
 d.line((x,y,x+w*frac,y),fill=gold,width=6);d.line((x+w*frac,y-9,x+w*frac,y+9),fill=gold,width=3)
# A. Sparse line of sight, most data on the real navigation glass.
im=Image.open(base/'combat-base.png').convert('RGB');marks(im);d=ImageDraw.Draw(im)
txt(d,(578,85),'胸向保持',23,cyan,stroke=2);txt(d,(747,87),'参考 · 本机胸轴',19,ink,stroke=2)
sheet,j=surface((650,245),'相对运动  /  铆钳 · 目视')
txt(j,(20,61),'接近 %.1f m/s'%contact['closing'],36);txt(j,(384,77),'距离 %.1f m'%contact['range'],25)
txt(j,(20,125),'相对停距 %.1f m'%stop['predicted_m'],26,gold);txt(j,(373,126),'最近通过 %.1f s'%contact['t'],24)
brakebar(j,23,198,585,contact['range'],stop['predicted_m'])
glass(im,s['panels']['navigation'],sheet);txt(d,(594,128),'交会前难以配速',20,gold,stroke=2);legend_file(im,'01-glass')
# B. Edge instruments keep braking readable when the lower console is outside attention.
im=Image.open(base/'combat-base.png').convert('RGB');marks(im);d=ImageDraw.Draw(im)
card(d,(48,104,289,365),'本机运动','胸轴');txt(d,(65,163),'%.1f'%s['speed'],48);txt(d,(180,189),'m/s',20,muted)
txt(d,(66,243),'胸向保持',25,cyan);txt(d,(66,299),'场区停距 %.0f m'%own['predicted_m'],21,gold)
card(d,(1131,91,1396,382),'铆钳','本机目视')
for i,line in enumerate(['距离 %.1f m'%contact['range'],'接近 %.1f m/s'%contact['closing'],'最近通过 %.1f s'%contact['t'],'预计错距 %.1f m'%contact['d']]):txt(d,(1150,152+i*46),line,22)
txt(d,(1149,335),'配速需约 55 m',21,gold);legend_file(im,'02-edge')
# C. Top-down encounter with signed height, and a thin visual strip leaving the target unlabelled.
def vector(d,x,y,dx,dy,c):
 d.line((x,y,x+dx,y+dy),fill=c,width=3)
 if math.hypot(dx,dy)<2:return
 ang=math.atan2(dy,dx)
 for a in [ang+2.6,ang-2.6]:d.line((x+dx,y+dy,x+dx+8*math.cos(a),y+dy+8*math.sin(a)),fill=c,width=2)
im=Image.open(base/'combat-base.png').convert('RGB');marks(im);d=ImageDraw.Draw(im)
card(d,(40,90,332,384),'交会俯视','胸轴 · 前向上')
cx,cy=182,254
for rr in [48,96]:d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),outline='#46606f')
d.line((cx-108,cy,cx+108,cy),fill='#46606f');d.line((cx,cy-106,cx,cy+101),fill='#46606f')
rr=np.array(s['track']['position'])-np.array(s['sensor'])
# Transform the world offset to the current torso frame for the plan view.
from scipy.spatial.transform import Rotation
rot=Rotation.from_quat(s['body'][1])
rr=rot.inv().apply(rr); vel=rot.inv().apply(contact['relativeVelocity'])
tx,ty=cx+rr[0]*4.8,cy+rr[2]*4.8
d.polygon([(cx,cy-6),(cx-6,cy+5),(cx+6,cy+5)],fill=cyan);shape(d,(tx,ty),'target')
vector(d,tx,ty,-vel[0]*4,-vel[2]*4,gold)
txt(d,(56,348),'圈距 10 m   高差 %+.1f m'%rr[1],17,muted)
card(d,(478,66,1050,115),'胸向保持    /    目视铆钳','相对来速 %.1f m/s'%contact['closing'])
txt(d,(960,169),'配速需 6.7 s   /   交会 0.9 s',20,gold,stroke=2);legend_file(im,'03-tactical')
# Close reads with the same three practical screens that can be mounted in the cockpit.
im=Image.new('RGB',(1500,620),'#182b39');d=ImageDraw.Draw(im)
txt(d,(34,22),'驾驶台仪表  /  同一交会时刻',32);txt(d,(1464,36),'铆钳   ·   本机光学   ·   接触龄 0.05 s',19,muted,'ra')
for x,title,tag in [(30,'相对运动','目标参照'),(520,'火控','武器参照'),(1010,'机体状态','本机')]:
 card(d,(x,92,x+460,579),title,tag)
txt(d,(55,157),'%.1f'%contact['closing'],62);txt(d,(221,195),'m/s  接近',24,cyan)
txt(d,(57,258),'预计 %.2f 秒后最近通过'%contact['t'],25);txt(d,(57,312),'中心错距约 %.1f m'%contact['d'],25)
brakebar(d,58,409,385,contact['range'],stop['predicted_m']);txt(d,(57,442),'距离 %.0f / 相对停距 %.0f m'%(contact['range'],stop['predicted_m']),22,gold)
txt(d,(57,517),'两次目视估速  ·  保胸常推',17,muted)
txt(d,(545,160),'步枪  /  '+s['ammo'],33);txt(d,(545,222),s['gunStatus'],21,cyan)
panel(d,286,548);txt(d,(545,515),'锁定关闭  ·  射界须由枪口确认',17,muted)
for i,(label,val,clr) in enumerate([('结构',s['sortie']['hull'],cyan),('持械腕',s['sortie']['wrist'],cyan),('推进组件',s['sortie']['drive'],cyan),('反应炉',s['sortie']['reactor'],cyan),('推进剂',s['sortie']['fuel'],blue),('能源',s['sortie']['energy'],blue)]):
 y=167+i*57;txt(d,(1034,y),label,20);d.line((1163,y+17,1376,y+17),fill='#38505c',width=8);d.line((1163,y+17,1163+2.13*val,y+17),fill=clr,width=8);txt(d,(1441,y),'%.0f'%val,20,ink,'ra')
legend_file(im,'04-instruments')
# Escort page, same principles, but relative to a moving friendly ship.
s2=f['escort'];im=Image.open(base/'escort-base.png').convert('RGB');overlay_symbols(im,s2);ship=q['ship']
sheet,j=surface((650,245),'伴航  /  砾港运输船')
txt(j,(19,66),'相对船速 %.1f m/s'%ship['relativeSpeed'],36)
txt(j,(21,134),'接近 %+.1f m/s'%ship['closing'],24);txt(j,(337,134),'配速约 %.1f s'%q['ship-relative']['predicted_s'],24)
txt(j,(21,192),'僚机跟随    船体 3/3    当前航标：断桥口会合',20,muted)
glass(im,s2['panels']['navigation'],sheet);legend_file(im,'05-escort')
