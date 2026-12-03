import { Vector3 } from 'three';
import { GULL_SCALE, toGullFlight } from './gullFrame.js';

export const BOOST_RATIO = 1.9;
export const MAIN_ACCELERATION = 5.3;

// Commanded acceleration leaves capacity (N/kg) for trim around the lower
// centre of mass. Differential force around the fixed lever
// gives the matching moment. The axial stations split each output left/right.
export const JET_BANKS = [
  { name: 'lateral', axis: 'x', turn: 'y', arm: 1.22 * GULL_SCALE, line: [0,9.68,0], acceleration: 3.3, capacityPerKg: 5.3 },
  { name: 'vertical', axis: 'y', turn: 'z', arm: 1.15 * GULL_SCALE, line: [0,9.68,-1.22], acceleration: 3.0, capacityPerKg: 4.8 },
  { name: 'axial', axis: 'z', turn: 'x', arm: 1.43 * GULL_SCALE, line: [0,9.68,0], acceleration: 2.7, capacityPerKg: 10.0 },
];

export class NozzleArray {
  constructor(mass, neutralCenter) {
    this.designMass=mass;
    this.ports = [];
    this.main = [];
    this.stations = {};
    this.center = neutralCenter.clone();
    this._estimate = new Vector3();
    this.lines = JET_BANKS.map(bank => toGullFlight(bank.line));
    this._moment = new Vector3();
    this._arm = new Vector3();
    this._load = new Vector3();
    const add = (id, label, bank, coordinates, axis, sign, capacity) => {
      const direction = new Vector3();
      direction[axis] = sign;
      const port = {
        id,
        label,
        bank,
        kind: bank === 'main' ? 'main' : 'rcs',
        position: toGullFlight(coordinates),
        direction,
        exhaust: direction.clone().negate(),
        capacity,
        force: 0,
        level: 0,
      };
      this.ports.push(port);
      return port;
    };
    for (const side of [-1, 1]) {
      this.main.push(
        add(
          side < 0 ? 'main-L' : 'main-R',
          side < 0 ? '左主喷管' : '右主喷管',
          'main',
          [side * .96, 9.68, -1.809],
          'z',
          -1,
          (mass * MAIN_ACCELERATION * BOOST_RATIO) / 2,
        ),
      );
    }
    for (const bank of JET_BANKS) {
      const stations = [];
      this.stations[bank.name] = stations;
      for (const lever of [-1, 1]) {
        const station = { lever, ports: [] };
        stations.push(station);
        for (const sign of [-1, 1]) {
          const split = bank.name === 'axial' ? [-1, 1] : [0];
          for (const side of split) {
            let coordinates, label, id;
            if (bank.name === 'lateral') {
              coordinates = [-sign * (lever < 0 ? 1.10 : 1.76), 9.68, -lever * 1.22];
              label = (lever < 0 ? '前腰' : '后腰') + (sign > 0 ? '左' : '右') + '横喷';
              id = 'lat-' + (lever < 0 ? 'F' : 'A') + (sign > 0 ? 'L' : 'R');
            } else if (bank.name === 'vertical') {
              coordinates = [lever * 1.15, 9.68-sign*.78, -1.22];
              label = (lever < 0 ? '左舷' : '右舷') + (sign > 0 ? '下' : '上') + '喷';
              id = 'vert-' + (lever < 0 ? 'L' : 'R') + (sign > 0 ? 'D' : 'U');
            } else {
              const upper = lever > 0;
              coordinates = [side * (upper ? (sign>0?.80:1.22) : .13), 9.68 + lever * 1.43,
                sign > 0 ? (upper ? 1.45 : 1.86) : (upper ? -1.02 : -1.03)];
              label = (upper ? '上舱肩' : '下背包') + (side < 0 ? '左' : '右') + (sign > 0 ? '前喷' : '后喷');
              id = 'ax-' + (lever < 0 ? 'D' : 'U') + (side < 0 ? 'L' : 'R') + (sign > 0 ? 'F' : 'A');
            }
            const port = add(
              id,
              label,
              bank.name,
              coordinates,
              bank.axis,
              sign,
              (mass * bank.capacityPerKg * BOOST_RATIO) / (2 * split.length),
            );
            station.ports.push(port);
          }
        }
      }
    }
  }

  // Realize the desired wrench with individual one-way outlets. All lever
  // arms are then measured around the *current* full-body center of mass.
  allocate(
    mass,
    currentCenter,
    boosted,
    wantedAcceleration,
    wantedTorque,
    explicit,
    rolling,
    force,
    torque,
    attitudeAssist = true,
    mainScale = 1,
  ) {
    const power = boosted ? 1 : 1 / BOOST_RATIO;
    const mainLimit=this.designMass*MAIN_ACCELERATION*BOOST_RATIO*power*mainScale;
    const mainForce=Math.min(mainLimit,Math.max(0,-wantedAcceleration.z*mass));
    this._estimate.copy(wantedAcceleration).multiplyScalar(mass);
    this._moment.set(0,0,0);
    if (attitudeAssist) {
      JET_BANKS.forEach((bank, index) => {
        this._load.set(0,0,0)[bank.axis] = this._estimate[bank.axis];
        this._arm.copy(this.lines[index]).sub(currentCenter);
        this._moment.sub(this._arm.cross(this._load));
      });
    }
    // The two ends of a bank can deliver translation ± differential thrust.
    // Scale the entire acceleration together so trim cannot bend a drift or a
    // braking vector. Explicit turns reserve differential authority first.
    let fraction=1;
    for (const bank of JET_BANKS) {
      const capacity=this.designMass * bank.capacityPerKg * BOOST_RATIO * power;
      const travel=Math.abs((this._estimate[bank.axis]+(bank.axis==='z'?mainForce:0))/capacity);
      const trim=this._moment[bank.turn]/(capacity*bank.arm);
      const turn=explicit||(bank.turn==='z'&&rolling)
        ? Math.max(-1,Math.min(1,wantedTorque[bank.turn]/(capacity*bank.arm))) : 0;
      if (travel+trim>0) fraction=Math.min(fraction,(1-turn)/(travel+trim));
      if (travel-trim>0) fraction=Math.min(fraction,(1+turn)/(travel-trim));
    }
    for (const port of this.main) {
      port.force = fraction * mainForce / this.main.length;
      port.level = port.force / port.capacity;
    }
    let rotationLoad=0;
    for (const bank of JET_BANKS) {
      const capacity=this.designMass*bank.capacityPerKg*BOOST_RATIO*power;
      const translation=fraction*(this._estimate[bank.axis]+(bank.axis==='z'?mainForce:0))/capacity;
      const limit=Math.max(0,1-Math.abs(translation));
      const rotation=Math.max(-limit,Math.min(limit,
        (wantedTorque[bank.turn]+fraction*this._moment[bank.turn])/(capacity*bank.arm)));
      rotationLoad=Math.max(rotationLoad,Math.abs(rotation)*power);
      for (const station of this.stations[bank.name]) {
        const stationDemand=translation+station.lever*rotation;
        for(const port of station.ports){
          port.level=power*Math.max(0,Math.min(1,stationDemand*port.direction[bank.axis]));
          port.force=port.level*port.capacity;
        }
      }
    }
    force.set(0, 0, 0);
    torque.set(0, 0, 0);
    for (const port of this.ports) {
      if (port.force <= 0) continue;
      const load = this._load.copy(port.direction).multiplyScalar(port.force);
      force.add(load);
      this._arm.copy(port.position).sub(currentCenter);
      torque.add(this._moment.crossVectors(this._arm, load));
    }
    return rotationLoad;
  }
}
