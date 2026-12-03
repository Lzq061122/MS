import { Euler, Matrix3, Quaternion, Vector3 } from 'three';
import {GULL_SCALE} from './gullFrame.js';
import {gullJoints} from './gullJointFit.js';
import { easeExchange, modulePose } from './equipmentExchange.js';
import { EQUIPMENT_MASS, EQUIPMENT_SHAPE, FUNNEL_DOCKS, HAMMER_HEAD_MASS, HAMMER_SOCKET, LOADOUTS, RIFLE_GRIP_ROLL, SHIELD_DIMENSIONS, SHIELD_MASS, SHIELD_POSITION, SHIELD_ROTATION, SHOULDER_POSE, WEAPON_MOUNTS, hammerHeadOffset } from './armamentLayout.js';

const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const GRIP_INBOARD = .333 * GULL_SCALE;
export const GRIP_REACH = .50 * GULL_SCALE;
export const SUPPORT_OFFSET = vec(-2.43,.18,.18).multiplyScalar(GULL_SCALE);
export const LIMBS = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
export const AXES = ['x', 'y', 'z'];
export const JOINT_RANGE = { arm: [1.22, 1.05, 0.65], leg: [0.8, 0.59, 0.51] };
export const isArm = (name) => name.endsWith('Arm');
const IDENTITY = new Quaternion();
const FRONT = vec(0, 0, -1);
const WRIST_ROLL = vec(0,0,1);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function part(mass, width, height, depth) {
  const k = mass / 12;
  return {
    mass,
    localInertia: vec(
      k * (height ** 2 + depth ** 2),
      k * (width ** 2 + depth ** 2),
      k * (width ** 2 + height ** 2),
    ),
    pos: vec(),
    prevPos: vec(),
    rot: new Quaternion(),
    prevRot: new Quaternion(),
    inertia: new Matrix3(),
  };
}

function makeLimb(name) {
  const arm = isArm(name);
  const bind=gullJoints(name);
  // The limb masses are design estimates. Measure each inertia box along the
  // actual load-bearing link so a long tibia keeps its full moment arm.
  const segments=(arm?[[1850,.83,.88],[1350,.79,.86]]:[[3400,1.17,1.32],[2600,1.35,1.39]])
    .map(([mass,width,depth],i)=>{
      const axis=i?bind.lower:bind.upper;
      const segment=part(mass,width*GULL_SCALE,axis.length(),depth*GULL_SCALE);
      segment.inertiaAxes=new Quaternion().setFromUnitVectors(vec(0,-1,0),axis.clone().normalize());
      return segment;
    });
  return {
    name,
    angle: vec(),
    speed: vec(),
    axis: [vec(), vec(), vec()],
    column: [vec(), vec(), vec()],
    ...bind,
    parts: segments,
    rotation: new Quaternion(),
    elbow: 0,
    elbowSpeed: 0,
    rest: name==='leftArm'?new Quaternion().setFromAxisAngle(vec(0,0,1),-.32):new Quaternion(),
    lowerRotation: new Quaternion(),
    endpoint: vec(),
  };
}

// All geometry is evaluated in the torso frame. Each component contributes its
// own spin and the angular momentum of its moving mass about the whole-body CoM.
export class ArticulatedBody {
  constructor() {
    this.core = part(13800, 2.6*GULL_SCALE, 3.1*GULL_SCALE, 2.2*GULL_SCALE);
    this.core.pos.set(0, .1*GULL_SCALE, .25*GULL_SCALE);
    this.limbs = Object.fromEntries(LIMBS.map((name) => [name, makeLimb(name)]));
    this.device = part(1850, 0.86, 1.02, 3.16);
    this.limbs.rightArm.parts.push(this.device);
    this.parts = [this.core, ...LIMBS.flatMap((name) => this.limbs[name].parts)];
    this.mass = this.parts.reduce((sum, item) => sum + item.mass, 0);
    this.center = vec();
    this.inertia = new Matrix3();
    this.inverse = new Matrix3();
    this.shapeMomentum = vec();
    this.shapeLinearMomentum = vec();
    this.weaponLocal = FRONT.clone();
    this.wrist = vec();
    this.wristSpeed = vec();
    this._wristRotation = new Quaternion();
    this._relative = new Quaternion();
    this._inertiaRotation = new Quaternion();
    this._elbowRotation = new Quaternion();
    this.supportPoint = vec();
    this.supportWrist = vec();
    this.supportOffset = SUPPORT_OFFSET.clone();
    this.leftHandRotation = new Quaternion();
    this.rightHandRotation = new Quaternion();
    this.gripRoll = 0;
    this.wristFollow = 0;
    this.hammerLength = 0;
    this.hammerAzimuth = 0;
    this.hammerLift = 0;
    this.saberTilt = 0;
    this.saberRoll = 0;
    this.hammerOutlet = vec(...HAMMER_SOCKET).multiplyScalar(GULL_SCALE);
    this.hammerDisplacement = vec();
    this.gripDistance = Infinity;
    this._rotated = [vec(), vec(), vec()];
    this._angles = new Euler(0, 0, 0, 'YXZ');
    this._a = vec();
    this._b = vec();
    this._c = vec();
    this._r = vec();
    this._jaw = vec();
    this._velocity = vec();
    this._spin = vec();
    this.evaluate(0);
  }

