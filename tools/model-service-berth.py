"""Author the carrier service berth. Run Blender in background with --python this_file -- output.glb [closed]."""
import sys, math, bpy, bmesh
from pathlib import Path
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
palette={
    'spine':('24323c',.62,.43),'shadow':('18242a',.44,.66),'liner':('657780',.42,.54),
    'armor':('87969c',.39,.50),'edge':('a7b2b1',.62,.40),'deck':('58696e',.45,.58),
    'ochre':('d2a747',.33,.56),'rubber':('252a2a',.05,.74),'ceramic':('e2ded0',.22,.51),
    'piston':('a4aeb1',.83,.29),'wire':('454341',.38,.57),'light':('ffedc9',.12,.39),'glass':('45616b',.56,.23)}
buffers={k:([],[]) for k in palette}
def vertex(v):return (v[0],-v[2],v[1])
def mesh(key,verts,faces):
    vs,fs=buffers[key];old=len(vs);vs.extend(vertex(v) for v in verts);fs.extend(tuple(old+i for i in f) for f in faces)
def inset(poly,b):
    result=[]
    for i,p in enumerate(poly):
        a=Vector(p)-Vector(poly[i-1]);c=Vector(poly[(i+1)%len(poly)])-Vector(p)
        a.normalize();c.normalize();n=Vector((-a[1],a[0]));m=Vector((-c[1],c[0]))
        result.append(Vector(p)+(n+m)*(b/max(.15,1+n.dot(m))))
    return result
def sheet(poly,z,d,mat,bevel=.045,axis='xy'):
    if sum(poly[i][0]*poly[(i+1)%len(poly)][1]-poly[(i+1)%len(poly)][0]*poly[i][1] for i in range(len(poly)))<0:poly=list(reversed(poly))
    pts=lambda p,t:(p[0],p[1],t) if axis=='xy' else (t,p[1],p[0]) if axis=='zy' else (p[0],t,p[1])
    b=min(bevel,d*.37);small=inset(poly,b);verts=[]
    for offset,contour in [(z-d,small),(z-d+b,poly),(z-b,poly),(z,small)]:
        verts.extend(pts(p,offset) for p in contour)
    n=len(poly);faces=[tuple(reversed(range(n))),tuple(range(3*n,4*n))]
    for ring in range(3):
        for i in range(n):
            j=(i+1)%n;faces.append((ring*n+i,ring*n+j,(ring+1)*n+j,(ring+1)*n+i))
    mesh(mat,verts,faces)
def card(x,y,w,h,z,d,mat,cut=.12,axis='xy'):
    a=w/2;b=h/2;c=min(cut,a*.45,b*.53);sheet([(x-a+c,y-b),(x+a-c,y-b),(x+a,y-b+c),(x+a,y+b-c),(x+a-c,y+b),(x-a+c,y+b),(x-a,y+b-c),(x-a,y-b+c)],z,d,mat,min(.06,c*.35),axis)
def mirror(poly,sign):return [(sign*x,y) for x,y in poly]
def pipe(points,r,mat,sides=10):
    pts=list(map(Vector,points));verts=[];faces=[]
    for i,p in enumerate(pts):
        along=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        u=along.cross(Vector((0,1,0)) if abs(along.y)<.92 else Vector((1,0,0))).normalized();v=along.cross(u)
        for j in range(sides):
            a=math.tau*j/sides;verts.append(p+r*(math.cos(a)*u+math.sin(a)*v))
        if i:
            for j in range(sides):faces.append(((i-1)*sides+j,(i-1)*sides+(j+1)%sides,i*sides+(j+1)%sides,i*sides+j))
    faces.extend([tuple(reversed(range(sides))),tuple(range((len(pts)-1)*sides,len(pts)*sides))]);mesh(mat,verts,faces)
def bar(a,b,r,mat):pipe([a,b],r,mat,8)
def frame(z):
    for s in (-1,1):
        sheet(mirror([(11.4,0),(21.8,0),(21.8,23.8),(0,23.8),(0,19.0),(9.4,19),(14.3,14.1),(14.3,3.15)],s),z,1.12,'spine',.13)
        sheet(mirror([(14.65,3.08),(17.8,1.26),(17.8,14.58),(11.02,21.5),(1.0,21.5),(1,20.47),(10.45,20.47),(15.5,15.07),(15.5,3.68)],s),z+.11,.22,'edge',.06)
        sheet(mirror([(14.52,7.3),(17.25,8.5),(17.25,14.2),(14.52,16.88)],s),z+.27,.43,'liner',.10)
        sheet(mirror([(14.87,8.14),(16.79,9.06),(16.79,13.71),(14.87,15.7)],s),z+.31,.12,'armor')
        card(s*16.2,5.0,2.6,.22,z+.14,.10,'ochre',.03)
        sheet(mirror([(10.0,18.83),(12.7,16.18),(12.98,16.30),(10.32,19.03)],s),z+.06,.13,'light',.015)
        for j in range(6):card(s*16.2,10.0+j*.32,1.24,.085,z+.37,.10,'shadow',.025)
