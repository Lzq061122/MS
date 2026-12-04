"""Paint the original fleet access panels. Run with Python, Pillow and NumPy."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT=Path(__file__).resolve().parents[1]/'assets/fleet'
OUT.mkdir(parents=True,exist_ok=True)
SIZE=768
# Each layout is assigned only to the outward surface of its named component.
PANELS={
 'gull-shin':('#536779','LG 07','RUNNING GEAR','rail'),
 'gull-toe':('#607581','03','DOCKING CLAMP','clamp'),
 'interceptor-shin':('#52636a','42','ACTUATOR COVER','rail'),
 'interceptor-shoulder':('#8d5142','K 42','HOIST ACCESS','guard'),
 'survey-chest':('#556f7c','S 12','RANGE SERVICE','hatch'),
 'survey-shin':('#647885','12','RETURN LINE','rail'),
 'survey-mast':('#4e6774','P 2','ARRAY DRIVE','guard'),
 'survey-pack':('#526671','02','MANIFOLD','hatch'),
}
graphite='#2f4149';trim='#819398';ivory='#c4c9b6';ochre='#d3a55f'
def text(d,x,y,string,size,color):
    d.text((x,y),string,font=ImageFont.load_default(size=size),fill=color,stroke_width=0)
def line(d,p,color,w=3):d.line(p,fill=color,width=w,joint='curve')
def screw(d,x,y):
    d.ellipse((x-8,y-8,x+8,y+8),fill='#39474c',outline='#93a1a0',width=2)
    line(d,[(x-4,y+2),(x+3,y-2)],'#1c2d35',2)
def build(key,base,code,caption,kind):
    im=Image.new('RGB',(SIZE,SIZE),base);d=ImageDraw.Draw(im)
    if kind=='guard':
        d.polygon([(0,490),(202,515),(328,620),(768,675),(768,768),(0,768)],fill=graphite)
        d.polygon([(0,486),(202,511),(332,617),(768,670),(768,679),(325,627),(198,520),(0,495)],fill=trim)
        line(d,[(78,153),(78,112),(152,65),(635,65),(698,129)],trim,7)
        for j in range(3): d.polygon([(508+j*54,155),(545+j*54,155),(513+j*54,205),(479+j*54,205)],fill=ochre)
    elif kind=='rail':
        d.polygon([(0,0),(191,0),(164,264),(120,363),(135,552),(78,768),(0,768)],fill=graphite)
        line(d,[(191,0),(164,264),(120,363),(135,552),(78,767)],trim,8)
        d.polygon([(584,125),(646,158),(650,376),(598,457),(550,452),(578,368)],fill=graphite)
        for y in range(173,340,31): line(d,[(587,y),(629,y+15)],trim,7)
        line(d,[(300,599),(557,599),(603,560)],trim,5)
    elif kind=='clamp':
        for j in range(4):
            a=164+j*76;d.polygon([(a,30),(a+42,30),(a-14,125),(a-56,125)],fill=ochre)
        d.polygon([(0,577),(220,506),(555,506),(768,577),(768,768),(0,768)],fill=graphite)
        for x in [112,590]:d.rounded_rectangle((x,588,x+65,684),8,fill='#53656a',outline=trim,width=4)
    else:
        d.rounded_rectangle((60,60,704,709),38,outline=graphite,width=15)
        line(d,[(90,147),(107,119),(657,119),(680,153)],trim,7)
        d.polygon([(86,543),(562,543),(617,595),(670,595),(670,636),(88,636)],fill=graphite)
        for j in range(4):line(d,[(115+j*104,583),(178+j*104,583)],trim,10)
    x,y=(228,242) if kind=='rail' else (122,235)
    text(d,x,y,code,94,ivory);text(d,x+4,y+114,caption,25,ivory)
    line(d,[(x+3,y+161),(x+104,y+161)],ochre,9)
    for a,b in [(63,72),(696,83),(63,677),(694,678)]:screw(d,a,b)
    # Fine enamel grain is below the contrast of the functional markings.
    pix=np.asarray(im).astype(np.int16)
    rng=np.random.default_rng(sum(key.encode()))
    grain=rng.normal(0,1.6,(SIZE,SIZE,1))
    result=Image.fromarray(np.clip(pix+grain,0,255).astype(np.uint8))
    result.save(OUT/(key+'.jpg'),quality=93,subsampling=0,optimize=True)
for key,spec in PANELS.items():build(key,*spec)
