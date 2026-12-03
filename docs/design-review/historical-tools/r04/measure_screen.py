import json,sys
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
e,t=map(Path,sys.argv[1:])
s=json.loads((e/'space.json').read_text(encoding='utf8'))
for k,v in s.items():
 print(k, 'bounds', {c:[list(np.round(x,2)) for x in z] for c,z in v['boxes'].items()},'rays',{c:round(z[0],2) for c,z in v['eye_rays'].items()})
 print('points',{c:list(np.round(z,2)) for c,z in v['nodes'].items() if c in ['leftHand','rightHand','leftGrip','rightPedal','navigationDisplayGlass','actuatorDisplayGlass','limbDisplayGlass','fireDisplayGlass','leftBoot']},'sensor',v['sensor'])
 print('feature names', [c for c in v['nodes'] if any(z in c.lower() for z in ['door','hatch','suspension','seat','舱门','闩','吊','环轨'])][:38])
mask={}
for f in (t/'mask').glob('*.png'):
 a=np.array(Image.open(f).convert('RGB')).astype(int); R,G,B=a.transpose(2,0,1)
 mask[f.stem]=[round(float(((R>175)&(G<100)&(B>175)).mean())*100,2),round(float(((G>175)&(R<100)&(B<100)).mean())*100,2)]
print(mask)
(e/'areas.json').write_text(json.dumps(mask,indent=2))
for name,files in [('views',list(sorted((e/'views').glob('*.png')))),('struct',list(sorted((e/'structure').glob('*.png')))),('base',list(sorted((e/'layouts').glob('*base.png'))))]:
 sheet=Image.new('RGB',(1050,230*((len(files)+2)//3)), '#23303b');d=ImageDraw.Draw(sheet)
 for i,f in enumerate(files):
  im=Image.open(f);im.thumbnail((346,202));x=i%3*350;y=i//3*230;sheet.paste(im,(x,y));d.text((x+5,y+204),f.stem,fill='white')
 sheet.save(t/(name+'.jpg'))
f=json.loads((e/'frames.json').read_text(encoding='utf8'))
for k,x in f.items():print(k,{n:v for n,v in x.items() if n in ['target','speed','distance','closing','velocity','screen','track','mission','mode','time','sensor','sortie']})
