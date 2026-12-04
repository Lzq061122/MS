import { Quaternion, Raycaster, Vector3 } from 'three';
import { ENCOUNTER_ID, createEncounter, createTorsoContact } from './encounter.js';
import { createEnemyArt } from './enemyArt.js';
import { ENEMIES, createEnemyMotion } from './enemyMotion.js';

// All distances and timings below are rules of the virtual optical-tag match.
const FRAME_COS = Math.cos(8 * Math.PI / 180);
const MAX_DISTANCE = 200;
const POINTS_TO_WIN = 3;

function playerPart(mesh) {
  const module = mesh.userData.serviceModule ?? '';
  if (/^rightArm(Wrist|Palm|ForearmShield)$/.test(module)) return 'wrist';
  if (/^(nozzle:main-|\w+Drive(Cover|Cassette))/.test(module)) return 'drive';
  if (/^(crewCell|ventralAccessHatch|\w+ChestCheek)$/.test(module)) return 'chest';
  return 'shell';
}

function opponentPart(mesh) {
  if (mesh.userData.combatPart) return mesh.userData.combatPart;
  if (mesh.parent?.name === 'rightArm wrist' || mesh.parent?.name === 'tagLens') return 'wrist';
  if (/^(背主喷口|背包|主推)/.test(mesh.name)) return 'drive';
  if (/^(斜肩胸甲|胸口导热百叶|驾驶胸舱中央检修舌|胸部承力芯)/.test(mesh.name)) return 'chest';
  return 'shell';
}

function visibleToHull(node, hull) {
  for (let part = node; part && part !== hull; part = part.parent) if (!part.visible) return false;
  return true;
}

