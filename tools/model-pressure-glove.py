"""Build the two original continuous pressure gloves in the actual control-grip coordinate system.

Call with Python + numpy, scipy and scikit-image. Metres; the right grip is positive X.
The smooth distance union makes a single connected skin. The same digit anchors move
the visible skin and physical contact probe. Inner grip and dorsal fabric are classified
on the surface rather than attached as intersecting shells.
"""
from pathlib import Path
import json
import struct
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes

DEST = Path(__file__).resolve().parents[1] / "godot/art"
STEP = .0026
origin = np.array([-.079, -.067, -.083])
grid = np.stack(np.meshgrid(*(np.arange(lo, hi, STEP) for lo, hi in
                 zip(origin, [.047, .107, .091])), indexing="ij"), axis=-1)
def ellipsoid(center, axes, tilt=0):
    q = grid - center
    # Wrist--palm axis is oblique towards the cuff, not a flattened ball.
    c, s = np.cos(tilt), np.sin(tilt)
    y = q[...,1]*c - q[...,2]*s
    z = q[...,2]*c + q[...,1]*s
    return (np.sqrt((q[...,0]/axes[0])**2+(y/axes[1])**2+(z/axes[2])**2)-1)*min(axes)

def blend(a,b,k):
    h = np.maximum(k-np.abs(a-b),0)/k
    return np.minimum(a,b)-k*h*h*.25

def tube(coords,radii):
    field = np.full(grid.shape[:-1], 1.)
    for a,b,ra,rb in zip(coords,coords[1:],radii,radii[1:]):
        a,b=np.array(a),np.array(b)
        ab=b-a
        q=grid-a
        t=np.clip((q*ab).sum(-1)/(ab@ab),0,1)
        d=np.linalg.norm(q-t[...,None]*ab,axis=-1)-(ra+(rb-ra)*t)
        field=blend(field,d,.0022)
    return field

parts = [blend(ellipsoid([.003,0,.007],[.019,.048,.038],.18),
               tube([[.005,-.009,.020],[.010,-.024,.044],[.011,-.035,.065]],
                    [.022,.023,.021]),.012)]
anchors=[[0,0,0]]
for i in range(4):
    y=.027-i*.018
    a=np.array([-.004,y,-.018]);anchors.append(a.tolist())
    length=1 if i<3 else .93
    coordinates=[[.004,y+.0004,-.005],a,
                 [-.011,y,-.038],[-.023,y-.001,-.048],
                 [-.037,y-.002,-.052],[-(.053 if i==0 else .058)*length,y-.003,-.055]]
    r=[.0098,.0100,.0084,.0082,.0075,.0075]
    if i==3:r=[v*.89 for v in r]
    parts.append(tube(coordinates,r))
anchors.append([-.004,.028,.020])
parts.append(tube([[.002,.009,.018],anchors[-1],[-.010,.051,.026],[-.015,.072,.032],
                   [-.019,.087,.026],[-.030,.092,.019],[-.043,.091,.014],[-.058,.088,.008]],
                  [.015,.015,.014,.012,.0115,.0104,.0100,.009]))
field=parts[0]
for member in parts[1:]:
    field=blend(field,member,.007)
vertices, triangles, _, _=marching_cubes(gaussian_filter(field, .62),0,spacing=(STEP,)*3,
                                         gradient_direction='descent',allow_degenerate=False)
vertices+=origin
# Outward-facing glTF triangles, averaged smooth normals.
fn=np.cross(vertices[triangles[:,1]]-vertices[triangles[:,0]],vertices[triangles[:,2]]-vertices[triangles[:,0]])
if (fn*(vertices[triangles[:,0]]-np.mean(vertices,axis=0))).sum()<0:
    triangles=triangles[:,::-1];fn=-fn
normals=np.zeros_like(vertices)
for j in range(3):np.add.at(normals,triangles[:,j],fn)
normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-10)
indices=tuple(np.clip(np.rint((vertices-origin)/STEP).astype(int),0,np.array(field.shape)-1).T)
distances=np.stack([p[indices] for p in parts],axis=1)
joints=distances.argsort(axis=1)[:,:4]
distances=np.take_along_axis(distances,joints,axis=1)
weights=np.exp(-(distances-distances[:,:1])/.0048);weights/=weights.sum(axis=1,keepdims=True)
# Neighbouring fingertips may touch each other while holding the shaft. Their
# separate pads must not inherit rotations from the next finger when the hand opens.
isolated=(vertices[:,2]<-.039)&(joints[:,0]>0)
weights[isolated]=[1,0,0,0]

