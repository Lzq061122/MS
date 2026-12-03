from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,sys
t,d=map(Path,sys.argv[1:]); img=[Image.open(t/('light-'+k+'.png')).convert('RGBA') for k in ['baseline','rotated','shadow','msaa']]
base=np.array(img[0]).astype('int16');mask=base[:,:,3]>127
area=(420,55,1030,860);canvas=Image.new('RGB',(1220,868),(31,37,45));draw=ImageDraw.Draw(canvas);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',19)
for i,im in enumerate(img):
 arr=np.array(im).astype('int16')
 print(i,'pixels changed of foreground > 8/255 in any RGB channel',round(float(((np.abs(arr[:,:,:3]-base[:,:,:3]).max(axis=2)>8)&mask).sum()/mask.sum()*100),2))
 small=im.crop(area);small.thumbnail((303,740));x=305*i
 canvas.paste(small,(x,70),small);draw.text((x+12,16),['原始相机','主光水平旋转 55°','仅开主光阴影','仅开视口 2× 抗锯齿'][i],font=font,fill='white')
 # Same-size original-pixel detail in each column
 detail=im.crop((630,160,925,480));canvas.paste(detail,(x+5,520),detail)
draw.text((12,470),'上排同框缩览，下排同位置原像素细节；四张均取自同一静止姿态。',font=font,fill='#d2e0e8')
canvas.save(d/'lighting-comparison.png')
