import { Quaternion,Vector3 } from 'three';
import { ENEMIES } from './enemyMotion.js';
import { FLIGHT_MAPS } from './flightMaps.js';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const HOME=v(0,0,0), GATE=v(-4,2,-29), HOLD=v(17,4,-34);
const FREIGHT_HOME=v(18,2,-16);
const SIGNAL=v(...ENEMIES.ms.start);
const [,via,berth]=FLIGHT_MAPS.reef.route;
const ROUTE=[v(...via.slice(1)),v(...berth.slice(1))];
const ORDERS=['follow','search','cover'];
const DOCK_SPEED=2;
const PLAYER_RADIUS=4.6,WING_RADIUS=7.1,SHIP_RADIUS=5.1;
const separation=v(),travel=v(),relative=v(),normal=v(),push=v();

// Sweep in the moving obstacle's frame. Keep the unconsumed tangential
// displacement and cancel only the closing component of relative velocity.
function contactTime(from,center,obstacleFrom,obstacle,radius){
  separation.subVectors(from,obstacleFrom);
  relative.subVectors(center,obstacle);
  travel.subVectors(relative,separation);
  const squared=separation.lengthSq(),a=travel.lengthSq(),b=separation.dot(travel);
  if(squared<=radius*radius){
    return relative.lengthSq()>=radius*radius&&relative.dot(separation)>0?Infinity:0;
  }
  const disc=b*b-a*(squared-radius*radius);
  if(a<1e-12||b>=0||disc<0)return Infinity;
  const t=(-b-Math.sqrt(disc))/a;
  return t>=0&&t<=1?t:Infinity;
}
function avoidBody(body,from,center,obstacleFrom,obstacle,obstacleVelocity,radius,t=contactTime(from,center,obstacleFrom,obstacle,radius)){
  if(!Number.isFinite(t))return;
  separation.subVectors(from,obstacleFrom);
  relative.subVectors(center,obstacle);
  normal.lerpVectors(separation,relative,t);
  if(normal.lengthSq()<1e-8)normal.copy(relative);
  if(normal.lengthSq()<1e-8)normal.set(1,0,0);
  normal.normalize();
  const depth=radius+.005-relative.dot(normal);
  if(depth<=0)return;
  push.copy(normal).multiplyScalar(depth);
  body.position.add(push);
  if(body.bodyOrigin&&body.bodyOrigin!==body.position)body.bodyOrigin.add(push);
  if(center!==body.position&&center!==body.bodyOrigin)center.add(push);
  const closing=body.velocity.dot(normal)-obstacleVelocity.dot(normal);
  if(closing<0)body.velocity.addScaledVector(normal,-closing);
}

export function isDocked(flight,point,radius=8,speed=DOCK_SPEED){
  return flight.position.distanceToSquared(point)<=radius*radius&&flight.velocity.lengthSq()<=speed*speed;
}

export function steer(body,goal,dt,speed,accel,delta=v(),change=v()){
  delta.subVectors(goal,body.position);
  const distance=delta.length();
  // Brake into a berth or station without snapping a moving ship to its mark.
  delta.setLength(Math.min(speed,distance*1.8,Math.sqrt(2*accel*distance)));
  change.subVectors(delta,body.velocity).clampLength(0,accel*dt);
  body.velocity.add(change);
  body.position.addScaledVector(body.velocity,dt);
}