  installEquipment(loadout, held, onRack) {
    const right=this.limbs.rightArm;
    const pose=SHOULDER_POSE[held];
    this.gripRoll=held==='rifle'?RIFLE_GRIP_ROLL:0;
    right.rest.identity();
    right.elbow=pose?.elbow ?? 0;
    if(held!=='saber')this.saberTilt=this.saberRoll=0;
    this.supportOffset.copy(SUPPORT_OFFSET);
    if(pose) {
      right.rest.setFromEuler(this._angles.set(pose.pitch,0,pose.roll,'ZXY'));
      this.supportOffset.fromArray(pose.support).multiplyScalar(GULL_SCALE);
    }
    right.parts.length=2;
    const mass=EQUIPMENT_MASS[held]-(held==='hammer'?HAMMER_HEAD_MASS:0);
    this.device=part(mass,...EQUIPMENT_SHAPE[held]);
    right.parts.push(this.device);
    this.hammerHead=held==='hammer'?part(HAMMER_HEAD_MASS,.78,.78,.78):null;
    if(this.hammerHead) right.parts.push(this.hammerHead);
    else this.hammerLength=0;
    this.parts=[this.core,...LIMBS.flatMap(name=>this.limbs[name].parts)];
    if(this.exchange) {
      // The wrist is still the aim frame after the back carrier takes the load.
      this.outgoing=part(mass,...EQUIPMENT_SHAPE[held]);
      this.parts[this.parts.indexOf(this.device)]=this.outgoing;
    }
    this.shield=loadout==='close'?part(SHIELD_MASS,...SHIELD_DIMENSIONS):null;
    if(this.shield)this.parts.push(this.shield);
    const mount=(id,at)=>{
      const device=part(EQUIPMENT_MASS[id],...EQUIPMENT_SHAPE[id]);
      device.pos.fromArray(at);
      if(id===this.exchange?.to)this.incoming=device;
      this.parts.push(device);
    };
    for(const id of LOADOUTS[loadout]) {
      if(id==='funnels') {
        FUNNEL_DOCKS.forEach((dock,i)=>{if(onRack[i]) mount('funnel',dock);});
      } else if(id!==held) mount(id,WEAPON_MOUNTS[id]);
    }
    this.mass=this.parts.reduce((sum,item)=>sum+item.mass,0);
    if(this.exchange)this.exchangePosture();
    this.evaluate(0);
  }

  exchangePosture() {
    const e=this.exchange;
    const a=SHOULDER_POSE[e.from], b=SHOULDER_POSE[e.to];
    const t=easeExchange(e.progress,.38,.78);
    const present=easeExchange(e.progress,0,.22)-easeExchange(e.progress,.78,1);
    const mix=(x,y)=>x+(y-x)*t;
    const right=this.limbs.rightArm;
    right.elbow=mix(e.startElbow,b?.elbow ?? 0)+.42*present;
    right.rest.setFromEuler(this._angles.set(mix(a?.pitch ?? 0,b?.pitch ?? 0),-.18*present,
      mix(a?.roll ?? 0,b?.roll ?? 0)+.10*present,'ZXY'));
    this.gripRoll=mix(e.from==='rifle'?RIFLE_GRIP_ROLL:0,e.to==='rifle'?RIFLE_GRIP_ROLL:0);
  }

  exchangeWeight(id,atRack,weight) {
    const frame=this.device;
    modulePose(id,atRack,frame.pos,frame.rot,weight.pos,weight.rot);
    // Held inertia is referred to the yoke, independent of the shell's mounting offset.
    modulePose(id,0,frame.pos,frame.rot,this._a,this._relative);
    weight.pos.addScaledVector(this._a.sub(frame.pos),atRack-1);
  }

