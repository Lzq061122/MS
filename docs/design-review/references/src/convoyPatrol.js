import { Vector3 } from 'three';
import { ENEMIES } from './enemyMotion.js';
import { createConvoyClearance, createWingman, isDocked, steer } from './escortMission.js';

export const PATROL_LANDMARKS = [
  {id:'gate',name:'断桥会合口',kind:'gate',position:[-4,2,-29]},
  {id:'distress',name:'失联维修艇信标',kind:'distress',position:[-90,55,-1100],optical:[-72.1,57.6,-1101.4]},
  {id:'relay',name:'断塔转发站',kind:'relay',position:[560,115,-2180],optical:[575.4,117.6,-2170.7]},
  {id:'turn',name:'外环折线航标',kind:'buoy',position:[1200,-85,-1710]},
  {id:'junction',name:'分流站',kind:'junction',position:[1520,65,-480]},
  {id:'shelter',name:'背坡绕行标',kind:'shelter',position:[1415,95,-342]},
  {id:'approach',name:'外港导航台',kind:'relay',position:[550,-45,-340],optical:[550,-42.4,-358]},
  {id:'port',name:'运输船泊位',kind:'port',position:[26,7,-71]},
  {id:'berth',name:'护航机泊位',kind:'berth',position:[0,0,0]},
];

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const marks=Object.fromEntries(PATROL_LANDMARKS.map(mark=>[mark.id,{...mark,point:v(...mark.position),signal:mark.optical&&v(...mark.optical)}]));
const shipStart=v(9,14,-22);
const stations=['distress','relay','turn','junction','approach','port'].map(id=>marks[id]);
const channels=[
  [v(8,48,-46),v(14,64,-123),v(3,12,-285)],
  [],[],[],[],
  [v(175,77,-75),v(32,57,-62)],
];
// The ship holds clear of the machinery, leaving room to approach the optical beacons.
const berths=[v(-70,88,-1073),v(580,164,-2153),v(1220,-40,-1683),
  v(1540,111,-453),v(570,-13,-313),v(21,31,-65)];
const bypassLane=[v(1450,122,-465),v(1415,132,-342)];
const course=stations.map((station,i)=>[...channels[i],berths[i]]);
let routeLength=0;
const arrivalDistances=course.map((points,i)=>points.map((point,j)=>{
  routeLength+=point.distanceTo(j?points[j-1]:i?berths[i-1]:shipStart);
  return routeLength;
}));
const searchText={
  distress:'查明失联维修艇的信号。靠近 32 米内，用主监视器对准信标；也可让僚机前出搜索。',
  relay:'辨认真伪转发信号。靠近断塔取得正面视线，或派僚机探查。',
  approach:'读取外港进港灯码。接近导航台并对准灯位，或派僚机核实。',
};
const raids={
  relay:{id:'pod',spawn:v(592,125,-2228)},
  junction:{id:'boat',spawn:v(1557,73,-528)},
};
const RANGE=72, CRUISE=10;

