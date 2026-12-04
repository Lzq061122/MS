import { MathUtils, Quaternion, Vector3 } from 'three';
import { ArticulatedBody, AXES, isArm, JOINT_RANGE, LIMBS, reachAngle } from './ambac.js';
import { BOOST_RATIO, JET_BANKS, MAIN_ACCELERATION, NozzleArray } from './nozzles.js';
import { ArmWorkspace, STAGING_OFFSET } from './armWorkspace.js';
import { SHOULDER_POSE } from './armamentLayout.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const FRONT = v(0, 0, -1),
  UP = v(0, 1, 0),
  RIGHT = v(1, 0, 0);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const CAP = Math.PI / 180;

export class Flight {
  constructor({ attitudeJets = true, ambacAssist = true } = {}) {
    this.attitudeJets = attitudeJets;
    this.ambacAssist = ambacAssist;
    this.reset();
  }

  reset() {
    this.sortie = null;
    this.body = new ArticulatedBody();
    this.propulsion = new NozzleArray(this.body.mass, this.body.center);
    for(const [name,side] of [['leftLeg',-1],['rightLeg',1]]){
      const leg=this.body.limbs[name];
      leg.angle.set(0,0,side*.075);
      leg.elbow=-.40-side*.11;
    }
    this.body.evaluate(0);
    this.nozzles = this.propulsion.ports;
    this.position = v();
    this.velocity = v();
    this.acceleration = v();
    this.orientation = new Quaternion();
    this.angularVelocity = v();
    this.worldMomentum = v();
    this.bodyOrigin = v().copy(this.body.center).negate();
    this.aimDirection = FRONT.clone();
    this.weaponDirection = FRONT.clone();
    this.bodyTarget = FRONT.clone();
    this.joints = Object.fromEntries(LIMBS.map((n) => [n, this.body.limbs[n].angle]));
    this.thrusters = { right: 0, left: 0, up: 0, down: 0, forward: 0, back: 0 };
    this.thrustLevel = 0;
    this.jetLevel = 0;
    this.ambacLevel = 0;
    this.gripEngaged = false;
    this.supportClosure = 0;
    this._supportSeated = false;
    this._supportSlideSpeed = 0;
    this._armWorkspace = new ArmWorkspace();
    this.mode = 'TRACK';
    this.following = false;
    this._held = false;
    this._lastTurnAxis = v(0, -1, 0);
    this._inverse = new Quaternion();
    this._deltaRotation = new Quaternion();
    this._candidate = v();
    this._axis = v();
    this._forward = v();
    this._localAim = v();
    this._localTarget = v();
    this._requestedRate = v();
    this._localMomentum = v();
    this._remaining = v();
    this._omegaFree = v();
    this._rateRequest = Object.fromEntries(LIMBS.map((n) => [n, v()]));
    this._armGoal = v();
    this._supportGoal = v();
    this._stagingPoint = v();
    this._velLocal = v();
    this._torque = v();
    this._force = v();
    this._requestedAccel = v();
    this._impulse = v();
    this._roll = 0;
    this.heldEquipment = null;
    this.changeEquipment = false;
    this.rifleService = 0;
    this.strokeShoulder = v();
    this.strokeElbow = 0;
    this.overheadLift = 0;
    this.strokeActive = false;
    this.strokeTilt = 0;
    this.strokeRoll = 0;
    this.castAzimuth = 0;
    this.castLift = 0;
    this.hammerExtension = 0;
    this.wristScale = 1;
    this.mainScale = 1;
    return this;
  }

