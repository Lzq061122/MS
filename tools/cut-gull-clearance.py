"""Clip finished armour against the conserved pressure hull and the real exhaust cones.
Split faces carry interpolated loop normals and UVs. Cavities open onto the original
pressure shell or nozzle housing, which provides their physical inner surface.
"""
from mathutils import Matrix,Vector
import bpy, json, math
import numpy as np
from pathlib import Path

def cut_installed_clearance(root,mounts,compact=False):
    config=json.loads((root/'clearance.json').read_text())
    normals=np.asarray(config['planes'])
    if compact:
        # A subset encloses the full cell while bounding the cost of cutting dense imported armour.
        directions=normals/np.linalg.norm(normals,axis=1)[:,None]
        selected=[int(np.argmax(directions[:,0]))]
        while len(selected)<min(50,len(normals)):
            selected.append(int(np.argmin((directions@directions[selected].T).max(axis=1))))
        normals=normals[selected]
    cavity=[(*n,-.996) for n in normals]
    volumes=[cavity]
    for jet in config['jets']:
        axis=Vector(jet['exhaust']).normalized();anchor=Vector(jet['position'])
        side=axis.orthogonal().normalized();up=axis.cross(side)
        cut=[]
        for k in range(20):
            a=2*math.pi*k/20;n=side*math.cos(a)+up*math.sin(a)
            cut.append((*n,-n.dot(anchor)-jet['radius']*1.09-.028))
        cut.extend([(*(-axis),axis.dot(anchor)-.075),(*axis,-axis.dot(anchor)-jet['length']-.08)])
        volumes.append(cut)
    B=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
    for obj in list(bpy.context.scene.objects):
        if not any(k in obj.name for k in ('ChestCheek','AbdomenGuard','DriveCassette','AccessHatch','DriveCover','CollarPlate')):continue
        # Each clipping plane is pulled back to the same local axes as the exported plate.
        local=(Matrix(mounts[obj.name]) @ B).transposed()
        old=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        xyz=[v.co.copy() for v in old.vertices]
        coords=np.asarray(xyz,dtype=np.float64)
        volumes_here=[]
        for vol in volumes:
            planes=[local@Vector(pl) for pl in vol]
            coefficients=np.asarray(planes,dtype=np.float64)
            distances=coords@coefficients[:,:3].T+coefficients[:,3]
            if np.any(np.all(distances>=0,axis=0)):continue
            volumes_here.append((planes,distances))
        if not volumes_here:
            obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
            continue
        pts=[];faces=[];tex=[];norms=[];slots=[];old.calc_loop_triangles()
        def dist(n,p):return n.x*p[0].x+n.y*p[0].y+n.z*p[0].z+n.w
        def split(poly,n):
            inside=[];outside=[]
            for a,b in zip(poly,poly[1:]+poly[:1]):
                da,db=dist(n,a),dist(n,b)
                (outside if da>=0 else inside).append(a)
                if (da<0)!=(db<0):
                    t=da/(da-db);q=tuple(a[i].lerp(b[i],t) for i in range(3))
                    inside.append(q);outside.append(q)
            return inside,outside
        def subtract(poly,planes):
            if any(all(dist(n,p)>=0 for p in poly) for n in planes):return [poly]
            result=[]
            for n in planes:
                poly,escaped=split(poly,n)
                if len(escaped)>2:result.append(escaped)
                if len(poly)<3:break
            return result
        source_uv=[uv.uv.copy() for uv in old.uv_layers.active.data]
        source_normals=[n.vector.copy() for n in old.corner_normals]
        for tri in old.loop_triangles:
            indices=list(tri.vertices)
            polygons=[[(xyz[i],source_uv[l],source_normals[l]) for i,l in zip(indices,tri.loops)]]
            for planes,distances in volumes_here:
                # Clipping only produces convex combinations of these three vertices.
                # A plane containing the whole triangle cannot cut any later fragment.
                signed=distances[indices,:]
                if np.any(np.all(signed>=0,axis=0)):continue
                crossed=np.flatnonzero(np.any(signed>=0,axis=0))
                if not len(crossed):
                    polygons=[]
                    break
                active=[planes[i] for i in crossed]
                polygons=[q for poly in polygons for q in subtract(poly,active)]
            for poly in polygons:
                for j in range(1,len(poly)-1):
                    fan=(poly[0],poly[j],poly[j+1])
                    if (fan[1][0]-fan[0][0]).cross(fan[2][0]-fan[0][0]).length_squared<1e-16:continue
                    first=len(pts);pts.extend(v[0] for v in fan);tex.extend(v[1] for v in fan)
                    norms.extend(v[2].normalized() for v in fan);faces.append((first,first+1,first+2));slots.append(tri.material_index)
        data=bpy.data.meshes.new(obj.name+' tool-clear');data.from_pydata(pts,[],faces);data.update()
        for mat in old.materials:data.materials.append(mat)
        uv=data.uv_layers.new(name='Service sheet')
        for l,v in zip(uv.data,tex):l.uv=v
        for poly,idx in zip(data.polygons,slots):poly.material_index=idx;poly.use_smooth=True
        data.normals_split_custom_set(norms)
        obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
        obj.modifiers.clear();obj.data=data
