import * as THREE from 'three';

const names = ['navigation', 'actuator', 'limb', 'fire'];

export function createPanelAttention(body) {
  const screens = names.map(name => ({
    name,
    glass: body.getObjectByName(name + 'DisplayGlass'),
  }));
  const inverse = new THREE.Matrix4();
  const toScreen = new THREE.Ray();
  const sight = new THREE.Ray();
  const hit = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const attention = Object.fromEntries(names.map(name => [name, 0]));
  let focus = null, candidate = null, dwell = 0;
  let pinned = null, requested = null, phase = 'idle', reach = 0, holdTime = 0;
  function cancel() {
    requested = null;
    phase = reach > 0 ? 'return' : 'idle';
  }
  return {
    attention,
    get focus() { return focus; },
    get pinned() { return pinned; },
    get reach() { return reach; },
    get phase() { return phase; },
    request() {
      if (phase !== 'idle') return;
      requested = focus || pinned || 'navigation';
      phase = 'reach';
    },
    reset(clearPin) {
      candidate = focus = requested = null;
      dwell = reach = holdTime = 0;
      phase = 'idle';
      if (clearPin) pinned = null;
      for (const name of names) attention[name] = Number(name === pinned);
    },
    update(dt, camera, intent, contact) {
      camera.getWorldPosition(sight.origin);
      camera.getWorldDirection(sight.direction);
      let nearest = Infinity, next = null;
      for (const { name, glass } of screens) {
        if (!glass) continue;
        glass.updateWorldMatrix(true, false);
        inverse.copy(glass.matrixWorld).invert();
        toScreen.copy(sight).applyMatrix4(inverse);
        if (toScreen.direction.z >= 0 || !toScreen.intersectPlane(plane, hit)) continue;
        const { width, height } = glass.geometry.parameters;
        const margin = focus === name ? 0.024 : 0.008;
        if (Math.abs(hit.x) > width / 2 + margin || Math.abs(hit.y) > height / 2 + margin) continue;
        const distance = hit.applyMatrix4(glass.matrixWorld).distanceToSquared(sight.origin);
        if (distance < nearest) { nearest = distance; next = name; }
      }
      if (next !== candidate) { candidate = next; dwell = 0; }
      dwell += dt;
      if (dwell >= (candidate ? 0.16 : 0.21)) focus = candidate;
      const leftHandNeeded = intent.x || intent.y || intent.z || intent.brake || intent.boost;
      if (leftHandNeeded && (phase === 'reach' || phase === 'contact')) cancel();
      if (phase === 'reach') {
        reach = Math.min(1, reach + dt / 0.42);
        if (reach === 1) {
          pinned = pinned === requested ? null : requested;
          phase = 'contact';
          holdTime = 0.20;
          contact();
        }
      } else if (phase === 'contact') {
        holdTime -= dt;
        if (holdTime <= 0) cancel();
      } else if (phase === 'return') {
        reach = Math.max(0, reach - dt / (leftHandNeeded ? 0.12 : 0.34));
        if (reach === 0) phase = 'idle';
      }
      for (const name of names) {
        const target = Number(name === focus || name === pinned);
        attention[name] += (target - attention[name]) * (1 - Math.exp(-dt * (target ? 13 : 8)));
      }
    },
  };
}
