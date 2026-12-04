import { createConnection } from 'node:net';
import * as THREE from 'three';
import { Armament, LOADOUTS, WEAPON_LABELS } from '../src/armament.js';
import { createAirframe } from '../src/airframe.js';
import { Flight } from '../src/flight.js';
import { cockpitTelemetry } from '../src/cockpitTelemetry.js';
import { FlightLesson } from '../src/flightLesson.js';
import { createRange } from '../src/range.js';
import { FLIGHT_MAPS } from '../src/flightMaps.js';
import { ENEMIES } from '../src/enemyMotion.js';
import { ENCOUNTER_ID, ENCOUNTER_MAP } from '../src/encounter.js';
import { createEscortMission, createWingman } from '../src/escortMission.js';
import { createConvoyPatrol, PATROL_LANDMARKS } from '../src/convoyPatrol.js';
import { createPatrolScenery } from '../src/patrolScenery.js';
import { OpticalLock } from '../src/opticalLock.js';
import { SortieSystems } from '../src/sortieSystems.js';
import { RETRO_VIEWPORTS } from '../src/retroCabin.js';
import { CABINS, makeCabin, trackNodes } from './godot-models.mjs';

const fixedStep = 1 / 120;
const bladePersistence = .075;
const clamp = THREE.MathUtils.clamp;
const round = value => Math.round(value * 100000) / 100000;
const vector = v => v.toArray().map(round);

function poseStream(root, hullNodes) {
  if (!root) return () => [];
  const nodes = hullNodes ?? trackNodes(root);
  const indices = hullNodes && new Map(nodes.map((node,index) => [node,index]));
  const previous = [];
  return () => {
    const changes = [];
    for (const [index,node] of nodes.entries()) {
      const row = [...vector(node.position),...vector(node.quaternion),...vector(node.scale),Number(node.visible)];
      if (indices && (node.name.startsWith('module-') || node.userData.inExteriorFeed !== undefined)) {
        row.push(node.name.startsWith('module-') ? indices.get(node.parent) : -1,
          node.userData.inExteriorFeed === undefined ? -1 : Number(node.userData.inExteriorFeed));
        if(node.name.startsWith('module-'))row.push(Number(!!node.userData.inHandView));
      }
      const earlier = previous[index];
      if (earlier && row.every((value,i) => earlier[i] === value)) continue;
      previous[index] = row;
      changes.push([index,...row]);
    }
    return changes;
  };
}

class NativeFlight {
  constructor() {
    this.flight = new Flight();
    this.scene = new THREE.Scene();
    this.body = new THREE.Group();
    this.scene.add(this.body);
    this.range = createRange(this.scene);
    this.fx=[];this.fxSerial=0;
    this.range.onEffects(event=>{
      if(this.fx.length<48)this.fx.push({...event,id:++this.fxSerial});
      if(event.kind==='shed')this.sounds?.push(event.disabled?'hull-hit':'strike');
      if(event.kind==='muzzle'&&event.device==='浮游光束')this.sounds?.push('funnels');
    });
    this.hull = createAirframe(this.body,this.flight);
    const window = this.hull.root.getObjectByName('pairedRangefinder • 防护玻璃');
    window.geometry.computeBoundingBox();
    this.sensorOffset = window.geometry.boundingBox.getCenter(new THREE.Vector3());
    this.hull.root.worldToLocal(window.localToWorld(this.sensorOffset));
    this.sensor = new THREE.Vector3();
    this.sensorAxis = new THREE.Vector3();
    this.lookAxis = new THREE.Vector3();
    this.readoutPoint = new THREE.Vector3();
    this.zeroVelocity = new THREE.Vector3();
    this.arms = new Armament(this.flight,this.range,this.hull);
    // Use each exported GLB's original node order even after hand/rack swaps reorder children.
    this.hullNodes = {};
    for (const loadout of Object.keys(LOADOUTS)) {
      this.arms.reset(loadout);
      this.hull.update(this.flight);
      this.hullNodes[loadout] = trackNodes(this.hull.root);
    }
    this.range.drill.bindPlayer(this.hull.root,() => {
      this.body.position.copy(this.flight.bodyOrigin);
      this.body.quaternion.copy(this.flight.orientation);
      this.hull.update(this.flight);
      this.hull.root.updateWorldMatrix(true,true);
    });
    this.cabins = new Map();
    this.muzzle = new THREE.Vector3();
    this.head = new THREE.Vector3();
    this.aimPoint = new THREE.Vector3();
    this.bladeRoot = new THREE.Vector3();
    this.bladeTip = new THREE.Vector3();
    this.bladeTrail = [];
    this.relative = new THREE.Vector3();
    this.toTarget = new THREE.Vector3();
    this.inverse = new THREE.Quaternion();
  }