def export(side,stem):
    vs=vertices.copy();vs[:,0]*=side
    ns=normals.copy();ns[:,0]*=side
    ids=triangles[:,::-1] if side<0 else triangles
    # Vertex channels: hand-back and palm reinforcement, woven cuff, narrow sewn dorsal seam.
    x,y,z=vertices.T
    pad=np.clip((-normals[:,0]-.23)*1.7,0,1)*np.clip((z+.026)/.018,0,1)
    cuff=np.clip((z-.042)/.010,0,1)
    dorsal=np.clip((normals[:,0]+.12)*2.,0,1)
    seam_line=np.minimum(abs(z-(.008+.12*y)),abs(z-(.025+.19*y)))
    seam=np.exp(-(seam_line/.0019)**2)*dorsal
    for crest in [.026,.008,-.010,-.028]:
        cross=abs(y-(crest-.002*np.sin((z+.024)*76)))-.0045
        tab=np.exp(-(cross/.00165)**2)*np.clip((-z+.008)/.013,0,1)*np.clip((z+.044)/.014,0,1)
        seam=np.maximum(seam,tab*dorsal)
    # Raised back-of-hand facing and finger reinforcement have visible hue boundaries.
    pad=np.maximum(pad,.38*np.clip((z-.002)/.007,0,1)*np.clip((.023-z)/.008,0,1)*dorsal)
    colors=np.stack([pad,cuff,seam,np.ones(len(x))],axis=1).astype('f4')
    data=bytearray();views=[];acc=[]
    def accessor(array,dtype,component,kind,extrema=False):
        array=np.ascontiguousarray(array,dtype=dtype)
        while len(data)%4:data.append(0)
        views.append(dict(buffer=0,byteOffset=len(data),byteLength=array.nbytes));data.extend(array.tobytes())
        a=dict(bufferView=len(views)-1,componentType=component,count=len(array),type=kind)
        if extrema:a.update(min=array.min(axis=0).tolist(),max=array.max(axis=0).tolist())
        acc.append(a);return len(acc)-1
    attrs={"POSITION":accessor(vs,'<f4',5126,'VEC3',True),"NORMAL":accessor(ns,'<f4',5126,'VEC3'),
           "COLOR_0":accessor(colors,'<f4',5126,'VEC4'),
           "JOINTS_0":accessor(joints,'u1',5121,'VEC4'),"WEIGHTS_0":accessor(weights,'<f4',5126,'VEC4')}
    ix=accessor(ids.flatten(),'<u2',5123,'SCALAR')
    nodes=[{"name":"PressureGlove","mesh":0,"skin":0},{"name":"Hand","children":[2,3,4,5,6]}]
    matrices=np.tile(np.eye(4),(6,1,1))
    for i,name in enumerate(["Index","Middle","Ring","Little","Thumb"],1):
        xyz=np.array(anchors[i]);xyz[0]*=side
        nodes.append(dict(name=name,translation=xyz.tolist()));matrices[i,:3,3]=-xyz
    bind=accessor(matrices.transpose(0,2,1).reshape(-1,16),'<f4',5126,'MAT4')
    doc={"asset":{"version":"2.0","generator":"Regz service crew glove"},"scene":0,"scenes":[{"nodes":[0,1]}],
         "nodes":nodes,"skins":[{"joints":[1,2,3,4,5,6],"inverseBindMatrices":bind,"skeleton":1}],
         "meshes":[{"name":"PressureGlove","primitives":[{"attributes":attrs,"indices":ix}]}],
         "accessors":acc,"bufferViews":views,"buffers":[{"byteLength":len(data)}]}
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4);data+=b'\0'*((-len(data))%4)
    out=struct.pack('<4sII',b'glTF',2,28+len(js)+len(data))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data
    (DEST/f"crew_glove_{stem}.glb").write_bytes(out)
    print(stem,len(vs),"vertices",len(ids),"triangles",len(out),"bytes")
export(-1,"left")
export(1,"right")