  evaluate(dt) {
    for (const p of this.parts) {
      p.prevPos.copy(p.pos);
      p.prevRot.copy(p.rot);
    }
    this.core.rot.copy(IDENTITY);
    for (const name of LIMBS) {
      const limb = this.limbs[name],
        angle = limb.angle;
      const rotation = limb.rotation.setFromEuler(this._angles.set(angle.x, angle.y, angle.z, 'YXZ'));
      const a = limb.parts[0],
        b = limb.parts[1];
      a.rot.copy(rotation).multiply(limb.rest);
      this._elbowRotation.setFromAxisAngle(this._a.set(1, 0, 0), limb.elbow);
      b.rot.copy(a.rot).multiply(this._elbowRotation);
      a.pos.copy(limb.upper).multiplyScalar(0.5).applyQuaternion(a.rot).add(limb.pivot);
      const elbow = this._b.copy(limb.upper).applyQuaternion(a.rot).add(limb.pivot);
      b.pos.copy(limb.lower).multiplyScalar(0.5).applyQuaternion(b.rot).add(elbow);
      limb.endpoint.copy(limb.lower).applyQuaternion(b.rot).add(elbow);
      if (name==='leftArm' && this.shield) {
        this.shield.pos.fromArray(SHIELD_POSITION).applyQuaternion(b.rot).add(elbow);
        this.shield.rot.copy(b.rot).multiply(SHIELD_ROTATION);
      }
      if (name === 'rightArm') {
        this._wristRotation.setFromEuler(this._angles.set(this.wrist.x, this.wrist.y, 0, 'YXZ'));
        this.device.rot.copy(rotation).multiply(this._wristRotation);
        this.weaponLocal.copy(FRONT).applyQuaternion(this.device.rot);
        this.device.rot.multiply(this._elbowRotation.setFromAxisAngle(this._a.set(1,0,0),this.saberTilt));
        if(this.saberRoll)this.device.rot.multiply(this._elbowRotation.setFromAxisAngle(WRIST_ROLL,this.saberRoll));
        this.device.pos.copy(limb.endpoint).add(this._a.copy(FRONT).applyQuaternion(this.device.rot).multiplyScalar(0.96*GULL_SCALE));
        if(this.hammerHead) {
          this.hammerHead.rot.copy(this.device.rot);
          hammerHeadOffset(this.hammerDisplacement,this.hammerLength,this.hammerAzimuth,this.hammerLift).applyQuaternion(this.device.rot);
          this.hammerHead.pos.copy(this.hammerOutlet).applyQuaternion(this.device.rot).add(this.device.pos)
            .add(this.hammerDisplacement);
        }
        this.supportWrist.copy(this.supportOffset).applyQuaternion(this.device.rot).add(limb.endpoint);
        this.supportPoint.set(GRIP_INBOARD,0,-GRIP_REACH).applyAxisAngle(WRIST_ROLL,-this.gripRoll)
          .applyQuaternion(this.device.rot).add(this.supportWrist);
      }
    }
    if(this.exchange) {
      const e=this.exchange;
      this.exchangeWeight(e.from,e.oldRack,this.outgoing);
      this.exchangeWeight(e.to,e.newRack,this.incoming);
      if(this.hammerHead)this.hammerHead.pos.lerp(this.outgoing.pos,e.oldRack);
    }
    this.gripDistance = this.limbs.leftArm.endpoint.distanceTo(this.supportWrist);
    this.rightHandRotation.copy(this.device.rot).multiply(this._relative.setFromAxisAngle(WRIST_ROLL,this.gripRoll));
    this._relative.setFromAxisAngle(WRIST_ROLL,-this.gripRoll).premultiply(this.device.rot);
    this.leftHandRotation.copy(this.limbs.leftArm.parts[1].rot).slerp(this._relative,this.wristFollow);
    this.center.set(0, 0, 0);
    for (const p of this.parts) this.center.addScaledVector(p.pos, p.mass);
    this.center.multiplyScalar(1 / this.mass);
    const tensor = this.inertia.elements;
    tensor.fill(0);
    this.shapeMomentum.set(0, 0, 0);
    this.shapeLinearMomentum.set(0, 0, 0);
    for (const p of this.parts) {
      const r = this._r.copy(p.pos).sub(this.center),
        axes = this._rotated;
      const principal=p.inertiaAxes?this._inertiaRotation.copy(p.rot).multiply(p.inertiaAxes):p.rot;
      axes[0].set(1, 0, 0).applyQuaternion(principal);
      axes[1].set(0, 1, 0).applyQuaternion(principal);
      axes[2].set(0, 0, 1).applyQuaternion(principal);
      const local = p.inertia.elements;
      for (let row = 0; row < 3; row++)
        for (let col = row; col < 3; col++) {
          let spinInertia = 0;
          for (let k = 0; k < 3; k++) {
            spinInertia +=
              p.localInertia.getComponent(k) * axes[k].getComponent(row) * axes[k].getComponent(col);
          }
          local[col * 3 + row] = local[row * 3 + col] = spinInertia;
          const shift = (row === col ? r.lengthSq() : 0) - r.getComponent(row) * r.getComponent(col);
          tensor[col * 3 + row] += spinInertia + p.mass * shift;
          if (row !== col) tensor[row * 3 + col] = tensor[col * 3 + row];
        }
      if (dt > 0) {
        const v = this._velocity
          .copy(p.pos)
          .sub(p.prevPos)
          .multiplyScalar(1 / dt);
        this.shapeLinearMomentum.addScaledVector(v,p.mass);
        this.shapeMomentum.addScaledVector(this._a.crossVectors(r, v), p.mass);
        const dq = this._relative.copy(p.prevRot).invert().premultiply(p.rot);
        const sign = dq.w < 0 ? -1 : 1;
        const spin = this._spin.set(sign * dq.x, sign * dq.y, sign * dq.z);
        const sin = spin.length();
        spin.multiplyScalar(sin > 1e-10 ? (2 * Math.atan2(sin, Math.abs(dq.w))) / (sin * dt) : 2 / dt);
        this.shapeMomentum.add(spin.applyMatrix3(p.inertia));
      }
    }
    this.inverse.copy(this.inertia).invert();
    for (const name of LIMBS) {
      const limb = this.limbs[name],
        angle = limb.angle;
      const sy = Math.sin(angle.y),
        cy = Math.cos(angle.y),
        sx = Math.sin(angle.x),
        cx = Math.cos(angle.x);
      limb.axis[0].set(cy, 0, -sy);
      limb.axis[1].set(0, 1, 0);
      limb.axis[2].set(sy * cx, -sx, cy * cx);
      for (let i = 0; i < 3; i++) {
        const axis = limb.axis[i],
          column = limb.column[i].set(0, 0, 0);
        for (const component of limb.parts) {
          const p=this.exchange && component===this.device ? this.outgoing : component;
          const share=this.exchange && (component===this.device || component===this.hammerHead)
            ? 1-this.exchange.oldRack : 1;
          const r = this._a.copy(p.pos).sub(this.center);
          const dp = this._b.copy(p.pos).sub(limb.pivot);
          const v = this._c.crossVectors(axis, dp);
          column.addScaledVector(this._jaw.crossVectors(r, v), p.mass*share);
          column.addScaledVector(this._jaw.copy(axis).applyMatrix3(p.inertia),share);
        }
      }
    }
  }