  selectCabin(id) {
    if (!CABINS.includes(id)) return;
    if (!this.cabins.has(id)) this.cabins.set(id, makeCabin(id));
    this.cabin = this.cabins.get(id);
    this.preset = id;
    this.cabinPose = poseStream(this.cabin.model);
  }

  reset({map, opponent, loadout, preset, mode = 'training', route = 'short', wingman = false, ambacAssist = true, attitudeJets = true}) {
    this.flight.reset();
    this.flight.ambacAssist = ambacAssist;
    this.flight.attitudeJets = attitudeJets;
    this.sortieMode = mode;
    this.lesson = mode === 'training' && map === 'station' && !opponent ? new FlightLesson() : null;
    this.optics = new OpticalLock();
    this.contactSerial=0;this.fx.length=0;
    this.battleResult = '';
    this.totalHits = 0;
    this.lastSight = null;
    this.nextScan = 0;
    this.fireBlocked = '';
    this.missionEnded = false;
    this.range.setNavigationTraining(mode !== 'escort');
    this.route = mode === 'escort' && route === 'patrol' ? 'patrol' : 'short';
    if (this.route === 'patrol') this.patrolScene ??= createPatrolScenery(PATROL_LANDMARKS);
    this.range.setPatrolScenery(this.route === 'patrol' ? this.patrolScene : null);
    this.mission = mode === 'escort' ? (this.route === 'patrol' ? createConvoyPatrol(this.range) : createEscortMission(this.range)) : null;
    if (!this.mission) this.range.reset(mode === 'free' ? '' : opponent,map);
    this.wing = mode === 'custom' && wingman ? createWingman(this.range) : null;
    const equipment = !this.mission && opponent === ENCOUNTER_ID ? 'close' : loadout;
    this.flight.sortie = mode === 'custom' || this.mission ? new SortieSystems(equipment) : null;
    this.arms.reset(equipment);
    this.arms.knownAimDepth=80;
    if (!this.mission && opponent === ENCOUNTER_ID) {
      // Enter from the broken bridge approach, with the opponent crossing the pilot's right.
      const f = this.flight;
      f.position.set(-46,3,-25);
      f.orientation.setFromAxisAngle(new THREE.Vector3(0,1,0),-68*Math.PI/180);
      f.aimDirection.set(0,0,-1).applyQuaternion(f.orientation);
      f.weaponDirection.copy(f.aimDirection);
      f.bodyTarget.copy(f.aimDirection);
      f.bodyOrigin.copy(f.body.center).applyQuaternion(f.orientation).negate().add(f.position);
    }
    this.selectCabin(preset);
    this.cabin.panels.reset(true);
    this.hullPose = poseStream(this.hull.root,this.hullNodes[this.arms.state.loadout]);
    this.enemyModel = this.range.drill.model;
    this.enemyPose = poseStream(this.enemyModel);
    this.intent = {twoHand:false,stickX:0,stickY:0};
    this.head.set(0,0,0);
    this.yaw = this.pitch = this.clock = this.debt = 0;
    this.bladeTrail.length = 0;
    this.timers = {equipment:0,remote:0,measure:0};
    this.lastRange = null;
    this.impactTime = -1;
    this.lastHullSound = -1;
    this.nextCoverCheck = 0;
    this.covered = false;
    this.notice = '';
    this.sounds = [];
    this.shot = this.impacting = false;
    return this.snapshot(1);
  }

