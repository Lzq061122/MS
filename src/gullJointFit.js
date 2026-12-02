import {Vector3} from 'three';
import {toGullFlight} from './gullFrame.js';

// Absolute coordinates of the centres of the original bearings in rig axes.
export function authoredJoints(name) {
  const s=name.startsWith('left')?-1:1;
  const points=name.endsWith('Arm') ? [[2.03,11.53,.04],[2.25,9.485,.175],[2.587,7.387,-.111]] :
    [[.92,7.83,.05],[1.22,5.66,.04],[1.53,1.15,-.12]];
  return points.map(([x,y,z])=>new Vector3(s*x,y,z));
}

export function gullJoints(name) {
  const s=name.startsWith('left')?-1:1, arm=name.endsWith('Arm');
  const [pivot,middle,end]=authoredJoints(name).map(p=>toGullFlight([p.x,p.y,-p.z]));
  const upper=middle.clone().sub(pivot),lower=end.clone().sub(middle);
  if(arm) {
    // The working elbow bends forward to carry the device. Rotating each
    // rigid link keeps both authored lengths and every armour thickness.
    upper.copy(new Vector3(0,-1.60,-1.30).normalize().multiplyScalar(upper.length()));
    lower.copy(new Vector3(-s*.55,-.48,-1.98).normalize().multiplyScalar(lower.length()));
  }
  return {pivot,upper,lower};
}
