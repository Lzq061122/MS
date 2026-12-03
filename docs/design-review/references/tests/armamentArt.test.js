import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Raycaster, Vector3, Quaternion } from 'three';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';
import { createModelInspection } from '../src/modelInspection.js';
import { FUNNEL_EMITTER, SABER_LENGTH, SHIELD_MASS } from '../src/armamentLayout.js';
import { GULL_SCALE } from '../src/gullFrame.js';

test('the close kit keeps an articulated shield on the left forearm during weapon swaps',()=>{
  const flight=new Flight(), hull=createAirframe(new Group(),flight);
  const hold=(loadout,held)=>{
    flight.mountEquipment(loadout,held,[true,true,true]);
    hull.setArmament({loadout,held});
    flight.update(2.4,{twoHand:true,hold:true});
    hull.update(flight);
  };
  hold('close','rifle');
  const shield=hull.root.getObjectByName('missionShield');
  const mountedMass=flight.body.mass;
  const before=shield.getWorldPosition(new Vector3());
  assert.equal(shield.parent.name,'leftArmElbow');
  assert.equal(shield.visible,true);
  assert.equal(flight.gripEngaged,true);
  assert.equal(flight.body.shield.mass,SHIELD_MASS);
  hold('close','saber');
  const after=shield.getWorldPosition(new Vector3());
  assert.ok(after.distanceTo(before)>.1);
  assert.ok(after.distanceTo(flight.body.shield.pos)<1e-6);
  assert.equal(flight.body.mass,mountedMass);
  assert.equal(shield.visible,true);
  hold('remote','rifle');
  assert.equal(shield.visible,false);
  assert.equal(flight.body.shield,null);
  hull.setArmament(null);
  assert.equal(shield.visible,false);
});

test('authored outlets sit on the simulated ray and the folded relay wings clear adjacent units',()=>{
  const flight=new Flight(), body=new Group(), hull=createAirframe(body,flight,{editable:true});
  const port = {
    rifle:'训练步枪束口 耐热唇口', saber:'冷态发射环 耐热唇口', bazooka:'训练弹前口 耐热唇口'
  };
  for(const [id,name] of Object.entries(port)){
    const loadout=id==='bazooka'?'remote':'close';
    flight.mountEquipment(loadout,id,[true,true,true]);
    hull.setArmament({loadout,held:id});
    hull.update(flight);
    body.position.copy(flight.bodyOrigin);
    body.quaternion.copy(flight.orientation);
    body.updateMatrixWorld(true);
    const module=hull.root.getObjectByName('module-'+id);
    const actual=module.getObjectByName(name);
    const center=new Box3().setFromObject(actual,true).getCenter(new Vector3());
    const vertices=actual.geometry.attributes.position, p=new Vector3();
    const direction=id==='saber'
      ? hull.meleeTip(flight,true,1,new Vector3()).sub(hull.muzzle(flight,new Vector3()))
      : flight.weaponDirection;
    let lip=-Infinity;
    for(let i=0;i<vertices.count;i++){
      actual.localToWorld(p.fromBufferAttribute(vertices,i));
      lip=Math.max(lip,p.sub(center).dot(direction));
    }
    const opening=center.addScaledVector(direction,lip);
    assert.ok(opening.distanceTo(hull.muzzle(flight,new Vector3()))<.002,name);
    if(id==='rifle'){
      const paint=module.getObjectByName('光束步枪机匣').material.color;
      assert.ok(Math.max(paint.r,paint.g,paint.b)<.6,'the Blender receiver must retain its painted finish');
    }
  }
  const relays=[1,2,3].map(i=>hull.root.getObjectByName('relayFin-'+i));
  body.position.set(0,0,0);
  body.quaternion.identity();
  body.updateMatrixWorld(true);
  const stowed=relays.map(o=>new Box3().setFromObject(o,true));
  assert.ok(stowed[0].max.x<stowed[1].min.x && stowed[1].max.x<stowed[2].min.x);
  relays.forEach((unit,i)=>{
    const tube=hull.root.getObjectByName('泊位 '+(i+1)+' 轴向空腔');
    const chamber=new Box3().setFromObject(tube,true), center=chamber.getCenter(new Vector3());
    const nose=stowed[i].max.y, tail=stowed[i].min.y;
    assert.ok(nose>chamber.max.y&&chamber.max.y-tail>.85*(nose-tail));
    const p=new Vector3();
    unit.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      const attr=mesh.geometry.attributes.position;
      for(let j=0;j<attr.count;j++){
        mesh.localToWorld(p.fromBufferAttribute(attr,j));
        if(p.y<=chamber.max.y&&p.y>=chamber.min.y)
          assert.ok(Math.hypot(p.x-center.x,p.z-center.z)<.295*GULL_SCALE);
      }
    });
  });
  hull.setArmament({loadout:'remote',held:'rifle',units:[{phase:'deployed',localPosition:[-4,4,1]}]});
  const spread=new Box3().setFromObject(relays[0],true).getSize(new Vector3()).x;
  assert.ok(spread>2*stowed[0].getSize(new Vector3()).x);
});

