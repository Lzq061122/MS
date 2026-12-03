import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {GULL_SCALE as S} from './gullFrame.js';
import { OBB } from 'three/addons/math/OBB.js';
import { JOINT_RANGE } from './ambac.js';

const v = () => new Vector3();
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
export const STAGING_OFFSET = -1.02*S;
const inRange = (a) => a.toArray().every((value, i) => Math.abs(value) <= JOINT_RANGE.arm[i] + 1e-8);
const drift = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));

// Limit a proposed joint step against the crew cell and, when both hands
// are attached, the second arm's reach and speed. The accepted angles feed
// the mass model itself, so the rendered joints and inertia stay together.
export class ArmWorkspace {
  constructor() {
    this.previous = { leftArm: v(), rightArm: v() };
    this.proposed = { leftArm: v(), rightArm: v() };
    this.oldWrist = v();
    this.nextWrist = v();
    this.oldElbow = 0;
    this.oldCarryingElbow = 0;
    this.joint = v();
    this.hand = v();
    this.segment = v();
    this.closest = v();
    this.target = v();
    this.solution = v();
    this.angles = new Euler(0, 0, 0, 'YXZ');
    this.carrier = new Quaternion();
    this.inverse = new Quaternion();
    this.mount = v();
    this.leftMount = v();
    this.a = v();
    this.b = v();
    this.port = v();
    this.handBounds = new OBB();
    this.palmRotation = new Quaternion();
    this.palmTarget = new Quaternion();
    this.palmMatrix = new Matrix4();
    this.offset = STAGING_OFFSET;
    this.rightLimited = false;
    this.rotation = new Quaternion();
    this.forearm = new Quaternion();
    this.bend = new Quaternion();
  }
  remember(body) {
    for (const name of ['leftArm', 'rightArm']) this.previous[name].copy(body.limbs[name].angle);
    this.oldWrist.copy(body.wrist);
    this.oldElbow = body.limbs.leftArm.elbow;
    this.oldCarryingElbow = body.limbs.rightArm.elbow;
  }
  points(limb) {
    this.rotation
      .setFromEuler(this.angles.set(limb.angle.x, limb.angle.y, limb.angle.z, 'YXZ'))
      .multiply(limb.rest);
    this.joint.copy(limb.upper).applyQuaternion(this.rotation).add(limb.pivot);
    this.forearm.copy(this.rotation).multiply(this.bend.setFromAxisAngle(X, limb.elbow));
    this.hand.copy(limb.lower).applyQuaternion(this.forearm).add(this.joint);
  }
  outside(a, b, radius, point) {
    const d = this.segment.subVectors(b, a);
    const t = Math.max(0, Math.min(1, ((point ? point.dot(d) : 0) - a.dot(d)) / d.lengthSq()));
    this.closest.copy(a).addScaledVector(d, t);
    return (point ? this.closest.distanceToSquared(point) : this.closest.lengthSq()) >= radius * radius;
  }
  clear(limb) {
    this.points(limb);
    const sign=limb.name==='leftArm'?-1:1;
    if(sign*this.joint.x<1.98*S)return false;
    const hip=this.port.set(0,-2.45*S,.25*S);
    if(!this.outside(this.joint,this.hand,2.79*S,hip)) return false;
    return (
      this.outside(limb.pivot, this.joint, 1.87*S) &&
      this.outside(this.joint, this.hand, (limb.name === 'rightArm' ? 2.03 : 2.01)*S)
    );
  }
  canReleaseWrist(body) {
    const gap=this.target.copy(body.limbs.leftArm.endpoint).sub(body.supportWrist)
      .applyQuaternion(this.inverse.copy(body.device.rot).invert());
    return gap.x<-.98*S || Math.abs(gap.y)>1.35*S || gap.z>1.65*S || gap.z<-2.9*S;
  }
  freePocket(wrist,oneHanded) {
    if(oneHanded){
      // A saber or tether handle occupies only the right palm. Reserving a
      // rifle's support sleeve here can pin both arms while they are metres apart.
      this.target.set(-.333*S,0,-.96*S).applyQuaternion(this.carrier).add(this.mount);
      return this.outside(this.mount,this.target,1.5,wrist);
    }
    const p = this.target.copy(wrist).sub(this.mount).applyQuaternion(this.inverse).sub(this.supportOffset);
    return p.x < -(.67+.24*(1-this.wristFollow))*S || Math.abs(p.y) > 1.35*S || p.z > 1.65*S || p.z < -2.9*S;
  }
  retainStep(apply) {
    if (apply(1)) return 1;
    let low = 0,
      high = 1;
    for (let i = 0; i < 9; i++) {
      const fraction = (low + high) / 2;
      if (apply(fraction)) low = fraction;
      else high = fraction;
    }
    apply(low);
    return low;
  }
  constrain(flight, dt, attached, requestedOffset) {
    this.wristFollow=flight.body.wristFollow;
    const body = flight.body,
      previousOffset = this.offset;
    this.supportOffset=body.supportOffset;
    const left = body.limbs.leftArm,
      right = body.limbs.rightArm;
    const oneHanded=!body.exchange && (flight.heldEquipment==='saber'||flight.heldEquipment==='hammer');
    this.leftShoulderPort ??= flight.nozzles.find(p => p.id === 'ax-ULF');
    this.leftHipHousings ??= flight.nozzles
      .filter(p => p.id === 'vert-LU' || p.id === 'vert-LD')
      .map(p => new OBB(p.position.clone().addScaledVector(p.exhaust,-.222),new Vector3(.274,.246,.274)));
    const clearSupport = () => {
      if (!this.clear(left)) return false;
      // A free balancing arm can swing toward the upper port even with the
      // crew cell clear. Reserve the bell and its short exterior plume.
      const p = this.leftShoulderPort;
      for (const reach of [-.28,.20,.68,1.16]) {
        this.port.copy(p.position).addScaledVector(p.exhaust,reach);
        if (!this.outside(this.joint,this.hand,.81,this.port)) return false;
      }
      // An open hand extends 1.15 m beyond the wrist. The hip jets can
      // clear the forearm while their housings pass through the palm.
      this.palmTarget.setFromAxisAngle(Z,-body.gripRoll).premultiply(this.carrier);
      this.palmRotation.copy(this.forearm).slerp(this.palmTarget,body.wristFollow);
      this.handBounds.center.set(-.064,.024,-.515).applyQuaternion(this.palmRotation).add(this.hand);
      this.handBounds.halfSize.set(.278,.286,.648);
      this.handBounds.rotation.setFromMatrix4(this.palmMatrix.makeRotationFromQuaternion(this.palmRotation));
      return this.leftHipHousings.every(housing=>!this.handBounds.intersectsOBB(housing));
    };
    const nextElbow = left.elbow;
    const carryingElbow = right.elbow;
    this.nextWrist.copy(body.wrist);
    this.leftMount.copy(left.endpoint);
    this.proposed.leftArm.copy(left.angle);
    this.proposed.rightArm.copy(right.angle);
    const slide = (offset) => {
      this.target.copy(body.supportOffset);
      this.target.x += offset;
      this.target.applyQuaternion(this.carrier).add(this.mount);
      left.elbow = body.supportPose(this.solution, this.target);
      left.angle.copy(this.solution);
      this.offset = offset;
      return (
        inRange(left.angle) &&
        clearSupport() &&
        this.hand.distanceToSquared(this.target) < 1e-13 &&
        drift(left.angle, this.previous.leftArm) <= 2.54 * dt &&
        Math.abs(left.elbow - this.oldElbow) <= 3.0 * dt
      );
    };
    const granted = this.retainStep((t) => {
      right.angle.lerpVectors(this.previous.rightArm, this.proposed.rightArm, t);
      right.elbow = this.oldCarryingElbow + (carryingElbow-this.oldCarryingElbow)*t;
      body.wrist.lerpVectors(this.oldWrist, this.nextWrist, t);
      if (!this.clear(right)) return false;
      this.carrier
        .setFromEuler(this.angles.set(right.angle.x,right.angle.y,right.angle.z,'YXZ'))
        .multiply(this.bend.setFromEuler(this.angles.set(body.wrist.x, body.wrist.y, 0, 'YXZ')));
      this.inverse.copy(this.carrier).invert();
      this.mount.copy(this.hand);
      this.a.set(-.333*S, .71*S, -.394*S).applyQuaternion(this.carrier).add(this.mount);
      this.b.set(body.supportOffset.x+.333*S, .71*S, body.supportOffset.z-.574*S).applyQuaternion(this.carrier).add(this.mount);
      if (!this.outside(this.a, this.b, 1.69*S)) return false;
      const hip=this.port.set(0,-2.48*S,.20*S);
      if(!this.outside(this.a,this.b,2.02*S,hip))return false;
      for (const port of flight.nozzles) {
        if (port.bank !== 'axial' || port.direction.z < 0) continue;
        this.port.copy(port.position).addScaledVector(port.direction, 0.27);
        if (!this.outside(this.a, this.b, 0.49, this.port)) return false;
      }
      if (!attached) return this.freePocket(this.leftMount,oneHanded);
      const offset = previousOffset + (requestedOffset - previousOffset) * t;
      // A two-handed pose must also leave space for opening the hand and
      // withdrawing along the grip. Otherwise a reachable pose can trap it.
      this.target.copy(body.supportOffset);
      this.target.x += STAGING_OFFSET;
      this.target.applyQuaternion(this.carrier).add(this.mount);
      left.elbow = body.supportPose(this.solution, this.target);
      left.angle.copy(this.solution);
      if (!inRange(left.angle) || !clearSupport() || this.hand.distanceToSquared(this.target) > 1e-12)
        return false;
      return slide(offset);
    });
    // A blocked carrying arm can hold still while the support hand releases.
    if (attached && granted < 1 && requestedOffset !== this.offset) {
      const acceptedOffset = this.offset;
      this.retainStep((t) => slide(acceptedOffset + (requestedOffset - acceptedOffset) * t));
    }
    if (!attached)
      this.retainStep((t) => {
        left.angle.lerpVectors(this.previous.leftArm, this.proposed.leftArm, t);
        left.elbow = this.oldElbow + (nextElbow - this.oldElbow) * t;
        return clearSupport() && this.freePocket(this.hand,oneHanded);
      });
    this.rightLimited =
      granted < 0.995 &&
      (drift(this.previous.rightArm, this.proposed.rightArm) > 1e-5 ||
        drift(this.oldWrist, this.nextWrist) > 1e-5);
    for (const limb of [left, right])
      limb.speed.subVectors(limb.angle, this.previous[limb.name]).divideScalar(dt);
    left.elbowSpeed = (left.elbow - this.oldElbow) / dt;
    right.elbowSpeed = (right.elbow - this.oldCarryingElbow) / dt;
    body.wristSpeed.subVectors(body.wrist, this.oldWrist).divideScalar(dt);
  }
}
