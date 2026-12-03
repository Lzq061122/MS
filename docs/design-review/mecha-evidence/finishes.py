"""Extract the exact material records from both published Godot input GLBs."""
from pathlib import Path
import json,hashlib
D=Path(__file__).resolve().parent; root=D.parents[2];out={}
for loadout in ['close','remote']:
    p=root/'godot/generated'/('hull-'+loadout+'.glb');raw=p.read_bytes()
    obj=json.loads(raw[20:20+int.from_bytes(raw[12:16],'little')])
    prim=[surface for mesh in obj['meshes'] for surface in mesh['primitives']]
    out[loadout]={'asset':p.name,'sha256':hashlib.sha256(raw).hexdigest(),'images':len(obj.get('images',[])),'textures':len(obj.get('textures',[])),'animation_clips':len(obj.get('animations',[])),'skins':len(obj.get('skins',[])),'primitive_count':len(prim),'with_normals':sum('NORMAL' in s['attributes'] for s in prim),'with_uv':sum('TEXCOORD_0' in s['attributes'] for s in prim),'with_vertex_color':sum('COLOR_0' in s['attributes'] for s in prim),'materials':[]}
    for i,mat in enumerate(obj['materials']):
        pbr=mat.get('pbrMetallicRoughness',{})
        out[loadout]['materials'].append(dict(index=i,name=mat.get('name',''),linear_rgba=pbr.get('baseColorFactor',[1,1,1,1]),metal=pbr.get('metallicFactor',1),rough=pbr.get('roughnessFactor',1),normalTexture=mat.get('normalTexture'),emission=mat.get('emissiveFactor',[0,0,0]),extensions=mat.get('extensions',{}),alpha=mat.get('alphaMode','OPAQUE'),double_sided=mat.get('doubleSided',False)))
(D/'finishes.json').write_text(json.dumps(out,ensure_ascii=False,indent=1),encoding='utf8')
for tag,value in out.items():
    print(tag,{k:v for k,v in value.items() if k not in ('materials','sha256')},len(value['materials']),sum(any(m['emission']) for m in value['materials']))
