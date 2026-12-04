import * as T from 'three';

function enamel(name,color,metalness,roughness){
  return new T.MeshStandardMaterial({name,color,metalness,roughness});
}
const finishes={
  slate:enamel('Fleet | blue grey enamel',0x536978,.29,.54),
  light:enamel('Fleet | ceramic face',0xbfc8c4,.16,.62),
  iron:enamel('Fleet | phosphate chassis',0x27373d,.65,.49),
  edge:enamel('Fleet | machined edge',0x819497,.72,.42),
  clay:enamel('Interceptor | oxide enamel',0x9e573e,.25,.59),
  ochre:enamel('Fleet | service ochre',0xe0aa57,.16,.49),
  lens:new T.MeshStandardMaterial({name:'Fleet | optical glass',color:0x2e605c,roughness:.23,metalness:.35,emissive:0x17413c,emissiveIntensity:.55}),
};
function mount(parent,name,geo,finish,at){
  const mesh=new T.Mesh(geo,finishes[finish]);
  mesh.name=name;
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}
// Stations specify height, half width and fore/aft extents in the mount's own frame.
// Clipped corners leave the side rams free and provide a real shoulder for each cover.
const labelsByPart=[
  ['Forward greave','gull-shin'],['Dorsal docking shoe','gull-toe'],
  ['Shin service cover','interceptor-shin'],['Interceptor outer pauldron','interceptor-shoulder'],
  ['Pressurised survey housing','survey-chest'],['Calf propulsion fairing','survey-shin'],
  ['Survey mast root','survey-mast'],['Survey engine saddle','survey-pack']
];
const marked=new Map();
function paintedFront(mesh,stations,key){
  if(!marked.has(key)){
    marked.set(key,new T.MeshStandardMaterial({name:'fleet-stencil-'+key,color:0xffffff,metalness:.28,roughness:.57}));
  }
  const xyz=[],uv=[];
  const bottom=stations[0][0],height=stations.at(-1)[0]-bottom;
  for(let i=0;i<stations.length-1;i++){
    const [y,w,z]=stations[i],[Y,W,Z]=stations[i+1];
    const v=(y-bottom)/height,V=(Y-bottom)/height;
    for(const [x,a,b,u,t] of [[-.69*w,y,z,0,v],[-.69*W,Y,Z,0,V],[.69*w,y,z,1,v],[.69*w,y,z,1,v],[-.69*W,Y,Z,0,V],[.69*W,Y,Z,1,V]]){
      xyz.push(x,a,b);uv.push(u,t);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const panel=new T.Mesh(g,marked.get(key));panel.name=mesh.name+' | stencil';panel.userData={...mesh.userData};mesh.add(panel);
}
function fairing(parent,name,at,stations,finish,part){
  const livery=labelsByPart.find(([prefix])=>name.startsWith(prefix))?.[1];
  const pts=[],index=[];
  for(const [y,w,front,back] of stations){
    const depth=back-front,a=front+.19*depth,b=back-.18*depth;
    for(const [x,z] of [[-.69*w,front],[.69*w,front],[w,a],[w,b],[.70*w,back],[-.70*w,back],[-w,b],[-w,a]])pts.push(x,y,z);
  }
  for(let r=0;r<stations.length-1;r++)for(let i=0;i<8;i++){
    if(livery && i===0)continue;
    const a=r*8+i,b=r*8+(i+1)%8;
    index.push(a,a+8,b,b,a+8,b+8);
  }
  const last=(stations.length-1)*8;
  for(let i=1;i<7;i++)index.push(0,i,i+1,last,last+i+1,last+i);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(index);
  const facets=geo.toNonIndexed();facets.computeVertexNormals();geo.dispose();
  const mesh=mount(parent,name,facets,finish,at);
  if(part)mesh.userData.combatPart=part;
  if(livery)paintedFront(mesh,stations,livery);
  return mesh;
}
function face(parent,name,profile,at,depth,finish,part){
  const shape=new T.Shape();
  profile.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const bevel=Math.min(.035,depth*.28);
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});
  const mesh=mount(parent,name,geo,finish,at);
  if(part)mesh.userData.combatPart=part;
  return mesh;
}
function strut(parent,a,b,r,finish,name){
  const p=new T.Vector3(...a),q=new T.Vector3(...b),delta=q.clone().sub(p);
  const m=mount(parent,name,new T.CylinderGeometry(r,r*1.12,delta.length(),12),finish,p.lerp(q,.5).toArray());
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  return m;
}
function lamp(parent,x,y,z,w,part){
  return face(parent,'Recessed service indicator',[[-w,0],[-w+.03,.07],[w,.07],[w-.03,0]],[x,y,z],.025,'ochre',part);
}

