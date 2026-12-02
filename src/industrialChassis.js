import { toGullFlight } from './gullFrame.js';

export function buildIndustrialTorso(k, torso, head, waist, pack) {
  const { module, shell, block, mid, dark } = k;
  module(torso,'crewCell','equipment');
  module(torso,'ventralAccessHatch','armor');
  module(head,'sensorCarriage','frame');
  module(head,'sensorHood','armor');
  module(head,'pairedRangefinder','equipment');
  module(head,'communicationsTab','equipment');
  module(waist,'pelvicCrossmember','frame');
  module(waist,'frontKeel','armor');
  module(pack,'powerCassette','equipment');
  module(pack,'dorsalFrame','frame');
  for (const side of ['port','starboard']) {
    module(torso,side+'ShoulderBridge','frame');
    for (const suffix of ['CollarPlate','AbdomenGuard','ChestCheek']) module(torso,side+suffix,'armor');
    for (const suffix of ['FlankApron','RearApron','HipApron']) module(waist,side+suffix,'armor');
    module(pack,side+'DriveCassette','equipment');
    module(pack,side+'DriveCover','armor');
  }
  // The removable tray occupies the gap between the pressure shell and the exterior service hatch.
  const bay=module(torso,'avionicsTray','equipment');
  bay.position.copy(toGullFlight([0,10.55,1.56]));
  shell(bay,0,0,0,.63,.35,.08,mid);
  for (const x of [-.19,0,.19]) block(bay,x,.01,-.054,.14,.23,.039,dark);
}
