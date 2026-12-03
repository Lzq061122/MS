import {vec,rad} from './runtime.mjs';
// All arguments are allowed observations or own-vehicle state. No target object.
export function aid({mode,contact,selected,now,muzzle,intent,forward,limited,wrist,clear,clutch,manual,dt,previous}){
  const fresh=selected && contact?.source==='optical' && contact.age<=.16 && contact.position;
  const measured=fresh?vec(...contact.position):null;
  const bearing=measured?.clone().sub(muzzle).normalize();
  const error=bearing?intent.angleTo(bearing)/rad:180;
  const identity=contact?.id;
  const angularRate=bearing && previous.bearing && previous.id===identity ? bearing.angleTo(previous.bearing)/rad/dt : 0;
  previous.bearing=bearing?.clone(); previous.id=identity;
  const usable=!!(angularRate<=30 && fresh && clear && !limited && bearing.angleTo(forward)<12*rad && error<=5);
  const key=contact?.id;
  const continuous=usable && previous.key===key && !previous.invalid;
  previous.dwell=usable?(continuous?previous.dwell+dt:0):0;
  previous.key=key; previous.invalid=!usable;
  if(!continuous)previous.lastHand=-Infinity;
  if(usable && (manual || mode==='D'&&clutch))previous.lastHand=now;
  const engaged=usable && now-previous.lastHand<=.45 && previous.dwell>=.15 && (mode==='C'||mode==='D'&&clutch);
  const gain=engaged?Math.min(.45*error,2*wrist,(previous.gain??0)+10*wrist*dt):0;
  previous.gain=gain;
  // Bounded offset relative to independent manual request; never integrates toward truth.
  const direction=intent.clone();
  if(gain>0)direction.applyAxisAngle(vec().crossVectors(intent,bearing).normalize(),gain*rad);
  return {direction,bearing,engaged:!!engaged,error,gain,stamp:fresh?now-contact.age:null};
}
