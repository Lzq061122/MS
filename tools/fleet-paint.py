"""Refinish the two CC0 UV atlases from a directory containing their original GLBs."""
import argparse
import io
import json
import struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
ROOT=Path(__file__).resolve().parents[1]

def refinish(source,asset):
    blob=source.read_bytes()
    offset=struct.unpack_from("<I",blob,12)[0]
    scene=json.loads(blob[20:20+offset])
    image=next(x for x in scene["images"] if "basecolor" in x["name"].lower())
    view=scene["bufferViews"][image["bufferView"]]
    start=28+offset+view.get("byteOffset",0)
    original=Image.open(io.BytesIO(blob[start:start+view["byteLength"]])).convert("RGB")
    # Preserve broad occlusion and the baked UV panel divisions. Reduce the small
    # flakes that used to break a plate into high-contrast islands at flight distance.
    linear=np.asarray(original,dtype=np.float32)
    luma=linear@np.array([.24,.64,.12],dtype=np.float32)
    rough=Image.fromarray(luma.astype(np.uint8))
    broad=np.asarray(rough.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(2)),dtype=np.float32)
    shade=np.clip((.77*broad+.23*luma)/255.,0,1)
    if asset=="atlas":
        stops=[0,.13,.30,.52,.78,1]
        tones=[[17,23,25],[40,51,55],[70,82,85],[111,124,127],[150,160,157],[179,186,179]]
    else:
        stops=[0,.15,.34,.59,.82,1]
        tones=[[20,28,34],[39,51,59],[76,91,100],[121,141,148],[170,185,185],[200,211,205]]
    rgb=np.stack([np.interp(shade,stops,[t[i] for t in tones]) for i in range(3)],axis=-1)
    target=ROOT/"assets"/"forge"/asset/"fleet-albedo.jpg"
    Image.fromarray(np.uint8(rgb)).save(target,quality=92,subsampling=0,optimize=True)
if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    args=parser.parse_args()
    for model,key in [("atlas-09","atlas"),("aether-02","aether")]:
        refinish(args.directory/(model+".glb"),key)