  command([action,value]) {
    const a = this.arms;
    switch (action) {
      case 'cabin': this.selectCabin(value); break;
      case 'grip': this.intent.twoHand = !this.intent.twoHand; break;
      case 'slot':
      case 'cycle': {
        const changed = action === 'slot' ? a.select(LOADOUTS[a.state.loadout][value]) : a.cycle(value);
        this.notice = a.lastNotice;
        if (changed) {
          this.timers.equipment = .20;
          this.sounds.push('button');
        }
        break;
      }
      case 'remote':
        if (a.commandRemote(this.optics.status==='locked'&&this.lastSight?.source==='optical'&&this.clock-this.lastSight.time<.18?this.contactSerial:null)) this.timers.remote = .23;
        this.notice = a.lastNotice;
        break;
      case 'measure':
        this.hull.muzzle(this.flight,this.muzzle);
        this.lastRange = this.range.measure(this.muzzle,this.flight.weaponDirection);
        this.notice = this.lastRange === null ? '测距 · 无回波' : '测距 · ' + this.lastRange.toFixed(1) + ' m';
        this.timers.measure = .2;
        this.sounds.push(this.lastRange === null ? 'button' : 'ping');
        break;
      case 'target':
        this.contactSerial++;this.arms.remote.recall();
        this.optics.clear();
        this.range.selectNext();
        this.notice = '监测目标 · ' + this.range.target.name;
        break;
      case 'pin': this.cabin.panels.request(); break;
      case 'lock':
        this.optics.toggle();
        if(this.optics.status==='off')this.arms.remote.recall();
        this.notice = this.optics.snapshot().label;
        break;
      case 'wing':
        (this.mission ?? this.wing)?.command(value);
        break;
      case 'withdraw':
        if (this.mission) this.mission.command('retreat');
        else if (this.sortieMode === 'custom') this.battleResult = 'retreated';
        break;
    }
  }

  step({dt, control, mouse, look, commands, shot}) {
    dt = clamp(dt,0,.16);
    this.notice = '';
    this.sounds = [];
    for (const command of commands) this.command(command);
    const i = this.intent;
    Object.assign(i,control);
    const [dx,dy] = mouse;
    if (look) {
      this.yaw = clamp(this.yaw - dx*.0025,-2.25,2.25);
      this.pitch = clamp(this.pitch - dy*.0025,-1.35,.98);
    } else {
      this.flight.aim(dx*.0024,-dy*.0024);
      this.yaw *= Math.exp(-8*dt);
      this.pitch *= Math.exp(-8*dt);
    }
    const stickBlend = 1-Math.exp(-18*dt), limit = Math.max(.002,4*dt);
    i.stickX += (clamp(look ? 0 : dx*.0024/limit,-1,1)-i.stickX)*stickBlend;
    i.stickY += (clamp(look ? 0 : -dy*.0024/limit,-1,1)-i.stickY)*stickBlend;
    i.equipmentPulse = this.timers.equipment > 0;
    i.remotePulse = this.timers.remote > 0;
    i.measurePulse = this.timers.measure > 0;
    for (const key of ['equipment','remote','measure']) this.timers[key] = Math.max(0,this.timers[key]-dt);
    this.shot ||= shot;
    this.debt += dt;
    while (this.debt >= fixedStep) {
      this.advance(i);
      this.debt -= fixedStep;
    }
    return this.snapshot(dt);
  }

