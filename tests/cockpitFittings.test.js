import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readBlenderMeshes } from '../src/blenderMeshes.js';
import fittings from '../src/cockpitFittings.json' with { type: 'json' };

// A screen can remain readable at its centre while a nearby instrument's
// visor covers the speed or mode label in the first or last row.
test('the twelve readable screen areas stay clear of the Blender fittings', async () => {
  const loader = new GLTFLoader().register(parser => ({
    name: 'cabinetGeometry',
    beforeRoot() {
      for (const mesh of parser.json.meshes) for (const p of mesh.primitives) delete p.material;
    },
  }));
  const eye = new Vector3();
  for (const [preset, count] of [['analog', 56], ['linear', 54], ['panorama', 54]]) {
    const kit = await readFile(new URL('../assets/cockpits/' + preset + '.glb', import.meta.url));
    const { scene } = await loader.parseAsync(kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength), '');
    const mounts = readBlenderMeshes(fittings[preset]).children[0];
    const meshes = [], enclosure=[];
    scene.getObjectByName('cockpit-'+preset).traverseVisible(node=>{if(node.isMesh)enclosure.push(node);});
    let total = 0;
    for (const fitting of [...mounts.children]) {
      const parent = scene.getObjectByName(fitting.name);
      assert.ok(parent, preset + ' ' + fitting.name);
      parent.add(fitting);
      for (const mesh of fitting.children) {
        meshes.push(mesh);
        total += mesh.userData.sourceParts.length;
      }
    }
    assert.equal(total, count);
    scene.updateMatrixWorld(true);
    for (const key of ['navigation', 'actuator', 'limb', 'fire']) {
      const screen = scene.getObjectByName(key + 'DisplayGlass');
      screen.geometry.computeBoundingBox();
      const { min, max } = screen.geometry.boundingBox;
      // A broad sheet can lie in front of a monitor between its three corners.
      // Test the installed wall and housing as well as the detailed fittings.
      for(let y=0;y<9;y++)for(let x=0;x<13;x++) {
        const p=screen.localToWorld(new Vector3(
          min.x+(.05+.90*x/12)*(max.x-min.x),min.y+(.05+.90*y/8)*(max.y-min.y),0));
        const ray=new Raycaster(eye,p.clone().normalize(),.001,p.length()-.0001);
        assert.ok(!ray.intersectObjects(enclosure,false)[0],preset+' '+key+' behind enclosure at '+x+','+y);
      }
      for (let y = 0; y < 31; y++) for (let x = 0; x < 51; x++) {
        const point = screen.localToWorld(new Vector3(
          min.x + (.05 + .90 * x / 50) * (max.x - min.x),
          min.y + (.05 + .90 * y / 30) * (max.y - min.y), 0,
        ));
        const sight = new Raycaster(eye, point.clone().normalize(), .001, point.length() - .0001);
        const [obstacle] = sight.intersectObjects(meshes, false);
        assert.ok(!obstacle, `${preset} ${key} row ${y}, column ${x}: ${obstacle?.object.name}`);
      }
    }
  }
});