for z in [-12.4,-27.5,-42.7]:frame(z)
for s in (-1,1):
    # Cathode panels and equipment shutters follow the length of the pressure shell.
    for j in range(9):
        z=22-j*8.1;card(z,10.5,8.04,21.8,s*20.0,.55,'shadow',.28,'zy')
        for y,h in [(3.2,5.8),(10.4,7.6),(17.8,6.5)]:
            card(z,y,7.66,h,s*19.59,.53,'liner',.55,'zy')
        card(z,8.1,7.2,.12,s*19.20,.09,'ochre',.01,'zy')
        card(z,15.2,5.8,.235,s*19.15,.21,'light',.035,'zy')
    for x in [17.55,18.15]:
        pipe([(s*x,17.4,26),(s*x,17.4,-49)],.18,'piston',16)
    # Two-level maintenance walkways, guardrails and cantilever corbels.
    card(s*16.15,-8,3.45,59,5.5,.30,'deck',.22,'xz')
    for x in [14.65,17.64]:
        for height,material in [(6.55,'ochre'),(6.02,'piston')]:
            bar((s*x,height,21),(s*x,height,-37),.045,material)
        for z in range(-36,22,3):bar((s*x,5.45,z),(s*x,6.55,z),.045,'spine')
    for z in range(-36,22,4):
        sheet(mirror([(14.6,5.1),(18.17,5.1),(18.17,2.62),(17.81,2.62)],s),z,.19,'spine')
    # Recessed longitudinal deck guide and lamp pockets.
    card(s*11.0,-6,.17,70,.02,.045,'ochre',.02,'xz')
    for z in range(-48,24,4):
        card(s*11.34,z,.32,1.20,.04,.055,'spine',.04,'xz')
        card(s*11.34,z,.115,.66,.069,.035,'light',.019,'xz')
for z in range(-46,26,7):
    card(0,z,38,6.94,23.9,.5,'shadow',.20,'xz')
    for x in [-11.2,-3.1,3.1,11.2]:
        card(x,z,5.35,.74,23.53,.25,'liner',.21,'xz')
        card(x,z,4.87,.38,23.37,.15,'light',.10,'xz')
# Port-side pressure gallery; the eye can see the lit rear work wall through the real windows.
for x in [-9.9,-7.73,-5.56,-3.39]:
    card(x,11.9,2.11,2.36,-19.4,.42,'glass',.22)
    card(x,11.12,1.71,.085,-19.13,.12,'light',.02)
    card(x,12.4,1.47,.13,-19.05,.14,'liner',.02)
    card(x-1.04,11.9,.13,2.65,-17.7,1.96,'spine',.05)
for y,h in [(10.2,1.5),(13.32,.38)]:
    card(-6.65,y,9.32,h,-17.68,2.19,'armor',.18)
card(-6.65,10.44,7.24,.095,-17.59,.15,'ochre',.02)
card(-6.64,9.13,9.98,.30,-17.33,3.67,'spine',.09)
for x in [-10.62,-8.0,-5.38,-2.76]:bar((x,7.4,-19.53),(x,9.05,-17.53),.10,'spine')
# Watertight closure and a personnel door beyond three open frames.
door_z=-54. if 'closed' not in args else -12.83
for x in [-21.,21.]:card(x,11,19,23,door_z,.8,'liner',.3)
for side in (-1,1):
    sheet(mirror([(.09,.12),(11.8,.12),(14.24,3.4),(14.24,14.4),(9.15,18.8),(.09,18.8)],side),door_z,1.20,'deck',.12)
    for y in [3.8,8.8,13.7]:
        card(side*6.0,y,11.3,3.41,door_z+.15,.29,'liner',.39)
        card(side*6.0,y+.8,9.65,.07,door_z+.19,.075,'spine',.02)
    card(side*.36,9.3,.18,18.19,door_z+.20,.12,'ochre',.03)
