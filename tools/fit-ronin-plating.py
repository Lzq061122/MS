"""Retarget selected CC0 RONIN/04 armour islands onto the Gull's fixed physical rig in Blender.
Called by model-gull-refit.py for candidate B. The sword, hands, feet, head, animations,
collision and propulsion do not transfer. The complete source and licence are in SOURCES.md.
"""
import bpy, hashlib, numpy as np
from mathutils import Vector
from pathlib import Path
from collections import Counter,defaultdict

def recoat(image):
    values=np.empty(len(image.pixels),np.float32);image.pixels.foreach_get(values)
    rgb=values.reshape(-1,4)[:,:3]
    r,g,b=rgb.T.copy()
    red=np.clip((r-g*1.12)*13.,0,1)*np.clip((r-b*1.25)*10.,0,1)
    y=(r*.33+g*.51+b*.16)
    # Preserve the source's recessed lines and oxidation, lift the crimson paint to blue-grey ceramic.
    coat=np.stack([.05+.59*np.sqrt(y),.07+.70*np.sqrt(y),.075+.73*np.sqrt(y)],axis=1)
    rgb[:]=rgb*(1-red[:,None])+coat*red[:,None]
    image.pixels.foreach_set(values);image.update()
    image.name='Gull-B ceramic adaptation';image.filepath_raw='//Gull-B-ceramic.png';image.file_format='PNG';image.pack()

def fit_donor(path):
    path=Path(path)
    if hashlib.sha256(path.read_bytes()).hexdigest()!='c73ba62bb8f6f2398f57085f211f01a4f150ff872e203dec2360ce2285d13cbc':
        raise ValueError('Unexpected RONIN/04 source file')
    existing=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(path))
    imported=set(bpy.data.objects)-existing
    src=max((o for o in imported if o.type=='MESH'),key=lambda o:len(o.data.vertices))
    sg=src.data;sg.calc_loop_triangles()
    base=next(m for m in src.data.materials if 'crimson' in m.name)
    shader=next(n for n in base.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    recoat(shader.inputs['Base Color'].links[0].from_node.image)
    for mat in src.data.materials:
        for n in mat.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED' and not n.inputs['Emission Strength'].is_linked:n.inputs['Emission Strength'].default_value*=.12
    pos=np.array([(-v.co.x,v.co.z,v.co.y) for v in sg.vertices])
    primary=[src.vertex_groups[max(v.groups,key=lambda x:x.weight).group].name if v.groups else '' for v in sg.vertices]
    geom=defaultdict(list);sources={}
    for tri in sg.loop_triangles:
        bone=Counter(primary[i] for i in tri.vertices).most_common(1)[0][0]
        if bone=='chest':
            side='port' if pos[list(tri.vertices),0].mean()<0 else 'starboard'
            target=side+'ChestCheek'
        elif '.' in bone:
            kind,side=bone.split('.',1);side='right' if side=='R' else 'left'
            target={'upper_arm':'ArmUpperGuard','forearm':'ArmForearmShield','thigh':'LegThighPlate','shin':'LegShinPlate','shoulder':'ArmShoulderGuard'}.get(kind)
            if not target:continue
            target=side+target
        else:continue
        geom[target].append(tri);sources[target]=bone
    coords={
        'ChestCheek':((.27,-.44,-1.80),(2.22,1.75,.85)),
        'ArmShoulderGuard':((-.72,-1.11,-1.29),(1.88,1.27,1.03)),
        'ArmUpperGuard':((-.53,-2.10,-1.93),(.60,-.52,-.32)),
        'ArmForearmShield':((-1.08,-1.00,-2.70),(.65,.48,-.19)),
        'LegThighPlate':((-.74,-2.64,-1.02),(1.12,.18,.98)),
        'LegShinPlate':((-.98,-5.80,-1.96),(1.43,-.84,1.05))}
    for label,tris in geom.items():
        kind=next(k for k in coords if label.endswith(k));side=-1 if label.startswith(('left','port')) else 1
        old=bpy.data.objects[label]
        if kind in ('ChestCheek','ArmForearmShield'):
            plate=label+(' • blue_hi' if kind=='ChestCheek' else ' • bone')
            # These native breakaway faces retain their own address and receive part of the donor surface.
        else:plate=None
        used=sorted({i for t in tris for i in t.vertices})
        pts=pos[used].copy();pts[:,0]*=side
        low=pts.min(0);rng=np.maximum(pts.max(0)-low,.001)
        idx={old:i for i,old in enumerate(used)};q=(pts-low)/rng
        lo,hi=map(np.array,coords[kind]);fit=lo+q*(hi-lo)
        if kind in ('ArmUpperGuard','ArmForearmShield'):
            # Map the donor's hanging arm to the Gull's held-rifle upper/lower link axes.
            if kind=='ArmForearmShield':
                fit[:,2]=lo[2]+q[:,1]*(hi[2]-lo[2]);fit[:,1]=-.37+.50*(q[:,2]-.5)+.73*(q[:,1]-.5)
                fit[:,0]-=.38*(1-q[:,1])
            else:fit[:,2]=-.95+1.16*(q[:,1]-.5)+.95*(q[:,2]-.5)
        fit[:,0]*=side
        buffers=defaultdict(list)
        for t in tris:
            qq=q[[idx[i] for i in t.vertices]].mean(0)
            separate=plate and (qq[1]>.53 and qq[2]<.38 if kind=='ChestCheek' else qq[0]>.59 and qq[1]>.36 and qq[2]<.47)
            buffers[plate if separate else label].append(t)
        for dst,faces in buffers.items():
            ob=bpy.data.objects[dst]; ob.modifiers.clear()
            verts=sorted({i for t in faces for i in t.vertices}); remap={v:i for i,v in enumerate(verts)}
            positions=[(fit[idx[i],0],-fit[idx[i],2],fit[idx[i],1]) for i in verts]
            data=bpy.data.meshes.new(dst+' formed plate')
            data.from_pydata(positions,[],[tuple(remap[i] for i in t.vertices) for t in faces]);data.update()
            for m in sg.materials:data.materials.append(m)
            uv=data.uv_layers.new(name='Original authored surface')
            for f,t in zip(data.polygons,faces):
                f.material_index=t.material_index;f.use_smooth=True
                for a,b in zip(f.loop_indices,t.loops):uv.data[a].uv=sg.uv_layers.active.data[b].uv
            ob.data=data
    for o in imported:bpy.data.objects.remove(o,do_unlink=True)
    return len(geom)
