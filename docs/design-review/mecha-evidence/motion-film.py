"""Encode actual Godot diagnostic viewport frames with segment labels in a separate footer."""
import json,os,sys,subprocess
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
D=Path(__file__).resolve().parent
root=Path(sys.argv[1]);ffmpeg=sys.argv[2]
rows=[json.loads(line) for line in (D/'motion.jsonl').read_text(encoding='utf8').splitlines()]
names={'A-left':'保胸向 · 步枪左限','A-right':'保胸向 · 反向至右限','B-single-shot':'单手射击','B-support':'副手靠近、扣合','B-braced-shot':'双手持枪、射击','B-release':'副手松开、撤离','D-shield':'近接配装 · 左臂举盾','G-saber':'背架交换 · 步枪转军刀','E-stroke':'军刀完整挥击','G-hammer':'背架交换 · 军刀转系索锤','F-cast':'绕锤、放索、卷收','G-launcher':'远端配装 · 换肩扛筒','C-shoulder':'肩扛筒发射','H-launch':'背部三单元展开','H-recall':'回到挂点、重新入座','J-main':'主推进加速','J-brake':'制动至停稳','I-J-roll':'横移与协同横滚','I-limbs':'纯肢体横滚指令'}
fonts=[ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',i) for i in [22,16]]
def compose(row,speed=1):
    pic=Image.new('RGB',(860,760),'#17303a')
    pic.paste(Image.open(root/('%04d.png'%row['frame'])).convert('RGB'),(0,0))
    d=ImageDraw.Draw(pic);d.text((18,688),names[row['part']],font=fonts[0],fill='#edf5f4')
    d.text((18,727),'原生外部诊断机位       帧 %04d       %.2f 倍速       实际速度 %.2f m/s'%(row['frame'],speed,row['speed']),font=fonts[1],fill='#c0dad4')
    return pic
def film(sequence,name,rate):
    proc=subprocess.Popen([ffmpeg,'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','860x760','-r',str(rate),'-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',str(D/name)],stdin=subprocess.PIPE)
    for r in sequence:proc.stdin.write(compose(r,rate/20).tobytes())
    proc.stdin.close()
    if proc.wait():raise RuntimeError(name)
film(rows,'mechanical-motion.mp4',20)
film([r for r in rows if r['part'] in ['G-saber','E-stroke','F-cast','H-launch']],'mechanical-slow.mp4',8)
idx=[38,100,159,190,232,317,398,445,575,610,683,795]
sheet=Image.new('RGB',(1440,950),'#17232d');dr=ImageDraw.Draw(sheet)
for j,i in enumerate(idx):
    a=Image.open(root/('%04d.png'%i)).convert('RGB').resize((360,279));x=(j%4)*360;y=(j//4)*316;sheet.paste(a,(x,y))
    dr.text((x+7,y+284),f'{i/20:.2f}s  '+names[rows[i]['part']],font=fonts[1],fill='#e4f1f1')
sheet.save(D/'motion-frames.jpg',quality=92)