export function createWingman(range,start=v(-15,5,-19)){
  const position=start.clone(),velocity=v(),body={position,velocity};
  const goal=v(),dir=v(),delta=v(),change=v(),flank=v(-15,6,-10),previous=v(),bypass=v(),direction=v(0,0,-1);
  const previousPilot=v();let hasPilot=false;
  let order='follow',clock=0,sensorClock=0,fireClock=0,gunHold=0,bypassTime=0,assists=0,hp=2,contact=false,opponent=null,assisted=false;
  function command(next){
    if(!ORDERS.includes(next)||hp===0)return false;
    order=next;
    sensorClock=0;
    return true;
  }
  function update(dt,flight,{protect=flight.position,scout=null,target=range.drill.target?.position}={}){
    if(hp===0)return;
    clock+=dt;sensorClock-=dt;fireClock=Math.max(0,fireClock-dt);gunHold-=dt;bypassTime-=dt;
    if(opponent!==range.drill.state){opponent=range.drill.state;assisted=false;contact=false;sensorClock=0;}
    if(!target)contact=false;
    else if(sensorClock<=0){
      sensorClock=.24;
      contact=position.distanceTo(target)<(order==='search'?65:47)&&!range.coverBetween(position,target);
    }
    if(order==='follow'){
      goal.copy(flank).applyQuaternion(flight.orientation).add(flight.position);
    }else if(order==='search'){
      if(scout)goal.copy(scout);
      else if(target)goal.copy(target);
      else goal.set(0,3,-35).applyQuaternion(flight.orientation).add(flight.position);
      goal.x+=8*Math.sin(clock*.48);goal.y+=3*Math.sin(clock*.29);goal.z+=9;
    }else{
      if(target)dir.subVectors(target,protect).normalize();
      else dir.set(0,0,-1).applyQuaternion(flight.orientation);
      goal.copy(protect).addScaledVector(dir,Math.min(21,target?protect.distanceTo(target)*.67:21));
      if(target){
        // Cross the convoy's bow to clear a firing lane, then come back
        // on station. An escort cannot screen the hull throughout its pass.
        const pass=10*Math.max(0,Math.sin(clock*.52))**2;
        goal.x-=dir.z*pass;goal.z+=dir.x*pass;
      }else goal.x-=5;
    }
    previous.copy(position);
    steer(body,bypassTime>0?bypass:goal,dt,order==='search'?18:20,11,delta,change);
    const pilot=flight.bodyOrigin||flight.position;
    if(!hasPilot){previousPilot.copy(pilot).addScaledVector(flight.velocity,-dt);hasPilot=true;}
    avoidBody(body,previous,position,previousPilot,pilot,flight.velocity,PLAYER_RADIUS+WING_RADIUS);
    previousPilot.copy(pilot);
    if(range.resolveFriendlyContact(previous,body)&&bypassTime<=0){
      // Try a clear passage around the obstruction before resuming the order.
      for(const [x,y] of [[0,12],[12,0],[-12,0],[0,-12]]){
        bypass.copy(position);bypass.x+=x;bypass.y+=y;
        if(!range.coverBetween(position,bypass)){bypassTime=1.15;break;}
      }
    }
    if(gunHold<=0&&velocity.lengthSq()>.09)direction.copy(velocity).normalize();
    if(order==='cover'&&contact&&target&&fireClock===0&&!assisted&&range.drill.state?.playerPoints<2){
      fireClock=2.4;
      dir.subVectors(target,position).normalize();
      direction.copy(dir);gunHold=.42;
      if(range.fireFriendly(position,dir,'僚机掩护光束')){assists++;assisted=true;}
    }
  }
  function interceptDistance(origin,beam,distance){
    if(hp===0)return;
    delta.subVectors(position,origin);
    const along=delta.dot(beam),radius=order==='cover'?3.8:1.9;
    const crossing=radius*radius-delta.addScaledVector(beam,-along).lengthSq();
    if(along<=0||crossing<0)return;
    const entry=Math.max(0,along-Math.sqrt(crossing));
    if(entry<distance)return entry;
  }
  return {position,velocity,command,update,interceptDistance,
    takeHit(){hp=Math.max(0,hp-1);if(hp===0){velocity.set(0,0,0);contact=false;}},
    get order(){return order;},get active(){return hp>0;},get assists(){return assists;},
    snapshot:()=>({name:'岸雀 2 号',position:position.toArray(),velocity:velocity.toArray(),direction:direction.toArray(),hp,maxHp:2,order,assists,contact,active:hp>0})};
}

