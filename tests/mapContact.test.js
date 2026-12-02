import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { createMapContact } from '../src/mapContact.js';
import { createBastion } from '../src/mapBastion.js';

const v = (x,y,z) => new Vector3(x,y,z);
function plane(width,height,z) {
  const wall = new Mesh(new PlaneGeometry(width,height),new MeshBasicMaterial());
  wall.position.z=z;
  wall.updateMatrixWorld();
  return wall;
}

test('a fast hull meets either side of a thin wall and retains tangential drift and eye offset', () => {
  const resolve=createMapContact([plane(100,100,-8)]);
  for(const side of [-1,1]){
    const previous=v(0,0,-8+side*24), destination=v(7,3,-8-side*31);
    const flight={position:destination.clone(),velocity:v(7,3,-side*55),bodyOrigin:destination.clone().add(v(1,2,3))};
    assert.equal(resolve(previous,flight),true);
    assert.ok(Math.abs(flight.position.z-(-8+side*2.6))<.001);
    assert.ok(flight.position.distanceTo(v(7,3,flight.position.z))<.001);
    assert.ok(flight.velocity.distanceTo(v(7,3,0))<.001);
    assert.ok(flight.bodyOrigin.clone().sub(flight.position).distanceTo(v(1,2,3))<.001);
    const slideFrom=flight.position.clone();
    flight.position.add(v(1,0,0));
    assert.equal(resolve(slideFrom,flight),false);
  }
});

test('a grazing hull catches exposed panel edges and corners even when its centre ray clears', () => {
  const resolve=createMapContact([plane(8,8,-12)]);
  for(const [x,y,touch] of [[6.2,.4,true],[5.6,5.6,true],[6,6,false]]) {
    const flight={position:v(x,y,-24),velocity:v(0,0,-24)};
    assert.equal(resolve(v(x,y,0),flight),touch);
    if(touch)assert.ok(flight.position.x>x+.01);
    else assert.deepEqual(flight.velocity.toArray(),[0,0,-24]);
  }
});

test('a turning torso can reach a wall even while the centre of mass stays clear', () => {
  const resolve=createMapContact([plane(100,100,-8)]);
  const flight={position:v(2,0,-1),bodyOrigin:v(0,0,-7),velocity:v(0,0,-3)};
  const offset=flight.bodyOrigin.clone().sub(flight.position);
  assert.equal(resolve(v(0,0,-2),flight,flight.bodyOrigin),true);
  assert.ok(Math.abs(flight.bodyOrigin.z+5.4)<.001);
  assert.ok(flight.bodyOrigin.clone().sub(flight.position).distanceTo(offset)<.001);
});

test('transformed instanced hardware collides at its rendered locations; a visual overlay leaves a clear passage', () => {
  const dock=new Group();
  dock.position.set(8,-1,-32);
  const rails=new InstancedMesh(new BoxGeometry(1,1,1),new MeshBasicMaterial(),2);
  for(const [i,offset] of [[0,-8],[1,8]]) {
    const matrix=new Matrix4().makeScale(3,8,.22).setPosition(offset,0,0);
    rails.setMatrixAt(i,matrix);
  }
  dock.add(rails);dock.updateMatrixWorld(true);
  const glow=plane(25,25,-10);
  glow.userData.visualOnly=true;
  const resolve=createMapContact([rails,glow]);
  for(const [x,touch] of [[0,true],[8,false],[16,true]]) {
    const flight={position:v(x,0,-70),velocity:v(0,0,-70)};
    assert.equal(resolve(v(x,0,0),flight),touch);
    if(touch)assert.ok(Math.abs(flight.position.z+29.29)<.001);
  }
});

test('a two-wall corner removes both inward velocity components without locking the free axis', () => {
  const end=plane(90,90,-20), side=plane(90,90,0);
  side.position.x=10;side.rotation.y=Math.PI/2;side.updateMatrixWorld(true);
  const resolve=createMapContact([end,side]);
  const flight={position:v(20,8,-40),velocity:v(20,8,-40)};
  assert.equal(resolve(v(0,0,0),flight),true);
  assert.ok(flight.position.distanceTo(v(7.4,8,-17.4))<.001);
  assert.ok(flight.velocity.distanceTo(v(0,8,0))<.001);
});

test('a hull fits through the bastion mouth and comes to rest on the recessed shutter', () => {
  const port=createBastion();
  port.updateMatrixWorld(true);
  const resolve=createMapContact(port.children);
  const flight={position:v(0,0,-240),velocity:v(0,0,-240)};
  assert.equal(resolve(v(0,0,0),flight),false);
  flight.position.z=-400;
  assert.equal(resolve(v(0,0,-240),flight),true);
  assert.ok(flight.position.z < -260 && flight.position.z > -268);
});
