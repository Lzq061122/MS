import { CatmullRomCurve3, MathUtils, Quaternion, Vector3 } from 'three';
import { LAUNCHER_LIFT, SABER_ANGLE, SABER_HILT, SABER_MODEL_GRIP, WEAPON_MOUNTS } from './armamentLayout.js';
import { GULL_SCALE } from './gullFrame.js';

const v = (x=0,y=0,z=0) => new Vector3(x,y,z);
const X = v(1,0,0);
const upright = new Quaternion().setFromAxisAngle(X,Math.PI/2);
const saberRotation = new Quaternion().setFromAxisAngle(X,SABER_ANGLE);
const saberOffset = v(...SABER_HILT).sub(v(...SABER_MODEL_GRIP).applyQuaternion(saberRotation)).multiplyScalar(GULL_SCALE);
const launcherOffset = v(...LAUNCHER_LIFT).multiplyScalar(GULL_SCALE);
const points = [v(),v(),v(6.15,2.05,-.3),v(6.15,2.05,5.85),v(),v()];
const path = new CatmullRomCurve3(points);
const lengths = new Float64Array(points.length-1);

export const EXCHANGE_TIME = 1.8;
export const easeExchange = (t,a,b) => MathUtils.smoothstep(t,a,b);

// All coordinates are relative to the torso. Move sideways off the wrist before
// standing the barrel upright, and pass behind the backpack before crossing it.
export function modulePose(id,atRack,wrist,rotation,position,quaternion) {
  const dock = WEAPON_MOUNTS[id];
  if(atRack===1) {
    position.fromArray(dock);
    quaternion.copy(upright);
    return;
  }
  position.copy(wrist);
  if(id==='saber') position.add(points[1].copy(saberOffset).applyQuaternion(rotation));
  if(id==='bazooka') position.add(points[1].copy(launcherOffset).applyQuaternion(rotation));
  quaternion.copy(rotation);
  if(id==='saber') quaternion.multiply(saberRotation);
  if(atRack===0) return;
  points[0].copy(position);
  points[1].set(Math.max(5.25,position.x+1.55),position.y+.45,position.z-.45);
  points[5].fromArray(dock);
  points[4].set(dock[0],dock[1]+.18,6.20);
  // The opposite rack bay has a much longer traverse. Allocate time by
  // travelled distance so the carriage does not whip across that rail.
  let total=0;
  for(let i=0;i<lengths.length;i++)total+=lengths[i]=points[i].distanceTo(points[i+1]);
  let distance=atRack*total, segment=0;
  while(segment<lengths.length-1 && distance>lengths[segment])distance-=lengths[segment++];
  const along=(segment+distance/lengths[segment])/lengths.length;
  path.getPoint(along,position);
  quaternion.slerp(upright,easeExchange(along,.18,.61));
}

export function advanceExchange(exchange,t) {
  exchange.progress=t;
  exchange.oldRack=easeExchange(t,.11,.46);
  exchange.newRack=1-easeExchange(t,.55,.91);
}