export function createConvoyClearance(transport,wing){
  const delta=v();
  const shipStart=v(),wingStart=v(),heading=v(0,0,-1),oldHeading=v(),pilotBefore=v(),lowBefore=v(),low=v(),lowOffset=v();
  const sections=[-5.6,0,5.6].map(along=>({along,from:v(),center:v()}));
  const headingChange=new Quaternion(),headingStep=new Quaternion();
  let hasPilot=false;
  function before(flight,dt){
    const pilot=flight.bodyOrigin||flight.position;
    low.set(0,-6.5,0).applyQuaternion(flight.orientation).add(pilot);
    if(!hasPilot){pilotBefore.copy(pilot).addScaledVector(flight.velocity,-dt);lowBefore.copy(low).addScaledVector(flight.velocity,-dt);hasPilot=true;}
    shipStart.copy(transport.position);oldHeading.copy(heading);wingStart.copy(wing.position);
  }
  function after(flight,dt){
    const pilot=flight.bodyOrigin||flight.position;
    if(transport.velocity.lengthSq()>.01){
      delta.copy(transport.velocity).normalize();
      headingChange.setFromUnitVectors(heading,delta);
      headingStep.identity().slerp(headingChange,1-Math.exp(-5*dt));
      heading.applyQuaternion(headingStep).normalize();
    }
    // Three overlapping sections enclose the two cargo racks, bridge and engines.
    // The player's lower torso is offset from its head-mounted pilot viewpoint.
    for(const section of sections){
      section.from.copy(shipStart).addScaledVector(oldHeading,section.along);
      section.center.copy(transport.position).addScaledVector(heading,section.along);
    }
    lowOffset.set(0,-6.5,0).applyQuaternion(flight.orientation);
    clearFreighter(flight,pilotBefore,pilot,PLAYER_RADIUS,lowBefore,low);
    if(wing.active)clearFreighter(wing,wingStart,wing.position,WING_RADIUS);
    if(wing.active)avoidBody(wing,wingStart,wing.position,pilotBefore,pilot,flight.velocity,PLAYER_RADIUS+WING_RADIUS);
    pilotBefore.copy(pilot);lowBefore.set(0,-6.5,0).applyQuaternion(flight.orientation).add(pilot);
  }
  function clearFreighter(body,from,center,radius,secondFrom,second){
    const gap=radius+SHIP_RADIUS;
    let first=Infinity,section,lower=false;
    for(const part of sections){
      const t=contactTime(from,center,part.from,part.center,gap);
      if(t<first){first=t;section=part;lower=false;}
      if(!second)continue;
      const t2=contactTime(secondFrom,second,part.from,part.center,gap);
      if(t2<first){first=t2;section=part;lower=true;}
    }
    if(!section)return;
    avoidBody(body,lower?secondFrom:from,lower?second:center,section.from,section.center,transport.velocity,gap,first);
    for(const part of sections){
      avoidBody(body,center,center,part.center,part.center,transport.velocity,gap);
      if(second){
        second.copy(center).add(lowOffset);
        avoidBody(body,second,second,part.center,part.center,transport.velocity,gap);
      }
    }
  }
  return {before,after};
}