  mountEquipment(loadout,held,onRack) {
    // On separation or docking the reference CoM changes because the system
    // boundary changes. Keep the torso in place and give a co-moving unit
    // the velocity of its attachment. In-place hand/rack swaps keep the CoM.
    const oldMass=this.body.mass;
    const oldCenter=this.body.center.clone();
    const internalAngular=this.body.shapeMomentum.clone();
    const internalLinear=this.body.shapeLinearMomentum.clone();
    this.body.installEquipment(loadout,held,onRack);
    this.heldEquipment=held;
    if(this.body.mass!==oldMass) {
      const shift=this.body.center.clone().sub(oldCenter);
      // Rack-mounted units are stationary in the torso frame. Moving limbs
      // keep their internal P; translating its reference point by d changes
      // their internal angular momentum by -d × P.
      this.body.shapeLinearMomentum.copy(internalLinear);
      this.body.shapeMomentum.copy(internalAngular).sub(this._axis.crossVectors(shift,internalLinear));
      this.velocity.add(this._axis.crossVectors(this.angularVelocity,shift)
        .addScaledVector(internalLinear,1/this.body.mass-1/oldMass).applyQuaternion(this.orientation));
      this.position.add(shift.applyQuaternion(this.orientation));
      this.worldMomentum.copy(this.angularVelocity).applyMatrix3(this.body.inertia)
        .add(this.body.shapeMomentum).applyQuaternion(this.orientation);
    }
    this.bodyOrigin.copy(this.body.center).negate().applyQuaternion(this.orientation).add(this.position);
  }

  trainingImpulse(point, direction, amount) {
    this._impulse.copy(direction).multiplyScalar(amount);
    this.velocity.addScaledVector(this._impulse,1/this.body.mass);
    this.worldMomentum.add(this._axis.copy(point).sub(this.position).cross(this._impulse));
  }

  // Mouse deltas are directions in the *current cockpit view*. Once commanded,
  // a direction remains in space even as the torso turns or translates.
  aim(dxRadians, dyRadians) {
    if (!dxRadians && !dyRadians) return;
    const turn = Math.hypot(dxRadians, dyRadians);
    const aimLocal = this._localAim
      .copy(this.aimDirection)
      .applyQuaternion(this._inverse.copy(this.orientation).invert());
    if (-aimLocal.z < -0.999999) this._deltaRotation.setFromAxisAngle(this._lastTurnAxis, Math.PI);
    else this._deltaRotation.setFromUnitVectors(FRONT, aimLocal);
    // Transport the screen's two input axes to the current sightline. Pitch
    // must still work when the device is pointing straight out of a side port.
    this._axis
      .copy(RIGHT)
      .multiplyScalar(dyRadians)
      .addScaledVector(UP, -dxRadians)
      .normalize()
      .applyQuaternion(this._deltaRotation);
    this._lastTurnAxis.copy(this._axis);
    this._axis.applyQuaternion(this.orientation);
    this.aimDirection.applyAxisAngle(this._axis, turn).normalize();
  }

  update(dt, input = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const count = Math.ceil(dt / (1 / 120));
    for (let i = 0; i < count; i++) this._step(dt / count, input);
  }

  _step(dt, input) {
    this.sortie?.tick(dt,input.shield);
    this._inverse.copy(this.orientation).invert();
    this._forward.copy(FRONT).applyQuaternion(this.orientation);
    this._localAim.copy(this.aimDirection).applyQuaternion(this._inverse);
    this._localMomentum.copy(this.worldMomentum).applyQuaternion(this._inverse);
    this._roll = clamp(input.roll || 0, -1, 1);
    const allowSupport=!this.changeEquipment && this.heldEquipment!=='saber' && this.heldEquipment!=='hammer';
    const twoHand=allowSupport && !this.sortie?.shieldRequested && !!input.twoHand;
    if (!twoHand) this.gripEngaged = false;
    const yaw = Math.atan2(-this._localAim.x, -this._localAim.z);
    const pitch = Math.asin(clamp(this._localAim.y, -1, 1));
    const shouldered=Object.hasOwn(SHOULDER_POSE,this.heldEquipment);
    const rifle=this.heldEquipment==='rifle';
    const hammer=this.heldEquipment==='hammer';
    const yawLimit = (rifle ? 13 : shouldered ? 18 : hammer ? 34 : this.gripEngaged ? 38 : 58) * CAP;
    const pitchLimit = (rifle ? 13 : shouldered ? 5 : hammer ? 38 : this.gripEngaged ? 44 : 67) * CAP;
    const fraction = Math.hypot(yaw / yawLimit, pitch / pitchLimit);
    this._heading(input, fraction);
    // A braced rifle can be lifted toward the pilot. The unsupported arm keeps its sightline.
    const service = rifle ? this.rifleService*(.125+.875*this.supportClosure) : 0;
    const aimFraction = (1-service)/Math.max(1,fraction);
    this._moveLimbs(dt,twoHand,yaw*aimFraction+9*CAP*service,pitch*aimFraction+8*CAP*service,input);
    this.body.hammerLength+=clamp(this.hammerExtension-this.body.hammerLength,-22*dt,20*dt);
    this.body.saberTilt=this.strokeTilt;
    this.body.saberRoll=this.strokeRoll;
    this.body.hammerAzimuth=this.castAzimuth;
    this.body.hammerLift=this.castLift;
    this.body.evaluate(dt);
    this._omegaFree.copy(this._localMomentum).sub(this.body.shapeMomentum).applyMatrix3(this.body.inverse);
    this._allocateJets(dt, input);
    this._impulse.copy(this._torque).applyQuaternion(this.orientation).multiplyScalar(dt);
    this.worldMomentum.add(this._impulse);
    this.angularVelocity
      .copy(this.worldMomentum)
      .applyQuaternion(this._inverse)
      .sub(this.body.shapeMomentum)
      .applyMatrix3(this.body.inverse);
    const angularSpeed = this.angularVelocity.length();
    if (angularSpeed > 1e-9) {
      this._axis.copy(this.angularVelocity).multiplyScalar(1 / angularSpeed);
      this._deltaRotation.setFromAxisAngle(this._axis, angularSpeed * dt);
      this.orientation.multiply(this._deltaRotation).normalize();
    }
    this.weaponDirection.copy(this.body.weaponLocal).applyQuaternion(this.orientation);
    this.bodyOrigin.copy(this.body.center).negate().applyQuaternion(this.orientation).add(this.position);
  }

