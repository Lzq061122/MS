"""R05 isolated parametric volumes. All positions are proposed metres, no production meshes are edited."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np
D=Path(__file__).parent
font=lambda size:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',size)
def txt(d,x,y,s,size=18,col='#e2ecee'):d.text((x,y),s,font=font(size),fill=col)
palette={'frame':(61,77,83),'paint':(169,177,175),'white':(206,208,191),'slate':(99,121,132),'grip':(177,155,111),'lens':(93,189,176)}
def volumes(version):
    parts=[]
    def shell(x,z,sections,material):
        rings=[]
        for y,w,d,dz,dx in sections:
            ring=[]
            for a,b in [(-.68,-1),(.68,-1),(1,-.66),(1,.66),(.68,1),(-.68,1),(-1,.66),(-1,-.66)]:
                ring.append(np.array([x+dx+a*w/2,y,z+dz+b*d/2]))
            rings.append(ring)
        for r,q in zip(rings,rings[1:]):
            for j in range(8):parts.append(([r[j],r[(j+1)%8],q[(j+1)%8],q[j]],material))
        parts.extend([(rings[0][::-1],material),(rings[-1],material)])
    def block(x,y,z,w,h,d,mat,taper=.83,rake=0,lean=0):
        shell(x,z,[(y-h/2,w*taper,d*taper,0,0),(y-h*.25,w,d,0,0),(y+h*.34,w,d,rake*.75,lean*.75),(y+h/2,w*.78,d*.76,rake,lean)],mat)
    B=version=='B'; C=version=='C'
    shoulder=3.03 if B else (2.86 if C else 2.72); knee=6.15 if B else (5.70 if C else 6.94)
    # Structural load paths, crew envelope, sensor and replaceable outer units.
    block(0,12.0,.02,2.05,4.0,1.80,'frame');block(0,10.4,0,3.05,1.75,2.25,'slate')
    block(0,13.75,.00,3.9 if B else 3.45,3.20,3.15,'slate',.65)
    block(0,13.25,-1.16,2.45 if B else 1.97,2.45,1.23,'paint',.65,-.16)
    block(0,15.0,0,shoulder*1.82,.54,1.40,'frame')
    block(0,16.3,.0,1.06,1.98,1.12,'frame')
    block(0,17.12,-.13,1.96 if not C else 2.48,1.66,1.69,'white',.78,-.24)
    block(0,17.10,-1.01,1.44 if not C else 2.0,.38,.42,'lens')
    for side in [-1,1]:
        s=side
        hx=(1.13 if B else (1.40 if C else 1.20))*s
        footx=(1.67 if B else (1.94 if C else 1.64))*s
        block(hx,9.5,0,1.40,1.47,1.48,'frame')
        block((hx+footx)/2,(9.55+knee)/2,.01,1.55,9.55-knee+.04,1.74,'paint',.73,0,hx-footx)
        block(footx,knee,-.04,1.32,1.22,1.48,'frame')
        block(footx,knee,-.69,1.04,1.12,.65,'white',.73)
        block(footx,(knee+1.30)/2,.18,1.83 if not C else 1.48,knee-1.23,2.06,'paint',.60,.18)
        block(footx,1.27,.12,1.20,1.18,1.24,'frame')
        if C:
            for u in [-.41,.41]:block(footx+u,.53,-.36,.55,1.03,2.30,'white',.88)
        else:
            block(footx,.56,-.62,1.82,1.12,3.25 if B else 3.94,'white',.80,.48)
        block(shoulder*s,14.86,0,1.46,1.30,1.52,'frame')
        block(shoulder*s,15.27,.02,2.12 if not C else 1.62,.92 if B else 1.46,2.18,'white',1,0,s*.17)
        block((shoulder+.25)*s,13.54,-.15,1.08,2.32,1.09,'paint',.72,.30)
        block((shoulder+.34)*s,12.31,-.38,1.08,.98,1.08,'frame')
        block((shoulder+.3)*s,11.34,-.71,1.31,1.88,1.53,'slate',.71,.59)
        block((shoulder+.23)*s,10.07,-1.05,.81,1.03,1.00,'frame')
        # Each direction has a different physical back and load silhouette.
        if B:
            block(s*1.38,13.05,2.12,1.51,3.45,2.17,'slate',.80,.34)
            block(s*1.43,12.68,3.27,.92,.93,.66,'frame')
            block(s*1.06,14.44,2.00,.26,3.03,.51,'grip')
        elif C:
            block(s*2.48,14.64,1.98,1.36,4.46,1.98,'slate',.68,.63,s*.49)
            block(s*2.63,14.28,3.04,.84,1.05,.66,'frame')
            block(s*1.52,15.50,1.72,2.56,.45,.64,'grip',1)
            block(s*1.39,12.80,1.62,1.97,.43,.67,'frame',1)
        else:
            block(s*1.27,13.55,1.72,1.61,3.72,1.74,'slate')
            block(s*1.31,13.23,2.69,1.04,1.00,.61,'frame')
        block(s*1.31,10.06,-.46,1.29,1.82,1.47,'white',.67,.18)
    return parts
def render(draw,parts,origin,direction,scale):
    unit=lambda v:v/np.linalg.norm(v)
    z=unit(np.array(direction,dtype=float));x=unit(np.cross([0,1,0],z));y=np.cross(z,x)
    light=unit(np.array([-0.50,.79,-.36]))
    for verts,mat in sorted(parts,key=lambda x:np.dot(np.mean(x[0],axis=0),z)):
        v=np.array(verts);n=unit(np.cross(v[1]-v[0],v[2]-v[0]));n=n if n.dot(z)>0 else -n
        factor=.65+.32*max(0,n.dot(light))+.12*max(0,n.dot(z))
        color=tuple(min(255,int(k*factor)) for k in palette[mat])
        pts=[(origin[0]+p.dot(x)*scale,origin[1]-p.dot(y)*scale) for p in v]
        draw.polygon(pts,fill=color,outline=tuple(int(k*.81) for k in color))
im=Image.new('RGB',(1760,1300),'#18262f');d=ImageDraw.Draw(im)
txt(d,32,17,'砾鸥改型 / 同尺度结构灰盒',34)
txt(d,32,71,'独立参数化体块，评估轮廓和装配分区。省略手持模块、浮游单元和细部。三案共用机位、高度基准与绘图比例。',20,'#b8c6ca')
for j,(name,axis) in enumerate([('正面',(0,0,-1)),('右侧',(1,0,0)),('背面',(0,0,1)),('右前三分之四',(1,.24,-1.7))]):
    txt(d,408+j*377,112,name,21)
for i,(version,title,lines) in enumerate([('A','最小改型',['保留肩、髋轴心','缩短肩甲下缘','区分承力件和面板']),('B','结构改型',['降低肩盖、留出臂槽','延长大腿、缩短胫段','背包双盒与挂架分层']),('C','整体改型',['双侧高置动力匣','桥式承力框绕过舱体','开叉短足、宽幅光学头'])]):
    y=160+i*369
    d.line((32,y,1726,y),fill='#4e656c',width=2)
    txt(d,38,y+36,version,38,'#79d0ba');txt(d,38,y+94,title,27)
    for k,line in enumerate(lines):txt(d,38,y+158+k*33,line,18,'#bdcbd0')
    for j,direction in enumerate([(0,0,-1),(1,0,0),(0,0,1),(1,.24,-1.7)]):
        ox=448+j*377;oy=y+338;d.line((ox-104,oy,ox+104,oy),fill='#53656d')
        render(d,volumes(version),(ox,oy),direction,17)
txt(d,34,1280,'几何比例供评审，尚未验证配装、喷流、操纵舱和动作净空。',13,'#aabec2')
im.save(D/'alternatives.jpg',quality=95)
