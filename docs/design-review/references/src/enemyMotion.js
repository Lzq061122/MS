import { Euler, Quaternion, Vector3 } from 'three';
import { Flight } from './flight.js';

const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const FRONT = vec(0, 0, -1);
const UP = vec(0, 1, 0);
const ZERO = vec();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const FRAME_LOCK_AIMING = .30;

// The course is an instruction to the pilot. Its samples never replace the
// vehicle's position, velocity or orientation after the initial spawn.
export const ENEMIES = {
  pod: {
    name: '铆钳', type: '轻型机动舱', signature: '短圆舱外伸出一只偏置作业钳',
    exercise: '看清它何时撤去平移推力，再跟住低速横移。',
    start: [-2,4,-44], span: [9,1,1], tempo: .27, cycle: 6.8,
    mass: 5400, force: [14500,9500,17000,11500], inertia: 17000, torque: 14000, rate: 1.0,
  },
  ms: {
    name: '折肩', type: '标准量产 MS', signature: '斜肩和窄腰之间露出承力架',
    exercise: '看右腕先转，再分辨胸口朝向和侧滑方向。',
    start: [-2,5,-61], span: [17,2.5,3], tempo: .25, cycle: 7.8,
  },
  skate: {
    name: '双梭', type: '宇宙专用半人形机', signature: '两台锥形推进舱取代小腿',
    exercise: '跟住斜穿视野的双梭，它收住主推后仍会沿速度方向掠过。',
    start: [-4,6,-64], span: [30,12,6], tempo: .34, cycle: 8.8,
    mass: 15600, force: [32500,35000,163000,28500], inertia: 109000, torque: 151000, rate: 1.5,
  },
  drone: {
    name: '缺月', type: '无人观测机', signature: '开口环内架着单枚观测镜',
    exercise: '沿上下交错的曲线细调手腕，减少整机反复转头。',
    start: [1,6,-42], span: [9,9,2], tempo: .38, cycle: 5.6,
    mass: 760, force: [6000,7400,6200,5700], inertia: 1650, torque: 4040, rate: 2.1,
  },
  heavy: {
    name: '重肩', type: '重装量产 MS', signature: '同型肩座上包覆宽甲和外伸背架',
    exercise: '与折肩比较，看重装机减速与带动胸甲转身需要多久。',
    start: [-2,5,-65], span: [15,2,9], tempo: .20, cycle: 9.2,
  },
  ma: {
    name: '鳌盖', type: '大型机动装甲', signature: '低矮宽壳前方分出成对翼钳',
    exercise: '用侧滑改变观察角度，读出宽壳转向和整体漂移的差别。',
    start: [-3,6,-87], span: [22,2,8], tempo: .16, cycle: 10.2,
    mass: 79000, force: [146000,92000,345000,113000], inertia: 2210000, torque: 633000, rate: .47,
  },
  boat: {
    name: '长脊', type: '小型宇宙战斗艇', signature: '窄长座舱脊线连接双尾发动机',
    exercise: '在长弧进出视野的过程中保持速度标记，观察艇首何时转回。',
    start: [-4,4,-73], span: [32,2,20], tempo: .25, cycle: 10.8,
    mass: 7300, force: [13000,11200,61500,14200], inertia: 102000, torque: 86000, rate: 1.18,
  },
};

function makeFlight(id) {
  const flight = new Flight();
  if (id === 'heavy') {
    // Fixed armour is lumped into a 6 × 5 × 4 m box around the torso.
    // Nozzle locations and their original maximum forces stay on the common frame.
    const extra = 11600, core = flight.body.core;
    core.mass += extra;
    core.localInertia.addScaledVector(vec(41,52,61), extra / 12);
    flight.body.mass += extra;
    flight.body.evaluate(0);
  }
  return flight;
}

