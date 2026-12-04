"""Build the two fictional training tools, their editable Blender source and rigid runtime mesh library.
Run paint-gull-weapons.py first, then blender -b -P tools/author-gull-weapons.py.
Dimensions are local registration coordinates for Regz's existing hands, carousel and discharge socket.
"""
import base64, gzip, json, math, tempfile
from pathlib import Path
import bpy, bmesh
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
out = root / 'assets/gull-weapons'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
finishes=['enamel','frame','ceramic','alloy','latch','rubber','plate','slate']
swatches=[(.12,.18,.2),(.034,.05,.064),(.43,.46,.41),(.16,.19,.19),
          (.54,.33,.085),(.044,.048,.046),(.045,.068,.073),(.065,.12,.15)]
mats=[]
for i,key in enumerate(finishes):
    mat=bpy.data.materials.new('gull-weapon-'+key)
    mat.diffuse_color=(*swatches[i],1)
    mat.use_nodes=True
    bs=mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*swatches[i],1)
    bs.inputs['Roughness'].default_value=.58
    bs.inputs['Metallic'].default_value=.60 if i in (1,3) else .22
    mats.append(mat)
sets={}
def select_set(key):
    global weapon, collection, scale, origin
    weapon=key; collection=bpy.data.collections.new(key)
    bpy.context.scene.collection.children.link(collection)
    sets[key]=[]
    scale, source, target = (.90,[0,.023,2.40265],[0,.10,-3.07]) if key=='rifle' else (.78,[0,.063,3.52362],[0,.14,-3.55])
    origin=(target[0]+scale*source[0],target[1]-scale*source[1],target[2]+scale*source[2])
def point(x,y,z):
    # Inverse of weaponModels.fit followed by glTF Y-up to Blender Z-up.
    return (-(x-origin[0])/scale,(z-origin[2])/scale,(y-origin[1])/scale)