export function createEscortMission(range){
  range.reset(null,'reef');
  const wing=createWingman(range), transport={position:v(12,2,-25),velocity:v(),hp:3,maxHp:3};
  const goal=v(),delta=v(),change=v(),previous=v(),nav=GATE.clone(),park=v();
  const slot=v(),clearance=createConvoyClearance(transport,wing);
  const threat={id:'ms',active:false,playerHits:0,enemyHits:0};
  let phase='depart',notice='运输船已解缆，前往断桥口会合。',outcome='',retreat=false;
  let waypoint=0,escorted=0,delivered=false,scanClock=0,protectedHits=0,berthTime=0;
  let navName='断桥口会合',navRadius=10,objective='驶到断桥口，接应右前方运输船。';

  function navigate(name,position,radius,instruction){
    navName=name;nav.copy(position);navRadius=radius;objective=instruction;
  }
  function releaseThreat(){
    if(!threat.active)return;
    range.setDrillAimTarget(null);threat.active=false;
    range.reset(null,'reef');
  }
  function finish(result,message){
    releaseThreat();phase='complete';outcome=result;objective=notice=message;
    transport.velocity.set(0,0,0);
  }
  function returnHome(abort){
    releaseThreat();retreat=abort;phase='return';wing.command('follow');
    park.copy(transport.position);
    navigate('出航泊位',HOME,8,'返回出航泊位，距泊位 8 米内将速度降至 2 米/秒。');
    notice=abort?'已中止护航，按导航返回泊位。':'运输船已进港，护航机返航。';
  }
  function command(order){
    if(outcome)return false;
    if(order==='retreat'){
      if(phase==='return')return false;
      returnHome(true);return true;
    }
    if(!wing.command(order))return false;
    notice={follow:'僚机已转入左翼跟随。',search:'僚机已前出搜索，正在接近信号区。',cover:'僚机正前往运输船与来袭机之间掩护。'}[order];
    return true;
  }
  function hostileHit(origin,beam,distance){
    if(!threat.active||outcome)return;
    threat.enemyHits++;
    const intercepted=wing.interceptDistance(origin,beam,distance);
    if(intercepted!==undefined){
      wing.takeHit();protectedHits++;
      notice=wing.active?'僚机挡下了一次照射。':'僚机已退出战斗，运输船失去屏护。';
      return intercepted;
    }else{
      transport.hp--;
      notice='运输船遭受命中，剩余船体 '+transport.hp+'/3。';
    }
  }
  function engage(){
    range.reset('ms','reef');threat.active=true;phase='engage';
    range.setDrillAimTarget(transport.position,hostileHit);
    notice='确认敌机「折肩」，运输船正避让。';
    navigate('来袭机 · 折肩',range.drill.target.position,0,'击退折肩，守住运输船。');
  }
  function advance(dt,flight){
    const player=flight.position,ship=transport.position;
    wing.update(dt,flight,{protect:ship,scout:phase==='search'?SIGNAL:null,target:threat.active?range.drill.target?.position:null});
    const nearby=player.distanceTo(ship)<=38;
    const moveShip=(destination,speed)=>{
      if(nearby||phase==='engage')goal.copy(destination);
      else goal.copy(ship);
      steer(transport,goal,dt,speed,4,delta,change);
    };
    if(phase==='depart'){
      moveShip(HOLD,8);
      if(player.distanceTo(GATE)<=10&&ship.distanceTo(GATE)<28){
        phase='search';notice='断环内侧有间歇信号。亲自接近，或让僚机搜索。';
        navigate('断环信号区',SIGNAL,19,'接近信号区取得视线，或命令僚机前出搜索。');
      }
    }else if(phase==='search'){
      moveShip(HOLD,8);
      scanClock-=dt;
      if(scanClock<=0){
        scanClock=.20;
        const observed=player.distanceTo(SIGNAL)<19&&!range.coverBetween(player,SIGNAL);
        const scouted=wing.active&&wing.order==='search'&&wing.position.distanceTo(SIGNAL)<21&&!range.coverBetween(wing.position,SIGNAL);
        if(observed||scouted)engage();
      }
    }else if(phase==='engage'){
      moveShip(HOLD,7);
      const duel=range.drill.state;
      threat.playerHits=Math.max(0,duel.playerPoints-wing.assists);
      navigate('来袭机 · 折肩',range.drill.target.position,0,'击退来袭机。运输船耐久 '+transport.hp+'/3，可命令僚机掩护。');
      if(duel.playerPoints>=3&&threat.playerHits>0){
        releaseThreat();phase='escort';notice='来袭机已撤出，运输船恢复航行。';
      }
    }else if(phase==='escort'){
      previous.copy(ship);moveShip(ROUTE[waypoint],12);
      if(nearby)escorted+=previous.distanceTo(ship);
      if(ship.distanceTo(ROUTE[waypoint])<3&&nearby){
        if(waypoint===ROUTE.length-1){delivered=true;returnHome(false);return;}
        waypoint++;
      }
      const course=change.subVectors(ROUTE[waypoint],ship).normalize();
      slot.set(course.z*16,8,-course.x*16).add(ship).addScaledVector(course,4);
      navigate('运输船左舷上方',slot,9,player.distanceTo(ship)>29?'回到运输船左舷上方，维持 38 米内伴航。':'在运输船左舷上方伴航，通过船壳侧标后进港。');
    }else if(phase==='return'){
      steer(transport,retreat?FREIGHT_HOME:park,dt,retreat?9:2,4,delta,change);
      const docked=isDocked(flight,HOME);
      berthTime=docked?berthTime+dt:0;
      if(berthTime>=.45)finish(retreat?'retreated':'success',retreat?'本机低速入泊，已撤离护航。':'运输船抵达，本机靠泊完成。');
    }
  }
  function update(dt,flight){
    if(outcome||!Number.isFinite(dt)||dt<=0)return;
    if(flight.sortie?.defeated){finish('failure','本机失去作战能力，护航失败。');return;}
    if(transport.hp===0){finish('failure','运输船失去航行能力，护航失败。');return;}
    clearance.before(flight,dt);
    advance(dt,flight);
    clearance.after(flight,dt);
  }
  function snapshot(){
    return {phase,objective,notice,outcome,order:wing.order,escorted,delivered,dockSpeed:DOCK_SPEED,protectedHits,
      navigation:{name:navName,position:nav.toArray(),radius:navRadius},
      transport:{name:'砾港运输船',position:transport.position.toArray(),velocity:transport.velocity.toArray(),hp:transport.hp,maxHp:transport.maxHp},
      wing:wing.snapshot(),threat:{...threat}};
  }
  return {command,update,snapshot};
}
