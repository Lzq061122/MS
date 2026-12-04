import {installMaDeck} from './maServiceDeck.js';
import * as THREE from 'three';
import {createForgeFrame} from './forgeFrames.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import models from './generated/enemyBlender.js';
import { readBlenderMeshes } from './blenderMeshes.js';

const centreHeight = {pod:2.85, ms:8.88, heavy:8.88, skate:4.15, drone:2.16, ma:3.0, boat:2.14};
const forward = new THREE.Vector3(0,0,-1);
const exhaustPaint = new THREE.MeshBasicMaterial({color:0xffb779,transparent:true,opacity:.72,depthWrite:false});
const vernierPaint = new THREE.MeshStandardMaterial({color:0x514a42,metalness:.66,roughness:.38});
const throatPaint = new THREE.MeshStandardMaterial({color:0x211e21,metalness:.35,roughness:.67});
const jet = new THREE.ConeGeometry(1,1,12).rotateX(Math.PI/2).translate(0,0,.5);
const bezel = new THREE.TorusGeometry(1,.16,6,16);
const throat = new THREE.CircleGeometry(1,16);
const signalTint = new THREE.Color(0xff984a);
const temp = () => new THREE.Vector3();

function atPart(parent, name, point) {
  const node = new THREE.Group();
  node.name = name;
  parent.add(node);
  node.position.copy(parent.worldToLocal(point.clone()));
  return node;
}

function makeRig(id, root, pieces) {
  const joints = {}, claws = [];
  let head;
  const isMS = id === 'ms' || id === 'heavy';
  const world = n => n.getWorldPosition(temp());
  const pick = (prefix,side) => {
    const n = pieces.find(n=>n.name.startsWith(prefix) && (!side || Math.sign(world(n).x)===side));
    if (!n) throw new Error('Missing Blender joint '+prefix+' on '+id);
    return world(n);
  };
  const from = (parent, name, prefix, side) => atPart(parent,name,pick(prefix,side));
  if (isMS) {
    head = from(root,'Bifocal head','颈承力环');
    for (const side of [-1,1]) {
      const label = side < 0 ? 'left' : 'right';
      const arm = from(root,label+'Arm','肩轴 主轴',side);
      const elbow = from(arm,label+'Arm elbow','肘轴 主轴',side);
      const wrist = from(elbow,label+'Arm wrist','腕部铰框',side);
      const hip = from(root,label+'Leg','髋关节 主轴',side);
      const knee = from(hip,label+'Leg knee','膝关节 主轴',side);
      joints[label+'Arm'] = {hinge:arm,elbow,wrist};
      joints[label+'Leg'] = {hinge:hip,elbow:knee};
    }
    for (const p of pieces) {
      const name=p.name, pos=world(p), side=pos.x<0?'left':'right';
      const arm=joints[side+'Arm'],leg=joints[side+'Leg'];
      let parent;
      if (/^(偏置单眼|遮光眉板|窄头铸造壳|独立颊护板|下巴防撞条|头部线路保护套)/.test(name)) parent=head;
      else if (/^(腕部铰框|指梁|指段)/.test(name)) parent=arm.wrist;
      else if (/^(前臂|肘轴|肘部回转)/.test(name)) parent=arm.elbow;
      else if (/^(肩罩|肩甲|肩轴|上臂|折角肩罩)/.test(name)) parent=arm.hinge;
      else if (/^(膝|多折胫|胫|小腿|前掌|厚底)/.test(name)) parent=leg.elbow;
      else if (/^(大腿|髋关节)/.test(name)) parent=leg.hinge;
      // Service markings belong to the actual plate carrying them.
      else if (name.startsWith('机务检修标')) {
        if (pos.y<-2) parent=leg.elbow;
        else if (pos.y>1.8 && Math.abs(pos.x)>1.9 && pos.z<1) parent=arm.hinge;
      }
      if (parent) parent.attach(p);
    }
  } else if (id==='pod' || id==='ma') {
    for (const side of id==='pod'?[1]:[-1,1]) {
      const claw = from(root,'Clamp articulation '+side,id==='pod'?'臂根 主轴':'舰钳主轴 主轴',side);
      for(const p of pieces) {
        if (Math.sign(world(p).x)===side && /^(外侧腕臂|舰钳铰臂|翼钳主液压杆|钢钳|钳座横梁|可更换钳指|卡钳铰销|夹爪开合缸)/.test(p.name)) claw.attach(p);
      }
      claws.push({claw,side});
    }
  }
  return {joints, pose(motion) {
    const flight=motion.flight;
    if (isMS && flight) {
      for (const [key,group] of Object.entries(joints)) {
        const limb=flight.body.limbs[key];
        group.hinge.quaternion.copy(limb.parts[0].rot);
        group.elbow.rotation.x=limb.elbow;
        if (group.wrist) {
          const aim=key==='rightArm'?flight.body.device.rot:flight.body.leftHandRotation;
          group.wrist.quaternion.copy(limb.parts[1].rot).invert().multiply(aim);
        }
      }
      const axis=flight.body.weaponLocal;
      head.rotation.y=Math.atan2(-axis.x,-axis.z)*.38;
      head.rotation.x=Math.asin(THREE.MathUtils.clamp(axis.y,-1,1))*.25;
    }
    for (const {claw,side} of claws) {
      if (id==='pod') claw.rotation.x=(motion.aiming||0)*.17;
      else claw.rotation.y=side*((motion.aiming||0)*.145+(motion.turn||0)*.085);
    }
  }};
}