export function createEnemyDrill(scene, scenery, exteriorLayer, emit=()=>{}) {
  const models = new Map();
  const ray = new Raycaster();
  ray.layers.enable(exteriorLayer);
  const toward = new Vector3(), frameAxis = new Vector3(), lensPosition = new Vector3();
  const emitterOrientation = new Quaternion();
  const resolveTorso = createTorsoContact();
  const previousPlayer = new Vector3(), previousOpponent = new Vector3(), previousOpponentOrigin = new Vector3();
  const chestAim = new Vector3(), enemyAimLocal = new Vector3(0, .45, -1.4);
  const chestPlateLocal = new Vector3();
  let art, lens, motion, visualMotion, target, state, solids = [];
  let chestPlate;
  let encounter, playerHull, playerSolids = [], syncPlayerHull;
  const shieldFaces = new Set(), shieldNormal = new Vector3();
  let shieldPlate;
  let contactDirty = false;
  let clock = 0, immune = 0, lastExposure = 0, interrupted = false;

  function render() {
    art.root.position.copy(motion.origin);
    art.root.quaternion.copy(motion.orientation);
    visualMotion.aiming = state.outcome || interrupted ? 0 : motion.aiming;
    art.animate(visualMotion, clock, Math.min(1, immune * 2));
    contactDirty = true;
    if (encounter) chestPlate.localToWorld(target.chest.copy(chestPlateLocal));
  }
  function syncContact() {
    if (!art || !contactDirty) return;
    art.root.updateWorldMatrix(true, true);
    contactDirty = false;
  }
  function select(id, courseScale = 1, worldOffset) {
    if (art) scene.remove(art.root);
    state = target = motion = art = encounter = null;
    solids = [];
    const exercise = id === ENCOUNTER_ID;
    if (exercise) id = 'ms';
    if (!Object.hasOwn(ENEMIES, id)) return;
    if (!models.has(id)) models.set(id, createEnemyArt(id, { batch: true }));
    art = models.get(id);
    lens = art.root.getObjectByName('tagLens');
    motion = createEnemyMotion(id, courseScale, exercise, worldOffset);
    visualMotion = Object.create(motion);
    scene.add(art.root);
    target = {name: ENEMIES[id].name, position: motion.position, velocity: motion.velocity};
    if (exercise) {
      chestPlate = art.root.getObjectByName('驾驶胸舱中央检修舌');
      chestPlate.geometry.computeBoundingBox();
      chestPlate.geometry.boundingBox.getCenter(chestPlateLocal);
      target.chest = new Vector3();
    }
    art.root.traverse(node => {
      node.layers.set(exteriorLayer);
      if (node.isMesh && !node.userData.visualOnly) {
        solids.push(node);
        node.userData.target = target;
      }
    });
    state = {id: exercise ? ENCOUNTER_ID : id, name: target.name, playerPoints: 0, enemyPoints: 0, exposures: 0, outcome: '', notice: '', warning: 0};
    if (exercise) encounter = createEncounter();
    clock = immune = lastExposure = 0;
    interrupted = false;
    render();
  }
  function score(player) {
    if (player) state.playerPoints++;
    else state.enemyPoints++;
    if (player && state.playerPoints === POINTS_TO_WIN) state.outcome = '对练胜出';
    if (!player && state.enemyPoints === POINTS_TO_WIN) state.outcome = '对手胜出';
  }
  function hit(mesh, device) {
    if (encounter) {
      encounter.hit(true, opponentPart(mesh), device);
      immune = .25;
      return;
    }
    if (!state || state.outcome || immune > 0) return;
    immune = 1.65;
    score(true);
    interrupted = motion.aiming > 0;
    state.notice = interrupted ? '命中 · 打断对手读标' : '命中对手';
    state.warning = 0;
    render();
  }
  function bindPlayer(root, sync) {
    playerHull = root;
    syncPlayerHull = sync;
    playerSolids = [];
    shieldFaces.clear();
    shieldPlate=root.getObjectByName('missionShield');
    shieldPlate?.traverse(mesh=>{if(mesh.isMesh)shieldFaces.add(mesh);});
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.userData.serviceRole) return;
      for (let parent = mesh; parent !== root; parent = parent.parent)
        if (parent.name.startsWith('plume:')) return;
      playerSolids.push(mesh);
    });
  }
  function beginStep(dt, flight) {
    if (!encounter) return;
    previousPlayer.copy(flight.position);
    previousOpponent.copy(motion.position);
    previousOpponentOrigin.copy(motion.origin);
    encounter.beginStep(dt, flight, motion.flight);
  }
  function fireAtPlayer(origin,direction,flight,drawPulse,reach=MAX_DISTANCE,onClearLine) {
    syncPlayerHull?.(flight);
    const systems=flight.sortie;
    if (systems && shieldPlate) shieldNormal.set(0,0,1).transformDirection(shieldPlate.matrixWorld);
    ray.set(origin,direction);
    ray.far = Math.min(reach,MAX_DISTANCE);
    ray.layers.enable(1);
    const contact = ray.intersectObjects(scenery.concat(playerSolids), false)
      .find(({object}) => visibleToHull(object, playerHull) &&
        (!systems || !shieldFaces.has(object) || systems.shieldActive && direction.dot(shieldNormal)<-.20));
    ray.layers.disable(1);
    let length=contact?.distance ?? ray.far;
    let allyBlocked=false;
    if (!contact && onClearLine) {
      const interception=onClearLine(origin,direction,length);
      if (Number.isFinite(interception) && interception>=0 && interception<length){
        length=interception;
        allyBlocked=true;
      }
    }
    emit({kind:'muzzle',owner:'enemy',device:'训练标记器',position:origin.toArray(),direction:direction.toArray()});
    drawPulse(origin,direction,length,0xff955f);
    if (!contact || !contact.object.layers.isEnabled(1))
      return {hit:false,blocked:false,covered:!!contact || allyBlocked};
    const part=playerPart(contact.object);
    const blocked=systems?.receive(part,shieldFaces.has(contact.object)) ?? false;
    const point=contact.point.toArray();
    emit({kind:blocked?'shield':'surface',owner:'player',node:contact.object.name,position:point,direction:direction.clone().negate().toArray()});
    if(systems && !blocked && (part!=='shell'||systems.defeated)){
      emit({kind:'shed',owner:'player',part,position:point,direction:direction.clone().negate().toArray(),velocity:flight.velocity.toArray(),center:flight.position.toArray(),
        angular:flight.angularVelocity.clone().applyQuaternion(flight.orientation).toArray(),node:contact.object.name,disabled:systems.defeated});
    }
    return {hit:!blocked,blocked,covered:false,part,point,node:contact.object.name};
  }
  function pulseAtHull(flight, drawPulse) {
    lens.getWorldPosition(lensPosition);
    lens.getWorldQuaternion(emitterOrientation);
    toward.set(0, 0, -1).applyQuaternion(emitterOrientation);
    const result=fireAtPlayer(lensPosition,toward,flight,drawPulse);
    if (result.hit) {
      const levels=encounter.state.player,previous=levels[result.part];
      encounter.hit(false,result.part,'折肩演习光束');
      if(!flight.sortie && levels[result.part]>previous){
        emit({kind:'shed',owner:'player',part:result.part,position:result.point,direction:toward.clone().negate().toArray(),
          velocity:flight.velocity.toArray(),center:flight.position.toArray(),angular:flight.angularVelocity.clone().applyQuaternion(flight.orientation).toArray(),
          node:result.node,disabled:levels.chest>=2||levels.drive>0&&levels.wrist>0});
      }
    }
    else encounter.report(result.blocked?'左臂盾牌拦截':result.covered?'折肩光束被断桥或残骸挡住':'折肩光束落空');
  }
  function expose(player, drawPulse, flight, escortTarget=false, onOverrideHit) {
    if (interrupted) return false;
    if (lens) lens.getWorldPosition(lensPosition);
    else lensPosition.copy(motion.origin);
    toward.subVectors(player, lensPosition);
    const distance = toward.length();
    if (distance < .01) return false;
    toward.divideScalar(distance);
    frameAxis.subVectors(motion.framedPoint,lensPosition).normalize();
    const inFrame = distance <= MAX_DISTANCE && toward.dot(frameAxis) >= FRAME_COS &&
      toward.dot(motion.sensorDirection) >= FRAME_COS;
    let direction = frameAxis;
    if (inFrame) direction = toward;
    else if (toward.dot(motion.sensorDirection) < FRAME_COS) direction = motion.sensorDirection;
    if (flight?.sortie || escortTarget) {
      const contact=fireAtPlayer(lensPosition,direction,flight,drawPulse,
        escortTarget && inFrame ? distance : MAX_DISTANCE,escortTarget && inFrame ? onOverrideHit : null);
      return escortTarget ? inFrame && !contact.hit && !contact.blocked && !contact.covered : contact.hit;
    }
    ray.set(lensPosition, direction);
    ray.far = inFrame ? distance : MAX_DISTANCE;
    const obstruction = ray.intersectObjects(scenery, false)[0];
    drawPulse(lensPosition, direction, obstruction?.distance ?? ray.far, 0xff955f);
    return inFrame && !obstruction;
  }
  function update(dt, player, drawPulse, flight, sceneryContact, overridePosition, onOverrideHit) {
    if (!state) return;
    clock += dt;
    immune = Math.max(0, immune - dt);
    if (encounter) {
      lens.getWorldPosition(lensPosition);
      chestAim.copy(enemyAimLocal).applyQuaternion(flight.orientation).add(flight.bodyOrigin);
      motion.update(dt, chestAim, lensPosition);
      sceneryContact(previousOpponentOrigin, motion.flight, motion.origin);
      encounter.state.touching = resolveTorso(flight, motion.flight, previousPlayer, previousOpponent);
      if (encounter.state.touching) encounter.state.contactNotice = .7;
    } else motion.update(dt, overridePosition ?? player);
    render();
    if (encounter) {
      if (!encounter.state.outcome && motion.tagSerial !== lastExposure) {
        lastExposure = motion.tagSerial;
        state.exposures++;
        pulseAtHull(flight, drawPulse);
      }
      state.warning = encounter.state.outcome ? 0 : motion.aiming;
      return;
    }
    if (!state.outcome) {
      if (motion.tagSerial !== lastExposure) {
        lastExposure = motion.tagSerial;
        state.exposures++;
        if (overridePosition) {
          const caught=expose(overridePosition,drawPulse,flight,true,onOverrideHit);
          state.notice=caught?'护航目标中弹':interrupted?'敌方射击被打断':'敌方射击落空';
        } else if (flight?.sortie) {
          const before=flight.sortie.hitSerial;
          if (expose(player,drawPulse,flight)) state.enemyPoints++;
          state.notice=before!==flight.sortie.hitSerial?flight.sortie.lastHit:interrupted?'敌方射击被打断':'敌方射击落空';
          if (flight.sortie.defeated) state.outcome='砾鸥失去战力';
        } else {
          const caught = expose(player, drawPulse);
          if (caught) score(false);
          state.notice = caught ? '对手标记命中' : interrupted ? '对手读标已打断' : '对手标记落空';
        }
        interrupted = false;
      }
      if (motion.aiming === 0) interrupted = false;
    }
    state.warning = state.outcome || interrupted ? 0 : motion.aiming;
  }
  function snapshot() {
    if (!state) return null;
    const duel = encounter?.state;
    return {...state, encounter: duel && {...duel, player:{...duel.player}, enemy:{...duel.enemy}},
      position: motion.position.toArray(), velocity: motion.velocity.toArray(),
      orientation: motion.orientation.toArray(), massKg: motion.flight?.body.mass ?? motion.mass,
      thrust: motion.thrust, turn: motion.turn, ambac: motion.flight?.ambacLevel ?? 0};
  }
  return {select, update, hit, snapshot, bindPlayer, beginStep, syncContact, fireAtPlayer, get encounter(){return encounter;},
    get state(){return state;}, get target(){return target;}, get solids(){return solids;}, get model(){return art?.root;},get angularVelocity(){return motion?.flight?motion.flight.angularVelocity.clone().applyQuaternion(motion.orientation):new Vector3();}};
}
