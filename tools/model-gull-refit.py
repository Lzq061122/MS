"""Author two interchangeable rigid exterior sets for the original Gull armature.
blender -b -P tools/model-gull-refit.py -- A|B
The coordinates below use the installed rigid part's metre frame, +Y up, -Z forward.
"""
import bpy, bmesh, sys, math, json
from pathlib import Path
from mathutils import Vector, Matrix
from collections import defaultdict

root = Path(__file__).resolve().parents[1] / "assets/gull-refit"
style = sys.argv[sys.argv.index("--")+1].upper()
assert style in ("A","B")
wide = style == "B"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
mat = bpy.data.materials.new("Gull | naval ceramics and anodised alloy"); mat.use_nodes=True
nodes=mat.node_tree.nodes; links=mat.node_tree.links; bs=nodes.get('Principled BSDF')
def tex(name, data=False):
    n=nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(root/name))
    if data:n.image.colorspace_settings.name='Non-Color'
    return n.outputs['Color']
links.new(tex("finish.png"),bs.inputs["Base Color"])
norm=nodes.new("ShaderNodeNormalMap");norm.inputs['Strength'].default_value=.82
links.new(tex("normal.png",True),norm.inputs['Color']);links.new(norm.outputs['Normal'],bs.inputs['Normal'])
split=nodes.new('ShaderNodeSeparateColor');links.new(tex("orm.png",True),split.inputs[0])
links.new(split.outputs[1],bs.inputs["Roughness"]);links.new(split.outputs[2],bs.inputs["Metallic"])
parts={}
def part(name,span,mirror=1):
    global label,box,sign
    label=name;box=span;sign=mirror
    parts.setdefault(name,([],[],[]))
def local(p):
    x,y,z=p
    lo,hi=box
    return (sign*(lo[0]+(x+1)*(hi[0]-lo[0])/2),-(lo[2]+(z+1)*(hi[2]-lo[2])/2),lo[1]+(y+1)*(hi[1]-lo[1])/2)
def mesh(vertices,faces,tiles):
    vs,fs,uvs=parts[label]; off=len(vs);vs.extend(map(local,vertices))
    for j,face in enumerate(faces):
        f=list(face);ps=[Vector(vertices[k]) for k in f]
        normal=(ps[1]-ps[0]).cross(ps[2]-ps[0]);axis=max(range(3),key=lambda a:abs(normal[a]))
        tile=tiles if isinstance(tiles,int) else tiles[j]
        if sign<0:f.reverse();ps.reverse()
        uv=[]
        for x,y,z in ps:
            if axis==2:u,v=(1-sign*x if sum(p.z for p in ps)<0 else 1+sign*x)*.5,(1-y)*.5
            elif axis==0:u,v=(z+1)*.5,(1-y)*.5
            else:u,v=(x+1)*.5,(1-z)*.5
            marked=axis==2 and sum(p.z for p in ps)/len(ps)<-.54 and (abs(normal.z)>.05)
            u=(tile%4+(0 if marked else 4)+.035+.93*max(0,min(1,u)))/8
            v=1-(tile//4+.035+.93*max(0,min(1,v)))/4
            uv.append((u,v))
        fs.append([off+k for k in f]);uvs.append(uv)
def loft(stations,tile,edge=None):
    # Circumferential shoulder breaks are modelled, with curved corners and a ridged centre plane.
    verts=[];faces=[];inks=[];edge=tile if edge is None else edge
    for y,x,w,f,b in stations:
        depth=b-f
        cross=[(-.52,.022),(0,0),(.52,.022),(.80,.082),(.96,.18),(1,.33),(1,.68),(.93,.84),(.70,.97),(0,1),(-.70,.97),(-.93,.84),(-1,.68),(-1,.33),(-.96,.18),(-.80,.082)]
        verts += [(x+w*a,y,f+depth*t) for a,t in cross]
    n=len(cross)
    for j in range(len(stations)-1):
        for i in range(n):
            faces.append((j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n))
            inks.append(edge if j==0 else tile)
    faces+=[tuple(range(n)),tuple(reversed(range(len(verts)-n,len(verts))))]
    mesh(verts,faces,inks+[edge,tile])
def plate(outline,front,back,tile,wall=8):
    vs=[(x,y,z) for z in (front,back) for x,y in outline];n=len(outline)
    fs=[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    mesh(vs,fs,[tile,wall]+[wall]*n)
def well(poly,z0,z1,trim,tile,slats=0):
    # A machined recess, including the deep return faces. The opening is backed by the structure.
    cx=sum(x for x,y in poly)/len(poly);cy=sum(y for x,y in poly)/len(poly)
    def ring(scale,z):
        return [(cx+(x-cx)*scale,cy+(y-cy)*scale,z) for x,y in poly]
    verts=ring(1,z0)+ring(.86,z0-.012)+ring(.76,z1)
    n=len(poly);fs=[];inks=[]
    for j,ink in [(0,trim),(1,8)]:
        for i in range(n):
            k=(i+1)%n;fs.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i));inks.append(ink)
    fs.append(tuple(range(2*n,3*n)));inks.append(tile);mesh(verts,fs,inks)
    if slats:
        y0=min(y for _,y in poly);y1=max(y for _,y in poly)
        for j in range(slats):
            y=cy+(y0+(j+1)*(y1-y0)/(slats+1)-cy)*.74
            crosses=[]
            for (a,b),(c,d) in zip(poly,poly[1:]+poly[:1]):
                if min(b,d)<=y<max(b,d):crosses.append(a+(c-a)*(y-b)/(d-b))
            if len(crosses)<2:continue
            a=cx+(min(crosses)-cx)*.73;b=cx+(max(crosses)-cx)*.73
            mesh([(a,y,z0+.045),(b,y,z0+.045),(b-.03,y+.048,z1-.015),(a+.03,y+.048,z1-.015)],[(0,1,2,3)],9)
