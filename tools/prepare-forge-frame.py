"""Prepare rigid game panels and PBR maps from the original CC0 GLBs (see assets/forge/SOURCES.md)."""
import argparse, base64, collections, hashlib, io, json, struct
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
SOURCES={'atlas-09':('atlas',13.807,-8.88),'aether-02':('aether',11.0,-5.1)}
def packed(array, dtype):
    return base64.b64encode(np.asarray(array,dtype=dtype).tobytes()).decode()
def convert(path):
    key,height,floor=SOURCES[path.stem]
    dest=ROOT/'assets/forge'/key
    dest.mkdir(parents=True,exist_ok=True)
    buf=path.read_bytes()
    length=struct.unpack_from('<I',buf,12)[0]
    scene=json.loads(buf[20:20+length])
    raw=buf[28+length:]
    def view(i):
        v=scene['bufferViews'][i]
        return raw[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
    def accessor(i):
        a=scene['accessors'][i];v=scene['bufferViews'][a['bufferView']]
        width={'VEC2':2,'VEC3':3,'VEC4':4,'SCALAR':1}[a['type']]
        typ=np.dtype({5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']])
        return np.ndarray((a['count'],width),dtype=typ,buffer=view(a['bufferView']),offset=a.get('byteOffset',0),strides=(v.get('byteStride',typ.itemsize*width),typ.itemsize))
    nodes=scene['nodes']; parent={child:k for k,n in enumerate(nodes) for child in n.get('children',[])}
    def world(i):
        n=nodes[i];m=np.eye(4)
        m[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()@np.diag(n.get('scale',[1,1,1]));m[:3,3]=n.get('translation',[0,0,0])
        return world(parent[i])@m if i in parent else m
    skin=scene['skins'][0]['joints']
    mesh=scene['meshes'][0]; points=np.concatenate([accessor(p['attributes']['POSITION']) for p in mesh['primitives']])
    scale=height/np.ptp(points[:,1]);rot=np.array([-1.,1.,-1.])
    def xyz(p):return (p*rot)*scale+np.array([0.,floor-points[:,1].min()*scale,0.])
    pivots={nodes[i]['name']:xyz(world(i)[:3,3]).round(6).tolist() for i in skin}
    sections=[]
    for p in mesh['primitives']:
        a=p['attributes'];pos=xyz(accessor(a['POSITION']));normal=accessor(a['NORMAL'])*rot;uv=accessor(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.zeros((len(pos),2))
        joints=accessor(a['JOINTS_0']);weights=accessor(a['WEIGHTS_0'])
        primary=joints[np.arange(len(pos)),np.argmax(weights,axis=1)]
        idx=accessor(p['indices']).reshape(-1,3)
        # Rigid armour uses one driver per panel. Seam triangles follow their majority bone.
        votes=primary[idx];which=np.where(votes[:,1]==votes[:,2],votes[:,1],votes[:,0])
        for bone in np.unique(which):
            used,local=np.unique(idx[which==bone],return_inverse=True)
            name=nodes[skin[int(bone)]]['name']
            vertices=np.column_stack((pos[used]-pivots[name],normal[used],uv[used]))
            sections.append({'bone':name,'material':p['material'],'verts':packed(vertices,'<f4'),'indices':packed(local,'<u2')})
    mats=scene['materials']
    images=[]
    for i,img in enumerate(scene['images']):
        ext='png' if img['mimeType']=='image/png' else 'jpg'
        name=f'{i}-{img["name"]}.{ext}'
        data=view(img['bufferView'])
        (dest/name).write_bytes(data);images.append({'name':name,'mime':img['mimeType'],'size':Image.open(io.BytesIO(data)).size})
    recipe={'materials':mats,'textures':scene['textures'],'images':images,'source_sha256':hashlib.sha256(buf).hexdigest()}
    (dest/'materials.json').write_text(json.dumps(recipe,ensure_ascii=False,indent=2),'utf8')
    target=ROOT/'src/generated'/('forge-'+key+'.json')
    target.write_text(json.dumps({'pivots':pivots,'sections':sections,'materials':[m.get('pbrMetallicRoughness',{}).get('baseColorFactor',[1,1,1,1]) for m in mats]},separators=(',',':')),'utf8')
    print(key,len(sections),'panels',len(points),'vertices',images)
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('directory',type=Path);args=parser.parse_args()
    for filename in SOURCES:convert(args.directory/(filename+'.glb'))
