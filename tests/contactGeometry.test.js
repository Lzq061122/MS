import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh } from 'three';
import { worstContact } from '../tools/contactGeometry.mjs';

test('mesh contact depth remains in world metres when a cached assembly rotates, scales and separates',()=>{
  const fixture=new Group();
  fixture.rotation.set(.18,-.37,.61);
  fixture.scale.set(1.7,.8,1.2);
  const a=new Mesh(new BoxGeometry(2,2,2)), b=a.clone();
  fixture.add(a,b);
  for(const [spacing,expected] of [[1.86,.238],[2.10,0]]) {
    b.position.x=spacing;
    fixture.updateMatrixWorld(true);
    const {depth}=worstContact([a],[b],{depth:0});
    assert.ok(Math.abs(depth-expected)<1e-7);
  }
});
