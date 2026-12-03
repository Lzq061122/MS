import {writeFileSync} from 'node:fs';
import {Group,Scene} from 'three';
import {Flight} from '../../../src/flight.js';
import {SortieSystems} from '../../../src/sortieSystems.js';
import {Armament} from '../../../src/armament.js';
import {createAirframe} from '../../../src/airframe.js';
import {createRange} from '../../../src/range.js';

const samples = [];
for (const weapon of ['rifle','bazooka']) {
  const flight = new Flight();
  flight.sortie = new SortieSystems('remote');
  const hull = createAirframe(new Group(), flight);
  const range = createRange(new Scene());
  range.reset('pod','station');
  const arms = new Armament(flight,range,hull);
  arms.reset('remote');
  arms.select(weapon);
  for (let i=0;i<480;i++) {
    flight.update(1/120,{});
    arms.update(1/120);
    hull.update(flight);
  }
  const beforeV=flight.velocity.clone(), beforeH=flight.worldMomentum.clone();
  const grip=flight.body.limbs.rightArm.angle.clone(), wrist=flight.body.wrist.clone();
  const fired=arms.trigger();
  samples.push({weapon,fired,mass:flight.body.mass,deltaSpeed:flight.velocity.clone().sub(beforeV).length(),
    deltaMomentum:flight.worldMomentum.clone().sub(beforeH).toArray(),instantArmAngleChange:grip.distanceTo(flight.body.limbs.rightArm.angle),
    instantWristAngleChange:wrist.distanceTo(flight.body.wrist)});
}
writeFileSync(new URL('recoil.json',import.meta.url),JSON.stringify(samples,null,2)+'\n');