export function createEnemyMotion(id, courseScale = 1, encounter = false, worldOffset) {
  if (!Object.hasOwn(ENEMIES,id)) throw new RangeError('Unknown opponent: ' + id);
  const spec = ENEMIES[id];
  const flight = id === 'ms' || id === 'heavy' ? makeFlight(id) : null;
  const position = flight?.position ?? vec(), velocity = flight?.velocity ?? vec();
  const orientation = flight?.orientation ?? new Quaternion();
  const angularVelocity = flight?.angularVelocity ?? vec(), acceleration = flight?.acceleration ?? vec();
  const mass = flight?.body.mass ?? spec.mass;
  const start = encounter ? vec(1, 0.4, -33) : vec(...spec.start);
  if (worldOffset) start.add(worldOffset);
  const reference = vec(), tangent = vec(), requested = vec();
  const local = vec(), desiredFacing = vec(), toPlayer = vec(), nose = vec(), axis = vec();
  const spinChange = vec(), rotation = new Quaternion(), inverse = new Quaternion();
  const sight = flight?.weaponDirection ?? vec();
  const pilot = {x:0, y:0, z:0, align:false};
  const crossing = id === 'skate' || id === 'boat';
  // Indoor exercises shorten the pilot's reference path and slow its reversals.
  // The same hull, mass, nozzles and controller still produce the actual motion.
  const span = vec(...spec.span).multiplyScalar(courseScale);
  const courseRate = spec.tempo * Math.sqrt(courseScale);
  const motion = {
    id, mass, flight, position, velocity, acceleration, orientation, angularVelocity,
    origin: flight?.bodyOrigin ?? position, sensorDirection: sight,
    thrust:0, turn:0, forwardThrust:0, reverseThrust:0, lateralThrust:0, verticalThrust:0,
    rotationalThrust:vec(),
    aiming:0, tagSerial:0, time:0, frameLocked:false, framedPoint:vec(), update,
  };

  position.copy(start);
  orientation.setFromEuler(new Euler(0, crossing ? -1.73 : Math.PI-.22, 0));
  if (flight) {
    flight.bodyOrigin.copy(flight.body.center).negate().applyQuaternion(orientation).add(position);
    flight.aimDirection.copy(FRONT).applyQuaternion(orientation);
    flight.bodyTarget.copy(flight.aimDirection);
  }
  sight.copy(FRONT).applyQuaternion(orientation);
  if (crossing) velocity.set(id === 'skate' ? 7 : 6, id === 'skate' ? 2 : 0, 0).multiplyScalar(courseScale);

  function sampleCourse(t) {
    const a = t * courseRate;
    const verticalRate = id === 'drone' ? 2 : 1;
    reference.set(span.x*Math.sin(a), span.y*Math.sin(a*verticalRate), span.z*(Math.cos(a)-1)).add(start);
    tangent.set(span.x*Math.cos(a), span.y*verticalRate*Math.cos(a*verticalRate), -span.z*Math.sin(a))
      .multiplyScalar(courseRate);
  }

  function update(dt, playerPosition = ZERO, emitter = position) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const count = Math.ceil(dt*60), h = dt/count;
    for (let i=0; i<count; i++) {
      motion.time += h;
      const phase = motion.time % spec.cycle;
      const until = spec.cycle - phase;
      motion.aiming = clamp(1 - until/1.65, 0, 1);
      const serial = Math.floor(motion.time/spec.cycle);
      const exposed = serial !== motion.tagSerial;
      motion.tagSerial = serial;
      if (!motion.frameLocked && motion.aiming >= FRAME_LOCK_AIMING) {
        motion.framedPoint.copy(playerPosition);
        motion.frameLocked = true;
      } else if (motion.aiming < FRAME_LOCK_AIMING && !exposed) {
        motion.frameLocked = false;
      }
      sampleCourse(motion.time);
      requested.subVectors(reference,position).multiplyScalar(.60)
        .addScaledVector(tangent,1.55).addScaledVector(velocity,-1.55);
      // The pod and legless unit include genuine unpowered drift in their exercise.
      if ((id === 'pod' && phase > 2.6 && phase < 4.0)
        || (id === 'skate' && phase > 2.1 && phase < 3.5)) requested.set(0,0,0);
      toPlayer.subVectors(motion.frameLocked ? motion.framedPoint : playerPosition,emitter).normalize();
      if (toPlayer.lengthSq() < .1) toPlayer.copy(sight);
      desiredFacing.copy(toPlayer);
      if (!encounter && !exposed && crossing && until > 3.6) {
        desiredFacing.copy(tangent).normalize();
      } else if (!encounter && !exposed && flight && until > 2.9) {
        desiredFacing.set(.77*Math.cos(motion.time*spec.tempo), .06, .64).normalize();
      } else if (!exposed && id === 'ma' && until > 3.5) {
        desiredFacing.set(.85*Math.cos(motion.time*spec.tempo), 0,.8).normalize();
      }
      if (flight) updateMS(h);
      else updateHull(h);
    }
  }

  function updateMS(h) {
    local.copy(requested).applyQuaternion(inverse.copy(orientation).invert());
    const scale = mass / flight.propulsion.designMass;
    pilot.x = local.x*scale/3.3;
    pilot.y = local.y*scale/3;
    pilot.z = -local.z*scale/(local.z < 0 ? 8 : 2.7);
    // Near exposure the actual arm attempts the frame first; it can reach its stop.
    pilot.align = motion.time % spec.cycle < spec.cycle-2.9;
    flight.aimDirection.copy(desiredFacing);
    flight.update(h,pilot);
    motion.thrust = flight.thrustLevel;
    motion.turn = Math.min(1, flight.angularVelocity.length());
    motion.forwardThrust = flight.thrusters.forward;
    motion.reverseThrust = flight.thrusters.back;
    motion.lateralThrust = flight.thrusters.right-flight.thrusters.left;
    motion.verticalThrust = flight.thrusters.up-flight.thrusters.down;
  }

  function updateHull(h) {
    const [side,up,forward,reverse] = spec.force;
    local.copy(requested).applyQuaternion(inverse.copy(orientation).invert()).multiplyScalar(mass);
    local.set(local.x / side, local.y / up, local.z / (local.z < 0 ? forward : reverse)).clampLength(0,1);
    motion.thrust = local.length();
    motion.forwardThrust = Math.max(0,-local.z);
    motion.reverseThrust = Math.max(0,local.z);
    motion.lateralThrust = local.x;
    motion.verticalThrust = local.y;
    acceleration.set(local.x*side, local.y*up, local.z*(local.z < 0 ? forward : reverse))
      .multiplyScalar(1/mass).applyQuaternion(orientation);
    position.addScaledVector(velocity,h).addScaledVector(acceleration,.5*h*h);
    velocity.addScaledVector(acceleration,h);

    // One effective rotational inertia approximates each rigid training prop.
    // Actuators apply bounded angular acceleration, also when arresting a turn.
    nose.copy(FRONT).applyQuaternion(orientation);
    axis.crossVectors(nose,desiredFacing);
    const sin = axis.length(), cos = clamp(nose.dot(desiredFacing),-1,1);
    if (sin > 1e-7) axis.multiplyScalar(1/sin);
    else axis.copy(UP).applyQuaternion(orientation);
    const desiredRate = Math.min(spec.rate, 2.1*Math.atan2(sin,cos));
    spinChange.copy(axis).multiplyScalar(desiredRate).sub(angularVelocity)
      .clampLength(0,h*spec.torque/spec.inertia);
    motion.rotationalThrust.copy(spinChange).applyQuaternion(inverse)
      .multiplyScalar(spec.inertia/(h*spec.torque));
    angularVelocity.add(spinChange);
    const speed = angularVelocity.length();
    if (speed > 1e-8) {
      axis.copy(angularVelocity).multiplyScalar(1/speed);
      orientation.premultiply(rotation.setFromAxisAngle(axis,speed*h)).normalize();
    }
    motion.turn = speed/spec.rate;
    sight.copy(FRONT).applyQuaternion(orientation);
  }
  return motion;
}
