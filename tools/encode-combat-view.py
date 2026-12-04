"""Align native readbacks with the Godot audio-bus recording using the capture wall clock."""
from pathlib import Path
import argparse,json,subprocess
ap=argparse.ArgumentParser()
ap.add_argument('frames',type=Path)
ap.add_argument('evidence',type=Path)
ap.add_argument('--ffmpeg',default='ffmpeg')
args=ap.parse_args()
data=json.loads((args.evidence/'movie-timeline.json').read_text('utf8'))
times=data['frames']
track=args.frames/'native-audio.wav'
if not track.exists() or data['audio_seconds']<=0:
    raise RuntimeError('No Godot audio track')
items=[]
for i,now in enumerate(times):
    items.append("file '%05d.jpg'" % i)
    items.append("duration %.6f" % max(.001,(times[i+1] if i+1<len(times) else now+.05)-now))
items.append("file '%05d.jpg'" % (len(times)-1))
(args.frames/'frames.ffconcat').write_text('\n'.join(items)+'\n',encoding='ascii')
subprocess.run([args.ffmpeg,'-hide_banner','-loglevel','warning','-y','-f','concat','-safe','0','-i',str(args.frames/'frames.ffconcat'),
                '-ss',str(times[0]),'-i',str(track),'-map','0:v','-map','1:a','-vf','fps=24','-c:v','libx264','-crf','19',
                '-pix_fmt','yuv420p','-c:a','aac','-b:a','144k','-shortest','-movflags','+faststart',str(args.evidence/'combat-flight.mp4')],check=True)