export function fitInterceptor(bones){
  const chest=bones.chest;
  // A shrouded service grille covers the old luminous core. The two removable covers
  // remain the damage pieces, and the working wrist emitter has its own clear aperture.
  face(chest,'Core access frame',[[-1.40,.10],[-1.18,.88],[-.64,1.23],[.64,1.23],[1.18,.88],[1.40,.10],[.80,-.56],[-.80,-.56]],[0,1.44,-2.07],.27,'iron','chest');
  for(let i=0;i<4;i++){
    const w=[.70,.91,1.03,.86][i];
    face(chest,'Chest heat shutter '+i,[[-w,0],[-w+.10,.13],[w,.13],[w-.12,0]],[0,1.21+i*.23,-2.18],.15,'slate','chest');
  }
  lamp(chest,0,2.38,-2.18,.23,'chest');
  for(const [side,s] of [['L',-1],['R',1]]){
    const pauldron=bones['upper_arm.'+side],leg=bones['shin.'+side];
    const sh= fairing(pauldron,'Interceptor outer pauldron',[s*.39,0,0],[[-.57,1.21,-1.13,1.05],[-.29,1.76,-1.31,1.26],[.26,1.68,-1.28,1.38],[.66,1.12,-.83,1.14]],'clay','shell');
    sh.rotation.z=-s*.12;
    face(pauldron,'Spaced shoulder edge',[[-1.09,-.06],[-.72,.19],[.98,.19],[1.12,0],[.87,-.13],[-.92,-.13]],[s*.4,-.30,-1.35],.14,'iron','shell');
    lamp(pauldron,s*.55,-.21,-1.39,.27,'shell');
    fairing(leg,'Shin service cover',[s*.10,0,0],[[-3.34,.54,-1.00,-.64],[-2.58,.95,-1.43,-.53],[-.75,1.08,-1.77,-.52],[-.25,.75,-1.58,-.58]],'slate','shell');
    strut(chest,[s*1.39,.62,-1.78],[s*1.87,2.05,-1.25],.12,'edge','Chest guard rail').userData.combatPart='chest';
  }
}

export function fitSurveyor(bones){
  const chest=bones.chest;
  fairing(chest,'Pressurised survey housing',[0,0,0],[[-.24,.73,-1.10,.69],[.13,1.23,-1.43,.88],[1.38,1.39,-1.26,1.08],[1.82,1.03,-.89,.81]],'slate','chest');
  face(chest,'Optics service door',[[-.53,-.40],[-.80,.1],[-.52,.62],[.53,.62],[.81,.10],[.53,-.40]],[0,.64,-1.48],.21,'light','chest');
  lamp(chest,0,.95,-1.53,.28,'chest');
  const head=bones.head;
  fairing(head,'Rangefinder hood',[0,0,.02],[[.12,.63,-.91,.41],[.48,.85,-1.02,.54],[.85,.67,-.83,.60]],'slate','shell');
  face(head,'Single rangefinder slit',[[-.59,0],[-.49,.16],[.56,.16],[.49,0]],[0,.40,-1.045],.035,'lens','shell');
  for(const [side,s] of [['L',-1],['R',1]]){
    const shoulder=bones['upper_arm.'+side],shin=bones['shin.'+side],foot=bones['foot.'+side];
    fairing(shoulder,'Outboard shoulder shield',[s*.18,0,0],[[-.59,.46,-.36,.35],[-.32,.73,-.58,.48],[.24,.69,-.54,.57],[.46,.41,-.33,.51]],'light','shell');
    const pack=fairing(chest,'Survey mast root '+side,[s*.83,.49,.48],[[-.15,.29,.18,1.18],[.05,.43,.14,1.28],[1.05,.46,.19,1.18],[1.40,.32,.27,.93]],'iron','drive');
    pack.rotation.z=-s*.13;
    fairing(chest,'Survey engine saddle '+side,[s*1.68,-.44,.83],[[-.47,.34,-.07,1.07],[-.27,.50,-.12,1.45],[.34,.55,-.28,1.39],[.65,.29,.10,1.13]],'slate','drive');
    // The sensor carrier clamps onto a load-spreading collar at the tank, with
    // a second pickup at the chest. The brace no longer ends on a bare silver limb.
    const collar=fairing(chest,'Survey engine mounting collar '+side,[s*1.49,-.28,.81],[[-.23,.29,-.12,.66],[-.12,.38,-.20,.77],[.15,.34,-.22,.72],[.26,.22,-.12,.55]],'iron','drive');
    collar.rotation.z=-s*.20;
    strut(chest,[s*1.03,.43,.44],[s*1.58,-.20,.94],.17,'edge','Forward engine pickup').userData.combatPart='drive';
    strut(chest,[s*.92,.55,1.12],[s*1.55,-.21,1.29],.15,'slate','Aft engine pickup').userData.combatPart='drive';
    const blade=face(chest,'Folding array blade '+side,[[-.23,-.30],[.21,-.44],[.48,.18],[.63,2.23],[.47,2.84],[-.03,2.55],[-.31,.61]],[s*1.05,1.22,1.26],.34,'slate','drive');
    blade.rotation.z=-s*.36;
    for(let i=0;i<4;i++)face(blade,'Array receiver strip '+i,[[-.22,0],[-.21,.17],[.42,.23],[.44,.05]],[.10,.58+i*.38,-.035],.032,'edge','drive');
    lamp(blade,.19,2.30,-.04,.16,'drive');
    strut(chest,[s*.60,.89,.97],[s*1.73,2.49,1.42],.09,'edge','Mast locking strut').userData.combatPart='drive';
    fairing(shin,'Calf propulsion fairing',[s*.13,0,.17],[[-2.52,.30,-.60,.36],[-1.88,.48,-.87,.54],[-.49,.55,-.94,.69],[.09,.32,-.68,.36]],'slate','shell');
    fairing(foot,'Docking shoe',[0,0,-.15],[[-.86,.51,-1.29,.78],[-.60,.64,-1.43,.80],[-.24,.46,-1.02,.53]],'iron','shell');
  }
}

