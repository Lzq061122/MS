const controlled = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'Space',
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'KeyQ',
  'KeyE',
  'KeyC',
  'KeyX',
  'KeyG',
  'KeyF',
  'KeyV',
  'KeyB',
  'KeyR',
  'KeyT',
  'KeyJ',
  'KeyY',
  'Digit4',
  'Digit5',
  'Digit6',
  'KeyH',
  'KeyM',
  'KeyP',
  'Escape',
]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInput(canvas, actions) {
  const pressed = new Set(),
    buttons = new Set();
  const intent = {
    x: 0,
    y: 0,
    z: 0,
    roll: 0,
    boost: false,
    brake: false,
    hold: false,
    align: false,
    trigger: false,
    stickX: 0,
    stickY: 0,
    twoHand: false,
  };
  let dx = 0,
    dy = 0,
    drag = false,
    lookToggle = false,
    usingLook = false,
    headYaw = 0,
    headPitch = 0,
    shot = false,
    equipmentTime = 0,
    remoteTime = 0,
    measureTime = 0,
    wheelAt = -Infinity,
    releaseTrigger = false;
  const down = (code) => pressed.has(code),
    looking = () => lookToggle || down('AltLeft') || down('AltRight');
  function selectWeapon(callback) {
    if (callback() === false) return;
    equipmentTime = 0.20;
    shot = false;
    releaseTrigger = buttons.has(0);
  }
  function key(e, state) {
    if (!controlled.has(e.code) || !actions.active()) return;
    e.preventDefault();
    if (!state) {
      pressed.delete(e.code);
      return;
    }
    pressed.add(e.code);
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyF':
        lookToggle = !lookToggle;
        break;
      case 'KeyG':
        intent.twoHand = !intent.twoHand;
        actions.toggleGrip();
        break;
      case 'KeyT':
        actions.select();
        break;
      case 'Digit4':
      case 'Digit5':
      case 'Digit6':
        selectWeapon(() => actions.selectSlot(Number(e.code.at(-1)) - 4));
        break;
      case 'KeyJ':
        if (actions.toggleFunnels() !== false) remoteTime = 0.23;
        break;
      case 'KeyY':
        actions.measure();
        measureTime = 0.19;
        break;
      case 'KeyV':
        actions.pose();
        break;
      case 'KeyB':
        actions.reversePose();
        break;
      case 'KeyR':
        actions.holdInstrument();
        break;
      case 'KeyH':
        actions.help();
        break;
      case 'KeyM':
        actions.sound();
        break;
      case 'Escape':
      case 'KeyP':
        actions.pause();
        break;
    }
  }
  window.addEventListener('keydown', (e) => key(e, true));
  window.addEventListener('keyup', (e) => key(e, false));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!actions.active()) return;
      e.preventDefault();
      if (!e.deltaY || buttons.has(1) || performance.now() - wheelAt < 175) return;
      wheelAt = performance.now();
      selectWeapon(() => actions.equip(Math.sign(e.deltaY)));
    },
    { passive: false },
  );
  canvas.addEventListener('mousedown', (e) => {
    if (!actions.active()) return;
    e.preventDefault();
    buttons.add(e.button);
    drag = true;
    if (e.button === 0) shot = true;
  });
  window.addEventListener('mouseup', (e) => {
    buttons.delete(e.button);
    if (e.button === 0) releaseTrigger = false;
    if (!buttons.size) drag = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (!actions.active() || (!document.pointerLockElement && e.target !== canvas && !drag)) return;
    if (looking()) {
      headYaw = clamp(headYaw - e.movementX * 0.0025, -2.25, 2.25);
      headPitch = clamp(headPitch - e.movementY * 0.0025, -1.35, 0.98);
    } else {
      dx += e.movementX;
      dy -= e.movementY;
    }
  });
  return {
    intent,
    sample(dt, flight) {
      intent.x = +down('KeyD') - +down('KeyA');
      intent.y = +down('Space') - +(down('ControlLeft') || down('ControlRight'));
      intent.z = +down('KeyW') - +down('KeyS');
      intent.roll = +down('KeyE') - +down('KeyQ');
      intent.boost = down('ShiftLeft') || down('ShiftRight');
      intent.brake = down('KeyX');
      intent.hold = buttons.has(1) || down('KeyC');
      intent.align = buttons.has(2);
      intent.trigger = !releaseTrigger && (buttons.has(0) || shot);
      intent.equipmentPulse = equipmentTime > 0;
      intent.remotePulse = remoteTime > 0;
      intent.measurePulse = measureTime > 0;
      equipmentTime = Math.max(0, equipmentTime - dt);
      remoteTime = Math.max(0, remoteTime - dt);
      measureTime = Math.max(0, measureTime - dt);
      const maxTurn = 4.0 * dt;
      const yaw = clamp(dx * 0.0024, -maxTurn, maxTurn),
        pitch = clamp(dy * 0.0024, -maxTurn, maxTurn);
      flight.aim(yaw, pitch);
      const k = 1 - Math.exp(-18 * dt);
      intent.stickX += (yaw / Math.max(0.002, maxTurn) - intent.stickX) * k;
      intent.stickY += (pitch / Math.max(0.002, maxTurn) - intent.stickY) * k;
      dx = 0;
      dy = 0;
      usingLook = looking();
      if (!usingLook) {
        headYaw *= Math.exp(-8 * dt);
        headPitch *= Math.exp(-8 * dt);
      }
      return intent;
    },
    get yaw() {
      return headYaw;
    },
    get pitch() {
      return headPitch;
    },
    get looking() {
      return usingLook;
    },
    consumeShot() {
      const v = shot;
      shot = false;
      return v;
    },
    clear(resetGrip = false) {
      pressed.clear();
      buttons.clear();
      drag = false;
      lookToggle = false;
      usingLook = false;
      dx = dy = 0;
      headYaw = headPitch = 0;
      shot = false;
      equipmentTime = remoteTime = measureTime = 0;
      releaseTrigger = false;
      intent.equipmentPulse = false;
      intent.remotePulse = intent.measurePulse = false;
      for (const k of ['x', 'y', 'z', 'roll', 'stickX', 'stickY']) intent[k] = 0;
      for (const k of ['boost', 'brake', 'hold', 'align', 'trigger']) intent[k] = false;
      if (resetGrip) intent.twoHand = false;
    },
  };
}
