import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Line3, Quaternion, Scene, Vector3 } from 'three';
import { Armament } from '../src/armament.js';
import { FUNNEL_DOCK_ROTATION, FUNNEL_DOCKS, FUNNEL_EMITTER, FUNNEL_EXIT_HEIGHT, SABER_LENGTH } from '../src/armamentLayout.js';
import { createAirframe } from '../src/airframe.js';
import { Flight } from '../src/flight.js';
import { createRange } from '../src/range.js';

function rig(loadout='close'){
  const f=new Flight({attitudeJets:false,ambacAssist:false});
  const hull=createAirframe(new Group(),f);
  const range=createRange(new Scene());
  const arms=new Armament(f,range,hull);
  arms.reset(loadout);
  const tick=(seconds,input={hold:true})=>{
    for(let i=0;i<Math.ceil(seconds*90);i++){
      f.update(1/90,input);
      range.update(1/90,f);
      arms.update(1/90);
      hull.update(f);
    }
  };
  const aimAtMarker=(input={hold:true})=>{
    const origin=new Vector3();
    for(let i=0;i<3;i++){
      f.aimDirection.copy(range.target.position).sub(hull.muzzle(f,origin)).normalize();
      tick(.78,input);
    }
  };
  return { f,hull,range,arms,tick,aimAtMarker };
}

test('rifle uses its real outlet, has six pulses per E-pack, and refills away from its page',()=>{
  const { arms,range,tick,aimAtMarker }=rig();
  aimAtMarker();
  for(let i=0;i<6;i++){
    assert.equal(arms.trigger(),true);
    assert.equal(arms.trigger(),false);
    tick(.33);
  }
  assert.equal(range.hits,6);
  assert.equal(arms.state.rifleCharge,0);
  assert.equal(arms.state.phase,'reloading');
  arms.select('saber');
  tick(2.7);
  arms.select('rifle');
  tick(2);
  assert.equal(arms.state.rifleCharge,1);
  assert.equal(arms.state.held,'rifle');
});

test('the same two modules pass the right shoulder in order before the wrist can fire',()=>{
  for(const [loadout,to] of [['close','saber'],['close','hammer'],['remote','bazooka']]){
    const {hull,arms,tick,f}=rig(loadout);
    hull.update(f);
    const locate=id=>hull.root.getObjectByName('module-'+id);
    const pair=[locate('rifle'),locate(to)];
    const before=pair.map(n=>n.getWorldPosition(new Vector3()));
    const prev=before.map(p=>p.clone()), crossed=[false,false];
    const current=new Vector3();
    const total=f.body.mass;
    arms.select(to);
    for(let frame=0;frame<180 && arms.state.exchange;frame++){
      assert.equal(arms.trigger(),false);
      tick(1/90);
      for(const [i,node] of pair.entries()){
        node.getWorldPosition(current);
        assert.ok(current.distanceTo(prev[i])<1.1,'A module jumped between hand and rack');
        if(current.z>-.4 && current.z<.8 && !crossed[i]){
          assert.ok(current.x>5.4,'Payload crossed the torso');
          crossed[i]=true;
        }
        prev[i].copy(current);
      }
      assert.equal(f.body.mass,total);
    }
    assert.deepEqual(crossed,[true,true]);
    assert.equal(arms.state.held,to);
    assert.equal(locate(to),pair[1]);
    assert.equal(locate(to).parent.name,'trainingDevice');
    assert.equal(locate('rifle').parent.name,'missionEquipmentRack');
    assert.equal(arms.state.shots,0);
    assert.ok(arms.trigger());
  }
});

test('rapid slot changes finish the current transfer then honor the last selection',()=>{
  const {arms,tick,hull}=rig();
  arms.select('saber');tick(.65);
  const first=arms.state.exchange;
  arms.cycle(1);arms.select('rifle');
  assert.equal(arms.state.exchange,first);
  tick(1.25);
  assert.equal(arms.state.held,'saber');
  assert.equal(arms.state.exchange.to,'rifle');
  assert.equal(arms.trigger(),false);
  tick(2);
  assert.equal(arms.state.held,'rifle');
  arms.select('hammer');tick(.8);
  arms.reset('remote');
  assert.equal(arms.state.exchange,null);
  assert.equal(hull.root.getObjectByName('module-rifle').parent.name,'trainingDevice');
  arms.select('funnels');
  assert.equal(arms.state.exchange,null);
  assert.equal(arms.state.held,'rifle');
});