  _turnAxis(direction, dest) {
    dest.crossVectors(FRONT, direction);
    if (dest.lengthSq() > 1e-12) return dest.normalize();
    return dest.copy(this._lastTurnAxis);
  }

  _heading(input, fraction) {
    const previous = this.mode;
    const hold = !!input.hold;
    if (hold) {
      if (!this._held) this.bodyTarget.copy(this._forward);
      this.mode = 'HOLD';
      this.following = false;
    } else if (input.align) {
      this.bodyTarget.copy(this.aimDirection);
      this.mode = 'ALIGN';
      this.following = false;
    } else {
      const clearanceError=this._armWorkspace.rightLimited ? this._localAim.angleTo(this.body.weaponLocal) : 0;
      if (fraction >= 0.75 || clearanceError>.055) this.following = true;
      if (fraction <= 0.505 && clearanceError<.03) this.following = false;
      if (this.following) {
        this.mode = 'FOLLOW';
        const angle = Math.acos(clamp(-this._localAim.z, -1, 1));
        this._turnAxis(this._localAim, this._axis);
        this.bodyTarget
          .copy(FRONT)
          .applyAxisAngle(this._axis, Math.max(clearanceError*.8, angle*(1-.46/Math.max(fraction,1e-6))))
          .applyQuaternion(this.orientation);
      } else {
        this.mode = 'TRACK';
        if (previous !== 'TRACK') this.bodyTarget.copy(this._forward);
      }
    }
    this._held = hold;
    this._localTarget.copy(this.bodyTarget).applyQuaternion(this._inverse);
    const angle = Math.acos(clamp(-this._localTarget.z, -1, 1));
    this._turnAxis(this._localTarget, this._requestedRate);
    if (angle > 0.002 && angle < Math.PI - 0.015) this._lastTurnAxis.copy(this._requestedRate);
    this._requestedRate.multiplyScalar(Math.min(angle * 2.15, 1.05));
    this._requestedRate.z = -this._roll * 1.05;
  }

