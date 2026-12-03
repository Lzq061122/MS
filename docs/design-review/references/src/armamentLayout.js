import { Matrix4, Quaternion, Vector3 } from 'three';
import { GULL_SCALE, toGullFlight } from './gullFrame.js';

// The removable rack bolts to the authored back beam. Positions are metres
// about the pilot eye, also used by the flight model for the stowed masses.
const socket = (x, y, z) => toGullFlight([x, y, z]).toArray();
export const RACK_MOUNT = socket(0,11.08,-1.20);
export const WEAPON_MOUNTS = {
  rifle: socket(2.14,11.02,-2.49),
  bazooka: socket(-2.16,10.42,-2.49),
  saber: socket(-.69,11.77,-1.98),
  hammer: socket(.75,11.71,-2.37),
};
export const FUNNEL_DOCKS = [-.70,0,.70].map(x=>socket(x,12.24,-1.83));
export const FUNNEL_DOCK_ROTATION = new Quaternion(Math.SQRT1_2,0,0,Math.SQRT1_2);
export const FUNNEL_EXIT_HEIGHT = 1.65*GULL_SCALE;
// The optical slot is slightly above the relay's centre, on its forward face.
export const FUNNEL_EMITTER = [0,.23*GULL_SCALE,-.246*GULL_SCALE];

// Held poses use the unscaled model axes about the right-hand carrier.
export const SHOULDER_POSE = {
  rifle: { pitch:-.22, elbow:1.46, roll:.17, support:[-2.43,.29,-.92] },
  bazooka: { pitch:-.18, elbow:1.34, roll:.21, support:[-2.43,.18,-.92] },
};
export const LAUNCHER_LIFT = [.55,1.145,.18];
export const RIFLE_GRIP_ROLL = Math.PI / 2;
export const SABER_HILT = [-.333,0,.46];
export const SABER_MODEL_GRIP = [0,.08,-.33];
export const SABER_ANGLE = Math.PI / 2;
export const SABER_LENGTH = 8.0;
export const HAMMER_SOCKET = [-.333,.645,.09];
export const HAMMER_DROP = 1.65;

// Shield coordinates are in metres in the left elbow's frame.
export const SHIELD_POSITION = [-1.09,-.30,-1.52];
const shieldUp = new Vector3(-.12,.16,1).normalize();
const shieldAcross = new Vector3().crossVectors(shieldUp,new Vector3(-.82,-.55,0)).normalize();
const shieldNormal = new Vector3().crossVectors(shieldAcross,shieldUp);
export const SHIELD_ROTATION = new Quaternion().setFromRotationMatrix(new Matrix4()
  .makeBasis(shieldAcross,shieldUp,shieldNormal));
export const SHIELD_MASS = 650;
export const SHIELD_DIMENSIONS = [1.68,3.60,.38];

export function hammerHangAngle(extension) {
  const restTilt = Math.PI * .18;
  return restTilt + Math.min(1,extension / (2.6*GULL_SCALE)) * (Math.PI / 2 - restTilt);
}

export function hammerHeadOffset(out, extension, azimuth=0, lift=0) {
  const tilt = hammerHangAngle(extension) + lift;
  const radius = Math.max(HAMMER_DROP*GULL_SCALE,extension);
  return out.set(Math.sin(tilt)*Math.sin(azimuth),-Math.cos(tilt),-Math.sin(tilt)*Math.cos(azimuth)).multiplyScalar(radius);
}

export const LOADOUTS = {close: ['rifle','saber','hammer'], remote: ['rifle','bazooka','funnels']};
export const WEAPON_LABELS = {rifle:'光束步枪',saber:'光束军刀',hammer:'系索流星锤',bazooka:'重型火箭筒',funnels:'折翼浮游炮'};

// Game mass data in kg and visual dimensions in metres. Hammer mass includes
// the captive head; its contribution is separated only while held.
export const EQUIPMENT_MASS = {rifle:1850, saber:520, hammer:1560, bazooka:2400, funnel:220};
export const HAMMER_HEAD_MASS = 980;
const equipmentShape = {
  rifle:[.86,1.02,3.16], saber:[.32,.38,.96], hammer:[.78,.78,1.18],
  bazooka:[.92,1.03,4.30], funnel:[.34,1.48,.58],
};
export const EQUIPMENT_SHAPE = Object.fromEntries(Object.entries(equipmentShape)
  .map(([name,dimensions])=>[name,dimensions.map(length=>length*GULL_SCALE)]));