def rib(x,y,w,h,z,t=9):
    plate([(x-w,y-h*.6),(x-w*.78,y-h),(x+w,y-h),(x+w,y+h*.6),(x+w*.78,y+h),(x-w,y+h)],z,z+.07,t)
def shoulder(side,s):
    part(side+'ArmShoulderGuard',((-.66,-1.35,-1.35),(1.64 if not wide else 2.18,1.32,1.18)),s)
    if not wide:
        loft([(-.92,.19,.50,-.48,.50),(-.69,.19,.73,-.73,.69),(-.13,.10,.89,-.87,.77),(.54,-.03,.94,-.92,.86),(.83,-.13,.78,-.77,.68),(.97,-.17,.52,-.55,.44)],0,8)
        plate([(-.83,.28),(-.50,.66),(.58,.61),(.88,.24),(.76,-.06),(.36,.16),(-.40,.13)],-.97,-.80,0)
        loft([(.38,-.03,.92,-.82,.76),(.48,-.08,.96,-.81,.80),(.70,-.13,.83,-.69,.71),(.85,-.18,.62,-.56,.50)],0,9)
        well([(-.37,.02),(.37,.03),(.59,-.11),(.43,-.33),(-.27,-.31),(-.45,-.17)],-.91,-.80,9,11,2)
    else:
        loft([(-.99,-.19,.34,-.34,.41),(-.50,.05,.65,-.77,.78),(.38,.05,.97,-.97,.83),(.62,-.01,.99,-.88,.92),(.81,-.21,.68,-.40,.69)],1,8)
        plate([(-.8,.45),(-.48,.70),(.40,.69),(.97,.39),(.55,.16),(-.31,.14)],-.92,-.7,10)
