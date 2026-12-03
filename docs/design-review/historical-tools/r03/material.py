import json,struct,pathlib
for f in sorted(pathlib.Path('godot/generated').glob('*.glb')):
 if not f.stem.startswith(('hull','cab','enemy','map','wing','escort')):continue
 b=f.read_bytes();j=json.loads(b[20:20+int.from_bytes(b[12:16],'little')]); mats=[m.get('pbrMetallicRoughness',{}) for m in j.get('materials',[])]; rough=[m.get('roughnessFactor',1) for m in mats];metal=[m.get('metallicFactor',1) for m in mats]
 print(f.stem,len(mats),len(j.get('textures',[])),(min(rough),max(rough)),(min(metal),max(metal)),sum('normalTexture' in m for m in j.get('materials',[])))
