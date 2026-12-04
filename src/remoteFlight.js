import {Vector3} from 'three';

const v=()=>new Vector3();
const HOME_SLOT=[[-8,3,-13],[0,7,-17],[8,3,-13]];
const NAMES={ready:'已获射界',seek:'转移阵位',wait:'等待光学',blocked:'航道受阻',return:'回收中'};

// Receives only published contact fixes. Target identity is a sortie-local selection serial.
export class RemoteFlight {
  constructor(arms) {
    this.arms=arms;
    this.assignment=null;
    this.fix=null;
    this.missing=0;
    this.probe=0;
    this.slot=v();this.route=v();this.motion=v();this.tmp=v();
    this.clock=0;
  }
  bind(serial) {
    this.assignment=serial;this.missing=0;this.probe=0;
    for(const u of this.arms.state.units){
      u.slot=null;u.cool=0.22*(u.id-1);u.reason='seek';u.fireCount=0;
    }
  }
  recall() {
    this.assignment=null;this.fix=null;
    for(const u of this.arms.state.units){
      if(!['docked','charging','returning'].includes(u.phase)){u.phase='returning';u.gate=false;}
      u.reason='return';u.slot=null;
    }
  }
  observe(serial,report,locked,done) {
    if(this.assignment===null)return;
    if(serial!==this.assignment||done){this.recall();return;}
    const valid=locked&&report?.source==='optical'&&report.age<=.18&&report.position;
    this.fix=valid?this.tmp.fromArray(report.position):null;
  }
  update(dt) {
    this.clock+=dt;
    if(this.assignment===null)return;
    this.missing=this.fix?0:this.missing+dt;
    if(this.missing>1.4){this.recall();return;}
    this.probe-=dt;
    const check=this.probe<=0;
    if(check)this.probe=.18;
    for(const u of this.arms.state.units){
      u.cool=Math.max(0,u.cool-dt);
      if(!this.fix || !u.link || u.phase==='returning'){u.reason=this.fix?'return':'wait';continue;}
      if(check||!u.slot)this.chooseSlot(u);
    }
  }
  chooseSlot(u) {
    const {flight:f,range}=this.arms;
    // Stable six candidate map positions in carrier coordinates; prefer the current valid slot.
    const side=u.id===1?-1:1;
    const slots=[u.slot,HOME_SLOT[u.id-1],[side*(10+u.id*2),3+u.id,-16],
      [-side*(10+u.id*2),3+u.id,-16],[side*6,12+u.id,-12],[side*7,-7,-14]].filter(Boolean);
    for(const s of slots){
      this.slot.fromArray(s).applyQuaternion(f.orientation).add(f.bodyOrigin);
      if(!range.travelClear(u.position,this.slot,.28)||!range.travelClear(this.slot,this.fix,.08))continue;
      u.slot=s;u.reason='seek';return;
    }
    u.slot=null;u.reason='blocked';
  }
  move(u,candidate) {
    if(this.arms.range.travelClear(u.position,candidate,.28))return true;
    u.reason='blocked';return false;
  }
  routeStep(u,destination,f) {
    const range=this.arms.range;
    if(range.travelClear(u.position,destination,.28)){u.detour=null;return true;}
    if(u.detour && u.position.distanceToSquared(u.detour)>.16 && range.travelClear(u.position,u.detour,.28)){
      destination.copy(u.detour);return true;
    }
    for(const [x,y] of [[0,4],[4,0],[-4,0],[0,-4],[0,9],[9,0],[-9,0]]){
      const via=this.route.set(x,y,0).applyQuaternion(f.orientation).add(u.position);
      if(via.distanceTo(f.bodyOrigin)>45 || !range.travelClear(u.position,via,.28) || !range.travelClear(via,destination,.28))continue;
      u.detour=via.clone();destination.copy(via);return true;
    }
    u.reason='blocked';return false;
  }
  tryFire(u) {
    if(this.assignment===null||!this.fix||u.phase!=='deployed'||!u.link||!u.aligned||u.energy<.20||!u.slot||u.cool>0)return;
    const {flight:f,range}=this.arms;
    if(!range.travelClear(u.emitterPosition,this.fix,.05)){u.reason='blocked';return;}
    if(f.sortie?.weaponBlock('funnels',1)){u.reason='wait';return;}
    range.shoot(u.emitterPosition,u.emitterDirection,0x9ae7ee,'浮游光束');
    f.sortie?.spendShot('funnels',1);
    u.energy=Math.max(0,u.energy-.20);u.cool=.9;u.fireCount++;u.reason='ready';
    this.arms.state.shots++;
  }
  label(u) {
    if(u.phase==='returning')return NAMES.return;
    if(this.assignment!==null && this.fix && u.phase==='deployed' && u.link && u.aligned && u.slot && u.reason!=='blocked')
      return u.energy>=.20?'自主射击':'等待回收';
    return NAMES[u.reason]??'手动';
  }
}