// Place each supplementary reaction port on the skin of the new casting. The
// ray goes through the named carrier and hits the outermost stationary plate.
function surfacePort(pieces, root, carrier, direction, sideOffset, radius) {
  const box=new THREE.Box3().setFromObject(carrier,true);
  const centre=box.getCenter(temp()), size=box.getSize(temp());
  if (direction.z) centre.x+=size.x*sideOffset;
  else centre.z+=size.z*sideOffset;
  const ray=new THREE.Raycaster(centre.clone().addScaledVector(direction,60),direction.clone().negate());
  const hit=ray.intersectObjects(pieces,false)[0];
  if (!hit) throw new Error('Cannot seat reaction port on '+carrier.name);
  const holder=atPart(root,'Auxiliary port',hit.point.clone().addScaledVector(direction,.008));
  holder.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
  const rim=new THREE.Mesh(bezel,vernierPaint);
  rim.scale.setScalar(radius);
  const floor=new THREE.Mesh(throat,throatPaint);
  floor.position.z=-.002; floor.scale.setScalar(radius);
  holder.add(rim,floor);
  return holder;
}

function createPlumes(id,root,skin,pieces,isMS) {
  const outlets=[];
  function connect(anchor,radius,channel,bank) {
    const plume=new THREE.Mesh(jet,exhaustPaint);
    plume.name='Exhaust';plume.userData.visualOnly=true;plume.visible=false;
    anchor.add(plume);
    const direction=new THREE.Vector3(0,0,-1).applyQuaternion(anchor.getWorldQuaternion(new THREE.Quaternion()));
    const torque=anchor.getWorldPosition(temp()).cross(direction).normalize();
    outlets.push({plume,radius,channel,bank,torque});
  }
  const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
  for (const lip of pieces.filter(p=>p.name.includes('耐热唇口'))) {
    const inner=pieces.find(p=>p.name===lip.name.replace('耐热唇口','喉部'));
    const point=lip.getWorldPosition(temp());
    const outward=point.clone().sub(inner.getWorldPosition(temp())).normalize();
    const anchor=atPart(root,'Nozzle exit '+lip.name,point);
    anchor.quaternion.setFromUnitVectors(vector(0,0,1),outward);
    const size=new THREE.Box3().setFromObject(lip,true).getSize(temp());
    connect(anchor,Math.min(size.x,size.y)*.34,'front',isMS?'main-'+(point.x<0?'L':'R'):null);
  }
  const carriers={ms:'胸部承力芯',heavy:'胸部承力芯',pod:'短圆压力舱',drone:'中置摄像舱',boat:'长脊承载体',ma:'宽扁座舱',skate:'梭形喷舱'};
  const bases=pieces.filter(p=>p.name.startsWith(carriers[id]));
  const fixedMeshes=[];
  skin.traverse(n=>{if(n.isMesh)fixedMeshes.push(n);});
  const radius=id==='drone'?.066:id==='ma'?.25:.14;
  function aux(direction,channel,bank,offset,carrier=bases[0]) {
    const holder=surfacePort(fixedMeshes,root,carrier,direction,offset,radius);
    connect(holder,radius*.75,channel,bank);
  }
  if (isMS) {
    for (const s of [-1,1]) {
      const side=s<0?'L':'R';
      aux(vector(s,0,0),s<0?'left':'right','lat-F'+side,-.32);
      aux(vector(s,0,0),s<0?'left':'right','lat-A'+side,.32);
      for (const up of [-1,1]) {
        const sign=up>0?'U':'D';
        // Keep the paired dorsal/ventral outlets on opposite sides of the core.
        const original=bases[0], matching=pieces.find(p=>p.name.startsWith('斜肩胸甲')&&Math.sign(p.getWorldPosition(temp()).x)===s)||original;
        aux(vector(0,up,0),up>0?'up':'down','vert-'+side+sign,.06,matching);
        for (const z of [-1,1]) {
          const carrier=up>0?matching:pieces.find(p=>p.name.startsWith('整块髋前盖')&&Math.sign(p.getWorldPosition(temp()).x)===s)||original;
          aux(vector(0,0,z),z>0?'front':'reverse','ax-'+sign+side+(z>0?'A':'F'),s*.16,carrier);
        }
      }
    }
  } else {
    for (const s of [-1,1]) {
      const carrier=bases.find(p=>Math.sign(p.getWorldPosition(temp()).x)===s)||bases[0];
      aux(vector(s,0,0),s<0?'left':'right',null,.23,carrier);
      aux(vector(0,s,0),s<0?'down':'up',null,.28,carrier);
    }
    aux(vector(0,0,-1),'reverse',null,.25);
  }
  return motion=>{
    const throttle={front:motion.forwardThrust??motion.thrust,reverse:motion.reverseThrust,
      left:motion.lateralThrust,right:-motion.lateralThrust,up:-motion.verticalThrust,down:motion.verticalThrust};
    for (const {plume,radius,channel,bank,torque} of outlets) {
      let level;
      if (bank && motion.flight) level=motion.flight.nozzles.find(n=>n.id===bank)?.level||0;
      else {
        level=Math.max(0,throttle[channel]||0);
        if (motion.rotationalThrust) level=Math.max(level,.53*motion.rotationalThrust.dot(torque));
      }
      const scale=Math.sqrt(THREE.MathUtils.clamp(level,0,1));
      plume.visible=level>.015;
      plume.scale.set(radius*(.57+.43*scale),radius*(.57+.43*scale),radius*4*scale);
    }
  };
}