test('two captive rifle packs alternate socket and charging bay with a clear exchange stroke',()=>{
  const { f,hull,arms,tick }=rig();
  const get=name=>hull.root.getObjectByName(name);
  const position=part=>part.getWorldPosition(new Vector3());
  const cells=[get('rifleCapacitorA'),get('rifleCapacitorB')];
  const changer=get('rifleCellChanger');
  const local=part=>changer.worldToLocal(position(part));
  const socket=local(cells[0]),bay=local(cells[1]);
  const holding={hold:true,twoHand:true};
  tick(3,holding);
  for(let cycle=0;cycle<2;cycle++){
    for(let shot=0;shot<6;shot++){
      if(shot)tick(.33,holding);
      assert.ok(arms.trigger());
    }
    const spent=cells[cycle],fresh=cells[1-cycle];
    assert.equal(arms.state.rifleCell,cycle);
    assert.ok(local(spent).distanceTo(socket)<1e-6);
    tick(.75,holding);
    assert.ok(get('rifleCellLatch').rotation.z>.9 && local(spent).y<socket.y-.7);
    tick(.5,holding);
    assert.ok(local(fresh).y>local(spent).y+.9);
    assert.ok(local(fresh).x>socket.x+1);
    assert.ok(f.gripEngaged && f.body.gripDistance<.001);
    assert.equal(arms.trigger(),false);
    tick(1.20,holding);
    assert.equal(arms.state.rifleCharge,0);
    assert.ok(local(fresh).distanceTo(socket)<.001);
    tick(.07,holding);
    assert.equal(arms.state.rifleCell,1-cycle);
    assert.ok(local(spent).distanceTo(bay)<.001);
    assert.equal(arms.state.rifleCharge,1);
  }
  arms.reset('remote');
  assert.equal(arms.state.rifleCell,0);
  assert.equal(arms.state.rifleReserveCharge,1);
  assert.ok(local(cells[0]).distanceTo(socket)<1e-6);
});

test('blade sweeps with the shoulder; only the tether head scores and it returns',()=>{
  for(const id of ['saber','hammer']){
    const {f,hull,arms,range,tick}=rig();
    // Keep the original request through the release and the next item's grip.
    tick(2,{hold:true,twoHand:true});
    assert.equal(f.gripEngaged,true);
    arms.select(id);
    tick(3.5,{hold:true,twoHand:true});
    assert.equal(f.gripEngaged,false);
    assert.equal(arms.state.held,id);
    for(let i=0;i<3;i++)range.selectNext();
    tick(2);
    if(id==='saber')for(let i=0;i<6;i++){
      f.aimDirection.copy(range.target.position).sub(hull.muzzle(f,new Vector3())).normalize();
      tick(.78);
    }
    if(id==='hammer')range.target.position.copy(hull.meleeTip(f,false,5.8,new Vector3()));
    const start=f.orientation.clone(),mass=f.body.mass;
    assert.equal(arms.trigger(),true);
    let turn=0,reach=0,bladeLength=0;
    for(let j=0;j<160;j++){
      tick(1/90);
      turn=Math.max(turn,f.orientation.angleTo(start));
      reach=Math.max(reach,arms.state.hammerLength);
      bladeLength=Math.max(bladeLength,arms.state.saberLength);
    }
    assert.ok(turn>.001);
    assert.equal(f.velocity.length(),0);
    assert.equal(f.worldMomentum.length(),0);
    assert.equal(f.body.mass,mass);
    assert.equal(range.hits,1);
    if(id==='hammer')assert.ok(reach>1 && reach<10);
    else assert.equal(bladeLength,SABER_LENGTH);
    assert.equal(arms.state.hammerLength,0);
    assert.equal(arms.state.phase,'ready');
  }
});