test('one physical module moves between the rack and grip; blade, weight and remote slit use the simulated outlet',()=>{
  const flight=new Flight(),body=new Group(),hull=createAirframe(body,flight);
  const find=name=>hull.root.getObjectByName(name), direction=new Vector3(0,0,-1);
  function install(loadout,held,other={}) {
    flight.mountEquipment(loadout,held,[true,true,true]);
    hull.setArmament({loadout,held,...other});
    hull.update(flight);
    body.position.copy(flight.bodyOrigin);body.quaternion.copy(flight.orientation);
    body.updateMatrixWorld(true);
  }
  install('close','rifle');
  const rifle=find('module-rifle'),handle=find('primaryHandle');
  for(const held of ['saber','hammer']){
    install('close',held,{saberLength:3.1,hammerLength:2.8});
    assert.equal(find('module-rifle'),rifle);
    assert.equal(rifle.parent.name,'missionEquipmentRack');
    assert.equal(find('module-'+held).parent.name,'trainingDevice');
    assert.equal(find('supportHandle').visible,false);
    assert.equal(find('primaryHandle'),handle);
    const reach=held==='saber'?3.1:2.8;
    const expected=hull.meleeTip(flight,held==='saber',reach,new Vector3());
    const actual=held==='saber'?find('beamBlade').localToWorld(direction.clone()):
      find('hammerHead').getWorldPosition(new Vector3());
    assert.ok(actual.distanceTo(expected)<1e-7);
  }
  install('remote','bazooka');
  assert.equal(find('supportHandle').visible,true);
  assert.equal(find('module-bazooka').parent.name,'trainingDevice');
  assert.equal(find('module-saber').visible,false);
  const p=new Vector3(4,2,-5),q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.6);
  install('remote','rifle',{selected:'funnels',units:[{phase:'deployed',energy:.42,localPosition:p,localRotation:q}]});
  const fin=find('relayFin-1'),slit=new Vector3().fromArray(FUNNEL_EMITTER);
  const actual=fin.localToWorld(slit.clone());
  assert.ok(actual.distanceTo(slit.applyQuaternion(q).add(p).applyQuaternion(flight.orientation).add(flight.bodyOrigin))<1e-7);
  assert.equal(find('relayCellBar1-3').visible,false);
  assert.ok(find('relayCellBar1-2').layers.isEnabled(2));
  install('remote','rifle');
  assert.ok(fin.getWorldPosition(new Vector3()).distanceTo(hull.funnelDock(0,flight,new Vector3()))<1e-7);
  assert.equal(find('relayCellBar1-2').layers.isEnabled(2),false);
});

test('the model studio seats the support hand for the shoulder weapons',()=>{
  const scene=new Group(),flight=new Flight(),body=new Group(),hull=createAirframe(body,flight);
  scene.add(body);
  const inspector=createModelInspection(scene,hull.root,flight,hull);
  for(const [loadout,held] of [['close','rifle'],['close','saber'],['close','hammer'],['remote','bazooka']]){
    inspector.apply('support',{loadout,held,finsAboard:true});
    hull.setArmament({loadout,held});
    const handle=hull.root.getObjectByName('supportHandle');
    assert.equal(flight.heldEquipment,held);
    assert.equal(flight.gripEngaged,handle.visible);
    assert.equal(flight.body.wristFollow,Number(handle.visible));
    assert.equal(flight.supportClosure,Number(handle.visible));
  }
});

test('the long blade stands upright and each tool meets its own hand or shoulder',()=>{
  const body=new Group(),flight=new Flight(),hull=createAirframe(body,flight,{editable:true});
  const find=name=>body.getObjectByName(name);
  function hold(loadout,held) {
    flight.reset();
    flight.mountEquipment(loadout,held,[true,true,true]);
    flight.update(2.5,{twoHand:true,hold:true});
    hull.setArmament({loadout,held,saberLength:SABER_LENGTH});
    hull.update(flight);
    body.updateMatrixWorld(true);
  }
  hold('close','saber');
  const blade=find('beamBlade');
  const up=blade.localToWorld(new Vector3(0,0,-1)).sub(blade.getWorldPosition(new Vector3()));
  assert.ok(Math.abs(up.length()-SABER_LENGTH)<1e-6);
  assert.ok(up.normalize().y>.99);
  hold('close','hammer');
  const lower=find('hammerHead').getWorldPosition(new Vector3());
  assert.equal(flight.gripEngaged,false);
  assert.equal(find('supportHandle').visible,false);
  const grip=find('primaryHandle').getWorldPosition(new Vector3());
  assert.ok(lower.y<grip.y-.7);
  assert.ok(find('hammerUpperGuard').getWorldPosition(new Vector3()).y>grip.y+.5);
  const attachment=hull.muzzle(flight,new Vector3()).sub(flight.bodyOrigin);
  assert.ok(attachment.y>grip.y+.7);
  assert.ok(attachment.z<grip.z-.3);
  assert.ok(attachment.distanceTo(find('hammerChainEye').getWorldPosition(new Vector3()))<1e-6);
  const firstLink=find('hammerChainLink-0').getWorldPosition(new Vector3());
  assert.ok(firstLink.y>grip.y+.55&&firstLink.distanceTo(attachment)<.2);
  for(const [kit,id,pad,normal] of [
    ['close','rifle','rifleShoulderPad',new Vector3(0,0,1)],
    ['remote','bazooka','bazookaShoulderSaddle',new Vector3(0,-1,0)],
  ]){
    hold(kit,id);
    const gripAxes=['primaryHandle','supportHandle'].map(name=>
      new Vector3(0,1,0).applyQuaternion(find(name).getWorldQuaternion(new Quaternion())));
    for(const axis of gripAxes)assert.ok(Math.abs(axis.y-(id==='rifle'?0:1))<1e-6);
    const bounds=new Box3().setFromObject(find(pad),true);
    const center=bounds.getCenter(new Vector3());
    const halfExtent=bounds.getSize(new Vector3()).dot(normal)*.5;
    const ray=new Raycaster(center,normal,0,1);
    ray.layers.enableAll();
    const hit=ray.intersectObject(find('rightArmShoulderGuard'),true)[0];
    assert.ok(hit&&Math.abs(hit.distance-Math.abs(halfExtent))<.09,id);
  }
});
