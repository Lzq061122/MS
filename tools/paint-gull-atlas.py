"""Paint the Gull's paired UV sheets. One face tile per service area, at 512 pixels per tile."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "assets" / "gull-refit"
ROOT.mkdir(exist_ok=True)
N = 512
# Body paint, edge substrate and removable service panels have different surface responses.
tiles = [
    ("04", (206, 209, 198), "shoulder"), ("24", (54, 79, 88), "chest"),
    ("07", (218, 215, 195), "crew"), ("46", (181, 196, 191), "leg"),
    ("12", (92, 117, 125), "drive"), ("06", (185, 191, 176), "arm"),
    ("09", (186, 197, 192), "foot"), ("31", (60, 84, 94), "skirt"),
    ("62", (67, 79, 81), "struct"), ("11", (139, 155, 152), "inset"),
    ("02", (206, 185, 124), "latch"), ("18", (48, 62, 69), "duct"),
    ("08", (200, 210, 204), "hood"), ("43", (175, 188, 178), "knee"),
    ("21", (102, 125, 129), "rear"), ("05", (51, 67, 76), "ring")]
def font(size):
    for face in ("DejaVuSans-Bold.ttf", "C:/Windows/Fonts/bahnschrift.ttf"):
        try: return ImageFont.truetype(face,size)
        except OSError: continue
    return ImageFont.load_default(size=size)
def pigment(c, d): return tuple(int(np.clip(k+d,0,255)) for k in c)
def maps():
    sheets=[Image.new("RGB",(8*N,4*N)) for _ in range(3)]
    for index,(code,col,kind) in enumerate(tiles):
        base=Image.new("RGB",(N,N),col); draw=ImageDraw.Draw(base)
        height=Image.new("L",(N,N),128); relief=ImageDraw.Draw(height)
        metal=Image.new("RGB",(N,N),(255, 116 if index in (8,11,15) else 161, 174 if index in (8,11,15) else 64))
        orm=ImageDraw.Draw(metal)
        # One accessible inspection panel, a sparse line marking the underlying flange, and stamped fasteners.
        aft=index in (4,8,11,14,15)
        outline=[(45,91),(73,65),(337,65),(389,111),(389,258),(368,284),(72,284),(45,253),(45,91)]
        if aft: outline=[(57,66),(424,66),(452,94),(452,188),(416,220),(57,220),(57,66)]
        draw.polygon(outline,fill=pigment(col,4)); draw.line(outline,fill=pigment(col,-36),width=4)
        relief.line(outline,fill=61,width=4); orm.line(outline,fill=(205,190,48),width=4)
        for x,y in [(78,95),(352,113),(79,246),(357,247)]:
            draw.ellipse((x-6,y-6,x+6,y+6),fill=pigment(col,-27))
            draw.ellipse((x-4,y-4,x+4,y+4),fill=pigment(col,8))
            draw.line((x-2,y+1,x+2,y-1),fill=pigment(col,-42),width=2)
            relief.ellipse((x-5,y-5,x+5,y+5),fill=104); relief.line((x-2,y+1,x+2,y-1),fill=74,width=2)
            orm.ellipse((x-4,y-4,x+4,y+4),fill=(240,103,159))
        light=sum(col)/3<115; ink=(224,221,198) if light else (65,83,86)
        if kind in ("shoulder","leg","foot","drive","crew","arm","knee","hood"):
            draw.text((88,123),code,font=font(69 if kind in ("shoulder","leg") else 54),fill=ink,stroke_width=0)
            draw.line((88,211,196,211),fill=ink,width=3)
            draw.text((88,219),"GULL / "+code,font=font(15),fill=ink)
            if kind in ("shoulder","leg","drive"):
                for x in [274,298]:
                    draw.polygon([(x,312),(x+13,312),(x-7,366),(x-20,366)],fill=(195,142,63))
                draw.line((252,378,328,378),fill=ink,width=2)
        else:
            draw.text((75,112),"SERVICE "+code,font=font(23),fill=ink)
        if aft or kind in ("chest","arm"):
            for j in range(7):
                pts=[(112+j*35,333),(127+j*35,333),(110+j*35,385),(95+j*35,385)]
                draw.polygon(pts,fill=pigment(col,-32));relief.polygon(pts,fill=91);orm.polygon(pts,fill=(202,189,70))
        # Localized scuffing at quarter-turn fasteners and the service-door strike. No full-surface scratches.
        for x,y in [(55,248),(64,260),(364,103),(346,67)]:
            draw.line((x,y,x+11,y+3),fill=pigment(col,13),width=2)
            orm.line((x,y,x+11,y+3),fill=(255,112,177),width=2)
        grid=np.indices((N,N));coating=np.sin(grid[0]*.21+grid[1]*.11)*.65+np.cos(grid[0]*.039-grid[1]*.023)*1.3
        rgb=np.asarray(base,dtype=float)+coating[:,:,None]
        base=Image.fromarray(np.uint8(np.clip(rgb,0,255)))
        slopes=np.asarray(height.filter(ImageFilter.GaussianBlur(1.5)),dtype=float)/255.
        dy,dx=np.gradient(slopes); norm=np.stack((-dx*2.6,dy*2.6,np.ones_like(dx)),axis=2)
        norm/=np.linalg.norm(norm,axis=2,keepdims=True)
        normal=Image.fromarray(np.uint8((norm*.5+.5)*255+.5))
        # A second, unmarked region is used on side walls, returns, bevels and small islands.
        quiet=np.uint8(np.clip(np.array(col)[None,None,:]+coating[:,:,None],0,255))
        clean=[Image.fromarray(quiet),Image.new("RGB",(N,N),(128,128,255)),Image.new("RGB",(N,N),(255,155 if not aft else 123,70 if not aft else 160))]
        for sheet,tile in zip(sheets,clean):sheet.paste(tile,((4+index%4)*N,index//4*N))
        pos=(index%4*N,index//4*N)
        for sheet,tile in zip(sheets,(base,normal,metal)):sheet.paste(tile,pos)
    for sheet,filename in zip(sheets,("finish.png","normal.png","orm.png")):sheet.save(ROOT/filename,optimize=True)
if __name__=="__main__":maps()
