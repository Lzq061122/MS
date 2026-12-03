"""Compose annotated diagnostics from unmodified orthographic Godot renders."""
from pathlib import Path
import json, math
import numpy as np
from PIL import Image,ImageDraw,ImageFont
D=Path(__file__).resolve().parent
read=lambda name:json.loads((D/name).read_text(encoding='utf8'))
g=read('native-geometry.json'); m=read('mapping.json')
WHITE='#e5edef'; SUB='#adbdc6'; BG='#17232d'; TEAL='#67e6c1'; GOLD='#f5c96c'; ROSE='#ff9b9e'
def font(s):return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',s)
def text(draw,xy,s,n=20,color=WHITE):draw.text(xy,s,font=font(n),fill=color,stroke_width=0)
def page(w,h,title,sub):
    im=Image.new('RGB',(w,h),BG); pen=ImageDraw.Draw(im); text(pen,(34,18),title,32);text(pen,(35,68),sub,19,SUB);return im,pen
def load(s):return Image.open(D/(s+'.png')).convert('RGBA')
def paste(im,pic,xy):
    im.paste(pic,xy,pic)
def norm(v):return v/np.linalg.norm(v)
dirs={'front':(0,0,-1),'side':(1,0,0),'back':(0,0,1),'quarter':(1,.27,-1.7)}
def proj(p,view):
    z=norm(np.array(dirs[view],dtype=float));x=norm(np.cross([0,1,0],z));y=np.cross(z,x)
    rel=np.array(p)-[0,-5,0]
    return np.array([480+np.dot(rel,x)*960/23,480-np.dot(rel,y)*960/23])
def dot(draw,p,c,r=4):
    x,y=map(float,p);draw.ellipse((x-r,y-r,x+r,y+r),fill=c,outline='#101a20',width=1)
def callout(d,p,anchor,title,color):
    x,y=p; ax,ay=anchor
    d.line([(x,y),(ax,ay+12)],fill=color,width=2);dot(d,p,color,5)
    sz=d.textbbox((0,0),title,font=font(16))
    d.rectangle((ax-2,ay-1,ax+sz[2]+5,ay+24),fill='#14202b');text(d,(ax,ay),title,16,color)
def craft_view(im,key,ax,ay,size,zoom=1):
    raw=load('hull-'+key)
    tile=raw.resize((size,size),Image.Resampling.LANCZOS);paste(im,tile,(ax,ay))
    return lambda p:np.array((ax,ay))+proj(p,key)*size/960
im,d=page(1750,862,'砾鸥的承力链、质量与挂点','近接步枪中性姿势。实线连接肩—肘—腕、髋—膝—踝。小金点为质量块中心，十字为全机质心。三视图同尺度。')
for i,(key,title) in enumerate([('front','正面'),('side','右侧'),('back','背面')]):
    left=10+i*575; project=craft_view(im,key,left,118,570)
    text(d,(left+22,112),title,24)
    for limb in m['links']:
        pts=[tuple(project(p)) for p in limb['centers']]
        d.line(pts,fill=TEAL,width=2)
        for p in pts:dot(d,p,TEAL)
    for mass in m['masses']:dot(d,project(mass['p']),GOLD,4)
    cx,cy=project(m['center']);d.line((cx-10,cy,cx+10,cy),fill=ROSE,width=3);d.line((cx,cy-10,cx,cy+10),fill=ROSE,width=3)
    if key=='front':
        for label,tag,offset in [('双光窗','headOptics',(30,44)),('胸内舱','crewCell',(14,101)),('足底','rightLegSole',(36,435))]:
            bb=g['groups'][tag];p=(np.array(bb[0])+bb[1])*.5;callout(d,project(p),(left+offset[0],145+offset[1]),label,WHITE)
    if key=='side':
        for label,tag,ay in [('航电托盘','avionicsTray',210),('背部动力盒','powerCassette',265),('前臂盾','missionShield',325)]:
            bb=g['groups'][tag];callout(d,project((np.array(bb[0])+bb[1])*.5),(left+12,ay),label,WHITE)
    if key=='back':
        for label,tag,ay in [('步枪泊位','rifle',202),('筒泊位（远端）','bazooka',252),('军刀泊位','saber',300),('锤泊位','hammer',348)]:
            callout(d,project(m['sockets'][tag]),(left+(385 if tag in ['rifle','hammer'] else 5),ay),label,ROSE)
        for p in m['sockets']['relays']:dot(d,project(p),ROSE,5)
    d.line((left+45,687,left+45+570/23*5,687),fill=WHITE,width=3);text(d,(left+45,695),'5 m',15)
