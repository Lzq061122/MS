import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { createEnemyArt } from '../src/enemyArt.js';
import { createEnemyMotion, ENEMIES } from '../src/enemyMotion.js';

test('all seven opponents retain every authored mesh and emit from their facing sensors', () => {
  for (const [id, unit] of Object.entries(ENEMIES)) {
    const {root}=createEnemyArt(id);
    if(id==='ms'){
      let triangles=0,panels=0;
      root.traverse(n=>{
        if(n.isMesh && n.material.name.startsWith('forge-atlas-')){
          assert.ok(n.geometry.getAttribute('uv'));
          assert.ok(n.userData.combatPart);
          triangles+=n.geometry.index.count/3;panels++;
        }
      });
      assert.equal(triangles,26519);
      assert.equal(panels,36);
      assert.equal(root.getObjectByName('tagLens').parent.name,'rightArm wrist');
      assert.equal(root.getObjectByName('驾驶胸舱中央检修舌').userData.combatPart,'chest');
      continue;
    }
    const bytes=readFileSync(new URL('../assets/Blender资产/对练机体/'+unit.name+'.glb',import.meta.url));
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    for (const node of gltf.nodes) {
      const mesh=root.getObjectByName(node.name);
      assert.ok(mesh,unit.name+' '+node.name);
      const primitive=gltf.meshes[node.mesh].primitives[0];
      const actual=mesh.isMesh?mesh:mesh.children.find(child=>child.isMesh);
      assert.equal(actual.geometry.attributes.position.count,gltf.accessors[primitive.attributes.POSITION].count);
    }
    const panels=[];
    root.traverse(n=>{if(n.isMesh && n.material.name==='oxide')panels.push(n.material);});
    assert.ok(panels.length>0 && panels.every(m=>m.color.r>m.color.g*2),unit.name+' lost its oxide-red finish');
    const source=root.getObjectByName('tagLens');
    if (id==='ms'||id==='heavy') assert.equal(source.parent.name,'rightArm wrist');
    else {
      assert.match(source.parent.name,/凸面玻璃/);
      assert.ok(source.getWorldPosition(new Vector3()).z < new Box3().setFromObject(source.parent,true).min.z);
    }
  }
});

test('remodelled enemy elbows transport their wrist and live plume levels follow the nozzle bank', () => {
  for(const id of ['ms','heavy']) {
    const {root,animate}=createEnemyArt(id), motion=createEnemyMotion(id);
    const elbow=root.getObjectByName('rightArm elbow'), wrist=root.getObjectByName('rightArm wrist');
    const lamp=root.getObjectByName('tagLens'), initial=lamp.getWorldPosition(new Vector3());
    assert.equal(wrist.parent,elbow);
    const jets=[];
    root.traverse(object=>{if(object.userData.visualOnly)jets.push(object);});
    assert.equal(jets.length,motion.flight.nozzles.length);
    motion.update(1.0);
    animate(motion);
    assert.ok(initial.distanceTo(lamp.getWorldPosition(new Vector3()))>.05);
    assert.equal(jets.filter(n=>n.visible).length,motion.flight.nozzles.filter(n=>n.level>.015).length);
  }
});
