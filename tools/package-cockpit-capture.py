"""Package Godot viewport captures on their measured clock with the captured master bus."""
import argparse
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

parser = argparse.ArgumentParser()
parser.add_argument('evidence', type=Path)
parser.add_argument('frames', type=Path)
parser.add_argument('--ffmpeg', default='ffmpeg')
parser.add_argument('--display-cycle', action='store_true', help='Package the native 4K menu and sortie recording')
args = parser.parse_args()
clock, sound, movie = ('display-video.json','display-audio.wav','display-sortie-4k.mp4') if args.display_cycle else ('station-run.json','station-audio.wav','cockpit-sortie.mp4')
data = json.loads((args.evidence/clock).read_text('utf8'))
times = data['frame_times']
if not times:
    raise SystemExit('Record with GULL_CAB_FRAMES to make the video')
with TemporaryDirectory() as folder:
    listing = Path(folder)/'frames.ffconcat'
    entries = ['ffconcat version 1.0']
    for i, stamp in enumerate(times):
        path = (args.frames/f'{i:04}.jpg').resolve().as_posix()
        if "'" in path:
            raise SystemExit('Use a frame path without an apostrophe')
        following = times[i+1] if i+1 < len(times) else data['seconds']
        duration = max(.001, following-(stamp if i else 0))
        entries.extend([f"file '{path}'", f'duration {duration:.7f}'])
    entries.append(f"file '{path}'")
    listing.write_text('\n'.join(entries)+'\n','utf8')
    subprocess.run([args.ffmpeg,'-hide_banner','-loglevel','error','-y','-f','concat','-safe','0',
                    '-i',str(listing),'-i',str(args.evidence/sound),
                    '-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-r','30','-c:a','aac',
                    '-b:a','160k','-movflags','+faststart',str(args.evidence/movie)],check=True)
