import { JET_BANKS, MAIN_ACCELERATION } from './nozzles.js';

// Estimate the normal, chest-held X manoeuvre. Attitude jet impulse also consumes fuel,
// so an impulse budget only establishes a necessary condition for a complete stop.
export function cockpitTelemetry(flight, intent, panelPress) {
  const local = flight.velocity.clone().applyQuaternion(flight.orientation.clone().invert());
  const speed = local.length(), direction = local.clone().normalize(), systems = flight.sortie;
  const ratio = flight.propulsion.designMass / flight.body.mass * (systems?.driveFactor ?? 1);
  const acceleration = [JET_BANKS[0].acceleration, JET_BANKS[1].acceleration,
    JET_BANKS[2].acceleration + (direction.z > 0 ? MAIN_ACCELERATION * flight.mainScale : 0)];
  const capacity = Math.min(...acceleration.map((a,i) =>
    Math.abs(direction.getComponent(i)) < 1e-6 ? Infinity : a * ratio / Math.abs(direction.getComponent(i))));
  const sufficient = !systems || systems.fuel >= speed * .105;
  return {
    drift: local.toArray(), rate: flight.angularVelocity.toArray(), mass: flight.body.mass,
    stop: !sufficient || capacity <= 0 ? null :
      {time: speed / capacity, distance: .5 * speed * speed / capacity},
    canBrake: sufficient, panelPress, ports: flight.nozzles.map(port => Math.round(port.level * 100)),
    input: [intent.x || 0, intent.y || 0, intent.z || 0, intent.roll || 0],
    gun: flight.weaponDirection.toArray(), trigger: !!intent.trigger,
  };
}