test('during sideways drift only the head scores at the start and at the crest of the hammer swing',()=>{
  function release(target,steps) {
    const {f,hull,arms,range,tick}=rig();
    arms.select('hammer');
    tick(2.6);
    f.velocity.set(15,0,0);
    let contacts=0;
    range.sweep=(from,to)=>{
      if(!target)return null;
      const nearest=new Line3(from,to).closestPointToPoint(target,true,new Vector3());
      if(nearest.distanceTo(target)>.10)return null;
      contacts++;
      return true;
    };
    const previous=new Vector3();
    assert.equal(arms.trigger(),true);
    const dt=1/30;
    for(let i=0;i<steps;i++){
      hull.meleeTip(f,false,f.body.hammerLength,previous);
      f.update(dt,{hold:true});
      range.update(dt,f);
      arms.update(dt);
    }
    const base=hull.muzzle(f,new Vector3());
    const tip=hull.meleeTip(f,false,f.body.hammerLength,new Vector3());
    return {previous,base,tip,contacts};
  }
  for(const steps of [1,12]){
    const {previous,base,tip}=release(null,steps);
    const headPath=previous.lerp(tip,.5);
    const cordOnly=base.lerp(tip,.1);
    assert.equal(release(headPath,steps).contacts,1);
    assert.equal(release(cordOnly,steps).contacts,0);
  }
});

test('the hand leads the hammer around the short loop and into release',()=>{
  const {f,hull,range,arms,tick}=rig();
  arms.select('hammer');tick(2.5);
  const socket=hull.root.getObjectByName('hammerChainEye'),head=hull.root.getObjectByName('hammerHead');
  range.sweep=()=>null;
  assert.ok(arms.trigger());
  const hand=new Vector3(),ball=new Vector3();
  let previous=0,turn=0,handPeak=-Infinity,ballPeak=-Infinity,handFrame=0,ballFrame=0;
  for(let i=0;i<70;i++){
    tick(1/90);
    socket.getWorldPosition(hand);head.getWorldPosition(ball);
    if(hand.y>handPeak){handPeak=hand.y;handFrame=i;}
    if(ball.y>ballPeak){ballPeak=ball.y;ballFrame=i;}
    const angle=Math.atan2(ball.x-hand.x,hand.y-ball.y);
    if(i) turn+=Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous));
    previous=angle;
    assert.equal(f._armWorkspace.rightLimited,false);
  }
  assert.ok(turn>1.7*Math.PI,'The head cut back across the hand instead of swinging around it');
  assert.ok(ballFrame-handFrame>=4&&ballPeak-handPeak>1.4,'The swinging head lost its lag behind the lifting hand');
});

test('the hammer leaves the loop in motion and the reel draws a bend from the hand to the head',()=>{
  const {hull,arms,range,tick}=rig();
  arms.select('hammer');tick(2.5);
  const find=name=>hull.root.getObjectByName(name);
  const eye=find('hammerChainEye'),head=find('hammerHead');
  const links=find('module-hammer').children.filter(node=>node.name.startsWith('hammerChainLink-'));
  const dt=1/90, chord=new Line3(), ball=new Vector3(), hand=new Vector3(), previous=new Vector3();
  const velocity=new Vector3(), priorVelocity=new Vector3(), center=new Vector3(), closest=new Vector3();
  let nearPeak=0,farPeak=0,nearFrame=0,farFrame=0,taut=false,fullReach=false,linkSize=0;
  range.sweep=()=>null;
  assert.ok(arms.trigger());
  for(let i=0;i<151;i++){
    tick(dt);
    head.getWorldPosition(ball);eye.getWorldPosition(hand);
    const s=arms.state,t=(i+1)*dt;
    if(s.phase==='casting')assert.equal(s.meleeDrive,s.hammerLength>2.75001);
    velocity.subVectors(ball,previous);
    if(t>.50&&t<.90){
      assert.ok(velocity.length()/dt>12,'The head stopped between the winding and outward arcs');
      assert.ok(velocity.angleTo(priorVelocity)<.55,'The head snapped to a new departure direction');
    }
    if(s.hammerLength>9.85 && s.meleeDrive){
      fullReach=true;
      assert.ok(ball.x-hand.x>1.9,'The outward sweep collapsed into a straight feed');
    }
    chord.set(hand,ball);
    let nearestHand=1,nearestHead=1,handBow=0,headBow=0,bow=0;
    for(const link of links){
      if(!link.visible)continue;
      link.getWorldPosition(center);
      const u=chord.closestPointToPointParameter(center,true);
      const offset=chord.closestPointToPoint(center,true,closest).distanceTo(center);
      if(Math.abs(u-.23)<nearestHand){nearestHand=Math.abs(u-.23);handBow=offset;}
      if(Math.abs(u-.75)<nearestHead){nearestHead=Math.abs(u-.75);headBow=offset;}
      bow=Math.max(bow,offset);
    }
    if(t>.1 && s.hammerLength>2){
      if(linkSize===0)linkSize=links[4].scale.y;
      assert.ok(Math.abs(links[4].scale.y-linkSize)<1e-6,'A deployed metal link stretched');
    }
    assert.ok(links[0].getWorldPosition(center).distanceTo(hand)<.14);
    assert.ok(links[1].getWorldPosition(center).distanceTo(ball)<.18);
    if(s.meleeDrive && s.hammerLength>9.9 && bow<.15)taut=true;
    if(s.phase==='retracting'){
      if(handBow>nearPeak){nearPeak=handBow;nearFrame=i;}
      if(headBow>farPeak){farPeak=headBow;farFrame=i;}
    }
    previous.copy(ball);priorVelocity.copy(velocity);
  }
  assert.ok(fullReach&&taut);
  assert.ok(nearPeak>1.1 && farPeak>1.1 && farFrame-nearFrame>6,'The slack moved all at once');
});