def mesh(name,verts,faces,ink,bevel):
    data=bpy.data.meshes.new(name);data.from_pydata([point(*p) for p in verts],[],faces)
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(data);bm.free()
    obj=bpy.data.objects.new(name,data);collection.objects.link(obj);data.materials.append(mats[ink])
    bpy.context.view_layer.objects.active=obj;obj.select_set(True)
    if bevel:
        b=obj.modifiers.new("Machined edge radius","BEVEL");b.width=bevel/scale;b.segments=3;b.limit_method='ANGLE';b.angle_limit=.40
        b.harden_normals=True;bpy.ops.object.modifier_apply(modifier=b.name)
    data=obj.data; data.update()
    uv=data.uv_layers.new(name='ServiceAtlas')
    # Face projections use the same oriented coordinates on adjoining coplanar panels.
    vs=[p.co for p in data.vertices]
    lo=[min(p[k] for p in vs) for k in range(3)];hi=[max(p[k] for p in vs) for k in range(3)]
    for face in data.polygons:
        normal=face.normal
        axis=max(range(3),key=lambda k:abs(normal[k]))
        a,b=((1,2),(0,2),(1,0))[axis]
        for li in face.loop_indices:
            v=vs[data.loops[li].vertex_index]
            s=(v[a]-lo[a])/max(hi[a]-lo[a],.0001)
            t=(v[b]-lo[b])/max(hi[b]-lo[b],.0001)
            if axis==0 and normal.x<0:s=1-s
            uv.data[li].uv=((ink%4+.045+.91*s)/4,(1-ink//4+.045+.91*t)/2)
    weighted=obj.modifiers.new("Panel normals","WEIGHTED_NORMAL");weighted.keep_sharp=True
    bpy.ops.object.modifier_apply(modifier=weighted.name)
    sets[weapon].append(obj);obj.select_set(False)
    return obj
def station(name,rings,ink=0,bevel=.014):
    verts=[]
    for z,x,y,w,h in rings:
        # A folded, eight-section cross profile whose depth can taper at each station.
        for u,v in [(-.72,-1),(.72,-1),(1,-.58),(1,.62),(.65,1),(-.66,1),(-1,.62),(-1,-.58)]:
            verts.append((x+w*u/2,y+h*v/2,z))
    faces=[tuple(reversed(range(8))),tuple(range(len(verts)-8,len(verts)))]
    for s in range(len(rings)-1):
        for i in range(8):faces.append((8*s+i,8*s+(i+1)%8,8*(s+1)+(i+1)%8,8*(s+1)+i))
    return mesh(name,verts,faces,ink,bevel)
def ring(name,x,y,z0,z1,outer0,outer1,inner0,inner1,ink=3,n=32,bevel=.009):
    verts=[];faces=[]
    for z,rad in [(z0,outer0),(z1,outer1),(z1,inner1),(z0,inner0)]:
        for i in range(n):
            a=2*math.pi*i/n;verts.append((x+rad*math.cos(a),y+rad*math.sin(a),z))
    for j in range(4):
        for i in range(n):faces.append((j*n+i,j*n+(i+1)%n,((j+1)%4)*n+(i+1)%n,((j+1)%4)*n+i))
    return mesh(name,verts,faces,ink,bevel)
def cheek(name,side,x,depth,zy,ink=0,bevel=.012):
    verts=[(side*(x+offset),y,z) for offset in (0,depth) for z,y in zy]
    n=len(zy);faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    for i in range(n):faces.append((i,(i+1)%n,n+(i+1)%n,n+i))
    return mesh(name,verts,faces,ink,bevel)
def frame_leg(name,side,x,z,y,dz,dy,wide,ink):
    span=(dz*dz+dy*dy)**.5
    p=(dy/span*wide*.5,-dz/span*wide*.5)
    return cheek(name,side,x,.054,[(z+p[0],y+p[1]),(z-p[0],y-p[1]),(z+dz-p[0],y+dy-p[1]),(z+dz+p[0],y+dy+p[1])],ink,.009)
select_set('rifle')
station('光束步枪机匣',[(-2.36,0,.16,.32,.26),(-1.96,0,.18,.49,.47),(-1.52,0,.20,.59,.55),(-.37,0,.20,.55,.53),(-.04,0,.16,.37,.35)],1,.028)
ring('Collimator sleeve',0,.10,-2.99,-1.86,.13,.19,.091,.09,3)
ring('训练步枪束口 耐热唇口',0,.10,-3.07,-3.015,.161,.161,.104,.103,2,32,.003)
ring('Outlet seat',0,.10,-3.02,-2.83,.158,.155,.103,.096,1)
for s in [-1,1]:
    side='L' if s<0 else 'R'
    cheek('Emitter cheek '+side,s,.13,.105,[(-3.02,.17),(-2.84,.28),(-1.91,.39),(-1.72,.27),(-1.93,.07),(-2.71,.07),(-2.89,.10)],0)
    cheek('Receiver fairing '+side,s,.226,.068,[(-2.31,.25),(-1.92,.45),(-.94,.51),(-.27,.39),(-.14,.16),(-.47,.05),(-1.65,.06),(-1.91,.18)],2,.022)
    cheek('Receiver access '+side,s,.292,.03,[(-1.65,.31),(-1.54,.412),(-.71,.417),(-.53,.32),(-.70,.14),(-1.52,.14)],7)
    cheek('Inspection plate '+side,s,.322,.006,[(-1.43,.175),(-1.43,.353),(-.989,.353),(-.989,.175)],6,.002)
    for j in range(3):
        frame_leg('Coolant spine '+side+str(j),s,.14,-2.79+.20*j,.092,.078,-.13,.076,3)
# This interchangeable cell travels beside the chest. Reuse its keyed body envelope
# so opposing rays keep their existing clearance through the carousel.
existing=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(root/'assets/Blender资产/武装与挂架/光束步枪.glb'))
imported=set(bpy.data.objects)-existing
cell=next(n for n in imported if n.name.startswith('下方能源盒') and n.type=='MESH')
coords=[]
for vertex in cell.data.vertices:
    x,ny,y=cell.matrix_world@vertex.co
    coords.append((origin[0]-scale*x,origin[1]+scale*y,origin[2]+scale*ny))
polys=[tuple(face.vertices) for face in cell.data.polygons]
for n in imported:bpy.data.objects.remove(n,do_unlink=True)
mesh('下方能源盒',coords,polys,7,0)
cheek('能源盒橙色释放扣',-1,.207,.039,[(-.69,-.19),(-.62,-.15),(-.46,-.17),(-.49,-.26),(-.63,-.30)],4,.009)
station('Receiver upper rail',[(-1.88,0,.45,.19,.052),(-1.63,0,.494,.20,.083),(-.63,0,.497,.20,.082),(-.39,0,.454,.18,.049)],3)
station('Indication hood',[(-1.59,.015,.52,.25,.105),(-1.46,.015,.55,.26,.15),(-1.07,.015,.54,.24,.14),(-.94,.015,.508,.20,.06)],1)
station('Aiming glass',[(-1.596,.014,.522,.137,.056),(-1.58,.014,.522,.137,.056)],7,.003)
# A forked right-hand connection leaves clear open space above the receiver.
for s,x in [(-1,.34),(1,.018)]:
    frame_leg('Rifle carrying yoke '+str(s),s,x,-.28,.31,.66,.36,.125,1)
# Brace the existing off-axis shoulder-pad datum with an open fork. The cutout
# is real at oblique views and leaves the charging carousel unobstructed.
station('Recoil isolation spine',[(.04,.13,.39,.17,.23),(.37,.20,.49,.20,.24),(.90,.32,.535,.23,.19),(1.66,.37,.53,.235,.17),(2.17,.37,.46,.25,.19)],1,.021)
station('Return brace',[(.28,.16,.39,.145,.11),(.66,.28,.302,.15,.12),(1.40,.37,.312,.16,.125),(1.98,.37,.379,.23,.13),(2.22,.37,.423,.25,.15)],7,.016)
station('Pad carriage',[(1.94,.37,.432,.205,.205),(2.135,.37,.41,.27,.265),(2.26,.37,.40,.27,.30)],3,.018)
station('Carrier suspension bush',[(.50,.25,.42,.192,.245),(.58,.26,.42,.19,.27),(.67,.28,.415,.185,.26)],5,.014)
station('Rifle yoke lock',[(.22,-.22,.65,.47,.12),(.48,-.22,.68,.48,.14)],5)
select_set('bazooka')
ring('Front heat conduit',0,.14,-3.46,-1.25,.238,.25,.155,.15,1,40)
ring('训练弹前口 耐热唇口',0,.14,-3.55,-3.483,.284,.284,.190,.188,3,40,.003)
ring('Insulated outlet',0,.14,-3.487,-3.16,.274,.288,.19,.179,2,40,.01)
ring('Outer tube liner',0,.14,-3.12,-1.71,.247,.266,.180,.18,7,40,.012)
for s in [-1,1]:
    side='L' if s<0 else 'R'
    cheek('Thermal cheek '+side,s,.19,.081,[(-3.16,.29),(-2.96,.40),(-2.03,.42),(-1.84,.33),(-2.02,.245),(-2.68,.23),(-2.93,.16),(-3.14,.17)],2,.014)
    cheek('Hinged service door '+side,s,.282,.079,[(-1.99,.18),(-1.76,.41),(-1.22,.51),(-.43,.45),(-.205,.28),(-.29,.028),(-.52,-.063),(-1.46,-.06),(-1.74,.025)],0,.025)
    cheek('Cartridge access inset '+side,s,.36,.022,[(-1.64,.14),(-1.52,.33),(-.77,.356),(-.584,.20),(-.72,.032),(-1.53,.038)],1)
    cheek('Cartridge service plate '+side,s,.382,.008,[(-1.458,.081),(-1.458,.275),(-1.034,.275),(-1.034,.081)],6,.002)
    frame_leg('Cartridge door latch '+side,s,.38,-.73,.14,.18,.088,.069,4)
    frame_leg('Shoulder yoke '+side,s,.16,-.35,.31,.71,.35,.132,1)
station('Cartridge casing',[(-1.98,0,.17,.43,.43),(-1.67,0,.21,.64,.58),(-.70,0,.21,.67,.66),(-.24,0,.20,.59,.58),(.13,0,.15,.45,.43)],1,.035)
station('Dorsal latch rail',[(-1.74,0,.475,.24,.08),(-1.31,0,.534,.29,.105),(-.60,0,.541,.28,.10),(-.34,0,.49,.22,.07)],3,.015)
ring('Front coupling',0,.14,-1.91,-1.80,.295,.297,.239,.239,3)
ring('Ready band',0,.14,-2.94,-2.86,.253,.254,.242,.242,4,40,.003)
# The rear pressure casing replaces the featureless old rod; the shoulder saddle remains the grip datum.
ring('Aft equipment shroud',0,.14,.065,2.67,.235,.235,.185,.185,0,36)
ring('Aft isolation sleeve',0,.14,2.59,3.12,.25,.27,.183,.19,5,40)
ring('Rear exit collar',0,.14,3.10,3.17,.27,.268,.195,.196,3,40)
for z in [.54,1.92]:
    ring('Shroud clamp '+str(z),0,.14,z,z+.084,.251,.251,.225,.225,3)
for side in [-1,1]:
    cheek('Rear saddle side '+str(side),side,.154,.067,[(1.98,.16),(2.12,.29),(2.63,.255),(2.94,.174),(2.94,-.035),(2.66,-.116),(2.22,-.061)],7,.019)
    cheek('Twin service spine '+str(side),side,.175,.046,[(.47,.17),(.58,.256),(1.68,.254),(1.825,.174),(1.68,.137),(.64,.132)],2,.012)
station('Launcher yoke seat',[(.24,-.22,.66,.46,.12),(.49,-.22,.68,.48,.14)],5)
# Assemble the small material library in the editable source. Runtime keeps rigid skin separate from its three shared images.
images={}
for file in ['color','orm','normal']:
    img=bpy.data.images.load(str(out/(file+'.png')));images[file]=img
    img.filepath='//'+file+'.png'
    if file!='color':img.colorspace_settings.name='Non-Color'
for mat in mats:
    nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF')
    def image_node(key):
        n=nt.nodes.new('ShaderNodeTexImage');n.image=images[key];return n
    col=image_node('color');col.location=(-690,250)
    orm=image_node('orm');orm.location=(-690,0)
    normal=image_node('normal');normal.location=(-690,-270)
    split=nt.nodes.new('ShaderNodeSeparateColor');split.location=(-370,0)
    bump=nt.nodes.new('ShaderNodeNormalMap');bump.location=(-370,-270);bump.inputs['Strength'].default_value=.6
    nt.links.new(col.outputs['Color'],bs.inputs['Base Color'])
    nt.links.new(orm.outputs['Color'],split.inputs['Color'])
    nt.links.new(split.outputs['Green'],bs.inputs['Roughness']);nt.links.new(split.outputs['Blue'],bs.inputs['Metallic'])
    nt.links.new(normal.outputs['Color'],bump.inputs['Color']);nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
first=bpy.context.view_layer
first.name='Rifle'
second=bpy.context.scene.view_layers.new('Launcher')
second.layer_collection.children['rifle'].exclude=True
first.layer_collection.children['bazooka'].exclude=True
bpy.ops.wm.save_as_mainfile(filepath=str(out/'service-weapons.blend'),compress=True,relative_remap=False)
first.layer_collection.children['bazooka'].exclude=False
for mat in mats:
    nt=mat.node_tree
    for node in list(nt.nodes):
        if node.type not in ('BSDF_PRINCIPLED','OUTPUT_MATERIAL'):nt.nodes.remove(node)
encoded={}
with tempfile.TemporaryDirectory() as temp:
    for key,parts in sets.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:obj.select_set(True)
        dest=Path(temp)/(key+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',use_selection=True,export_texcoords=True,export_tangents=False,export_yup=True)
        encoded[key]=base64.b64encode(gzip.compress(dest.read_bytes(),mtime=0)).decode()
(root/'src/generated/gullWeaponSkin.js').write_text('// Rigid Blender surfaces. Regenerate with tools/author-gull-weapons.py.\nexport default '+json.dumps(encoded,separators=(',',':'))+';\n')