# Cradle elevator towers have a fixed mast, enclosed counterweight, chrome piston,
# and a guided telescoping tray aimed at the backpack service points.
for x in [-3.65,14.05]:
    z=-6.55
    for dx in [-.58,.58]:
        card(x+dx,8.18,.54,16.25,z,.89,'spine',.21)
        card(x+dx,8.18,.10,15.62,z+.13,.16,'piston',.04)
    card(x,1.18,2.13,2.24,z+.35,1.40,'liner',.24)
    for cy in [4.,7.4,10.8,14.2]:card(x,cy,1.21,2.65,z-.16,.46,'armor',.16)
    for n in range(15):card(x+.27,n+.84,.19 if n%5 else .37,.045,z+.12,.07,'ceramic',.01)
    card(x,12.2,2.38,2.96,z+.36,1.61,'ochre',.43)
    card(x,12.2,2.07,2.18,z+.47,.38,'liner',.29)
    for y in [11.75,12.08,12.41,12.74]:card(x,y,1.45,.095,z+.53,.16,'shadow',.015)
    card(x,10.56,1.65,.36,z+2.06,3.0,'spine',.08)
    for dx in [-.51,.51]:
        pipe([(x+dx,11.01,z+1.17),(x+dx,10.89,z+2.43),(x+dx,10.4,z+2.75),(x+dx,8.5,z+2.75)],.056,'wire')
    card(x,8.34,1.34,.37,z+2.86,.48,'ochre',.08)
# Narrow boarding stairs, equal tread/rise and continuous two-sided handrails.
for n in range(27):
    y=.201*(n+1);z=14.8-.31*n
    card(13.05,z,2.33,.34,y,.125,'edge',.03,'xz')
    card(13.05,z+.13,2.21,.039,y+.009,.022,'ochre',.008,'xz')
for x in (11.95,14.15):
    bar((x,.11,15.04),(x,5.43,6.85),.10,'spine')
    for j in (0,6,13,20,26):
        y=.201*(j+1);z=14.8-.31*j;bar((x,y,z),(x,y+1.08,z),.046,'spine')
    bar((x,1.28,14.8),(x,6.50,6.74),.054,'ochre')
card(14.19,6.11,4.42,1.58,5.427,.19,'deck',.12,'xz')
# Overhead crane riding paired rails; underslung trolley has an actual drum, axle and hook.
for x in [-16.5,16.5]:card(x,-9,1.0,54,22.65,.68,'spine',.17,'xz')
for z in [-5.4,-3.7]:
    sheet([(-16.7,20.03),(-15.97,19.76),(14.95,19.76),(16.7,20.53),(16.7,21.2),(-16.7,21.2)],z,.47,'liner',.1)
    card(0,20.47,29.7,.22,z+.05,.12,'shadow',.04)
    for x in [-11.35,11.35]:card(x,20.45,4.82,.63,z+.09,.16,'ochre',.06)
for x in [-13.,-8.,-3.,2.,7.,12.]:bar((x,20.4,-5.4),(x,20.4,-3.7),.20,'spine')
card(-5.6,19.49,3.5,.56,-3.29,2.48,'spine',.17)
for x in [-6.2,-5.15]:bar((x,18.9,-4.2),(x,20.15,-4.2),.23,'piston')
pipe([(-6.15,19.15,-4.21),(-6.15,13.85,-4.21),(-5.91,13.45,-4.21),(-5.49,13.45,-4.21),(-5.18,13.82,-4.21),(-5.18,19.15,-4.21)],.044,'wire')
card(-5.66,13.32,1.08,.55,-4.0,.5,'ochre',.11)
# Portable nitrogen/service cart; twin pressure bottles, wheels, dolly handle.
for xx in [-.26,.26]:
    p=Vector((2.05+xx,0,5.56))
    pipe([p+Vector((0,.24,0)),p+Vector((0,1.15,0)),p+Vector((0,1.30,0))],.19,'armor',16)
    bar(p+Vector((0,1.28,0)),p+Vector((0,1.42,0)),.07,'piston')
card(2.05,.25,.99,.29,5.87,.73,'ochre',.06)
for x in [1.55,2.55]:
    bar((x-.065,.18,5.57),(x+.065,.18,5.57),.17,'rubber')
pipe([(1.64,.30,5.82),(1.64,1.61,5.97),(1.75,1.70,5.97),(2.36,1.70,5.97),(2.46,1.61,5.97),(2.46,.30,5.82)],.043,'spine')
def linear(h):
    value=int(h,16)/255
    return value/12.92 if value<=.04045 else ((value+.055)/1.055)**2.4