test('melee wind-ups, cuts and returns use the visible hand and weapon trajectory',()=>{
  for(const weapon of ['saber','hammer']){
    const {f,hull,range,arms,tick}=rig();
    arms.select(weapon);
    tick(2);
    const blade=weapon==='saber';
    const visible=hull.root.getObjectByName(blade?'beamBlade':'hammerHead');
    const tip=new Vector3(), rendered=new Vector3();
    const optics=hull.root.getObjectByName('pairedRangefinder • 防护玻璃');
    const eye=new Box3().setFromObject(optics,true).getCenter(new Vector3());
    let energized=false, spent=false, maxElbow=0;
    let raisedHand=-Infinity, lowHand=Infinity, top=null, bottom=null;
    let outgoing, incoming;
    range.sweep=()=>null;
    assert.ok(arms.trigger());
    for(let frame=0;frame<165;frame++){
      tick(1/90);
      const s=arms.state, length=blade?s.saberLength:s.hammerLength;
      if(blade&&length<=.01)continue;
      hull.meleeTip(f,blade,length,tip);
      visible.localToWorld(rendered.set(0,0,blade?-1:0));
      tip.sub(f.bodyOrigin).applyQuaternion(f.orientation.clone().invert());
      assert.ok(rendered.distanceTo(tip)<1e-5,'Rendered weapon left its contact path');
      if(blade && length>SABER_LENGTH-.01){
        const grip=f.body.limbs.rightArm.endpoint;
        if(!energized)raisedHand=Math.max(raisedHand,grip.y);
        if(s.meleeDrive){
          lowHand=Math.min(lowHand,grip.y);
          if(!top||tip.y>top.y)top=tip.clone();
          if(!bottom||tip.y<bottom.y)bottom=tip.clone();
        }
        assert.equal(f._armWorkspace.rightLimited,false,'The shoulder jammed against its clearance limit');
      }
      if(!energized)maxElbow=Math.max(maxElbow,f.body.limbs.rightArm.elbow);
      if(s.meleeDrive) {
        assert.equal(spent,false);
        energized=true;
      } else if(energized)spent=true;
      if(!blade&&length>4.5&&length<5){
        if(s.phase==='casting')outgoing=tip.clone();
        else if(s.phase==='retracting')incoming=tip.clone();
      }
    }
    assert.ok(energized&&spent&&maxElbow>.28,'Missing elbow loading or release');
    if(blade){
      assert.ok(raisedHand>eye.y && raisedHand-lowHand>2,'The wrist did not rise above the eyes and drop into the cut');
      assert.ok(top.y-bottom.y>9 && Math.abs(top.x-bottom.x)<3,'Expected a descending cut through a narrow vertical plane');
      assert.ok(bottom.z<top.z-5 && bottom.y<eye.y-2,'Blade did not carry down and forward');
    }
    else assert.ok(outgoing.distanceTo(incoming)>1,'The returning head retraced the outbound path');
  }
});