  // Find the elbow bend from the two segment lengths, then swing the shoulder
  // towards the support handle. The actual arm still has finite joint rates.
  supportPose(out, target=this.supportWrist) {
    const limb = this.limbs.leftArm,
      u = limb.upper,
      l = limb.lower;
    const delta = this._a.copy(target).sub(limb.pivot);
    const cosine = u.y * l.y + u.z * l.z;
    const sine = u.z * l.y - u.y * l.z;
    const dot = (delta.lengthSq() - u.lengthSq() - l.lengthSq()) / 2 - u.x*l.x;
    const elbow = clamp(
      Math.atan2(sine, cosine) + Math.acos(clamp(dot / Math.hypot(cosine, sine), -1, 1)),
      -0.9,
      1.26,
    );
    const base = this._b
      .copy(l)
      .applyAxisAngle(this._c.set(1, 0, 0), elbow)
      .add(u)
      .applyQuaternion(limb.rest);
    const swing=this._wristRotation.setFromUnitVectors(base.normalize(), delta.normalize());
    // A shoulder can also swivel about the reach line. Turning the elbow
    // outboard keeps the forearm outside the pressure cell while closing.
    this._relative.copy(swing).premultiply(this._elbowRotation.setFromAxisAngle(delta,.60));
    const angles=this._angles.setFromQuaternion(this._relative,'YXZ');
    out.set(angles.x,angles.y,angles.z);
    return elbow;
  }
}

export function reachAngle(value, speed, goal, rate, acceleration, dt) {
  const error = goal - value;
  const stoppingSpeed = Math.sqrt(2 * acceleration * Math.abs(error));
  const targetSpeed = Math.sign(error) * Math.min(rate, stoppingSpeed, Math.abs(error) * 9);
  const next = speed + clamp(targetSpeed - speed, -acceleration * dt, acceleration * dt);
  return Math.abs(next * dt) > Math.abs(error) && next * error > 0 ? error / dt : next;
}