  _moveLimbs(dt, twoHand, yaw, pitch, input = {}) {
    const body = this.body;
    const wristPower = this.wristScale*(this.sortie?.wristFactor ?? 1);
    // Chamber above the right shoulder while looking off-axis. Reacquire the
    // commanded bearing on the downstroke as the elbow leaves the head.
    yaw*=1-this.overheadLift;
    pitch*=1-this.overheadLift;
    if(body.exchange)body.exchangePosture();
    this._armWorkspace.remember(body);
    this._stagingPoint.set(STAGING_OFFSET,0,0).applyQuaternion(body.device.rot).add(body.supportWrist);
    const distanceToEntry = this._stagingPoint.distanceTo(body.limbs.leftArm.endpoint);
    if (twoHand && distanceToEntry<.006 && body.wristFollow >= .999)
      this._supportSeated = true;
    const offset=this._armWorkspace.offset;
    this.supportClosure = clamp(this.supportClosure+(twoHand && this._supportSeated && offset>=-1e-7?1:-1)*4.5*dt,0,1);
    if (!twoHand && this.supportClosure===0 && offset<=STAGING_OFFSET+.00005) this._supportSeated = false;
    this.gripEngaged = twoHand && this.supportClosure === 1;
    const separated=this._armWorkspace.canReleaseWrist(body);
    // Roll the palm toward the sleeve during the reach and keep it aligned
    // until the open fingertips have cleared the grip on release.
    const alignHand = this._supportSeated || (!separated && body.wristFollow>0)
      ? 1 : twoHand ? 1-MathUtils.smoothstep(distanceToEntry,.64,3.1) : 0;
    body.wristFollow += clamp(alignHand-body.wristFollow,-5*dt,5*dt);
    // With both hands on the device, slow the carrying arm if the support
    // servo is lagging, instead of letting it sweep through a fixed second grip.
    const gripFreedom = this._supportSeated ? .62 : 1;
    const wristYaw = clamp(yaw, -14 * CAP, 14 * CAP);
    const wristPitch = clamp(pitch, -12 * CAP, 12 * CAP);
    for (const axis of ['x', 'y']) {
      const goal = axis === 'x' ? wristPitch : wristYaw;
      const rate = 3.9 * gripFreedom * wristPower;
      const speed = reachAngle(body.wrist[axis], body.wristSpeed[axis], goal, rate, 22 * wristPower, dt);
      body.wristSpeed[axis] = speed;
      body.wrist[axis] += speed * dt;
    }
    const wx = -Math.sin(wristYaw) * Math.cos(wristPitch);
    const wy = Math.sin(wristPitch),
      wz = -Math.cos(wristYaw) * Math.cos(wristPitch);
    const shoulderPitch = Math.asin(clamp(Math.sin(pitch) / Math.hypot(wy, wz), -1, 1)) - Math.atan2(wy, -wz);
    const turnedZ = wy * Math.sin(shoulderPitch) + wz * Math.cos(shoulderPitch);
    this._armGoal.set(shoulderPitch, yaw - Math.atan2(-wx, -turnedZ), 0);
    if(!body.exchange && (this.heldEquipment==='saber'||this.heldEquipment==='hammer')) {
      this._armGoal.add(this.strokeShoulder);
      const arm=body.limbs.rightArm;
      arm.elbowSpeed=reachAngle(arm.elbow,arm.elbowSpeed,this.strokeElbow,4.5*wristPower,25,dt);
      arm.elbow+=arm.elbowSpeed*dt;
    }
    const support = body.limbs.leftArm;
    const balancingStroke = this.strokeActive && !twoHand;
    const chamber = balancingStroke ? this.strokeElbow : 0;
    const extension = balancingStroke
      ? (this.heldEquipment==='hammer' ? body.hammerLength/10 : clamp(-this.strokeTilt/1.6,0,1))
      : 0;
    // Gather the free arm on the wind-up, then open it on the drive. The
    // opposing hip motions shift the feet without adding a common torso kick.
    if (balancingStroke)
      this._supportGoal.set(.12*chamber-.096*extension,.048*chamber+.06*extension,-.08*chamber-.04*extension);
    const stride = .098*chamber-.091*extension;
    const guard = this.sortie?.shieldRequested && !this._supportSeated && !body.exchange;
    if (guard) this._supportGoal.set(-.24,-.81,-.65);
    const elbowGoal = guard ? .54 : twoHand ? body.supportPose(this._supportGoal,this._stagingPoint) : .168*chamber;
    support.elbowSpeed = reachAngle(support.elbow, support.elbowSpeed, elbowGoal, 2.9, 10, dt);
    support.elbow += support.elbowSpeed * dt;

    const remaining = this._remaining
      .copy(this._requestedRate)
      .applyMatrix3(body.inertia)
      .negate()
      .add(this._localMomentum);
    const carryingRate=(this.strokeActive?4.6:2.5)*gripFreedom*wristPower;
    const carryingAccel=this.strokeActive?28*wristPower:9.5;
    // With useful closing speed, tuck for thrust or spread for braking. The same
    // articulated transforms drive mass, visible armour, and incoming contact tests.
    const motion=clamp((this.velocity.length()-6)*.25,0,1);
    const forward=clamp(input.z||0,0,1)*motion;
    const braking=(input.brake?1:clamp(-(input.z||0),0,1))*motion;
    for (const name of LIMBS) {
      const limb = body.limbs[name],
        requested = this._rateRequest[name];
      const goal =
        name === 'rightArm' ? this._armGoal : name === 'leftArm' && (twoHand || balancingStroke || guard) ? this._supportGoal : null;
      const range = JOINT_RANGE[isArm(name) ? 'arm' : 'leg'];
      const side=name==='leftLeg'?-1:name==='rightLeg'?1:0;
      const spread=side ? .075+.12*braking : 0;
      const hip=side ? -.17*forward+.28*braking+.14*side*this._roll : 0;
      if(side){
        const bend=-.40-.11*side-.18*forward-.22*braking-.12*side*this._roll-.09*(twoHand?1:0);
        limb.elbowSpeed=reachAngle(limb.elbow,limb.elbowSpeed,bend,1.45,4.2,dt);
        limb.elbow+=limb.elbowSpeed*dt;
      }
      for (let i = 0; i < 3; i++) {
        const axis = AXES[i],
          at = limb.angle[axis];
        const speedLimit = name === 'rightArm' ? carryingRate : 2.5;
        const angle = goal ? goal[axis] : balancingStroke && i===0 ? (side?hip-side*stride:0) : null;
        requested[axis] = angle!==null
          ? reachAngle(at, limb.speed[axis], clamp(angle, -range[i], range[i]), speedLimit, name==='rightArm'?carryingAccel:9.5, dt)
          : ((side && i===0?hip:side && i===2?side*spread:0)-at) * 1.1;
        remaining.addScaledVector(limb.column[i], -requested[axis]);
      }
    }

    // The column is change of internal angular momentum per radian/sec of joint
    // motion. Removing each achieved contribution avoids adding a second fake
    // torque for the same moving arm. Coordinate sweeps allocate the residual.
    if (this.ambacAssist)
      for (let sweep = 0; sweep < 2; sweep++) {
        for (const name of ['leftLeg', 'rightLeg', 'leftArm']) {
          if ((twoHand || balancingStroke || guard) && name === 'leftArm') continue;
          const limb = body.limbs[name],
            rates = this._rateRequest[name];
          const range = JOINT_RANGE[isArm(name) ? 'arm' : 'leg'];
          for (let i = 0; i < 3; i++) {
            const axis = AXES[i],
              column = limb.column[i],
              at = limb.angle[axis];
            const low = -Math.min(1.9, 3.2 * Math.max(0, range[i] + at));
            const high = Math.min(1.9, 3.2 * Math.max(0, range[i] - at));
            const change = (0.4 * remaining.dot(column)) / (column.lengthSq() + (body.mass * 0.18) ** 2);
            const next = clamp(rates[axis] + change, low, high);
            remaining.addScaledVector(column, rates[axis] - next);
            rates[axis] = next;
          }
        }
      }
    for (const name of LIMBS) {
      const limb = body.limbs[name],
        range = JOINT_RANGE[isArm(name) ? 'arm' : 'leg'];
      for (let i = 0; i < 3; i++) {
        const k = AXES[i];
        const accel = (name==='rightArm'?carryingAccel:9.5) * dt;
        const speed = limb.speed[k] + clamp(this._rateRequest[name][k] - limb.speed[k], -accel, accel);
        const next = clamp(limb.angle[k] + speed * dt, -range[i], range[i]);
        limb.speed[k] = (next - limb.angle[k]) / dt;
        limb.angle[k] = next;
      }
    }
    const targetOffset = twoHand ? 0 : this.supportClosure>0 ? offset : STAGING_OFFSET;
    const distance = targetOffset-offset;
    const acceleration = 24;
    const halfStep = .5*acceleration*dt;
    const brakingSpeed = Math.sqrt(halfStep*halfStep+2*acceleration*Math.abs(distance))-halfStep;
    const targetSpeed = Math.sign(distance)*Math.min(3.8,brakingSpeed);
    const speed = this._supportSlideSpeed + clamp(targetSpeed-this._supportSlideSpeed,-acceleration*dt,acceleration*dt);
    const nextOffset = clamp(offset+speed*dt,STAGING_OFFSET,0);
    this._armWorkspace.constrain(this,dt,this._supportSeated,nextOffset);
    this._supportSlideSpeed = (this._armWorkspace.offset-offset)/dt;
  }