export function createConvoyPatrol(range){
  range.reset(null,'reef');
  const wing=createWingman(range),transport={position:shipStart.clone(),velocity:v(),hp:5,maxHp:5};
  const clearance=createConvoyClearance(transport,wing);
  const nav=marks.gate.point.clone(),previous=v(),delta=v(),change=v(),slot=v(),heading=v(),opticalOrigin=v(),toSignal=v();
  const threat={id:'',active:false,playerHits:0,enemyHits:0};
  let phase='depart',notice='砾港运输船已解缆。通过断桥口会合。',objective='前往断桥会合口，接上运输船。';
  let navName=marks.gate.name,navRadius=14,outcome='',retreat=false,delivered=false;
  let leg=0,channel=0,escorted=0,progress=0,scan=0,berthTime=0,protectedHits=0,assistStart=0;
  let scannedBy='',bypassed=false,bypassMark=0,lowFuelReported=false;
  function navigation(name,point,radius,instruction){
    navName=name;nav.copy(point);navRadius=radius;objective=instruction;
  }
  function clearThreat(){
    if(!threat.active)return;
    range.setDrillAimTarget(null);threat.active=false;range.reset(null,'reef');
  }
  function home(abort){
    clearThreat();phase='return';retreat=abort;wing.command('follow');
    notice=abort?'已中止护航。按导航返回本机泊位。':'运输船已停靠，护航机获准入港。';
    navigation(marks.berth.name,marks.berth.point,16,'进入泊位 16 米范围，速度降至 3 米/秒以下。');
  }
  function finish(result,message){
    clearThreat();phase='complete';outcome=result;objective=notice=message;transport.velocity.set(0,0,0);
  }
  function command(order){
    if(outcome)return false;
    if(order==='retreat'){
      if(phase==='return')return false;
      home(true);return true;
    }
    if(!wing.command(order))return false;
    notice={follow:'岸雀返回本机左翼。',search:'岸雀前出，查明当前光学标志。',cover:'岸雀转至运输船前方屏护。'}[order];
    return true;
  }
  function hostileHit(origin,beam,distance){
    if(!threat.active||outcome||transport.hp===0)return;
    threat.enemyHits++;
    const intercepted=wing.interceptDistance(origin,beam,distance);
    if(intercepted!==undefined){
      wing.takeHit();protectedHits++;
      notice=wing.active?'岸雀替运输船挡下一发。':'岸雀失去战斗能力。';
      return intercepted;
    }
    transport.hp--;notice='运输船中弹，耐久 '+transport.hp+'/'+transport.maxHp+'。';
  }
  function startRaid(station){
    const raid=raids[station.id];
    const offset=raid.spawn.clone().sub(v(...ENEMIES[raid.id].start));
    range.reset(raid.id,'reef',offset);
    Object.assign(threat,{id:raid.id,active:true,playerHits:0,enemyHits:0});
    assistStart=wing.assists;phase='engage';
    range.setDrillAimTarget(transport.position,hostileHit);
    notice=raid.id==='pod'?'转发信号是诱饵。「铆钳」正从断塔外侧瞄准运输船。':'「长脊」正在横切航道。可以迎击，或由护航机领船绕过背坡。';
    if(raid.id==='pod')navigation('来袭 · 铆钳',range.drill.target.position,0,'击退铆钳，让运输船通过封锁。可命令岸雀掩护。');
    else navigation('背坡上行道',bypassLane[0],24,'迎击长脊，或飞在运输船前方，引船沿背坡绕行。');
  }
  function nextLeg(){
    if(leg===stations.length-1){delivered=true;progress=1;home(false);return;}
    leg++;channel=0;phase='escort';
  }
  function arrive(){
    const station=stations[leg];
    if(searchText[station.id]){
      phase='search';scan=0;
      notice=station.id==='approach'?'外港信号已进入主监视器量程。':'收到短距光学呼叫。';
      navigation(station.name,station.signal,32,searchText[station.id]);
    }else if(raids[station.id])startRaid(station);
    else nextLeg();
  }
  function observe(flight,sensor,station){
    if(sensor?.origin)opticalOrigin.copy(sensor.origin);
    else opticalOrigin.set(0,2.8,-.55).applyQuaternion(flight.orientation).add(flight.bodyOrigin??flight.position);
    if(sensor?.direction)heading.copy(sensor.direction);
    else heading.set(0,0,-1).applyQuaternion(flight.orientation);
    toSignal.subVectors(station.signal,opticalOrigin);
    if(toSignal.lengthSq()<=32**2 && heading.dot(toSignal.normalize())>.80 && !range.coverBetween(opticalOrigin,station.signal))return 'pilot';
    if(wing.active&&wing.order==='search'&&wing.position.distanceToSquared(station.signal)<25**2&&!range.coverBetween(wing.position,station.signal))return 'wing';
    return '';
  }
  function sail(destination,dt,nearby,speed=CRUISE){
    previous.copy(transport.position);
    steer(transport,nearby?destination:previous,dt,speed,3.6,delta,change);
    if(nearby)escorted+=transport.position.distanceTo(previous);
  }
  function followLeg(dt,nearby){
    const ship=transport.position,station=stations[leg],points=course[leg],destination=points[channel];
    sail(destination,dt,nearby);
    const traveled=arrivalDistances[leg][channel]-ship.distanceTo(destination);
    progress=Math.max(progress,Math.min(.999,traveled/routeLength));
    if(nearby&&ship.distanceTo(destination)<2.4){
      if(channel===points.length-1){arrive();return;}
      channel++;
    }
    heading.subVectors(points[channel],ship).normalize();
    slot.set(heading.z*20,13,-heading.x*20).add(ship).addScaledVector(heading,15);
    navigation('伴航 · '+station.name,slot,12,nearby?'随船前往'+station.name+'，巡航 10 米/秒。':'靠回运输船 72 米内，恢复伴航。');
  }
  function update(dt,flight,sensor){
    if(outcome||!Number.isFinite(dt)||dt<=0)return;
    if(flight.sortie?.defeated){finish('failure','本机失去战斗能力，护航终止。');return;}
    if(transport.hp<=0){finish('failure','运输船失去航行能力，护航失败。');return;}
    const ship=transport.position,station=stations[leg],nearby=ship.distanceTo(flight.position)<=RANGE;
    clearance.before(flight,dt);
    wing.update(dt,flight,{protect:ship,scout:phase==='search'?station.signal:null,target:threat.active?range.drill.target.position:null});
    if(phase==='depart'){
      if(flight.position.distanceTo(marks.gate.point)<14&&nearby){phase='escort';notice='护航编队已集结，向外环出航。';followLeg(dt,nearby);}
    }else if(phase==='escort')followLeg(dt,nearby);
    else if(phase==='search'){
      sail(berths[leg],dt,nearby);
      scan-=dt;
      if(scan<=0){
        scan=.18;
        const observed=observe(flight,sensor,station);
        if(observed){
          scannedBy=observed;
          if(raids[station.id])startRaid(station);
          else{
            notice=station.id==='distress'?'确认维修艇人员已撤离。转向断塔，核对中继信号。':'外港亮出放行灯码。运输船驶入进港引道。';
            nextLeg();
          }
        }
      }
    }else if(phase==='engage'){
      const duel=range.drill.state;
      threat.playerHits=Math.max(0,duel.playerPoints-(wing.assists-assistStart));
      if(duel.playerPoints>=3&&threat.playerHits>0){clearThreat();notice='来袭机已撤离航道。';nextLeg();}
      else if(station.id==='junction'){
        const refuge=bypassLane[bypassMark];
        heading.subVectors(refuge,ship).normalize();
        const leading=delta.subVectors(flight.position,ship).dot(heading)>6||flight.position.distanceTo(refuge)<20;
        sail(refuge,dt,nearby&&leading);
        if(nearby&&ship.distanceTo(refuge)<5){
          if(bypassMark===0){
            bypassMark++;
            navigation('背坡外沿',bypassLane[bypassMark],20,'沿残骸上方引船通过背坡，离开敌艇射程。');
          }else if(ship.distanceTo(range.drill.target.position)>200||range.coverBetween(ship,range.drill.target.position)){
            bypassed=true;clearThreat();notice='运输船已通过背坡，脱离巡逻艇火线。';nextLeg();
          }
        }
      }else{
        sail(berths[leg],dt,nearby);
        nav.copy(range.drill.target.position);
      }
    }else if(phase==='return'){
      steer(transport,ship,dt,0,3.6,delta,change);
      berthTime=isDocked(flight,marks.berth.point,16,3)?berthTime+dt:0;
      if(berthTime>=.45)finish(retreat?'retreated':'success',retreat?'护航机已返回砾港，任务中止。':'运输船安全进港，护航机已停妥。');
    }
    if(!lowFuelReported&&flight.sortie?.fuel<=25&&!retreat&&!delivered){
      lowFuelReported=true;
      notice='推进剂余量不足四分之一。可随船滑行节省燃料，或中止护航并返港。';
    }
    clearance.after(flight,dt);
  }
  function snapshot(){
    return {routeName:'断环外线 · 标准护航',leg:leg+1,legs:stations.length,progress,landmarks:PATROL_LANDMARKS,
      phase,objective,notice,outcome,order:wing.order,escorted,delivered,dockSpeed:3,protectedHits,scannedBy,bypassed,
      navigation:{name:navName,position:nav.toArray(),radius:navRadius},
      transport:{name:'砾港运输船',position:transport.position.toArray(),velocity:transport.velocity.toArray(),hp:transport.hp,maxHp:transport.maxHp},
      wing:wing.snapshot(),threat:{...threat}};
  }
  return {command,update,snapshot};
}