def leg(side,s):
    part(side+'LegThighPlate',((-.69,-2.67,-1.05),(1.17,.12,.98)),s)
    loft([(-.98,.10,.51,-.55,.51),(-.67,.14,.69,-.84,.70),(.14,.10,.91,-.94,.83),(.64,-.05,.92,-.83,.76),(.94,-.14,.61,-.50,.53)],0 if not wide else 7,8)
    well([(-.79,-.05),(-.58,.46),(-.30,.54),(-.33,.02),(-.61,-.36),(-.77,-.26)],-.88,-.78,9,11)
    part(side+'LegKneeAbutment',((-.54,-2.10,-1.89),(.53,.48,-.06)),s)
    loft([(-.93,.01,.30,-.43,.28),(-.45,.03,.67,-.84,.62),(.12,.04,.92,-.96,.71),(.66,.02,.81,-.83,.76),(.96,-.01,.42,-.46,.39)],13,8)
    part(side+'LegShinPlate',((-.96,-5.83,-2.20),(1.47 if not wide else 1.06,-.83,1.01)),s)
    loft([(-.96,.14,.56,-.48,.69),(-.82,.17,.72,-.65,.80),(-.34,.14,.83,-.74,.91),(.21,.04,.93,-.87,.84),(.62,-.12,.75,-.94,.57),(.91,-.22,.49,-.85,.25)],3 if not wide else 1,8)
    poly=[(.12,.43),(.42,.56),(.61,.30),(.68,-.16),(.54,-.56),(.32,-.66),(.17,-.25)]
    well(poly,-.89,-.77,9,11,5)
    part(side+'LegShinSideGuard',((.89,-4.04,-1.70),(1.48,-2.11,-.83)),s)
    loft([(-.91,0,.49,-.48,.44),(-.59,0,.81,-.78,.71),(.41,0,.88,-.76,.78),(.86,0,.50,-.55,.51)],1,8)
    part(side+'LegInstepShell',((-1.17,-1.07,-3.19),(1.19,.17,.46)),s)
    # A bridging arch leaves a physical slot between the two docking jaws.
    loft([(-.98,0,.71,-.86,.80),(-.76,0,.80,-.84,.85),(-.25,0,.58,-.50,.67),(.51,0,.45,-.18,.53),(.90,0,.35,.05,.40)],8,8)
    for rail in (-1,1):
        rr=.38 if not wide else .31
        loft([(-.95,rail*.52,rr,-1,.63),(-.75,rail*.55,rr+.04,-.98,.75),(-.43,rail*.54,rr,-.83,.67),(.15,rail*.42,rr*.90,-.35,.61),(.57,rail*.38,rr*.65,-.02,.43)],6 if not wide else 4,9)
    plate([(-.22,.16),(-.14,.41),(.14,.39),(.21,.03),(.10,-.30),(-.14,-.31)],-.48,-.39,10)
    # Two recessed toe guides with lock windows; the underside and heel shock are retained.
    for x in (-.54,.54):
        rib(x,-.71,.19,.09,-.985,9)
    part(side+'LegHeelShell',((-1.02,-1.07,.31),(1.04,-.29,1.58)),s)
    loft([(-1,0,.86,-.65,.86),(-.63,0,.98,-.77,.93),(.18,0,.87,-.91,.72),(.92,-.02,.50,-.72,.38)],7,8)
def upper_limb(side,s):
    part(side+'ArmUpperGuard',((-.57,-2.27,-2.10),(.57,-.43,-.34)),s)
    loft([(-.98,0,.48,-.96,-.10),(-.62,.02,.77,-.98,.16),(.18,.03,.92,-.66,.65),(.70,0,.75,-.10,.91),(.96,-.03,.48,.18,.75)],9 if not wide else 7,8)
    part(side+'ArmForearmShield',((-1.13,-1.12,-2.80),(.61,.46,-.16)),s)
    # Armour runs along the ulna; side walls taper as they approach the working wrist.
    loft([(-.94,-.30,.35,-.93,-.15),(-.53,-.21,.67,-.99,.31),(.12,.02,.94,-.86,.87),(.57,.11,.82,-.34,.91),(.94,.19,.50,-.09,.66)],5,8)
    part(side+'ArmForearmShield • bone',((-1.13,-1.12,-2.80),(.61,.46,-.16)),s)
    plate([(-.72,-.44),(-.59,.12),(-.21,.22),(.22,.07),(.26,-.30),(-.04,-.53),(-.52,-.61)],-.91,-.84,9)
