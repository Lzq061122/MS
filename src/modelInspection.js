import * as THREE from 'three';
import { createCockpit } from './cockpit.js';

const v = (x,y,z) => new THREE.Vector3(x,y,z);
function inAssembly(node, name) {
  for (let p=node; p; p=p.parent) if (p.name===name) return true;
  return false;
}

export function createModelInspection(scene, root, flight, hull) {
  const hardware = [];
  root.updateWorldMatrix(true,true);
  root.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    const c = mesh.localToWorld(mesh.geometry.boundingBox.getCenter(v()));
    const name=mesh.userData.serviceModule || mesh.parent.name;
    const role=mesh.userData.serviceRole;
    hardware.push({mesh,role,name,center:c,rest:mesh.position.clone()});
  });
  const arrows = new THREE.Group();
  arrows.name = '推力方向';
  const colors={main:0xe47431,lateral:0x216b9b,vertical:0xa54d89,axial:0x388975};
  for (const p of flight.nozzles) {
    // Draw the acceleration arrow in clear space, on the exhaust side of the nozzle.
    const len=p.kind==='main'?2.45:1.36, start=p.position.clone().addScaledVector(p.exhaust,len+.53);
    const arrow=new THREE.ArrowHelper(p.direction,start,len,colors[p.bank],.28,.24);
    arrows.add(arrow);
  }
  scene.add(arrows);
  const cut = new THREE.Plane(v(-1,0,0),.10);
  let occupant;
  function makeOccupant(){
    occupant=new THREE.Group();
    const cockpit=createCockpit(scene,occupant);
    cockpit.setPreset('analog');
    cockpit.update(.1,flight,{}, {preset:'analog',speed:0,accel:0,range:0,closing:0,relativeSpeed:0,hits:0,shotCount:0,weaponLabel:'测距仪',attention:{}});
    const cabin=occupant.getObjectByName('cockpitStructure');
    for(const child of cabin.children) {
      if(child.isLight) child.visible=false;
      if(!child.visible||child.name==='pilot'||child.name==='seatCushions')continue;
      child.traverseVisible(mesh=>{
        if(!mesh.isMesh)return;
        const clipped=mesh.material.clone();
        clipped.clippingPlanes=[cut];
        clipped.clipShadows=true;
        mesh.material=clipped;
      });
    }
    scene.add(occupant);
  }
  const splitDirections = new Map();
  for(const item of hardware){
    if(item.role!=='armor') continue;
    const attachment=item.name+'|'+item.mesh.parent.uuid;
    if(!splitDirections.has(attachment)) splitDirections.set(attachment,{center:v(),count:0});
    const average=splitDirections.get(attachment);
    average.center.add(item.center);average.count++;
    item.attachment=attachment;
  }
  for(const average of splitDirections.values()){
    const c=average.center.divideScalar(average.count);
    const sign=Math.sign(c.x);
    average.offset=v(Math.abs(c.x)>1?sign*1.8:c.x*.3,c.y>2.1?1.6:.12,c.z<-.2?-1.8:c.z>.8?1.8:0);
  }
  const sectionSkin=new Map();
  let lastPose='';
  function apply(id,outfit) {
    const pose=[id,outfit?.loadout,outfit?.held,outfit?.finsAboard].join('/');
    if(pose!==lastPose) {
      flight.reset();
      if(outfit)flight.mountEquipment(outfit.loadout,outfit.held,Array(3).fill(outfit.finsAboard));
      if(id==='support'||outfit&&['rifle','bazooka'].includes(outfit.held))
        flight.update(2.4,{twoHand:true,hold:true});
      if(id==='sweep') { flight.aim(.93,.44); flight.update(.73,{align:true}); }
      if(id==='sweepOther') { flight.aim(-.84,-.31); flight.update(.68,{align:true,roll:.5}); }
      hull.update(flight);
    }
    lastPose=pose;
    if(id==='section'&&!occupant)makeOccupant();
    if(occupant)occupant.visible=id==='section';
    arrows.visible=id==='ports';
    root.updateWorldMatrix(true,true);
    for(const {mesh,role,name,rest,attachment} of hardware){
      mesh.position.copy(rest);
      mesh.visible = id!=='frame' || role==='frame';
      if(id==='section') {
        const peripheral=['leftArm','rightArm','leftLeg','rightLeg','trainingDevice','headOptics','pelvisAndSkirts'];
        mesh.visible=!peripheral.some(name=>inAssembly(mesh,name));
        for(let p=mesh;p;p=p.parent) if(p.name.startsWith('nozzle:'))mesh.visible=false;
        if(!sectionSkin.has(mesh)){
          const original=mesh.material, clipped=original.clone();
          clipped.clippingPlanes=[cut];clipped.clipShadows=true;clipped.side=THREE.DoubleSide;
          const colors={crewCell:0x879fa8,powerCassette:0xd79959,avionicsTray:0x6a9ba2,dorsalFrame:0x486675};
          for(const [component,color] of Object.entries(colors)) {
            if(inAssembly(mesh,component)||mesh.userData.serviceModule===component) {
              clipped.color?.setHex(color);
              if('metalness' in clipped){clipped.metalness=.18;clipped.roughness=.67;}
            }
          }
          sectionSkin.set(mesh,{original,clipped});
        }
        mesh.material=sectionSkin.get(mesh).clipped;
      } else if(sectionSkin.has(mesh)) mesh.material=sectionSkin.get(mesh).original;
      if(id==='gripDetail') mesh.visible=inAssembly(mesh,'rightArmWrist')||inAssembly(mesh,'trainingDevice')||
        !['saber','hammer'].includes(outfit?.held)&&inAssembly(mesh,'leftArmWrist');
      if(id==='shieldDetail')mesh.visible=inAssembly(mesh,'leftArmElbow');
      if(id==='armamentPose')mesh.visible=!name.startsWith('nozzle:')&&
        !['leftLeg','rightLeg','pelvisAndSkirts'].some(part=>inAssembly(mesh,part));
      if(id==='funnelDetail')mesh.visible=false;
      if(id==='assembly' && attachment) {
        const parent=mesh.parent, origin=parent.localToWorld(v());
        mesh.position.add(parent.worldToLocal(origin.add(splitDirections.get(attachment).offset)));
      }
    }
  }
  return {apply};
}
