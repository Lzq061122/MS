import { RemoteFlight } from './remoteFlight.js';
import { Quaternion, Vector3 } from 'three';
import { advanceExchange, EXCHANGE_TIME } from './equipmentExchange.js';
import { FUNNEL_DOCK_ROTATION, FUNNEL_DOCKS, FUNNEL_EMITTER, FUNNEL_EXIT_HEIGHT, LOADOUTS, SABER_LENGTH, WEAPON_LABELS, hammerHangAngle } from './armamentLayout.js';
export { LOADOUTS, WEAPON_LABELS } from './armamentLayout.js';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const FRONT=v(0,0,-1);
const docked=u=>u.phase==='docked'||u.phase==='charging';
const formation=[[-8,3,-13],[0,7,-17],[8,3,-13]];
const READY_COST=.20;
const UNIT_TURN_RATE=1.9; // rad/s relative to the carrier
const EMIT_TOLERANCE=.010;
const RIFLE_EXCHANGE_TIME=2.5;
const clamp01=n=>Math.min(1,Math.max(0,n));
function ease(from,to,time) {
  const u=clamp01((time-from)/(to-from));
  return u*u*(3-2*u);
}
const ENCOUNTER_WEAPONS = ['rifle', 'saber'];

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
      actionProgress:0,meleeDrive:false,hammerLength:0,hammerAzimuth:0,hammerLift:0,saberAngle:0,saberLength:0,rifleCharge:1,rounds:4,
      rifleCell:0,rifleReloadProgress:0,rifleReserveCharge:1,exchange:null,
      cooldown:0,shots:0,units:loadout==='remote'?FUNNEL_DOCKS.map((_,i)=>({
        id:i+1,phase:'docked',energy:1,position:v(),localPosition:v(),emitterPosition:v(),
        localRotation:FUNNEL_DOCK_ROTATION.clone(),emitterDirection:FRONT.clone(),aimError:Math.PI,
        aligned:false,readyToFire:false,link:true,gate:false,
      })):[],
    };
    this.remote=new RemoteFlight(this);
    this.knownAimDepth=null;
    this.action=''; this.elapsed=0;this.contacted=false;this.hasTip=false;
    this.rifleRefill=0;this.bazookaRefill=0;
    this.timers={rifle:0,bazooka:0,funnels:0,saber:0,hammer:0};
    this.lastNotice='';
    this.flight.changeEquipment=false;
    this.flight.body.exchange=null;
    this.clearStroke();
    this.syncMass();
    this.update(0);
    return true;
  }
  syncMass() {
    this.flight.mountEquipment(this.state.loadout,this.state.held,this.state.units.map(docked));
  }
  clearStroke() {
    const f=this.flight;
    f.strokeActive=false;
    f.strokeShoulder.set(0,0,0);
    f.strokeElbow=f.strokeTilt=f.strokeRoll=0;
    f.overheadLift=0;
    f.hammerExtension=f.castLift=f.castAzimuth=0;
    this.state.meleeDrive=false;
  }
  select(id) {
    const s=this.state;
    if (!LOADOUTS[s.loadout].includes(id) || id === s.selected) return false;
    if (this.range.encounter && !ENCOUNTER_WEAPONS.includes(id)) {
      this.lastNotice = '折肩交会使用步枪与军刀';
      return false;
    }
    if(this.action && this.action!=='switching') {
      this.lastNotice='动作完成后可换装';return false;
    }
    s.selected=id;s.label=WEAPON_LABELS[id];
    if(!s.exchange)this.beginExchange();
    this.lastNotice=s.label;
    this.readouts();
    return true;
  }
  beginExchange() {
    const s=this.state,to=s.selected==='funnels'?'rifle':s.selected;
    if(to===s.held)return;
    this.action='switching';
    this.elapsed=0;
    this.flight.changeEquipment=true;
    s.exchange={from:s.held,to,progress:0,oldRack:0,newRack:1,startElbow:this.flight.body.limbs.rightArm.elbow};
    this.flight.body.exchange=s.exchange;
    this.syncMass();
  }
  cycle(step=1) {
    const order = this.range.encounter ? ENCOUNTER_WEAPONS : LOADOUTS[this.state.loadout];
    const i = order.indexOf(this.state.selected);
    return this.select(order[(i+(step<0?-1:1)+order.length)%order.length]);
  }
  commandRemote(serial=null) {
    const s=this.state;
    if(s.loadout!=='remote'){this.lastNotice='此配装没有浮游架';return false;}
    const out=s.units.some(u=>!docked(u)&&u.phase!=='returning');
    if(out) {
      this.remote.recall();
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
    if(launched){this.syncMass();if(serial!==null)this.remote.bind(serial);}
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
      if(this.remote.assignment!==null){this.lastNotice='浮游单元自主执行';return false;}
      this.sightPoint();
      for(const u of s.units)this.measureAim(u);
    }
    this.readouts();
    if(s.phase!=='ready'){this.lastNotice=s.status;return false;}
    const units = key==='funnels' ? s.units.filter(u=>u.readyToFire) : null;
    if (units && !units.length) {this.lastNotice=this.remoteStatus();return false;}
    if (f.sortie) {
      const message=f.sortie.weaponBlock(key,units?.length);
      if (message) {this.lastNotice=message;return false;}
      f.sortie.spendShot(key,units?.length);
    }
    if(key==='rifle') {
      this.range.shoot(this.origin,f.weaponDirection,0xff97c3);
      s.rifleCharge=Math.max(0,s.rifleCharge-1/6);
      if(s.rifleCharge<.001){s.rifleCharge=0;this.rifleRefill=RIFLE_EXCHANGE_TIME;}
      this.timers.rifle=.32;
    } else if(key==='bazooka') {
      this.range.launch(this.origin,f.weaponDirection,f.velocity);
      f.trainingImpulse(this.origin,f.weaponDirection,-4700);
      if(--s.rounds===0 && (!f.sortie || f.sortie.bazookaReserve>0))this.bazookaRefill=3.4;
      this.timers.bazooka=.87;
    } else if(key==='funnels') {
      // The pilot supplies a sightline. Selection supplies depth only and gives
      // no automatic lead or tracking. Every beam originates at its own unit.
      for(const u of units){
        this.range.shoot(u.emitterPosition,u.emitterDirection,0x9ae7ee);
        u.energy=clamp01(u.energy-READY_COST);
      }
      this.timers.funnels=.65;
    } else {
      this.action=key==='saber'?'swing':'casting';
      f.strokeActive=true;
      this.elapsed=0;this.contacted=false;this.hasTip=key==='hammer';
      this.contactTime=Infinity;
      this.closestPass = Infinity;
      this.passSide = 0;
      this.passHeight = 0;
      if(key==='hammer'){
        // Save the head at release. The hand can drift before the first sweep.
        this.lastBase.copy(this.origin);
        this.hull.meleeTip(f,false,s.hammerLength,this.lastTip);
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
      s.rifleReloadProgress=1-this.rifleRefill/RIFLE_EXCHANGE_TIME;
      if(this.rifleRefill===0) {
        s.rifleCell=1-s.rifleCell;
        s.rifleCharge=1;
        s.rifleReserveCharge=0;
        s.rifleReloadProgress=0;
      }
    } else {
      s.rifleReserveCharge=Math.min(1,s.rifleReserveCharge+dt/.95);
    }
    f.rifleService=Math.sin(Math.PI*clamp01(s.rifleReloadProgress/.88))**2;
    if(this.bazookaRefill>0) {
      this.bazookaRefill=Math.max(0,this.bazookaRefill-dt);
      if(this.bazookaRefill===0){
        s.rounds=f.sortie?Math.min(4,f.sortie.bazookaReserve):4;
        if(f.sortie)f.sortie.bazookaReserve-=s.rounds;
      }
    }
    if(this.action==='switching') {
      const exchange=s.exchange;
      // Never release a loaded module against a closed support hand.
      if(exchange.progress===0 && (f.body.wristFollow>.001 || f.supportClosure>0))this.elapsed=0;
      s.actionProgress=clamp01(this.elapsed/EXCHANGE_TIME);
      advanceExchange(exchange,s.actionProgress);
      if(s.actionProgress===1) {
        s.held=exchange.to;
        s.exchange=f.body.exchange=null;
        this.action='';s.actionProgress=0;f.changeEquipment=false;
        this.syncMass();
        this.beginExchange();
      }
    }
    this.hull.setArmament?.(s);
    this.hull.muzzle(f,this.origin);
    if(this.action==='swing'){
      // Contact briefly slows the blade passing through; drift and the rest of the rig keep moving.
      const resistance=.032*ease(0,.07,this.elapsed-this.contactTime);
      const t=clamp01((this.elapsed-resistance)/1.16);
      s.actionProgress=t;
      s.saberLength=SABER_LENGTH*(ease(0,.14,t)-ease(.81,.99,t));
      s.saberAngle=f.body.saberTilt;
      const lift=ease(0,.29,t)-ease(.35,.62,t);
      const elbowLead=ease(.04,.33,t)-ease(.40,.66,t);
      const lowGuard=ease(.40,.64,t)-ease(.79,.99,t);
      // The shoulder starts the drop while the hilt is still overhead.
      // The wrist turns the blade down afterwards, then the elbow arrests it.
      f.overheadLift=lift;
      f.strokeShoulder.set(.78*lift+.17*lowGuard,.12*lift-.06*lowGuard,.18*lift+.06*lowGuard);
      f.strokeElbow=.82*elbowLead+.57*lowGuard;
      f.strokeTilt=-.55*lift-1.97*(ease(.38,.66,t)-ease(.77,.99,t));
      f.strokeRoll=-.20*lift-.03*lowGuard;
      s.meleeDrive=t>=.48&&t<.72;
      if(s.saberLength>.1)this.melee(true,s.meleeDrive);
      if(t>=1){
        if (this.range.encounter && !this.contacted) {
          const side = Math.abs(this.passSide), height = Math.abs(this.passHeight);
          let direction = '';
          if (side >= height && side >= 1) direction = this.passSide < 0 ? '左边' : '右边';
          if (height > side && height >= 1) direction = this.passHeight > 0 ? '上方' : '下方';
          const where = direction ? ' · 对手在刀身' + direction : '';
          this.range.encounter.report('军刀挥空 · 刀身最近距对手机体中心 ' + this.closestPass.toFixed(1) + ' m' + where);
        }
        this.action='';s.saberLength=0;s.saberAngle=0;this.clearStroke();this.timers.saber=.18;
      }
    } else if(this.action==='casting'||this.action==='retracting'){
      this.castHammer();
    }
    this.moveUnits(dt);
    this.readouts();
    this.hull.setArmament?.(s);
  }
  castHammer() {
    const f=this.flight,s=this.state;
    s.hammerLength=f.body.hammerLength;
    const wheelLength=2.75;
    s.hammerAzimuth=f.body.hammerAzimuth;
    s.hammerLift=f.body.hammerLift;
    this.melee(false);
    if(this.action==='casting'&&(s.hammerLength>=9.99||this.contacted)){
      this.action='retracting';
      this.recallTime=this.elapsed;
      this.recallLength=s.hammerLength;
      this.recallAzimuth=s.hammerAzimuth;
      this.recallLift=s.hammerLift;
    }
    const returning=this.action==='retracting';
    const t=returning?this.recallTime:this.elapsed;
    const age=returning?this.elapsed-this.recallTime:0;
    const keep=1-ease(0,.47,age);
    const release=ease(.59,.94,t);
    const wind=ease(0,.20,t)*(1-release)*keep;
    const send=release*keep;
    const outside=ease(.77,1.06,t)*keep;
    const catchHead=ease(.07,.38,age)-ease(.41,.60,age);
    // The hand draws a small wheel ahead of the heavier head. Open the
    // elbow as the tether leaves the bottom of that wheel and pays out.
    const handTurn=2*Math.PI*ease(-.17,.59,t);
    const side=Math.sin(handTurn), high=(1-Math.cos(handTurn))*.5;
    f.strokeShoulder.set((.21+.10*high)*wind-.07*send+.07*outside-.10*catchHead,
      (-.105-.175*side)*wind+.04*send-.17*outside-.28*catchHead,(.10+.10*side)*wind+.08*send+.10*outside+.09*catchHead);
    f.strokeElbow=(.28+.26*high+.12*side)*wind+.06*send+.48*catchHead;
    f.strokeTilt=(.07+.13*high)*wind+.03*send-.10*catchHead;
    f.strokeRoll=.32*side*wind-.30*outside+.28*catchHead;
    const turn=2*Math.PI*ease(0,.79,t);
    const whip=ease(.50,.87,t);
    const banking=ease(.07,.28,t)*(1-whip)*keep;
    s.hammerBowX=-.55*Math.cos(turn)*banking-.75*(ease(.51,.75,t)-ease(.76,1.06,t))*keep;
    s.hammerBowY=-.55*Math.sin(turn)*banking;
    s.hammerReel=returning?clamp01(age/.60):0;
    if(returning) {
      const overshoot=ease(0,.10,age)-ease(.10,.29,age);
      f.castAzimuth=this.recallAzimuth*keep+.19*overshoot-.45*catchHead;
      f.castLift=this.recallLift*keep-.19*catchHead;
      f.hammerExtension=this.recallLength*(1-ease(0,.50,age));
    } else {
      // A wheel in front of the knuckles keeps the captive head clear of
      // the forearm even as it passes the inside of the hand.
      const open=ease(0,.20,t);
      const lateral=.84*Math.sin(turn), down=(.84-.12*open)*Math.cos(turn), forward=.54+.30*open;
      const tilt=Math.atan2(Math.hypot(lateral,forward),down);
      const lowArc=ease(.55,.73,t)-ease(.77,.99,t);
      f.castAzimuth=Math.atan2(lateral,forward)*(1-whip)+(-.31+.69*ease(.62,1.08,t))*whip;
      f.castLift=(tilt-hammerHangAngle(s.hammerLength))*(1-whip)+(-.08-.24*lowArc+.20*ease(.79,1.04,t))*whip;
      f.hammerExtension=wheelLength*ease(.01,.27,t)+(10-wheelLength)*ease(.51,1.03,t);
    }
    s.meleeDrive=!returning&&s.hammerLength>wheelLength+.00001;
    s.actionProgress=clamp01(s.hammerLength/10);
    if(returning&&age>=.60&&s.hammerLength<=.001){
      this.action='';this.clearStroke();this.timers.hammer=.30;
    }
  }
  melee(blade,canHit=true) {
    const s=this.state,f=this.flight;
    this.hull.meleeTip(f,blade,blade?s.saberLength:s.hammerLength,this.tip);
    if(!this.contacted){
      if (blade && this.range.encounter) {
        this.a.subVectors(this.tip, this.origin);
        this.b.subVectors(this.range.target.position, this.origin);
        this.b.addScaledVector(this.a, -clamp01(this.b.dot(this.a) / this.a.lengthSq()));
        const distance = this.b.length();
        if (distance < this.closestPass) {
          this.closestPass = distance;
          this.b.applyQuaternion(this.inverse.copy(f.orientation).invert());
          this.passSide = this.b.x;
          this.passHeight = this.b.y;
        }
      }
      let hit=null;
      if(canHit&&blade)hit=this.range.sweep(this.origin,this.tip);
      if(canHit&&hit===null&&this.hasTip){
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
      if(this.contacted)this.contactTime=this.elapsed;
    }
    this.lastTip.copy(this.tip);this.lastBase.copy(this.origin);this.hasTip=true;
  }
  moveUnits(dt) {
    const f=this.flight,s=this.state;
    if (!s.units.length) return;
    let massChanged=false;
    this.remote.update(dt);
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
          this.waypoint.fromArray(u.slot??formation[u.id-1]).applyQuaternion(f.orientation).add(f.bodyOrigin);
        else this.waypoint.set(0,FUNNEL_EXIT_HEIGHT,0).applyQuaternion(f.orientation).add(this.dock);
        const steerSafely=this.knownAimDepth!==null;
        const predicted=this.remote.motion.copy(u.position).addScaledVector(f.velocity,dt);
        if(!steerSafely||this.remote.move(u,predicted))u.position.copy(predicted);
        const clearRoute=!steerSafely||this.remote.routeStep(u,this.waypoint,f);
        this.a.subVectors(this.waypoint,u.position);
        const travel=dt*14;
        if(clearRoute && this.a.length()<=travel+1e-6){
          u.position.copy(this.waypoint);
          if(u.detour){u.detour=null;}
          else if(u.phase==='returning'&&u.gate){u.phase='charging';massChanged=true;}
          else if(u.phase==='launching'&&u.gate)u.phase='deployed';
          else if(u.phase!=='returning'||u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)<1e-7)u.gate=true;
        } else if(clearRoute)u.position.addScaledVector(this.a.normalize(),travel);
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
      this.remote.tryFire(u);
    }
    if(massChanged)this.syncMass();
  }
  sightPoint(){
    if(this.remote.assignment!==null && this.remote.fix){this.tip.copy(this.remote.fix);return;}
    const depth=this.knownAimDepth??this.range.target.position.distanceTo(this.origin);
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
    s.bazookaService=this.bazookaRefill>0?1-this.bazookaRefill/3.4:0;
    s.cooldown=Math.max(refill,this.timers[id]);
    s.phase=this.action||(refill>0?'reloading':s.cooldown>0?'cooling':'ready');
    const t=s.exchange?.progress ?? 0;
    const phases={switching:t===0?'副手撤离':t<.46?'收回'+WEAPON_LABELS[s.exchange?.from]:t<.55?'背架换位':
      t<.91?'递送'+WEAPON_LABELS[s.exchange?.to]:'腕座锁紧',swing:'挥刃中',casting:'放索中',retracting:'收索中',
      cooling:'复位中',reloading:id==='rifle'?'更换电容匣':'训练筒补装'};
    s.status=phases[s.phase]||(id==='funnels'?this.remoteStatus():'就绪');
    if (this.flight.sortie && id==='bazooka' && !this.action && s.rounds===0) {
      if (refill>0) s.status='备用弹补装中';
      else {s.phase='empty';s.status='火箭弹已用尽 · 回库补给';}
    }
    if (s.phase==='ready' && this.flight.sortie) {
      const count=id==='funnels'?Math.max(1,s.units.filter(u=>u.readyToFire).length):1;
      const unavailable=this.flight.sortie.weaponBlock(id,count);
      if (unavailable) {s.phase='unpowered';s.status=unavailable;}
    }
    if(!this.action)s.actionProgress=0;
  }
}