  _allocateJets(dt, input) {
    const boost = !!input.boost && (!this.sortie || this.sortie.energy >= 3);
    const mass = this.body.mass,
      factor = (boost ? BOOST_RATIO : 1)*this.propulsion.designMass/mass;
    const wanted = this._requestedAccel.set(input.x || 0, input.y || 0, -(input.z || 0)).clampLength(0, 1);
    this._velLocal.copy(this.velocity).applyQuaternion(this._inverse);
    const side = JET_BANKS[0].acceleration * factor,
      vertical = JET_BANKS[1].acceleration * factor,
      axial = JET_BANKS[2].acceleration * factor,
      main = MAIN_ACCELERATION * factor * this.mainScale;
    if (input.brake) {
      wanted.copy(this._velLocal).multiplyScalar(-1 / dt);
      // Scale the whole counter-thrust vector to avoid changing its direction.
      const axLimit = wanted.z < 0 ? axial + main : axial;
      const load = Math.max(
        1,
        Math.abs(wanted.x) / side,
        Math.abs(wanted.y) / vertical,
        Math.abs(wanted.z) / axLimit,
      );
      wanted.multiplyScalar(1 / load);
    } else {
      wanted.x *= side;
      wanted.y *= vertical;
      wanted.z *= wanted.z < 0 ? axial + main : axial;
    }
    const torque = this._torque
      .copy(this._requestedRate)
      .sub(this._omegaFree)
      .multiplyScalar(6)
      .applyMatrix3(this.body.inertia);
    if (this._requestedRate.lengthSq() < 0.008) {
      // Shed externally accumulated angular momentum while the limbs return
      // towards their neutral configuration rather than storing it indefinitely.
      torque.addScaledVector(this._localMomentum, -1.35);
    }
    if (!this.attitudeJets) torque.set(0, 0, 0);
    const force = this._force;
    this.jetLevel = this.propulsion.allocate(
      mass,
      this.body.center,
      boost,
      wanted,
      torque,
      this.mode === 'HOLD' || this.mode === 'ALIGN',
      this._roll,
      force,
      torque,
      this.attitudeJets,
      this.mainScale,
    );
    if (this.sortie) {
      const power=this.sortie.thrustFactor(this.nozzles,mass,dt,boost);
      force.multiplyScalar(power);
      torque.multiplyScalar(power);
      this.jetLevel*=power;
      for(const port of this.nozzles) {port.force*=power;port.level*=power;}
    }
    const thrusters = this.thrusters;
    thrusters.left = Math.max(0, -force.x / (mass * side));
    thrusters.right = Math.max(0, force.x / (mass * side));
    thrusters.down = Math.max(0, -force.y / (mass * vertical));
    thrusters.up = Math.max(0, force.y / (mass * vertical));
    thrusters.forward = Math.max(0, -force.z / (mass * (axial + main)));
    thrusters.back = Math.max(0, force.z / (mass * axial));
    this.thrustLevel = Math.max(...Object.values(thrusters));
    this.ambacLevel = clamp(
      this._candidate.copy(this.body.shapeMomentum).applyMatrix3(this.body.inverse).length() / 0.42,
      0,
      1,
    );
    this.acceleration
      .copy(force)
      .multiplyScalar(1 / mass)
      .applyQuaternion(this.orientation);
    this.position.addScaledVector(this.velocity, dt).addScaledVector(this.acceleration, 0.5 * dt * dt);
    this.velocity.addScaledVector(this.acceleration, dt);
    if (input.brake && this.velocity.lengthSq() < 1e-14) this.velocity.set(0, 0, 0);
  }
}
