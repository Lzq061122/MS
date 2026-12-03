import { Vector3 } from 'three';
import { SHELL_SPEED } from './range.js';

// Shells inherit the launcher's drift. Only relative motion calls for lead.
export function interceptTime(offset, relativeVelocity, speed = SHELL_SPEED) {
  const a = relativeVelocity.lengthSq() - speed * speed;
  const b = 2 * offset.dot(relativeVelocity);
  const c = offset.lengthSq();
  if (Math.abs(a) < 1e-8) return b < 0 ? -c / b : Infinity;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return Infinity;
  const root = Math.sqrt(discriminant);
  const times = [(-b-root)/(2*a),(-b+root)/(2*a)].filter(t => t >= 0);
  return Math.min(...times);
}

const labels = {off:'手动瞄准', acquiring:'正在捕获', locked:'光学跟踪', lost:'失锁 · 重新搜索'};

export class OpticalLock {
  constructor() {
    this.offset = new Vector3();
    this.motion = new Vector3();
    this.point = new Vector3();
    this.forward = new Vector3();
    this.clear();
  }

  clear() {
    this.status = 'off';
    this.progress = 0;
    this.checkIn = 0;
    this.visible = this.hasPoint = false;
  }

  toggle() {
    const engage = this.status === 'off';
    this.clear();
    if (engage) this.status = 'acquiring';
  }

  update(dt, flight, sensor, muzzle, target, weapon, blocked) {
    if (this.status === 'off') return;
    const center = target?.chest ?? target?.position;
    this.checkIn -= dt;
    if (this.checkIn <= 0 || !center) {
      this.checkIn = .075;
      this.visible = false;
      if (center) {
        const distance = this.offset.subVectors(center,sensor).length();
        this.forward.set(0,0,-1).applyQuaternion(flight.orientation);
        this.offset.normalize();
        this.visible = distance <= 300 && this.forward.dot(this.offset) > .42 &&
          (this.status === 'locked' || flight.aimDirection.dot(this.offset) > .915) && !blocked(sensor,center);
      }
    }
    this.hasPoint = false;
    if (!this.visible || !center) {
      this.status = 'lost';
      this.progress = 0;
      return;
    }
    this.progress = Math.min(1,this.progress + dt / .42);
    this.status = this.progress >= 1 ? 'locked' : 'acquiring';
    if (this.status !== 'locked') return;
    this.point.copy(center);
    if (weapon === 'bazooka') {
      this.offset.subVectors(center,muzzle);
      this.motion.subVectors(target.velocity,flight.velocity);
      const seconds = interceptTime(this.offset,this.motion);
      if (seconds > 7) return; // The projectile has already expired.
      this.point.addScaledVector(this.motion,seconds);
    }
    this.hasPoint = true;
    this.offset.subVectors(this.point,muzzle).normalize();
    flight.aimDirection.lerp(this.offset,1-Math.exp(-5*dt)).normalize();
  }

  snapshot() {
    return {status:this.status, label:labels[this.status], progress:this.progress,
      lead:this.hasPoint ? this.point.toArray() : null};
  }
}