def torso(prefix,s):
    part(prefix+'ChestCheek',((.53,-.39,-1.88),(2.20 if not wide else 2.43,1.68,.13)),s)
    loft([(-.94,-.20,.50,-.59,.58),(-.65,-.06,.78,-.75,.69),(.26,.05,.96,-.70,.86),(.69,.05,.89,-.43,.75),(.96,-.10,.63,-.16,.57)],1 if not wide else 0,8)
    aperture=[(-.78,.16),(-.38,.58),(.66,.70),(.87,.45),(.66,-.08),(-.34,-.42),(-.75,-.24)]
    well(aperture,-.96,-.77,4,11,5)
    part(prefix+'ChestCheek • blue_hi',((.53,-.39,-1.88),(2.20 if not wide else 2.43,1.68,.13)),s)
    plate([(-.90,.31),(-.61,.84),(.42,1.00),(.91,.74),(.76,.62),(-.35,.53)],-.93,-.64,1 if not wide else 13)
    part(prefix+'AbdomenGuard',((.57,-1.51,-1.76),(1.95,.13,-.52)),s)
    loft([(-.99,-.20,.59,-.40,.49),(-.63,-.09,.82,-.78,.73),(.43,.10,.86,-.90,.80),(.86,.04,.70,-.55,.63)],7,8)
    part(prefix+'HipApron',((.48,-4.02,-1.83),(1.75,-2.04,-.23)),s)
    loft([(-.97,.18,.62,-.73,.40),(-.71,.20,.81,-.88,.55),(.22,.00,.88,-.68,.83),(.71,-.11,.75,-.37,.84),(.93,-.13,.53,-.18,.68)],0 if not wide else 4,8)
    part(prefix+'FlankApron',((1.39,-3.76,-.34),(2.37,-2.10,1.22)),s)
    loft([(-.98,.23,.59,-.57,.48),(-.64,.21,.82,-.78,.82),(.44,-.09,.88,-.89,.84),(.92,-.20,.59,-.54,.61)],7,8)
    part(prefix+'DriveCover',((.38,-2.04,1.13),(2.25,-.08,2.73)),s)
    loft([(-.94,0,.71,-.61,.76),(-.60,.05,.93,-.80,.91),(.39,.02,.95,-.69,.95),(.91,-.08,.63,-.54,.66)],4 if not wide else 11,8)
    part(prefix+'DriveCover • blue',((.38,-2.04,1.13),(2.25,-.08,2.73)),s)
    plate([(-.72,-.58),(-.72,.40),(-.39,.68),(.49,.65),(.79,.26),(.68,-.52),(.31,-.68)],.92,.98,14)
    part(prefix+'DriveCassette',((.4,-1.2,.78),(1.87,1.58,1.88)),s)
    loft([(-.99,.04,.69,-.56,.71),(-.69,.09,.88,-.71,.91),(.38,.04,.91,-.79,.93),(.84,-.12,.79,-.61,.65),(.97,-.14,.48,-.33,.39)],4 if not wide else 14,8)
for side,prefix,s in [('left','port',-1),('right','starboard',1)]:
    shoulder(side,s);leg(side,s);upper_limb(side,s);torso(prefix,s)
part('ventralAccessHatch',((-.64,-1.46,-2.10),(.64,1.31,-.69)))
loft([(-.98,0,.47,-.69,.62),(-.71,0,.69,-.94,.74),(.30,0,.89,-.82,.85),(.66,0,.81,-.54,.78),(.96,0,.56,-.25,.57)],2 if not wide else 1,8)
well([(-.4,-.32),(.4,-.32),(.45,-.54),(.23,-.69),(-.27,-.69),(-.46,-.52)],-.962,-.88,10,11)
part('sensorHood • bone',((-1.0,2.05,-.89),(1,3.99,1.47)))
# Brow and two flared cheek returns surround the original working optical path.
loft([(.03,0,.54,-.28,.64),(.20,0,.84,-.66,.81),(.33,.01,.88,-.77,.84),(.56,0,.71,-.50,.78),(.80,0,.42,-.22,.51)],12 if not wide else 4,8)
# Central raised crown, optical rain hood and cheek recesses give the head a forward read.
loft([(.30,0,.31,-.91,.58),(.42,0,.37,-.98,.67),(.64,0,.30,-.89,.47),(.96,0,.18,-.53,.30)],4,8)
plate([(-.32,.40),(-.29,.62),(-.14,.74),(.18,.72),(.33,.59),(.32,.41)],-.985,-.77,8)
well([(-.22,.48),(-.19,.61),(-.12,.65),(.14,.65),(.21,.57),(.18,.47)],-1.0,-.97,9,11)
plate([(-.88,.24),(-.62,.30),(0,.18),(.64,.30),(.89,.24),(.69,.085),(0,.035),(-.67,.09)],-.88,-.62,4)
for s in (-1,1):
    plate([(s*.48,.11),(s*.88,.27),(s*.97,-.07),(s*.79,-.46),(s*.53,-.71),(s*.46,-.37)],-.68,-.13,12)
    well([(s*.62,-.14),(s*.86,.02),(s*.88,-.13),(s*.63,-.45)],-.70,-.67,9,11,2)
