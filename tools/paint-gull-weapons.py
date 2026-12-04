"""Paint the shared gunmetal, ceramic, control and maintenance UV swatches."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[1] / "assets/gull-weapons"
out.mkdir(parents=True, exist_ok=True)
w, tile = 1024, 256
base = Image.new("RGB", (w, 512))
orm = Image.new("RGB", base.size)
height = Image.new("L", base.size, 128)
paints = [(88,108,117),(41,54,62),(172,179,171),(87,95,97),
          (194,151,65),(48,54,53),(32,48,54),(54,82,93)]
surfaces = [(148,39),(126,185),(186,30),(101,217),(148,55),(205,13),(135,150),(144,45)]
try:
    font=ImageFont.truetype("C:/Windows/Fonts/consolab.ttf",42)
    small=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",14)
except OSError:
    font=small=ImageFont.load_default()
for n,c in enumerate(paints):
    x,y=(n%4)*tile,(n//4)*tile
    rough,metal=surfaces[n]
    a=Image.new("RGB",(tile,tile),c)
    o=Image.new("RGB",(tile,tile),(255,rough,metal))
    h=Image.new("L",(tile,tile),128)
    d,r,b=ImageDraw.Draw(a),ImageDraw.Draw(o),ImageDraw.Draw(h)
    if n in [0,2,7]:
        # Recessed seam and exposed, polished latch land on the access side only.
        line=[(14,38),(32,20),(213,20),(240,45)]
        d.line(line,fill=tuple(int(i*.7) for i in c),width=3)
        b.line(line,fill=96,width=3)
        d.line([(17,39),(34,23),(212,23)],fill=tuple(min(255,i+13) for i in c),width=1)
        r.line([(15,37),(32,20),(75,20)],fill=(244,98,146),width=2)
    if n==6:
        # UV sign faces are small service plaques. Graphics never tile across a receiver.
        d.rounded_rectangle((7,8,248,247),10,outline=(136,151,151),width=3)
        d.text((22,40),"G / 04",font=font,fill=(226,225,194))
        for k,label in enumerate(["SERVICE   ACCESS","LIFT   >   LOCK","RETAIN  /  GN"]):d.text((23,109+k*23),label,font=small,fill=(156,181,181))
        for k in range(9):d.rectangle((24+k*22,201,35+k*22,215),fill=(190,148,69))
    if n==5:
        for k in range(-256,500,23):
            d.line((k,0,k-150,255),fill=(38,44,44),width=6)
            b.line((k,0,k-150,255),fill=87,width=7)
    if n==3:
        for k in range(0,256,17):
            d.line((0,k,255,k),fill=(84,92,94))
            r.line((0,k,255,k),fill=(255,96,220))
    base.paste(a,(x,y));orm.paste(o,(x,y));height.paste(h,(x,y))
g=np.array(height,dtype='float32')/255
dy,dx=np.gradient(g)
vec=np.stack((-3*dx,3*dy,np.ones_like(g)),axis=-1)
vec=vec/np.linalg.norm(vec,axis=2,keepdims=True)
base.save(out/'color.png',optimize=True);orm.save(out/'orm.png',optimize=True)
Image.fromarray(np.uint8((vec*.5+.5)*255)).save(out/'normal.png',optimize=True)