test('a tube round travels from the real barrel, and its kick enters vehicle momentum',()=>{
  const { f,arms,range,tick,aimAtMarker }=rig('remote');
  const events=[];
  range.onEffects(e=>events.push(e));
  arms.select('bazooka');tick(2);
  f.attitudeJets=true;
  aimAtMarker({align:true});
  f.attitudeJets=false;
  const p=f.position.clone();
  assert.equal(arms.trigger(),true);
  assert.equal(arms.state.rounds,3);
  assert.equal(range.projectileCount,1);
  const shot=events.find(e=>e.kind==='muzzle' && e.device==='训练筒弹');
  assert.equal(shot.shellId,range.visualModels.shells[0].id);
  assert.equal(range.hits,0);
  assert.ok(f.velocity.dot(f.weaponDirection)<0);
  assert.ok(f.worldMomentum.length()>0);
  tick(.35);
  assert.equal(range.hits,0);
  tick(1.2);
  assert.equal(range.hits,1);
  assert.equal(range.projectileCount,0);
  assert.ok(f.position.distanceTo(p)>.1);
  assert.equal(events.find(e=>e.kind==='surface' && e.device==='训练筒弹').shellId,shot.shellId);
});

test('both cassette hatches open during real replenishment and return to their stops',()=>{
  const {arms,hull,tick}=rig('remote');
  arms.select('bazooka');
  tick(2);
  const doors=['L','R'].map(side=>hull.root.getObjectByName('cassetteHinge'+side));
  for(let i=0;i<4;i++){
    assert.equal(arms.trigger(),true);
    tick(.90);
  }
  assert.equal(arms.state.rounds,0);
  assert.ok(doors[0].rotation.z>.54 && doors[1].rotation.z<-.54);
  tick(2.6);
  assert.equal(arms.state.rounds,4);
  assert.equal(doors[0].rotation.z,0);
  assert.ok(Math.abs(doors[1].rotation.z)<1e-8);
});

test('detachable units leave mass and rack, retain world poses across weapon switching, score and recharge',()=>{
  const {f,arms,range,hull,tick,aimAtMarker}=rig('remote');
  const total=f.body.mass;
  const back=new Vector3();
  arms.select('funnels');
  assert.equal(arms.trigger(),false);
  assert.equal(arms.commandRemote(),true);
  assert.equal(f.body.mass,total-660);
  tick(3);
  assert.ok(arms.state.units.every(u=>u.phase==='deployed'&&u.link));
  assert.ok(arms.state.units.every(u=>u.position.distanceTo(hull.funnelDock(u.id-1,f,back))>10));
  aimAtMarker();
  const actualStarts=[];
  const shoot=range.shoot;
  range.shoot=(p,d,color)=>{actualStarts.push(p.clone());return shoot(p,d,color);};
  assert.equal(arms.trigger(),true);
  assert.equal(range.hits,3);
  assert.equal(arms.state.shots,1);
  for(const unit of arms.state.units) {
    const fin=hull.root.getObjectByName('relayFin-'+unit.id);
    const slot=fin.localToWorld(new Vector3().fromArray(FUNNEL_EMITTER)).applyQuaternion(f.orientation).add(f.bodyOrigin);
    assert.ok(slot.distanceTo(actualStarts[unit.id-1])<1e-6);
  }
  arms.select('bazooka');tick(.7);
  assert.ok(arms.state.units.every(u=>u.phase==='deployed'&&u.energy<.8));
  assert.equal(arms.commandRemote(),true);
  tick(4);
  assert.equal(f.body.mass,total);
  assert.ok(arms.state.units.every(u=>u.phase==='docked'&&u.energy===1));
  assert.ok(arms.state.units.every(u=>u.position.distanceTo(hull.funnelDock(u.id-1,f,back))<1e-5));
});

test('carried mass changes acceleration without changing installed nozzle limits',()=>{
  const clean=new Flight();
  const f=new Flight();
  f.mountEquipment('remote','rifle',[true,true,true]);
  clean.update(.05,{z:1,boost:true});
  f.update(.05,{z:1,boost:true});
  assert.deepEqual(clean.nozzles.map(p=>[p.id,p.capacity]),f.nozzles.map(p=>[p.id,p.capacity]));
  const netForce=flight=>flight.nozzles.reduce((v,p)=>v.addScaledVector(p.direction,p.force),new Vector3());
  assert.ok(netForce(clean).distanceTo(netForce(f))<1e-6);
  assert.ok(netForce(f).divideScalar(f.body.mass).distanceTo(f.acceleration)<1e-8);
  assert.ok(f.acceleration.length()<clean.acceleration.length());
  assert.ok(f.nozzles.every(p=>p.force<=p.capacity+1e-7));
});