export function fitGullRunningGear(root){
  for(const [side,s] of [['left',-1],['right',1]]){
    const leg=side+'Leg',arm=side+'Arm';
    const shin=root.getObjectByName(leg+'ShinPlate'),foot=root.getObjectByName(leg+'InstepShell');
    const palm=root.getObjectByName(arm+'Palm'),heel=root.getObjectByName(leg+'HeelShell');
    // A thin outside skin follows the existing ankle and shin instead of obscuring the bearings.
    fairing(shin,'Forward greave '+side,[s*.12,0,0],[[-4.92,.49,-1.07,-.68],[-4.30,.66,-1.47,-.67],[-2.09,.93,-2.05,-.67],[-1.21,.71,-2.19,-1.02],[-.94,.48,-1.93,-1.16]],'slate');
    face(shin,'Greave inspection rail',[[-.12,-1.78],[-.23,-.93],[-.13,.15],[.12,.27],[.17,-.98],[.03,-1.73]],[s*.49,-1.67,-2.13],.16,'edge');
    lamp(shin,-s*.19,-1.51,-2.21,.26);
    fairing(foot,'Dorsal docking shoe '+side,[0,0,0],[[-1.07,1.07,-3.19,-.92],[-.87,1.17,-3.06,-.83],[-.44,.91,-2.73,-.76],[-.26,.64,-1.91,-.73]],'slate');
    for(const j of [-1,1]){
      face(foot,'Toe clamp '+j,[[-.23,0],[-.22,.21],[.17,.27],[.25,.09],[.18,-.02]],[j*.66,-.99,-3.17],.25,'edge');
      strut(heel,[j*.76,-.71,.55],[j*.78,-.89,1.55],.14,'iron','Heel recoil link');
    }
    fairing(palm,'Metacarpal cover '+side,[s*.407,0,0],[[-.27,.055,-.67,-.17],[-.19,.092,-.79,-.12],[.14,.105,-.78,-.13],[.28,.047,-.67,-.16]],'slate');
  }
  const pack=root.getObjectByName('propulsionPack');
  for(const s of [-1,1]){
    fairing(pack,'Drive access spine '+s,[s*.99,.3,1.32],[[-1.39,.31,.62,1.12],[-.94,.52,.46,1.49],[.93,.48,.35,1.55],[1.44,.28,.49,1.11]],'iron');
    for(let j=0;j<5;j++)face(pack,'Exchanger lip '+j,[[-.31,0],[-.27,.075],[.29,.075],[.32,0]],[s*.99,-.44+j*.31,2.86],.11,'edge');
  }
}