  advance(input) {
    const {flight,range,arms} = this;
    if (this.battleResult || this.missionEnded) return;
    const hits = range.hits, exposures = range.drill.state?.exposures;
    const warning = range.drill.state?.warning ?? 0;
    const touched = range.encounter?.state.touching;
    const bladeContact = arms.contacted;
    const wasDriving = arms.state.meleeDrive;
    const bladeWasLit = arms.state.saberLength > .1;
    const wasGripping = flight.gripEngaged;
    const phase = arms.state.phase;
    const previousExchange=arms.state.exchange?.progress ?? 0;
    const cell = arms.state.rifleCell;
    const selected = arms.state.held;
    const hitSerial = flight.sortie?.hitSerial;
    const blockedShots = flight.sortie?.blocks;
    if (this.optics.status !== 'off') {
      this.hull.muzzle(flight,this.muzzle);
      this.sensor.copy(this.sensorOffset).applyQuaternion(flight.orientation).add(flight.bodyOrigin);
      const target = this.mission && !range.drill.target ? null : range.target;
      this.optics.update(fixedStep,flight,this.sensor,this.muzzle,target,selected,range.coverBetween);
    }
    range.drill.beginStep(fixedStep,flight);
    flight.update(fixedStep,input);
    range.update(fixedStep,flight);
    if(arms.state.units.length){
      const wing=this.clock>=this.nextScan?(this.mission?.snapshot()?.wing??this.wing?.snapshot()):null;
      const observation=this.contactReport(wing);
      const visible=observation?.source==='optical'&&observation.age<=.18;
      arms.knownAimDepth=visible?this.toTarget.fromArray(observation.position).distanceTo(flight.bodyOrigin):(this.lastRange??80);
      arms.remote.observe(this.contactSerial,observation,this.optics.status==='locked',
        !!range.drill.state?.outcome||!!range.encounter?.state.outcome||!!flight.sortie?.defeated);
    }
    arms.update(fixedStep);
    if (flight.sortie && hitSerial !== flight.sortie.hitSerial) {
      this.sounds.push(flight.sortie.blocks > blockedShots ? 'strike' : 'hull-hit');
      this.notice = flight.sortie.lastHit;
    }
    const exchange=arms.state.exchange?.progress ?? 0;
    if(previousExchange<.11 && exchange>=.11)this.sounds.push('valve');
    if(previousExchange<.46 && exchange>=.46 || previousExchange<.91 && exchange>=.91)this.sounds.push('latch');
    if (flight.gripEngaged && !wasGripping) this.sounds.push('latch');
    if (!bladeWasLit && arms.state.saberLength > .1) this.sounds.push('saber-on');
    if (arms.state.meleeDrive && !wasDriving) this.sounds.push(arms.state.held);
    if (arms.state.phase === 'retracting' && phase !== 'retracting') this.sounds.push('retract');
    if (cell !== arms.state.rifleCell) this.sounds.push('latch');
    const hullBump = range.impactSpeed > .9 && !this.impacting || range.encounter?.state.touching && !touched;
    if (hullBump && this.clock - this.lastHullSound >= .28) {
      this.sounds.push('hull-hit');
      this.lastHullSound = this.clock;
    }
    this.impacting = range.impactSpeed > .9;
    if (arms.contacted && !bladeContact) this.sounds.push(arms.state.held === 'saber' ? 'saber-hit' : 'strike');
    if (selected !== arms.state.held) {
      this.notice = WEAPON_LABELS[arms.state.held] + '已就位';
    }
    this.fireBlocked = '';
    let lessonRifleHit = null;
    if ((input.trigger || this.shot) && !range.encounter?.state.outcome) {
      const hitsBeforeTrigger = range.hits;
      if (arms.trigger()) {
        if (this.lesson && arms.state.selected === 'rifle' && range.hits > hitsBeforeTrigger)
          lessonRifleHit = range.lastHitBeacon;
        if (arms.state.selected !== 'saber' && arms.state.selected !== 'hammer')
          this.sounds.push(arms.state.selected);
        if (arms.state.selected === 'rifle' && arms.state.rifleCharge === 0) this.sounds.push('valve');
      }
      else {
        if (this.shot) this.notice = arms.lastNotice;
        if (flight.sortie && (arms.state.phase === 'empty' || arms.lastNotice === '反应炉能量不足')) this.fireBlocked = arms.lastNotice;
      }
    }
    this.shot = false;
    this.lesson?.update(fixedStep,flight,input,this.optics,range,lessonRifleHit);
    if (range.hits > hits) {
      this.totalHits += range.hits - hits;
      this.sounds.push('confirm');
      this.impactTime = this.clock;
    }
    if (exposures !== range.drill.state?.exposures || warning <= .18 && range.drill.state?.warning > .18)
      this.sounds.push('warning');
    range.encounter?.settle();
    if (this.mission) {
      this.sensor.copy(this.sensorOffset).applyQuaternion(flight.orientation).add(flight.bodyOrigin);
      if (Array.isArray(input.opticalDirection) && input.opticalDirection.length === 3) {
        this.lookAxis.fromArray(input.opticalDirection).normalize();
      } else this.lookAxis.set(0,0,-1).applyQuaternion(flight.orientation);
      this.mission.update(fixedStep,flight,{origin:this.sensor,direction:this.lookAxis});
      if (this.enemyModel !== range.drill.model) {
        const identified = range.drill.target?.position;
        this.contactSerial++;this.arms.remote.recall();
        this.lastSight = identified ? {source:'memory',position:identified.toArray().map(v=>Math.round(v/10)*10),time:this.clock} : null;
        this.nextScan = 0;
        this.enemyModel = range.drill.model;
        this.enemyPose = poseStream(this.enemyModel);
        this.optics.clear();
      }
    } else if (this.sortieMode === 'custom') {
      this.wing?.update(fixedStep,flight,{target:range.drill.target?.position});
      const won = range.drill.state?.playerPoints >= 3 || range.encounter?.state.outcome === '砾鸥胜出';
      const lost = flight.sortie.defeated || range.encounter?.state.outcome === '折肩胜出';
      this.battleResult = won && lost ? 'draw' : won ? 'success' : lost ? 'failure' :
        range.encounter?.state.outcome ? 'draw' : '';
    }
    this.clock += fixedStep;
    while (this.bladeTrail.length && this.clock-this.bladeTrail[0][0] > bladePersistence) this.bladeTrail.shift();
    if (arms.state.held === 'saber' && arms.state.meleeDrive && arms.state.saberLength > .1) {
      this.hull.muzzle(flight,this.bladeRoot);
      this.hull.meleeTip(flight,true,arms.state.saberLength,this.bladeTip);
      this.bladeTrail.push([round(this.clock),vector(this.bladeRoot),vector(this.bladeTip)]);
    }
  }

