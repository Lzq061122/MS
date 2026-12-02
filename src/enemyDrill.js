import { Raycaster, Vector3 } from 'three';
import { createEnemyArt } from './enemyArt.js';
import { ENEMIES, createEnemyMotion } from './enemyMotion.js';

// All distances and timings below are rules of the virtual optical-tag match.
const FRAME_COS = Math.cos(8 * Math.PI / 180);
const MAX_DISTANCE = 200;
const POINTS_TO_WIN = 3;

export function createEnemyDrill(scene, scenery, exteriorLayer) {
  const models = new Map();
  const ray = new Raycaster();
  ray.layers.enable(exteriorLayer);
  const toward = new Vector3(), frameAxis = new Vector3(), lensPosition = new Vector3();
  let art, lens, motion, visualMotion, target, state, solids = [];
  let clock = 0, immune = 0, lastExposure = 0, interrupted = false;

  function render() {
    art.root.position.copy(motion.origin);
    art.root.quaternion.copy(motion.orientation);
    visualMotion.aiming = state.outcome || interrupted ? 0 : motion.aiming;
    art.animate(visualMotion, clock, Math.min(1, immune * 2));
    art.root.updateWorldMatrix(true, true);
  }
  function select(id, courseScale = 1) {
    if (art) scene.remove(art.root);
    state = target = motion = art = null;
    solids = [];
    if (!Object.hasOwn(ENEMIES, id)) return;
    if (!models.has(id)) models.set(id, createEnemyArt(id));
    art = models.get(id);
    lens = art.root.getObjectByName('tagLens');
    motion = createEnemyMotion(id, courseScale);
    visualMotion = Object.create(motion);
    scene.add(art.root);
    target = {name: ENEMIES[id].name, position: motion.position, velocity: motion.velocity};
    art.root.traverse(node => {
      node.layers.set(exteriorLayer);
      if (node.isMesh && !node.userData.visualOnly) {
        solids.push(node);
        node.userData.target = target;
      }
    });
    state = {id, name: target.name, playerPoints: 0, enemyPoints: 0, exposures: 0, outcome: '', notice: '', warning: 0};
    clock = immune = lastExposure = 0;
    interrupted = false;
    render();
  }
  function score(player) {
    if (player) state.playerPoints++;
    else state.enemyPoints++;
    if (state.playerPoints === POINTS_TO_WIN) state.outcome = '对练胜出';
    if (state.enemyPoints === POINTS_TO_WIN) state.outcome = '对手胜出';
  }
  function hit() {
    if (!state || state.outcome || immune > 0) return;
    immune = 1.65;
    score(true);
    interrupted = motion.aiming > 0;
    state.notice = interrupted ? '命中 · 打断对手读标' : '命中对手';
    state.warning = 0;
    render();
  }
  function expose(player, drawPulse) {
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
    ray.set(lensPosition, direction);
    ray.far = inFrame ? distance : MAX_DISTANCE;
    const obstruction = ray.intersectObjects(scenery, false)[0];
    drawPulse(lensPosition, direction, obstruction?.distance ?? ray.far, 0xff955f);
    return inFrame && !obstruction;
  }
  function update(dt, player, drawPulse) {
    if (!state) return;
    clock += dt;
    immune = Math.max(0, immune - dt);
    motion.update(dt, player);
    render();
    if (!state.outcome) {
      if (motion.tagSerial !== lastExposure) {
        lastExposure = motion.tagSerial;
        state.exposures++;
        const caught = expose(player, drawPulse);
        if (caught) score(false);
        state.notice = caught ? '对手标记命中' : interrupted ? '对手读标已打断' : '对手标记落空';
        interrupted = false;
      }
      if (motion.aiming === 0) interrupted = false;
    }
    state.warning = state.outcome || interrupted ? 0 : motion.aiming;
  }
  function snapshot() {
    if (!state) return null;
    return {...state, position: motion.position.toArray(), velocity: motion.velocity.toArray(),
      orientation: motion.orientation.toArray(), massKg: motion.flight?.body.mass ?? motion.mass,
      thrust: motion.thrust, turn: motion.turn, ambac: motion.flight?.ambacLevel ?? 0};
  }
  return {select, update, hit, snapshot, get state(){return state;}, get target(){return target;}, get solids(){return solids;}};
}
