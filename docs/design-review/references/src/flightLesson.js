import { Vector3 } from 'three';

const titles = ['前向推进','惯性漂移','反推制动','光学锁定','步枪实射'];

export class FlightLesson {
  constructor() {
    this.step = 0;
    this.driftTime = 0;
    this.driftStart = new Vector3();
    this.forward = new Vector3();
    this.braking = false;
    this.stoppedTime = 0;
    this.freshLock = true;
    this.lockedBeacon = null;
    this.hint = '按住 W 向前推进，让速度达到 5 米/秒。';
  }

  update(dt, flight, input, optics, range, rifleHit) {
    const speed = flight.velocity.length();
    switch (this.step) {
      case 0:
        this.forward.set(0,0,-1).applyQuaternion(flight.orientation);
        if (input.z > 0 && !input.brake && flight.velocity.dot(this.forward) >= 5) {
          this.step++;
          this.hint = '松开 W 和其他推进键，观察机体继续漂移。';
        }
        break;
      case 1:
        if (input.x || input.y || input.z || input.brake || input.boost || speed < 2) {
          this.driftTime = 0;
          this.hint = speed < 2 ? '按 W 再次加速，然后松开所有推进键。' : '松开 W 和其他推进键，观察机体继续漂移。';
          break;
        }
        if (!this.driftTime) this.driftStart.copy(flight.position);
        this.driftTime += dt;
        if (this.driftTime >= .8 && flight.position.distanceToSquared(this.driftStart) >= 2.25) {
          this.step++;
          this.hint = '按住 X 反推，直到速度表稳定在 0.0 米/秒。';
        }
        break;
      case 2:
        if (!input.brake) this.braking = false;
        else if (speed > .05) this.braking = true;
        this.stoppedTime = this.braking && speed < .05 ? this.stoppedTime + dt : 0;
        if (this.stoppedTime >= .2) {
          this.step++;
          this.freshLock = optics.status === 'off';
          this.hint = this.freshLock ? '用鼠标对准信标框，按 L 捕获目标。' : '按 L 解除已有锁定，再按 L 重新捕获。';
        } else if (speed < .05 && !this.braking) {
          this.hint = '按 W 恢复少量前进速度，再按住 X 制动。';
        } else this.hint = '按住 X 反推，直到速度表稳定在 0.0 米/秒。';
        break;
      case 3:
        if (optics.status === 'off') this.freshLock = true;
        if (!this.freshLock) {
          this.hint = '按 L 解除已有锁定，再按 L 重新捕获。';
        } else if (optics.status === 'locked') {
          this.lockedBeacon = range.target;
          this.step++;
          this.hint = '按 4 选步枪，保持瞄准' + this.lockedBeacon.name + '，左键射击。';
        } else if (optics.status === 'lost') {
          this.hint = '接近至 300 米内，右键转胸，鼠标对准信标框。';
        } else {
          this.hint = optics.status === 'acquiring' ? '保持瞄准，等待锁定圈合拢。' : '用鼠标对准' + range.target.name + '，按 L 锁定。';
        }
        break;
      case 4:
        if (range.target !== this.lockedBeacon) {
          this.step--;
          this.freshLock = optics.status !== 'locked';
          this.hint = '目标已更换，用鼠标瞄准新信标并按 L 锁定。';
        } else if (rifleHit === this.lockedBeacon) {
          this.step++;
          this.hint = '步枪已命中' + this.lockedBeacon.name + '。';
        } else if (rifleHit) {
          this.hint = '击中了其他信标。请瞄准' + this.lockedBeacon.name + '，左键重试。';
        }
        break;
    }
  }

  snapshot() {
    return {stage:Math.min(this.step+1,titles.length), completed:this.step, total:titles.length,
      title:titles[this.step] ?? '首飞课完成', hint:this.hint, finished:this.step === titles.length};
  }
}
