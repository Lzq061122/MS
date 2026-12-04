import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Ray, Triangle, Vector3 } from 'three';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';
import {toGullFlight} from '../src/gullFrame.js';
import {readBlenderMeshes} from '../src/blenderMeshes.js';
import models from '../src/generated/gullBlender.js';

test('relaxed flight joints reproduce every Blender limb vertex with the single airframe scale',()=>{
  const flight=new Flight(),hull=createAirframe(new Group(),flight,{editable:true});
  const source=readBlenderMeshes(models.gull);
  source.updateMatrixWorld(true);hull.update(flight);hull.showBindPose();hull.root.updateMatrixWorld(true);
  let count=0;
  const a=new Vector3(),b=new Vector3();
  for(const assembly of source.children) {
    if(!/^(Left |Right |L |R )/.test(assembly.name))continue;
    assembly.traverse(part=>{
      if(!part.isMesh)return;
      const name=part.name||(part===part.parent.children[0]?part.parent.name:part.parent.name+' / '+part.material.name);
      const mounted=hull.root.getObjectByName(name);
      assert.ok(mounted,name);
      const original=part.geometry.attributes.position,actual=mounted.geometry.attributes.position;
      assert.equal(actual.count,original.count,name);
      // These six coaxial parts were intentionally reseated in the working hinge frame.
      // Their pin angle is checked on the moving rig below.
      if(/elbow (through-pin|axle center|flywheel|hub face|hub inset|inner bearing)$/.test(name))return;
      for(let i=0;i<actual.count;i++){
        part.localToWorld(a.fromBufferAttribute(original,i));
        mounted.localToWorld(b.fromBufferAttribute(actual,i));
        assert.ok(b.distanceTo(toGullFlight(a.toArray()))<.00001,name);
      }
      count++;
    });
  }
  assert.ok(count>300);
  assert.equal(hull.root.getObjectByName('trainingDevice').visible,false);
  hull.update(flight);
  assert.equal(hull.root.getObjectByName('trainingDevice').visible,true);
});

function bearingContains(mesh, worldPoint) {
  const point=mesh.worldToLocal(worldPoint.clone()), geometry=mesh.geometry;
  const ray=new Ray(point,new Vector3(.912,.362,.233).normalize());
  const tri=new Triangle(), hit=new Vector3(), crossings=[];
  const attr=geometry.attributes.position, ix=geometry.index;
  for(let i=0;i<ix.count;i+=3) {
    [tri.a,tri.b,tri.c].forEach((v,k)=>v.fromBufferAttribute(attr,ix.getX(i+k)));
    if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))continue;
    const d=point.distanceTo(hit);
    if(!crossings.some(other=>Math.abs(other-d)<1e-6))crossings.push(d);
  }
  return crossings.length%2===1;
}

// Measure the centers of the two end faces on the actual rendered load link.
// A matching pair of empty joint anchors cannot detect a beam that stops short.
function linkEnds(link, from, to) {
  const worldAxis=to.getWorldPosition(new Vector3()).sub(from.getWorldPosition(new Vector3())).normalize();
  const positions=link.geometry.attributes.position, vertices=[], distances=[];
  for(let i=0;i<positions.count;i++) {
    const p=new Vector3().fromBufferAttribute(positions,i);
    vertices.push(p);
    distances.push(link.localToWorld(p.clone()).dot(worldAxis));
  }
  const lo=Math.min(...distances), hi=Math.max(...distances);
  return [lo,hi].map(edge=>{
    let count=0;
    const sum=new Vector3();
    for(let i=0;i<vertices.length;i++)if(Math.abs(distances[i]-edge)<.02){sum.add(vertices[i]);count++;}
    return sum.divideScalar(count);
  });
}

test('both ends of the eight Blender limb beams remain seated in real bearing meshes while aiming and regripping',()=>{
  const flight=new Flight(), hull=createAirframe(new Group(),flight,{editable:true});
  flight.mountEquipment('remote','bazooka',[true,true,true]);
  hull.setArmament({loadout:'remote',held:'bazooka'});
  hull.update(flight); hull.root.updateMatrixWorld(true);
  const lookup=name=>{
    const node=hull.root.getObjectByName(name);
    assert.ok(node,name);
    return node;
  };
  const joints=[];
  for(const [side,label,leg] of [['left','Left','L'],['right','Right','R']]) {
    for(const [part,start,end,firstBearing,lastBearing] of [
      [label+' upper arm tie rod','Arm','ArmElbow',label+' shoulder bearing',label+' elbow through-pin'],
      [label+' forearm load link','ArmElbow','ArmWrist',label+' elbow through-pin',label+' wrist swivel'],
      [leg+' 腿部主梁','Leg','LegKnee',leg+' 髋轴',leg+' 膝轴套'],
      [leg+' 小腿主梁','LegKnee','LegAnkle',leg+' 膝轴套',leg+' 踝轴'],
    ]) {
      const beam=lookup(part);
      const ends=linkEnds(beam,lookup(side+start),lookup(side+end));
      joints.push({beam,ends,bearings:[lookup(firstBearing),lookup(lastBearing)]});
    }
  }
  for(const [yaw,pitch,command] of [
    [0,0,{twoHand:true}],[-1.4,.78,{hold:true,twoHand:true}],
    [2.5,-1.6,{hold:true}],[-.93,.62,{roll:1}],[0,0,{roll:-1}],
  ]) {
    flight.aim(yaw,pitch);
    for(let i=0;i<120;i++) {
      flight.update(1/90,command);
      if(i%12)continue;
      hull.update(flight); hull.root.updateMatrixWorld(true);
      for(const {beam,ends,bearings} of joints)for(let k=0;k<2;k++) {
        assert.ok(bearingContains(bearings[k],beam.localToWorld(ends[k].clone())),
          beam.name+' separated from '+bearings[k].name);
      }
    }
  }
});

test('both visible through-pins remain coaxial with the flexing elbow',()=>{
  const flight=new Flight(),hull=createAirframe(new Group(),flight,{editable:true});
  for(const pose of [{hold:true},{align:true,twoHand:true}]){
    flight.update(.4,pose);hull.update(flight);hull.root.updateMatrixWorld(true);
    for(const side of ['left','right']){
      const pin=hull.root.getObjectByName((side==='left'?'Left':'Right')+' elbow through-pin');
      const axis=new Vector3(1,0,0).transformDirection(hull.root.getObjectByName(side+'ArmElbow').matrixWorld);
      const geometry=pin.geometry,points=geometry.attributes.position,ix=geometry.index.array;
      const directions=[];
      for(let i=0;i<ix.length;i+=3){
        const [a,b,c]=[0,1,2].map(k=>pin.localToWorld(new Vector3().fromBufferAttribute(points,ix[i+k])));
        const area=b.sub(a).cross(c.sub(a)),weight=area.length();if(weight<1e-9)continue;
        area.normalize();let entry=directions.find(d=>Math.abs(d.normal.dot(area))>.99995);
        if(!entry){entry={normal:area,weight:0};directions.push(entry);}entry.weight+=weight;
      }
      const endFaces=directions.sort((a,b)=>b.weight-a.weight)[0];
      assert.ok(Math.abs(endFaces.normal.dot(axis))>Math.cos(Math.PI/180),'Machined end faces track the flex axis');
    }
  }
});
