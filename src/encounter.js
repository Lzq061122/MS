import { Vector3 } from 'three';

export const ENCOUNTER_ID = 'encounter';
export const ENCOUNTER_MAP = 'reef';
export const ENCOUNTER_LIMIT = 90;
const DISABLE_SECONDS = 10;
const PART_LABELS = {chest:'胸板', wrist:'持械腕', drive:'背部主推', shell:'外壳'};
const effects = {wrist:'跟瞄变慢', drive:'前推减弱'};

export function createEncounter() {
  const player = {chest:0, wrist:0, drive:0};
  const enemy = {chest:0, wrist:0, drive:0};
  const state = {player, enemy, elapsed:0, outcome:'', reason:'', last:'', touching:false, contactNotice:0};

  function beginStep(dt, ownFlight, enemyFlight) {
    state.contactNotice = Math.max(0, state.contactNotice - dt);
    if (state.outcome) return;
    state.elapsed = Math.min(ENCOUNTER_LIMIT, state.elapsed + dt);
    for (const [status, flight] of [[player, ownFlight], [enemy, enemyFlight]]) {
      for (const part of ['wrist', 'drive']) status[part] = Math.max(0, status[part] - dt);
      flight.wristScale = status.wrist > 0 ? .5 : 1;
      flight.mainScale = status.drive > 0 ? .5 : 1;
    }
  }
  function report(message) {
    if (!state.outcome) state.last = message;
  }
  function hit(byPlayer, part, device) {
    if (state.outcome) return;
    const side = byPlayer ? enemy : player;
    const name = byPlayer ? '折肩' : '砾鸥';
    const message = device + '触及' + name + PART_LABELS[part];
    if (part === 'chest') {
      side.chest++;
      report(message + ' · ' + Math.max(0, 2 - side.chest) + ' 格剩余');
    } else if (part === 'shell') {
      report(message + ' · 无部件降级');
    } else if (side[part] === 0) {
      side[part] = DISABLE_SECONDS;
      report(message + ' · ' + effects[part] + ' 10 秒');
    } else report(message + ' · 降级仍在生效');
  }
  function settle() {
    if (state.outcome) return;
    const exit = side => side.chest >= 2 ? '胸板失去两格' : side.wrist > 0 && side.drive > 0 ? '持械腕与主推同时降级' : '';
    const own = exit(player), other = exit(enemy);
    if (own || other) {
      state.outcome = own && other ? '同次交会 · 平局' : own ? '折肩胜出' : '砾鸥胜出';
      state.reason = own && other ? '双方同时达到退出条件' : own ? '砾鸥' + own : '折肩' + other;
    } else if (state.elapsed >= ENCOUNTER_LIMIT) {
      state.outcome = '时间到 · 平局';
      state.reason = '双方仍可继续驾驶';
    }
  }
  return {state, beginStep, hit, report, settle};
}

export function createTorsoContact() {
  const start = new Vector3(), normal = new Vector3(), delta = new Vector3(), end = new Vector3();
  const separation = 5.2;
  return function resolve(a, b, previousA, previousB) {
    start.subVectors(previousA, previousB);
    end.subVectors(a.position, b.position);
    delta.subVectors(end, start);
    const c = start.lengthSq() - separation ** 2;
    const motion = delta.lengthSq(), along = start.dot(delta);
    const discriminant = along ** 2 - motion * c;
    if (c <= 0) {
      if (end.lengthSq() >= separation ** 2 && start.dot(end) > 0) return false;
      normal.copy(start.lengthSq() > 1e-8 ? start : end).normalize();
    } else {
      if (along >= 0 || discriminant <= 0) return false;
      const entry = (-along - Math.sqrt(discriminant)) / motion;
      if (entry > 1) return false;
      normal.copy(start).addScaledVector(delta, entry).normalize();
    }
    if (!normal.lengthSq()) normal.set(1, 0, 0);
    const aShare = b.body.mass / (a.body.mass + b.body.mass);
    const correction = Math.max(0, separation + .001 - end.dot(normal));
    a.position.addScaledVector(normal, correction * aShare);
    a.bodyOrigin.addScaledVector(normal, correction * aShare);
    b.position.addScaledVector(normal, -correction * (1 - aShare));
    b.bodyOrigin.addScaledVector(normal, -correction * (1 - aShare));
    const closing = Math.min(0, delta.subVectors(a.velocity, b.velocity).dot(normal));
    a.velocity.addScaledVector(normal, -closing * aShare);
    b.velocity.addScaledVector(normal, closing * (1 - aShare));
    return true;
  };
}
