"""Package wall-clock native Godot captures into variable-frame-rate video and verify keyframe provenance."""
import argparse
import hashlib
import json
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image

parser=argparse.ArgumentParser()
parser.add_argument('capture',type=Path)
parser.add_argument('scratch',type=Path)
parser.add_argument('destination',type=Path)
parser.add_argument('cases',nargs='+')
args=parser.parse_args()
args.destination.mkdir(parents=True,exist_ok=True)
encoder=imageio_ffmpeg.get_ffmpeg_exe()
for case in args.cases:
    source=args.capture/case
    raw=args.scratch/case
    data=json.loads((source/'capture.json').read_text('utf8'))
    times=np.array([t[0] for t in data['frames']],dtype=float)/1e6
    gaps=np.diff(times)
    pictures=sorted(raw.glob('*.jpg'))[:len(times)]
    if len(pictures)!=len(times) or not np.all(gaps>0):raise ValueError('Incomplete native frame series')
    raw_hashes=[hashlib.sha256(p.read_bytes()).hexdigest() for p in pictures]
    keep=[0]+[i for i in range(1,len(pictures)) if raw_hashes[i]!=raw_hashes[i-1]]
    target=args.destination/case
    target.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        manifest=Path(work)/'frames.ffconcat'
        lines=['ffconcat version 1.0']
        for index,i in enumerate(keep):
            path=pictures[i]
            lines.extend(["file '"+path.absolute().as_posix().replace("'","'\\''")+"'","option framerate 1000"])
            if index+1<len(keep):lines.append(f'duration {times[keep[index+1]]-times[i]:.6f}')
        manifest.write_text('\n'.join(lines)+'\n','utf8')
        subprocess.run([encoder,'-y','-v','error','-f','concat','-safe','0','-i',str(manifest),
                        '-ss',f'{times[0]:.6f}','-i',str(raw/'mix.wav'),
                        '-map','0:v:0','-map','1:a:0','-c:v','libx264','-threads','2','-preset','veryfast','-crf','19',
                        '-pix_fmt','yuv420p','-fps_mode','vfr','-enc_time_base','1:1000','-video_track_timescale','100000',
                        '-c:a','aac','-b:a','192k','-movflags','+faststart',str(target/'live.mp4')],check=True)
    decoded=subprocess.run([encoder,'-v','error','-i',str(target/'live.mp4'),'-map','0:v','-vf','scale=128:80',
                          '-fps_mode','passthrough','-f','framemd5','-'],capture_output=True,text=True,check=True)
    encoded_hashes=[line.split(',')[-1].strip() for line in decoded.stdout.splitlines() if not line.startswith('#') and line.strip()]
    if len(encoded_hashes)!=len(keep):raise ValueError(f'{case}: encoded {len(encoded_hashes)} of {len(keep)} unique chronological samples')
    adjacent_equal=sum(a==b for a,b in zip(encoded_hashes,encoded_hashes[1:]))
    for row in data['stills']:
        path=source/(row['label']+'.png')
        row['sha256_png']=hashlib.sha256(path.read_bytes()).hexdigest()
        row['sha256_pixels']=hashlib.sha256(Image.open(path).convert('RGB').tobytes()).hexdigest()
    files_to_copy=[]
    if case.startswith('rocket'):
        # Select a single enemy hit with a receipt for each distinct phase.
        marks={r['label']:r for r in data['stills']}
        phases=['before','exit','flight','contact','after']
        shell=next(k[:-8] for k,v in marks.items() if k.endswith('-contact') and v['event'].get('owner')=='enemy'
                   and all(k[:-8]+'-'+s in marks for s in phases))
        chosen=[marks[shell+'-'+s] for s in phases]
        if len({r['sha256_pixels'] for r in chosen})!=5 or [r['frame'] for r in chosen]!=sorted({r['frame'] for r in chosen}):
            raise ValueError('The five receipts must represent five distinct native image buffers and increasing frame numbers')
        for i,(phase,row) in enumerate(zip(phases,chosen),1):
            alias=f'{i:02d}-{phase}.png'
            files_to_copy.append((row['label']+'.png',alias))
            row['public_png']=alias
        data['stills']=chosen
    else:
        unique={}
        for row in data['stills']:
            digest=row['sha256_pixels']
            original=row['label']+'.png'
            alias=unique.setdefault(digest,original)
            row['public_png']=alias
            if alias==original:files_to_copy.append((original,original))
    for old,new in files_to_copy:shutil.copy2(source/old,target/new)
    with wave.open(str(raw/'mix.wav'),'rb') as wav:
        audio=np.frombuffer(wav.readframes(wav.getnframes()),dtype='<i2').astype(float)/32768
        rate=wav.getframerate()
    data['encoded_source_frames']=keep
    data['verification']={'native_viewport_buffers':len(times),'video_frame_count':len(encoded_hashes),'wall_interval_s':round(times[-1]-times[0],6),
        'viewport_samples_per_second':round((len(times)-1)/(times[-1]-times[0]),2),
        'changed_native_samples_per_second':round((len(keep)-1)/(times[-1]-times[0]),2),
        'frame_gap_p50_ms':round(float(np.median(gaps)*1000),3),'frame_gap_p95_ms':round(float(np.percentile(gaps,95)*1000),3),
        'frame_gap_max_ms':round(float(np.max(gaps)*1000),3),'identical_adjacent_capture_jpegs':sum(a==b for a,b in zip(raw_hashes,raw_hashes[1:])),
        'identical_adjacent_decoded_128x80':adjacent_equal,'audio_hz':rate,
        'recorded_mix_rms_dbfs':round(float(20*np.log10(max(1e-9,np.mean(audio**2)**.5))),2),
        'video_sha256':hashlib.sha256((target/'live.mp4').read_bytes()).hexdigest()}
    (target/'timeline.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),'utf8')
    print(case,data['verification'])
