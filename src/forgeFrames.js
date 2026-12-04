import * as T from 'three';
import {NozzleArray} from './nozzles.js';
import atlas from './generated/forge-atlas.json' with {type:'json'};
import aether from './generated/forge-aether.json' with {type:'json'};

const datasets={atlas,aether};
const cache=new Map();
const vector=xyz=>new T.Vector3().fromArray(xyz);
const axis=new T.Vector3(0,0,1);
function decode(value,Type){
  const bytes=Uint8Array.from(atob(value),char=>char.charCodeAt(0));
  return new Type(bytes.buffer);
}
function panels(key){
  if(cache.has(key))return cache.get(key);
  const list=datasets[key].sections.map(s=>{
    const attributes=new T.InterleavedBuffer(decode(s.verts,Float32Array),8);
    const geometry=new T.BufferGeometry();
    for(const [name,length,offset] of [['position',3,0],['normal',3,3],['uv',2,6]]){
      // The native exporter also consumes conventional, non-interleaved buffers.
      const attr=new T.InterleavedBufferAttribute(attributes,length,offset);
      const data=new Float32Array(attr.count*length);
      for(let i=0;i<attr.count;i++)for(let j=0;j<length;j++)data[i*length+j]=attributes.array[i*8+offset+j];
      geometry.setAttribute(name,new T.BufferAttribute(data,length));
    }
    geometry.setIndex(new T.BufferAttribute(decode(s.indices,Uint16Array),1));
    geometry.computeBoundingBox();
    return {...s,geometry};
  });
  cache.set(key,list);return list;
}
function parentBone(bone){
  if(bone==='root')return null;
  if(bone==='pelvis')return 'root';
  if(bone==='chest')return 'pelvis';
  if(bone==='head')return 'chest';
  const [name,side]=bone.split('.');
  const parent={shoulder:'chest',upper_arm:'shoulder',forearm:'upper_arm',hand:'forearm',thigh:'pelvis',shin:'thigh',foot:'shin'}[name];
  return ['pelvis','chest'].includes(parent)?parent:parent+'.'+side;
}
const chassisPaint=new T.MeshStandardMaterial({name:'ceramic fastener',color:0x44525b,metalness:.72,roughness:.35});
const nozzlePaint=new T.MeshStandardMaterial({name:'refractory bell',color:0x32383b,metalness:.82,roughness:.48});
const amber=new T.MeshStandardMaterial({name:'status amber',color:0xe9ab58,emissive:0xff891e,emissiveIntensity:.65});
function put(parent,geom,mat,xyz,name){
  const mesh=new T.Mesh(geom,mat);mesh.position.fromArray(xyz);mesh.name=name;parent.add(mesh);return mesh;
}
function cylinder(parent,p0,p1,r0,r1,mat,name){
  const start=vector(p0),end=vector(p1),along=end.clone().sub(start);
  const geom=new T.CylinderGeometry(r1,r0,along.length(),20);
  const mesh=put(parent,geom,mat,start.lerp(end,.5).toArray(),name);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),along.normalize());return mesh;
}
export function createForgeFrame(key){
  const spec=datasets[key],root=new T.Group(),bones={},materials=spec.materials.map((c,i)=>{
    const mat=new T.MeshStandardMaterial({name:'forge-'+key+'-'+i,color:new T.Color(...c.slice(0,3)),metalness:.60,roughness:.55});return mat;
  });
  root.name=key==='atlas'?'Opponent ms':'Wing scout';
  for(const bone of Object.keys(spec.pivots)){
    const node=new T.Group();node.name=({'hand.R':'rightArm wrist','forearm.R':'rightArm elbow','hand.L':'leftArm wrist','forearm.L':'leftArm elbow'})[bone]??('rig '+bone);bones[bone]=node;
    const parent=parentBone(bone);
    node.position.copy(vector(spec.pivots[bone]));
    if(parent)node.position.sub(vector(spec.pivots[parent]));
  }
  for(const [name,node] of Object.entries(bones))(bones[parentBone(name)]??root).add(node);
  const hands=new T.Box3();
  for(const p of panels(key)){
    const mesh=new T.Mesh(p.geometry,materials[p.material]);
    mesh.name='panel '+p.bone+' '+p.material;
    if(p.material!==0 && ['shoulder.R','shoulder.L','forearm.R','forearm.L'].includes(p.bone)){
      mesh.userData.breakaway_panel=true;
    }
    const chest=p.bone==='chest';
    mesh.userData.combatPart=chest?'chest':p.bone==='hand.R'||p.bone==='forearm.R'?'wrist':'shell';
    if(chest&&p.material===0)mesh.name='驾驶胸舱中央检修舌';
    if(p.bone==='hand.R')hands.union(p.geometry.boundingBox);
    bones[p.bone].add(mesh);
  }
  // Atlas carries the practice optic above the knuckles. Seat its rear in
  // the rotating wrist boss and keep its aperture level with the gauntlet tip.
  const wrist=bones['hand.R'],center=hands.getCenter(new T.Vector3());
  const port=key==='atlas'?[0,hands.max.y*.65,hands.min.z]:[center.x,center.y,hands.min.z-.48];
  const seatZ=key==='atlas'?-.26:hands.min.z+.18;
  cylinder(wrist,[port[0],port[1],seatZ],port,.21,.17,chassisPaint,'Wrist emitter housing');
  const lens=new T.Group();lens.name='tagLens';lens.position.fromArray(port);wrist.add(lens);
  put(lens,new T.CylinderGeometry(.134,.134,.028,20).rotateX(Math.PI/2),amber,[0,0,-.014],'Emission glass');
  const back=key==='atlas'?[[1.75,.35,1.18],[-1.75,.35,1.18]]:[[1.82,1.9,.76],[-1.82,1.9,.76]];
  const plumes=[];
  for(const [x,y,z] of back){
    const shroud=cylinder(root,[x,y,z-.15],[x,y,z+1.04],.45,.52,nozzlePaint,'背包推进匣');
    shroud.userData.combatPart='drive';
    const rim=put(root,new T.TorusGeometry(.46,.073,8,24),chassisPaint,[x,y,z+1.03],'主推热唇');
    rim.userData.combatPart='drive';
    const jet=put(root,new T.ConeGeometry(.40,1,18).rotateX(Math.PI/2).translate(0,0,.5),amber,[x,y,z+1.05],'exhaust');
    jet.userData.visualOnly=true;jet.visible=false;plumes.push({jet,id:x<0?'main-L':'main-R'});
  }
  if(key==='atlas'){
    root.updateMatrixWorld(true);
    const surfaces=bones.chest.children.filter(n=>n.isMesh);
    const ray=new T.Raycaster(),core=new T.Box3();
    for(const skin of surfaces)core.expandByObject(skin,true);
    const origin=core.getCenter(new T.Vector3());
    // Replaceable service covers sit flush against two actual chest surfaces.
    for(const side of [-1,1]){
      ray.set(origin.clone().add(new T.Vector3(.64*side,.15,-18)),axis);
      const contact=ray.intersectObjects(surfaces,false)[0];
      if(!contact)continue;
      const normal=contact.face.normal.clone().transformDirection(contact.object.matrixWorld);
      const cover=new T.Mesh(new T.CylinderGeometry(.43,.48,.12,6),chassisPaint);
      cover.name='Chest service cover '+(side<0?'L':'R');
      cover.position.copy(contact.point).addScaledVector(normal,.055);
      cover.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),normal);
      cover.userData={breakaway_panel:true,combatPart:'chest'};
      root.attach(cover);
    }
    for(const port of new NozzleArray(1,new T.Vector3()).ports.filter(p=>p.kind==='rcs')){
      const normal=port.exhaust;
      // Seat paired ports on the visible torso, keeping the original bank and direction.
      const through=origin.clone().add(port.position.clone().multiplyScalar(.32));
      ray.set(through.addScaledVector(normal,18),normal.clone().negate());
      let hit=ray.intersectObjects(surfaces,false)[0];
      if(!hit){ray.set(origin.clone().addScaledVector(normal,18),normal.clone().negate());hit=ray.intersectObjects(surfaces,false)[0];}
      const at=hit?.point??origin.clone().addScaledVector(normal,1.6);
      const anchor=new T.Group();anchor.name='RC outlet '+port.id;anchor.position.copy(at);anchor.quaternion.setFromUnitVectors(axis,normal);root.add(anchor);
      put(anchor,new T.TorusGeometry(.105,.035,6,16),chassisPaint,[0,0,.012],'Vernier rim').userData.combatPart='chest';
      const jet=put(anchor,new T.ConeGeometry(.098,1,12).rotateX(Math.PI/2).translate(0,0,.5),amber,[0,0,.025],'Exhaust '+port.id);
      jet.userData.visualOnly=true;jet.visible=false;plumes.push({jet,id:port.id});
    }
  }
  if(key==='aether'){
    // Sensor booms and their lens blocks identify the escort at a distance.
    for(const sign of [-1,1]){
      cylinder(root,[sign*1.28,2.10,.80],[sign*3.55,2.72,.45],.18,.12,chassisPaint,'Survey spar');
      put(root,new T.CapsuleGeometry(.24,.82,5,16).rotateX(Math.PI/2),chassisPaint,[sign*3.55,2.72,.25],'Survey optics');
      put(root,new T.CircleGeometry(.18,18).rotateY(Math.PI),amber,[sign*3.55,2.72,-.41],'Survey glass');
    }
  }
  root.updateMatrixWorld(true);
  return {root,animate(motion={},time=0,flash=0){
    const f=motion.flight;
    if(f)for(const [suffix,prefix] of [['L','left'],['R','right']]){
      const arm=f.body.limbs[prefix+'Arm'],leg=f.body.limbs[prefix+'Leg'];
      bones['upper_arm.'+suffix].quaternion.copy(arm.parts[0].rot);
      bones['forearm.'+suffix].rotation.x=arm.elbow;
      bones['hand.'+suffix].quaternion.copy(arm.parts[1].rot).invert().multiply(prefix==='right'?f.body.device.rot:f.body.leftHandRotation);
      bones['thigh.'+suffix].quaternion.copy(leg.parts[0].rot);
      bones['shin.'+suffix].rotation.x=leg.elbow;
    }
    if(f)bones.head.rotation.y=Math.atan2(-f.body.weaponLocal.x,-f.body.weaponLocal.z)*.38;
    for(const {jet,id} of plumes){
      const level=f ? f.nozzles.find(p=>p.id===id)?.level??0 : Math.max(0,motion.forwardThrust??motion.thrust??0);
      jet.visible=level>.015;jet.scale.z=(id.startsWith('main')?2:.65)*Math.sqrt(level);
    }
    for(const mat of materials)mat.emissive.setRGB(flash*.17,flash*.045,0);
  }};
}