plate([(-.37,-.42),(-.26,-.67),(0,-.85),(.26,-.67),(.37,-.42),(.22,-.36),(-.22,-.36)],-.72,-.35,4)
part('frontKeel',((-.46,-4.27,-1.92),(.46,-2.0,-.85)))
loft([(-.99,0,.31,-.38,.33),(-.56,0,.72,-.79,.64),(.27,0,.93,-.92,.80),(.94,0,.61,-.53,.60)],1,8)
if wide:
    # The fast tender carries a longitudinal heat sail braced into each drive cassette,
    # with narrower greaves to clear the paired rail and a broader rescue yoke.
    for prefix,s in [('port',-1),('starboard',1)]:
        part(prefix+'DriveCassette',((.56,-1.03,.98),(2.12,2.62,2.49)),s)
        loft([(-.98,.0,.39,-.58,.42),(-.55,.13,.56,-.52,.77),(.43,-.09,.51,-.02,.99),(.97,-.19,.25,.35,.80)],7,8)
        part(prefix+'ChestCheek',((.54,-.29,-1.88),(2.52,1.83,.08)),s)
        plate([(-.81,.18),(-.15,.76),(.78,.92),(.97,.66),(.23,.25),(-.48,-.06)],-.99,-.85,0)

for name,(verts,faces,uvs) in parts.items():
    data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update();data.materials.append(mat)
    uv=data.uv_layers.new(name='Service sheet')
    for poly,coords in zip(data.polygons,uvs):
        for ix,pair in zip(poly.loop_indices,coords):uv.data[ix].uv=pair
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
    bevel=obj.modifiers.new('Rolled tool edges','BEVEL');bevel.width=.024 if 'Hood' not in name else .016;bevel.segments=3;bevel.limit_method='ANGLE';bevel.angle_limit=math.radians(22);bevel.harden_normals=True
    weighted=obj.modifiers.new('Weighted production normals','WEIGHTED_NORMAL');weighted.keep_sharp=True
    obj.modifiers.new('Stable render tangents','TRIANGULATE')
    for f in data.polygons:f.use_smooth=True
if wide:
    from runpy import run_path
    donor=sys.argv[sys.argv.index("--")+2]
    run_path(str(Path(__file__).with_name("fit-ronin-plating.py")))["fit_donor"](donor)
# Save a fitted, editable authoring scene in the same held-rifle pose as the game.
mounts=json.loads((root/'mounts.json').read_text('utf8'))
axis=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
from runpy import run_path
run_path(str(Path(__file__).with_name('cut-gull-clearance.py')))['cut_installed_clearance'](root,mounts,compact=wide)
for obj in bpy.context.scene.objects:
    obj.matrix_world=axis @ Matrix(mounts[obj.name]) @ axis.inverted()
for im in bpy.data.images:
    if im.source=="FILE":
        if not im.packed_file:im.pack()
        im.filepath="//"+(Path(im.filepath).name or im.name+".png")
bpy.ops.wm.save_as_mainfile(filepath=str(root/('Gull-'+style+'.blend')),compress=True)
for obj in bpy.context.scene.objects:obj.matrix_world=Matrix.Identity(4)
bpy.ops.export_scene.gltf(filepath=str(root/('Gull-'+style+'.glb')),export_format='GLB',export_apply=True,export_texcoords=True,export_normals=True,export_tangents=True,export_yup=True)