test('remote slots slew during departure, inhibit a misaligned volley, and face the rack before seating',()=>{
  const {f,arms,range,tick,hull}=rig('remote');
  arms.select('funnels');
  f.aim(.82,.12);tick(.5);
  arms.commandRemote();
  const previous=arms.state.units.map(u=>u.localRotation.clone());
  const step=()=>{
    tick(1/90);
    for(const [i,u] of arms.state.units.entries()){
      assert.ok(u.localRotation.angleTo(previous[i])<=1.9/90+1e-6,'one-frame orientation jump');
      previous[i].copy(u.localRotation);
    }
  };
  for(let i=0;i<300;i++)step();
  assert.ok(arms.state.units.every(u=>u.readyToFire&&u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)>.2));
  // Changing convergence depth from the distant marker to the close marker
  // moves all three requested directions without moving a single emitter.
  for(let i=0;i<3;i++)range.selectNext();
  assert.equal(arms.trigger(),false);
  assert.equal(arms.state.shots,0);
  assert.equal(arms.state.status,'校准指向中');
  for(let i=0;i<220;i++)step();
  const sent=[];
  range.shoot=(_,dir)=>{sent.push(dir.clone());return false;};
  assert.equal(arms.trigger(),true);
  for(const u of arms.state.units) {
    const fin=hull.root.getObjectByName('relayFin-'+u.id);
    const drawn=new Vector3(0,0,-1).applyQuaternion(fin.quaternion).applyQuaternion(f.orientation);
    assert.ok(sent[u.id-1].angleTo(drawn)<1e-6);
    assert.equal(u.readyToFire,false,'cooldown must remove unit from fire-ready count');
  }
  assert.equal(arms.commandRemote(),true);
  for(let i=0;i<360;i++)step();
  assert.ok(arms.state.units.every(u=>u.phase==='docked'&&u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)<1e-6));
});

test('the three units rise and slide back along the three sockets without rotating inside the rack',()=>{
  const {arms,tick}=rig('remote');
  const units=arms.state.units;
  const check=u=>{
    const [x,y,z]=FUNNEL_DOCKS[u.id-1];
    assert.ok(Math.abs(u.localPosition.x-x)<1e-6);
    assert.ok(Math.abs(u.localPosition.z-z)<1e-6);
    assert.ok(u.localPosition.y>=y-1e-6&&u.localPosition.y<=y+FUNNEL_EXIT_HEIGHT+1e-6);
    assert.ok(u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)<1e-6);
  };
  arms.commandRemote();
  let exitSamples=0,entrySamples=0;
  for(let i=0;i<220;i++){
    tick(1/90);
    for(const u of units)if(u.phase==='launching'&&!u.gate){check(u);exitSamples++;}
  }
  assert.ok(units.every(u=>u.phase==='deployed'));
  arms.commandRemote();
  for(let i=0;i<300;i++){
    tick(1/90);
    for(const u of units)if(u.phase==='returning'&&u.gate){check(u);entrySamples++;}
  }
  assert.ok(units.every(u=>u.phase==='docked'||u.phase==='charging'));
  assert.ok(exitSamples>12&&entrySamples>12);
});

test('mid-sweep release retains the moving limbs’ angular momentum and does not kick the torso',()=>{
  const detached=rig('remote'),attached=rig('remote');
  for(const sim of [detached,attached]){
    sim.f.aim(.82,.12);
    sim.tick(8/90);
  }
  const {f,arms}=detached,original=f.body.shapeMomentum.length();
  assert.ok(original>12000,'release must be tested during a high-momentum arm movement');
  arms.commandRemote();
  assert.ok(f.body.shapeMomentum.length()>original*.95);
  const currentMomentum=f.angularVelocity.clone().applyMatrix3(f.body.inertia)
    .add(f.body.shapeMomentum).applyQuaternion(f.orientation);
  assert.ok(currentMomentum.distanceTo(f.worldMomentum)<1e-5);
  detached.tick(1/90);
  attached.tick(1/90);
  assert.ok(f.angularVelocity.distanceTo(attached.f.angularVelocity)<.005,'detachment creates a spurious rate step');
});