for key,(vs,fs) in buffers.items():
    if not fs:continue
    geom=bpy.data.meshes.new(key);geom.from_pydata(vs,[],fs);geom.update()
    bm=bmesh.new();bm.from_mesh(geom);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(geom);bm.free()
    obj=bpy.data.objects.new('Berth '+key,geom);bpy.context.collection.objects.link(obj)
    raw,metal,rough=palette[key];rgb=[linear(raw[i:i+2]) for i in (0,2,4)]+[1]
    mat=bpy.data.materials.new(key);mat.use_nodes=True;node=mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=rgb;node.inputs['Metallic'].default_value=metal;node.inputs['Roughness'].default_value=rough
    if key=='light':
        node.inputs['Emission Color'].default_value=rgb;node.inputs['Emission Strength'].default_value=2.2
    geom.materials.append(mat)
# Bake short-range occlusion into corner colours. This survives the compatibility
# renderer and keeps the bevels and recessed service fittings visible in ambient light.
from mathutils.bvhtree import BVHTree
verts=[];faces=[]
for vs,fs in buffers.values():
    offset=len(verts);verts.extend(vs);faces.extend(tuple(i+offset for i in f) for f in fs)
tree=BVHTree.FromPolygons(verts,faces,all_triangles=False)
golden=math.pi*(3-math.sqrt(5))
cache={}
for obj in bpy.context.scene.objects:
    geom=obj.data
    colour=geom.color_attributes.new(name='Joint occlusion',type='BYTE_COLOR',domain='CORNER')
    geom.color_attributes.active_color=colour
    for f in geom.polygons:
        normal=f.normal.copy();u=normal.cross(Vector((0,0,1)) if abs(normal.z)<.9 else Vector((0,1,0))).normalized();v=normal.cross(u)
        for loop in f.loop_indices:
            position=geom.vertices[geom.loops[loop].vertex_index].co
            cachekey=tuple(round(q,3) for q in (*position,*normal))
            if cachekey not in cache:
                blocked=0
                for i in range(7):
                    z=(i+.65)/7.0;spread=math.sqrt(1-z*z);angle=i*golden
                    ray=normal*z+u*(spread*math.cos(angle))+v*(spread*math.sin(angle))
                    hit,_,_,dist=tree.ray_cast(position+normal*.035+ray*.021,ray,2.4)
                    if hit is not None:blocked+=max(0,1-dist/2.4)
                cache[cachekey]=max(.40,1-blocked*.083)
            k=cache[cachekey] if obj.name!='Berth light' else 1
            colour.data[loop].color=(k,k,k,1)
out=Path(args[0]).resolve();out.parent.mkdir(exist_ok=True,parents=True)
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_vertex_color='ACTIVE',export_animations=False,export_cameras=False,export_lights=False)

# The reflection map uses the rectangular work lights around the pressure shell.
if len(args)==1:
    w,h=256,128
    p=out.with_name('berth_radiance.hdr')
    with p.open('wb') as f:
        f.write(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n'.encode())
        for y in range(h):
            row=[]
            for x in range(w):
                u=x/w;v=(y+.5)/h
                zen=math.cos(v*math.pi)
                rgb=[a+b*zen for a,b in [(0.30,.13),(.34,.15),(.39,.19)]]
                def rect(u0,v0,wid,hei):
                    du=abs((u-u0+.5)%1-.5);dv=abs(v-v0)
                    return 1/(1+(du/wid)**8)/(1+(dv/hei)**8)
                for j in range(6):
                    a=rect(j/6+.035,.27,.053,.021)+.35*rect(j/6+.045,.32,.050,.028)
                    for i,col in enumerate((2.9,2.7,2.25)):rgb[i]+=a*col
                for u0,v0,wid,hei,m in [(.23,.45,.065,.10,(1.81,1.54,1.03)),(.75,.38,.102,.060,(1.12,1.53,2.04))]:
                    a=rect(u0,v0,wid,hei)
                    for i in range(3):rgb[i]+=m[i]*a
                m,e=math.frexp(max(rgb));fac=m*256/max(rgb)
                row.append([*(int(min(255,c*fac)) for c in rgb),e+128])
            f.write(bytes([2,2,w>>8,w&255]))
            for i in range(4):
                for j in range(0,w,100):
                    chunk=bytes(a[i] for a in row[j:j+100]);f.write(bytes([len(chunk)])+chunk)
