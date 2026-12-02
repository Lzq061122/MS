import { mkdir, writeFile } from 'node:fs/promises';
import { Group } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';
import { createEnemyArt } from '../src/enemyArt.js';
import { ENEMIES, createEnemyMotion } from '../src/enemyMotion.js';

// The binary exporter uses the browser FileReader wrapper around Blob.
// Node provides Blob.arrayBuffer() with the same bytes.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

export async function exportModel(root) {
  const flight = new Flight();
  const carrier = new Group();
  const hull = createAirframe(carrier, flight, {editable:true});
  hull.update(flight);
  const model = carrier.getObjectByName('airframe');
  // glTF viewers display every exported mesh. Export the hardware at rest,
  // preserving attachment nodes while omitting the simulation's exhaust glow.
  await mkdir(new URL('assets/',root),{recursive:true});
  for(const loadout of [null,'close','remote']) {
    if(loadout) {
      flight.mountEquipment(loadout,'rifle',[true,true,true]);
      hull.setArmament({loadout,held:'rifle'});
      hull.update(flight);
    }
    const exported=loadout?model.clone(true):model;
    if(loadout==='close') {
      // glTF has no portable visibility channel. Keep the deployable geometry
      // in the editable kit, folded to zero until its action is animated.
      const blade=exported.getObjectByName('beamBlade');
      blade.visible=true;
      blade.userData.deployedUnitScale=[1,1,1];
      blade.scale.setScalar(0);
      const shield=exported.getObjectByName('missionShield').clone(true);
      shield.position.set(0,0,0);
      shield.quaternion.identity();
      const shieldGlb=await new GLTFExporter().parseAsync(shield,{binary:true,trs:true});
      await writeFile(new URL('assets/Blender资产/武装与挂架/左臂盾牌.glb',root),new Uint8Array(shieldGlb));
    }
    const glb = await new GLTFExporter().parseAsync(exported, {binary:true, onlyVisible:true, trs:true});
    const filename='assets/GULL'+(loadout?'-'+loadout:'')+'.glb';
    await writeFile(new URL(filename,root),new Uint8Array(glb));
  }
  await mkdir(new URL('assets/opponents/',root),{recursive:true});
  for (const id of Object.keys(ENEMIES)) {
    const art = createEnemyArt(id);
    art.animate(createEnemyMotion(id), 0, 0);
    const glb = await new GLTFExporter().parseAsync(art.root, {binary:true, onlyVisible:true, trs:true});
    await writeFile(new URL('assets/opponents/' + id + '.glb',root), new Uint8Array(glb));
  }
}