  contactReport(wing) {
    const enemy = this.range.drill.target;
    if (!enemy) return null;
    if (this.clock >= this.nextScan) {
      this.nextScan = this.clock + .12;
      const point = enemy.chest ?? enemy.position;
      this.sensor.copy(this.sensorOffset).applyQuaternion(this.flight.orientation).add(this.flight.bodyOrigin);
      this.sensorAxis.set(0,0,-1).applyQuaternion(this.flight.orientation);
      const inView = this.toTarget.subVectors(point,this.sensor).length() < 300 &&
        this.sensorAxis.dot(this.toTarget.normalize()) > .35 && !this.range.coverBetween(this.sensor,point);
      if (inView || wing?.contact) {
        this.lastSight = {source:inView ? 'optical' : 'wing',position:vector(point),time:this.clock};
      } else if (this.lastSight) this.lastSight.source = 'memory';
    }
    const age = this.lastSight ? this.clock - this.lastSight.time : 0;
    if (!this.lastSight || age > 5) return {source:'none',position:null,age:0};
    return {source:this.lastSight.source,position:this.lastSight.position,age:round(age)};
  }

  snapshot(dt) {
    const {flight,range,arms,cabin} = this;
    const {sky,planet,marks,beams,shells} = range.visualModels;
    const mission = this.mission?.snapshot() ?? null;
    const wing = mission?.wing ?? this.wing?.snapshot() ?? null;
    const cameraContact=this.contactReport(wing);
    const track = flight.sortie ? cameraContact : null;
    let chaseClear=65;
    const tactical=this.intent.chaseTactical!==false;
    let cameraPath=tactical?[.18,.44,1]:[.63,.20,1];
    if(this.intent.chase){
      const origin=new THREE.Vector3(0,-2.1,0).applyQuaternion(flight.orientation).add(flight.bodyOrigin);
      const direction=new THREE.Vector3(),start=new THREE.Vector3();
      const clearance=path=>{
        direction.fromArray(path).normalize().applyQuaternion(flight.orientation);
        let room=65;
        for(const [x,y] of [[0,0],[.42,0],[-.42,0],[0,.42],[0,-.42]]){
          start.set(x,y,0).applyQuaternion(flight.orientation).add(origin);
          room=Math.min(room,range.obstacleDistance(start,direction,65));
        }
        return room;
      };
      chaseClear=clearance(cameraPath);
      if(chaseClear<11){
        const tucked=[.14,.60,1],alternate=clearance(tucked);
        if(alternate>chaseClear+2.0){cameraPath=tucked;chaseClear=alternate;}
      }
    }
    const waypoint = mission && !mission.threat.active ? mission.navigation : null;
    let target = range.target;
    if (waypoint) {
      target = {name:waypoint.name,position:this.readoutPoint.fromArray(waypoint.position),velocity:this.zeroVelocity};
    } else if (track?.source === 'memory' || track?.source === 'none') {
      if (track.position) this.readoutPoint.fromArray(track.position);
      else this.readoutPoint.copy(flight.position).addScaledVector(flight.aimDirection,80);
      target = {name:track.position ? '上次接触位置' : '无目标回波',position:this.readoutPoint,velocity:this.zeroVelocity};
    }
    const distance = this.toTarget.copy(target.position).sub(flight.position).length();
    const closing = this.relative.copy(flight.velocity).sub(target.velocity).dot(this.toTarget.normalize());
    const info = {preset:this.preset,armament:arms.state,attention:cabin.panels.attention,
      speed:flight.velocity.length(),accel:flight.acceleration.length(),range:distance,closing,
      relativeSpeed:this.relative.length(),hits:range.hits,shotCount:arms.state.shots,
      weaponLabel:WEAPON_LABELS[arms.state.selected],lastRange:this.lastRange,targetName:target.name};
    cabin.body.position.copy(flight.bodyOrigin);
    cabin.body.quaternion.copy(flight.orientation);
    this.head.lerp(this.relative.copy(flight.acceleration).applyQuaternion(this.inverse.copy(flight.orientation).invert())
      .multiplyScalar(-.0011),1-Math.exp(-12*dt));
    if (this.head.length()>.022) this.head.setLength(.022);
    cabin.eye.position.copy(this.head);
    cabin.eye.rotation.set(this.pitch,this.yaw,0,'YXZ');
    cabin.panels.update(dt,cabin.eye,this.intent,() => this.sounds.push('button'));
    info.panelPress = cabin.panels.reach;
    info.pinnedPanel = cabin.panels.pinned;
    cabin.cockpit.update(dt,flight,this.intent,info);
    this.hull.update(flight);
    this.hull.muzzle(flight,this.muzzle);
    if (range.encounter && this.clock >= this.nextCoverCheck) {
      this.covered = range.coverBetween(this.muzzle,target.chest);
      this.nextCoverCheck = this.clock + .08;
    }
    this.aimPoint.copy(this.muzzle).addScaledVector(flight.weaponDirection,
      Math.max(2,(target.chest ?? target.position).distanceTo(this.muzzle)));
    const litBlade = arms.state.held === 'saber' && arms.state.saberLength > .1;
    if (litBlade) this.hull.meleeTip(flight,true,arms.state.saberLength,this.bladeTip);
    this.missionEnded = !!mission?.outcome;
    if (arms.remote.assignment !== null && (this.battleResult || this.missionEnded || range.encounter?.state.outcome))
      arms.remote.recall();
    return {kind:'frame',opticalVisible:cameraContact?.source==='optical',chaseChecked:!!this.intent.chase,chaseClear,cameraPath,fx:this.fx.splice(0),cockpitInstruments:cockpitTelemetry(flight,this.intent,cabin.panels.reach),map:range.mapId,preset:this.preset,loadout:arms.state.loadout,time:round(this.clock),
      sortieMode:this.sortieMode,route:this.route,sortie:flight.sortie?.snapshot() ?? null,mission,
      lesson:this.lesson?.snapshot() ?? null,
      battleResult:this.battleResult,wing,track,fireControl:this.optics.snapshot(),
      enemyId:range.drill.state ? range.drill.state.id===ENCOUNTER_ID ? 'ms' : range.drill.state.id : '',
      body:[vector(flight.bodyOrigin),vector(flight.orientation)], camera:[vector(this.head),[this.pitch,this.yaw]],
      velocity:vector(flight.velocity), aim:vector(flight.aimDirection), aimPoint:vector(this.aimPoint), bodyTarget:vector(flight.bodyTarget),
      speed:round(info.speed), closing:round(closing), distance:round(distance), acceleration:round(info.accel),
      target:[target.name,waypoint ? waypoint.position : vector(target.chest ?? target.position)], covered:this.covered, gun:info.weaponLabel, gunStatus:this.fireBlocked || arms.state.status,
      weapon:arms.state.selected, gunPhase:arms.state.phase, held:arms.state.held, shots:arms.state.shots, hits:this.totalHits, rangeEcho:this.lastRange,
      ammo:arms.state.selected === 'bazooka' ? arms.state.rounds+' 发'+(flight.sortie ? ' / 备 '+flight.sortie.bazookaReserve : '') : arms.state.selected === 'rifle'
        ? Math.round(100*arms.state.rifleCharge)+'%' : '',
      units:arms.state.units.map(u=>({id:u.id,phase:u.phase,energy:round(u.energy),position:vector(u.position),ready:u.readyToFire,link:u.link,commandState:arms.remote.label(u),fireCount:u.fireCount??0})),
      impact:this.clock-this.impactTime < .22 ? [vector(range.lastHitPoint),round(this.clock-this.impactTime)] : null,
      thrust:round(flight.thrustLevel), ambac:round(flight.ambacLevel), jet:round(flight.jetLevel),
      grip:flight.gripEngaged, mode:flight.mode, focus:cabin.panels.focus, pinned:cabin.panels.pinned,
      course:range.course, drill:range.drill.snapshot(), contact:range.touching, notice:this.notice, sounds:[...new Set(this.sounds)],
      blade:litBlade ? [vector(this.muzzle),vector(this.bladeTip)] : null,
      bladeTrail:this.bladeTrail.map(([time,base,tip]) => [round(Math.max(0,1-(this.clock-time)/bladePersistence)),base,tip]),
      rifleReload:arms.state.rifleReloadProgress ?? 0,
      exchange:arms.state.exchange ? [arms.state.exchange.from,arms.state.exchange.to,round(arms.state.exchange.progress)] : null,
      cabPose:this.cabinPose(), hullPose:this.hullPose(), enemyPose:this.enemyPose(),
      sky:vector(sky.position), planet:planet.visible ? vector(planet.position) : null,
      marks:marks.map(mark => [vector(mark.position),mark.visible]),
      beams:beams.filter(beam=>beam.visible).map(beam=>[vector(beam.position),vector(beam.quaternion),beam.scale.y,beam.material.color.getHex(),beam.material.opacity]),
      shells:shells.map(shell=>[vector(shell.position),vector(shell.quaternion),shell.id])};
  }
}

const [port,token] = process.argv.slice(2);
const socket = createConnection({host:'127.0.0.1',port:Number(port)});
socket.setEncoding('utf8');
socket.setNoDelay(true);
let buffer = '', game;
const send = data => socket.write(JSON.stringify(data)+'\n');
socket.once('connect',() => send({kind:'ready',token, maps:Object.entries(FLIGHT_MAPS).map(([id,s])=>[id,s.name,s.description]),
  enemies:Object.entries(ENEMIES).map(([id,s])=>[id,s.name,s.type]), retro:RETRO_VIEWPORTS, encounterMap:ENCOUNTER_MAP}));
socket.on('data',chunk=>{
  buffer += chunk;
  let end;
  while ((end=buffer.indexOf('\n'))>=0) {
    const line = buffer.slice(0,end);
    buffer = buffer.slice(end+1);
    try {
      const packet = JSON.parse(line);
      if (packet.kind === 'select') {
        game ??= new NativeFlight();
        send({...game.reset(packet),selection:packet.selection});
      } else if (game && packet.kind === 'tick') send(game.step(packet));
    } catch (error) {
      console.error(error);
      send({kind:'error',message:error.message});
    }
  }
});
socket.on('error',error=>{console.error(error);process.exitCode=1;});