function batchRigidPlates(pieces) {
  const anchors = new Map();
  for (const mesh of pieces) {
    if (!mesh.isMesh || mesh.children.length || mesh.material.transparent || mesh.material.transmission) continue;
    mesh.updateMatrix();
    if (mesh.matrix.determinant() < 0) continue;
    if (!anchors.has(mesh.parent)) anchors.set(mesh.parent, new Map());
    const finishes = anchors.get(mesh.parent);
    const format = Object.entries(mesh.geometry.attributes)
      .map(([name, a]) => name + ':' + a.array.constructor.name + ':' + a.itemSize + ':' + Number(a.normalized))
      .sort().join('|');
    const key = mesh.material.id + ':' + format;
    if (!finishes.has(key)) finishes.set(key, []);
    finishes.get(key).push(mesh);
  }
  for (const [anchor, finishes] of anchors) {
    for (const meshes of finishes.values()) {
      if (meshes.length < 2) continue;
      const plates = meshes.map(mesh => {
        const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        return geometry.applyMatrix4(mesh.matrix);
      });
      const merged = mergeGeometries(plates);
      for (const plate of plates) plate.dispose();
      if (!merged) continue;
      const display = new THREE.Mesh(merged, meshes[0].material);
      display.userData.visualOnly = true;
      anchor.add(display);
      // Rays keep the individual authored plates so each hit can name its part.
      for (const mesh of meshes) mesh.visible = false;
    }
  }
}

export function createEnemyArt(id, { batch = false } = {}) {
  if (id==='ms') return createForgeFrame('atlas');
  if (!Object.hasOwn(models,id)) throw new RangeError('Unknown opponent '+id);
  const root=new THREE.Group();root.name='Opponent '+id;
  const skin=readBlenderMeshes(models[id]);
  skin.name='Blender airframe '+id;
  skin.rotation.y=Math.PI;
  skin.position.y=-centreHeight[id];
  root.add(skin);
  root.updateWorldMatrix(true,true);
  const pieces=skin.children.slice();
  const rig=makeRig(id,root,pieces);
  const isMS=Boolean(rig.joints.rightArm);
  const frontCamera=pieces.find(p=>p.name.includes('凸面玻璃')&&!p.name.startsWith('梭首'));
  if (!frontCamera) throw new Error('Missing opponent camera '+id);
  const lensPoint=frontCamera.getWorldPosition(temp());
  lensPoint.z=new THREE.Box3().setFromObject(frontCamera,true).min.z-.004;
  const lens=atPart(frontCamera,'tagLens',lensPoint);
  // The two humanoids read the optical tag with their moving hand rather than
  // their survey camera. Mount the training emitter ahead of the wrist guard.
  if (isMS) {
    rig.joints.rightArm.wrist.add(lens);
    lens.position.set(0,.19,-.59);
    lens.quaternion.identity();
    const mount=new THREE.Mesh(new THREE.CylinderGeometry(.15,.18,.40,12).rotateX(Math.PI/2),vernierPaint);
    mount.position.z=.21;lens.add(mount);
    const glass=new THREE.Mesh(throat,new THREE.MeshStandardMaterial({color:0xffb459,emissive:0x442309}));
    glass.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),forward);
    glass.scale.setScalar(.13);glass.position.z=.004;lens.add(glass);
  }
  const finishes=new Map();
  for (const piece of pieces) piece.traverse(mesh=>{
    if (!mesh.isMesh || !mesh.material.emissive) return;
    const source=mesh.material, isLens=piece===frontCamera;
    // Other participants may share the decoded materials. Give each rig its
    // own warning and hit feedback without recolouring the identification book.
    const key=source.uuid+(isLens?'-optics':'');
    if (!finishes.has(key)) finishes.set(key,{material:source.clone(),emission:source.emissive.clone(),isLens});
    mesh.material=finishes.get(key).material;
  });
  const thrust=createPlumes(id,root,skin,pieces,isMS);
  if(id==='ma')installMaDeck(root);
  if (batch) batchRigidPlates(pieces);
  return {root,animate(motion={},time=0,flash=0) {
    rig.pose(motion);
    thrust(motion);
    for (const {material,emission,isLens} of finishes.values())
      material.emissive.copy(emission).lerp(signalTint,isLens?Math.min(1,flash+(motion.aiming||0)*.45):flash*.33);
  }};
}