text(d,(40,755),'肩和髋的转轴随姿势移动。装甲分块、可动节点与独立质量块分别计数。粉色泊位叠加两种配装用于位置校对。',21)
text(d,(40,800),'尺寸按当前姿势的可见顶点测量。腕部、足部及背包各自包含多个几何件，质量模型按运动段合并。',18,SUB)
im.save(D/'structure.jpg',quality=94)
im,d=page(1640,1130,'18 个有效喷口与关节局部轴','青箭头表示排气，机体受力沿反向。三栏按轴族分开；前、后、上、下的重合位置用编号区分。')
portlist=read('../flight-evidence/measurements.json')['ports']
for i,(key,subset,title) in enumerate([('back',[p for p in portlist if p['id'].startswith(('ax-','main'))],'纵向 · 背视'),('quarter',[p for p in portlist if p['id'].startswith(('lat-','vert-'))],'横向及垂向 · 斜视'),('front',[],'肩、肘、髋与腕 · 正视')]):
    left=10+i*535; project=craft_view(im,key,left,114,525)
    text(d,(left+18,106),title,22)
    for j,p in enumerate(subset):
        pos=np.array(p['position']);a=project(pos);end=project(pos+np.array(p['exhaust'])*1.5)
        d.line([tuple(a),tuple(end)],fill=TEAL,width=3);dot(d,end,TEAL,3)
        side=(j%2);y=177+(j//2)*62;ax=left+5 if side==0 else left+403
        callout(d,a,(ax,y),p['id'],TEAL)
    if i==2:
        for label in ['rightArm','rightArmElbow','leftArmWrist','rightLeg','leftLegKnee','rightLegAnkle']:
            item=g['pivots'][label];p=np.array(item['p']);a=project(p)
            for direction,color in zip(item['axes'],[ROSE,TEAL,GOLD]):
                b=project(p+np.array(direction)*1.4);d.line([tuple(a),tuple(b)],fill=color,width=3);dot(d,b,color,3)
            dot(d,a,WHITE,3)
text(d,(34,661),'图上轴向投影接近零时，箭头会缩成一点。下表给出排气在机身坐标中的方向，+X 向机体右侧，+Y 向上，−Z 向前。',18)
for j,p in enumerate(portlist):
    col,row=divmod(j,6);x=40+col*530;y=715+row*48
    v=p['exhaust'];axis='XYZ'[next(i for i,n in enumerate(v) if n)]
    sign='+' if max(v)>0 else '−'
    text(d,(x,y),p['id']+'   '+p['label'],18);text(d,(x+340,y),'排气 '+sign+axis,17,TEAL)
text(d,(35,1040),'关节轴颜色：粉 X，青 Y，金 Z。显示坐标架不代表每个轴都有独立电机。固定踝座和单轴肘的限制见报告。',19,SUB)
im.save(D/'ports-axes.jpg',quality=93)
names={'hull-close':'砾鸥','enemy-pod':'铆钳','enemy-ms':'折肩','enemy-heavy':'重肩','enemy-skate':'双梭','enemy-drone':'缺月','enemy-ma':'鳌盖','enemy-boat':'长脊','wing-skate':'岸雀','escort-transport':'运输船'}
im,d=page(1640,1540,'现有十台机体 / 同一比例','左为正面剪影，右为原生三分之四视图。全部 12 px/m，独立居中；数字为当前装配姿势的宽 × 高 × 深（米）。')
for j,(key,name) in enumerate(names.items()):
    row,col=divmod(j,2); x=24+col*809;y=114+row*276
    d.rectangle((x,y,x+790,y+266),fill='#22333e')
    text(d,(x+14,y+9),name,22)
    text(d,(x+135,y+13),' × '.join(f'{a:.1f}' for a in g['fleet'][key])+' m',16,SUB)
    for k,angle in enumerate(['front','quarter']):
        pic=load(key+'-fleet-'+angle);pic=pic.crop(pic.getbbox());pic.thumbnail((3000,3000))
        pic=pic.resize(tuple(round(n*.6) for n in pic.size),Image.Resampling.LANCZOS)
        if k==0:
            sil=Image.new('RGBA',pic.size,'#cedbdc');sil.putalpha(pic.getchannel('A'));pic=sil
        paste(im,pic,(x+201+390*k-pic.width//2,y+148-pic.height//2))
text(d,(35,1498),'运输船长 15.9 m；砾鸥含天线高 18.03 m。此处比较导入游戏的几何，舰种名称不决定其画面尺寸。',20,GOLD)
im.save(D/'fleet.jpg',quality=95)
im,d=page(1456,1130,'一台原机 / 同机位四组对照','冻结姿态、几何、相机、背景和曝光。局部窗口取自同一像素区域，便于对照肩窝、胸腹接缝及外甲明暗。')
for i,(filename,title) in enumerate([('hull-quarter','原版'),('light','只改主光方向与阴影'),('material','只改漆面与裸金属参数'),('light-material','同时改光与材质')]):
    row,col=divmod(i,2);x=24+col*713;y=118+row*495;text(d,(x+12,y),title,23,WHITE)
    pic=load(filename);paste(im,pic.crop((244,84,754,896)).resize((250,398)),(x+13,y+60))
    paste(im,pic.crop((348,170,655,474)).resize((356,352)),(x+306,y+80))
    text(d,(x+317,y+438),'肩胸局部 · 同裁切',16,SUB)
im.save(D/'materials.jpg',quality=95)

im,d=page(1480,655,'肘轴销 / 可见轴线与实际屈肘轴','隔离原生前臂承力件后沿两轴所在平面的法向观察。金色为两圈可见端面中心连线，青色为飞控铰链局部 X。')
bear=read('bearing-native.json')
for j,item in enumerate(x for x in bear if 'Elbow' in x['node']):
    x=j*723+24;y=114;pic=load(item['node']+'-bearing')
    paste(im,pic.resize((664,515)),(x,y))
    pts=[(x+px*.83,y+py*.83) for px,py in item['pixels']]
    a=pts[0]
    for b,color in zip(pts[1:],[TEAL,GOLD]):
        d.line([a,b],fill=color,width=5);dot(d,b,color,6)
    dot(d,a,WHITE,5)
    text(d,(x+12,136),('左肘' if j==0 else '右肘')+'   %.2f°'%item['axis_error_deg'],25)
text(d,(35,612),'每根销核对 64 个端环顶点。以同方法测双膝作为对照，两侧轴向差均小于 0.001°。',20,SUB)
im.save(D/'elbow-axes.jpg',quality=94)
