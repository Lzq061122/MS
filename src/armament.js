import { Quaternion, Vector3 } from 'three';
import { FUNNEL_DOCK_ROTATION, FUNNEL_DOCKS, FUNNEL_EMITTER, FUNNEL_EXIT_HEIGHT, LOADOUTS, SABER_LENGTH, WEAPON_LABELS } from './armamentLayout.js';
export { LOADOUTS, WEAPON_LABELS } from './armamentLayout.js';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const FRONT=v(0,0,-1);
const docked=u=>u.phase==='docked'||u.phase==='charging';
const formation=[[-8,3,-13],[0,7,-17],[8,3,-13]];
const READY_COST=.20;
const UNIT_TURN_RATE=1.9; // rad/s relative to the carrier
const EMIT_TOLERANCE=.010;
const clamp01=n=>Math.min(1,Math.max(0,n));

export class Armament {
  constructor(flight,range,hull) {
    this.flight=flight;
    this.range=range;
    this.hull=hull;
    this.origin=v();
    this.tip=v();
    this.lastTip=v();
    this.lastBase=v();
    this.a=v();
    this.b=v();
    this.dock=v();
    this.waypoint=v();
    this.inverse=new Quaternion();
    this.desiredUnitRotation=new Quaternion();
    this.reset('close');
  }
  reset(loadout='close') {
    if(!Object.hasOwn(LOADOUTS,loadout))return false;
    this.state={
      loadout,selected:'rifle',held:'rifle',label:WEAPON_LABELS.rifle,phase:'ready',status:'就绪',
      actionProgress:0,hammerLength:0,saberAngle:0,saberLength:0,rifleCharge:1,rounds:4,
      cooldown:0,shots:0,units:loadout==='remote'?FUNNEL_DOCKS.map((_,i)=>({
        id:i+1,phase:'docked',energy:1,position:v(),localPosition:v(),emitterPosition:v(),
        localRotation:FUNNEL_DOCK_ROTATION.clone(),emitterDirection:FRONT.clone(),aimError:Math.PI,
        aligned:false,readyToFire:false,link:true,gate:false,
      })):[],
    };
    this.action=''; this.elapsed=0;this.contacted=false;this.hasTip=false;
    this.rifleRefill=0;this.bazookaRefill=0;
    this.timers={rifle:0,bazooka:0,funnels:0,saber:0,hammer:0};
    this.lastNotice='';
    this.flight.changeEquipment=false;
    this.flight.strokeYaw=0;this.flight.hammerExtension=0;
    this.syncMass();
    this.update(0);
    return true;
  }
  syncMass() {
    this.flight.mountEquipment(this.state.loadout,this.state.held,this.state.units.map(docked));
  }
  select(id) {
    const s=this.state;
    if(!LOADOUTS[s.loadout].includes(id)||id===s.selected)return false;
    if(this.action && this.action!=='switching') {
      this.lastNotice='动作完成后可换装';return false;
    }
    s.selected=id;s.label=WEAPON_LABELS[id];
    const held=id==='funnels'?'rifle':id;
    this.action=s.held===held?'':'switching';this.elapsed=0;
    this.flight.changeEquipment=!!this.action;
    this.lastNotice=s.label;
    this.readouts();
    return true;
  }
  cycle(step=1) {
    const order=LOADOUTS[this.state.loadout],i=order.indexOf(this.state.selected);
    return this.select(order[(i+(step<0?-1:1)+order.length)%order.length]);
  }
  commandRemote() {
    const s=this.state;
    if(s.loadout!=='remote'){this.lastNotice='此配装没有浮游架';return false;}
    const out=s.units.some(u=>!docked(u)&&u.phase!=='returning');
    if(out) {
      for(const u of s.units)if(!docked(u)&&u.phase!=='returning'){u.phase='returning';u.gate=false;}
      this.readouts();
      this.lastNotice='浮游单元回收中';return true;
    }
    if(s.units.some(u=>u.phase==='returning')){this.lastNotice='正在接回浮游单元';return false;}
    let launched=false;
    for(const u of s.units) {
      if(!docked(u)||u.energy<.40)continue;
      this.getDock(u,u.position);
      u.phase='launching';u.gate=false;launched=true;
    }
    if(launched)this.syncMass();
    this.readouts();
    this.lastNotice=launched?'浮游单元离架':'浮游单元正在补能';
    return launched;
  }
  getDock(u,out) {
    if(this.hull.funnelDock)return this.hull.funnelDock(u.id-1,this.flight,out);
    return out.fromArray(FUNNEL_DOCKS[u.id-1]).applyQuaternion(this.flight.orientation).add(this.flight.bodyOrigin);
  }
  trigger() {
    const s=this.state,key=s.selected,f=this.flight;
    this.hull.muzzle(f,this.origin);
    if(key==='funnels') {
      this.sightPoint();
      for(const u of s.units)this.measureAim(u);
    }
    this.readouts();
    if(s.phase!=='ready'){this.lastNotice=s.status;return false;}
    if(key==='rifle') {
      this.range.shoot(this.origin,f.weaponDirection,0xff97c3);
      s.rifleCharge=Math.max(0,s.rifleCharge-1/6);
      if(s.rifleCharge<.001){s.rifleCharge=0;this.rifleRefill=2.5;}
      this.timers.rifle=.32;
    } else if(key==='bazooka') {
      this.range.launch(this.origin,f.weaponDirection,f.velocity);
      f.trainingImpulse(this.origin,f.weaponDirection,-4700);
      if(--s.rounds===0)this.bazookaRefill=3.4;
      this.timers.bazooka=.87;
    } else if(key==='funnels') {
      const units=s.units.filter(u=>u.readyToFire);
      if(!units.length){this.lastNotice=this.remoteStatus();return false;}
      // The pilot supplies a sightline. Selection supplies depth only and gives
      // no automatic lead or tracking. Every beam originates at its own unit.
      for(const u of units){
        this.range.shoot(u.emitterPosition,u.emitterDirection,0x9ae7ee);
        u.energy=clamp01(u.energy-READY_COST);
      }
      this.timers.funnels=.65;
    } else {
      this.action=key==='saber'?'swing':'casting';
      this.elapsed=0;this.contacted=false;this.hasTip=key==='hammer';
      if(key==='hammer'){
        // Save the head at release. The hand can drift before the first sweep.
        this.lastBase.copy(this.origin);
        this.hull.meleeTip(f,false,s.hammerLength,this.lastTip);
        f.hammerExtension=10;
      }
    }
    s.shots++;
    this.lastNotice=s.label;
    this.readouts();
    return true;
  }
  update(dt) {
    if(!Number.isFinite(dt)||dt<0)return;
    const s=this.state,f=this.flight;
    this.elapsed+=dt;
    for(const key of Object.keys(this.timers))this.timers[key]=Math.max(0,this.timers[key]-dt);
    if(this.rifleRefill>0) {
      this.rifleRefill=Math.max(0,this.rifleRefill-dt);
      if(this.rifleRefill===0)s.rifleCharge=1;
    }
    if(this.bazookaRefill>0) {
      this.bazookaRefill=Math.max(0,this.bazookaRefill-dt);
      if(this.bazookaRefill===0)s.rounds=4;
    }
    if(this.action==='switching') {
      // Do not swap a model underneath the left hand as it withdraws.
      s.actionProgress=Math.min(.98,this.elapsed/.40);
      if(this.elapsed>=.40&&f.body.wristFollow<.001&&f.supportClosure===0) {
        s.held=s.selected==='funnels'?'rifle':s.selected;
        this.action='';s.actionProgress=0;f.changeEquipment=false;
        this.syncMass();
      }
    }
    this.hull.setArmament?.(s);
    this.hull.muzzle(f,this.origin);
    if(this.action==='swing'){
      const t=clamp01(this.elapsed/.94);
      s.actionProgress=t;
      s.saberLength=SABER_LENGTH*Math.min(1,t/.15,(1-t)/.17);
      s.saberAngle=f.body.saberTilt=-1.46*Math.sin(Math.PI*t)**.65;
      // Prepare outside, drive across the original sightline, then return.
      // The shoulder and wrist follow this request through their normal limits.
      f.strokeYaw=.58*Math.sin(2*Math.PI*t);
      if(s.saberLength>.1)this.melee(true);
      if(t>=1){this.action='';s.saberLength=0;s.saberAngle=f.body.saberTilt=0;f.strokeYaw=0;this.timers.saber=.18;}
    } else if(this.action==='casting'||this.action==='retracting'){
      s.hammerLength=f.body.hammerLength;
      s.actionProgress=clamp01(s.hammerLength/10);
      // The tether stays taut. The carrying arm rolls the cast across the
      // sightline, so the head follows a shallow arc even with a still mouse.
      f.strokeYaw=.24*Math.sin(Math.PI*s.actionProgress);
      if(s.hammerLength>.02)this.melee(false);
      if(this.action==='casting'&&(s.hammerLength>=9.99||this.contacted)){
        this.action='retracting';f.hammerExtension=0;
      }
      if(this.action==='retracting'&&s.hammerLength<=.001){
        this.action='';s.hammerLength=0;f.strokeYaw=0;this.timers.hammer=.36;
      }
    }
    this.moveUnits(dt);
    this.readouts();
    this.hull.setArmament?.(s);
  }
  melee(blade) {
    const s=this.state,f=this.flight;
    this.hull.meleeTip(f,blade,blade?s.saberLength:s.hammerLength,this.tip);
    if(!this.contacted){
      let hit=null;
      if(blade)hit=this.range.sweep(this.origin,this.tip);
      if(hit===null&&this.hasTip){
        // Sample between adjacent rendered poses; the visible blade sweeps
        // a surface, while only the travelling head of the tether can score.
        const fractions=blade?[.25,.5,.75,1]:[1];
        for(const t of fractions){
          this.a.lerpVectors(this.lastBase,this.lastTip,t);
          this.b.lerpVectors(this.origin,this.tip,t);
          hit=this.range.sweep(this.a,this.b);
          if(hit!==null)break;
        }
      }
      this.contacted=hit!==null;
    }
    this.lastTip.copy(this.tip);this.lastBase.copy(this.origin);this.hasTip=true;
  }
  moveUnits(dt) {
    const f=this.flight,s=this.state;
    let massChanged=false;
    this.sightPoint();
    for(const u of s.units){
      this.getDock(u,this.dock);
      if(docked(u)){
        u.position.copy(this.dock);
        u.energy=Math.min(1,u.energy+dt*.32);
        u.phase=u.energy>=1?'docked':'charging';
        u.link=true;
      } else {
        u.energy=clamp01(u.energy-dt*(u.phase==='returning'?.003:.009));
        u.link=u.position.distanceTo(f.bodyOrigin)<48;
        if((!u.link||u.energy<READY_COST)&&u.phase!=='returning'){
          u.phase='returning';u.gate=false;
        }
        // Leave and approach the magazine along the axis of the socket.
        if(u.phase==='returning'&&u.gate)this.waypoint.copy(this.dock);
        else if(u.phase==='deployed'||(u.phase==='launching'&&u.gate))
          this.waypoint.fromArray(formation[u.id-1]).applyQuaternion(f.orientation).add(f.bodyOrigin);
        else this.waypoint.set(0,FUNNEL_EXIT_HEIGHT,0).applyQuaternion(f.orientation).add(this.dock);
        u.position.addScaledVector(f.velocity,dt);
        this.a.subVectors(this.waypoint,u.position);
        const travel=dt*14;
        if(this.a.length()<=travel+1e-6){
          u.position.copy(this.waypoint);
          if(u.phase==='returning'&&u.gate){u.phase='charging';massChanged=true;}
          else if(u.phase==='launching'&&u.gate)u.phase='deployed';
          else if(u.phase!=='returning'||u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)<1e-7)u.gate=true;
        } else u.position.addScaledVector(this.a.normalize(),travel);
      }
      u.localPosition.copy(u.position).sub(f.bodyOrigin).applyQuaternion(this.inverse.copy(f.orientation).invert());
      const tracking=u.phase==='deployed'||(u.phase==='launching'&&u.gate);
      if(tracking) {
        // Aim from the offset emitter. Advancing its rotation also changes
        // its location; the remaining error is measured after that movement.
        const localSlot=this.b.fromArray(FUNNEL_EMITTER).applyQuaternion(u.localRotation);
        const localAim=this.a.subVectors(this.tip,u.position).applyQuaternion(this.inverse).sub(localSlot).normalize();
        this.desiredUnitRotation.setFromUnitVectors(FRONT,localAim);
      } else this.desiredUnitRotation.copy(FUNNEL_DOCK_ROTATION);
      u.localRotation.rotateTowards(this.desiredUnitRotation,UNIT_TURN_RATE*dt);
      u.emitterPosition.fromArray(FUNNEL_EMITTER).applyQuaternion(u.localRotation)
        .applyQuaternion(f.orientation).add(u.position);
      u.emitterDirection.copy(FRONT).applyQuaternion(u.localRotation).applyQuaternion(f.orientation);
      this.measureAim(u);
    }
    if(massChanged)this.syncMass();
  }
  sightPoint(){
    const depth=this.range.target.position.distanceTo(this.origin);
    this.tip.copy(this.origin).addScaledVector(this.flight.aimDirection,Math.max(2,depth));
  }
  measureAim(u) {
    u.aimError=u.emitterDirection.angleTo(this.a.subVectors(this.tip,u.emitterPosition));
    u.aligned=u.aimError<=EMIT_TOLERANCE;
  }
  remoteStatus() {
    const units=this.state.units;
    if(units.some(u=>u.readyToFire))return '编队待发';
    if(units.some(u=>!u.link))return '距离超限 · 自主返架';
    if(units.some(u=>u.phase==='deployed'&&u.energy>=READY_COST))return '校准指向中';
    if(units.some(u=>u.phase==='returning'))return '浮游单元回收中';
    if(units.some(u=>u.phase==='launching'))return '浮游单元离架中';
    if(units.every(u=>u.energy<.40))return '回架补能中';
    return '架上待命 · 请先放出';
  }
  readouts() {
    const s=this.state,id=s.selected,refill=id==='rifle'?this.rifleRefill:id==='bazooka'?this.bazookaRefill:0;
    for(const u of s.units)u.readyToFire=u.phase==='deployed'&&u.link&&u.energy>=READY_COST
      && u.aligned && this.timers.funnels<=0;
    s.cooldown=Math.max(refill,this.timers[id]);
    s.phase=this.action||(refill>0?'reloading':s.cooldown>0?'cooling':'ready');
    const phases={switching:'支撑手退出 · 换装',swing:'挥刃中',casting:'放索中',retracting:'收索中',
      cooling:'复位中',reloading:id==='rifle'?'更换电容匣':'训练筒补装'};
    s.status=phases[s.phase]||(id==='funnels'?this.remoteStatus():'就绪');
    if(!this.action)s.actionProgress=0;
  }
}
