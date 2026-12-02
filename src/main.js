import * as THREE from 'three';
import { Flight } from './flight.js';
import { createRange } from './range.js';
import { createCockpit } from './cockpit.js';
import { createAirframe } from './airframe.js';
import { createPoseMonitor } from './poseMonitor.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createOpticalMonitors } from './opticalMonitors.js';
import { createPanoramaDisplay } from './panoramaDisplay.js';
import { createAudio } from './audio.js';
import { createPanelAttention } from './panelAttention.js';
import { Armament, LOADOUTS, WEAPON_LABELS } from './armament.js';
import { ENEMIES } from './enemyMotion.js';
import { FLIGHT_MAPS } from './flightMaps.js';

const el = (id) => document.getElementById(id);
const preparationTitle = el('menu-title').textContent;
const preparationDescription = el('menu-desc').textContent;
const view = el('view'),
  manual = el('manual'),
  audio = createAudio();
let noticeTimer = 0;
function notify(message) {
  const toast = el('notice');
  toast.textContent = message;
  toast.classList.add('shown');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => toast.classList.remove('shown'), 1800);
}

function boot() {
  const renderer = new THREE.WebGLRenderer({
    canvas: view,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040a10);
  const body = new THREE.Group();
  scene.add(body);
  const camera = new THREE.PerspectiveCamera(69, 1, 0.035, 5500);
  body.add(camera);
  camera.rotation.order = 'YXZ';
  const flight = new Flight(),
    range = createRange(scene),
    hull = createAirframe(body, flight);
  const arms = new Armament(flight, range, hull);
  hull.update(flight);
  const cockpit = createCockpit(scene, body),
    hud = createHud(body),
    optics = createOpticalMonitors(renderer, scene, body, camera),
    panorama = createPanoramaDisplay(renderer, scene, body, camera),
    poseMonitor = createPoseMonitor(renderer, scene, body, hull.root);
  const panels = createPanelAttention(body);
  const choices = Array.from(document.querySelectorAll('[data-cabin]'));
  const previewPanel = document.querySelector('.preview-panel');
  const airframePreview = el('airframe-preview');
  const cockpitPreview = el('cockpit-preview');
  let preset = 'panorama', rear = false, inspectingWall = false;
  try {
    const saved = localStorage.getItem('regz.cabin');
    if (choices.some(button => button.dataset.cabin === saved)) preset = saved;
  } catch { /* Offline files can run with storage disabled. */ }
  const dtMax = 0.16,
    muzzle = new THREE.Vector3(),
    lineOfSight = new THREE.Vector3(),
    deltaV = new THREE.Vector3();
  const sightRay = new THREE.Vector3(),
    headForce = new THREE.Vector3(),
    rotationInverse = new THREE.Quaternion();
  let running = false,
    started = false,
    soundOn = true,
    lockedBefore = false,
    lastTime = 0,
    clock = 0,
    dirty = true;
  let lastImpactSound = -Infinity;
  let lastPaint = 0,
    lastFrameMs = 0,
    poseVisible = false;
  function showPreview(mode) {
    previewPanel.dataset.view = mode;
    airframePreview.setAttribute('aria-pressed', String(mode === 'airframe'));
    cockpitPreview.setAttribute('aria-pressed', String(mode === 'cockpit'));
    if (mode === 'cockpit') dirty = true;
  }
  airframePreview.addEventListener('click', () => showPreview('airframe'));
  cockpitPreview.addEventListener('click', () => showPreview('cockpit'));
  const info = {
    range: 0,
    closing: 0,
    relativeSpeed: 0,
    speed: 0,
    accel: 0,
    hits: 0,
    targetName: '',
    armament: arms.state,
    weaponLabel: WEAPON_LABELS.rifle,
    lastRange: null,
    shotCount: 0,
    weaponSight: sightRay,
    attention: panels.attention,
    preset,
  };
  const loadoutButtons = Array.from(document.querySelectorAll('[data-loadout]'));
  function syncArmament() {
    info.armament = arms.state;
    info.weaponLabel = WEAPON_LABELS[arms.state.selected];
    info.shotCount = arms.state.shots;
  }
  function selectLoadout(id) {
    if (started) return;
    const selected = loadoutButtons.find(b => b.dataset.loadout === id);
    if (!selected) return;
    arms.reset(id);
    syncArmament();
    for (const b of loadoutButtons) b.setAttribute('aria-pressed', String(b === selected));
    el('loadout-description').textContent = selected.dataset.description;
    dirty = true;
  }
  for (const b of loadoutButtons) b.addEventListener('click', () => selectLoadout(b.dataset.loadout));
  selectLoadout('close');
  const opponent = el('opponent');
  const mapChoice = el('flight-map');
  for (const [id,spec] of Object.entries(FLIGHT_MAPS))mapChoice.add(new Option(spec.name,id));
  for (const [id, spec] of Object.entries(ENEMIES)) {
    opponent.add(new Option(spec.name + ' · ' + spec.type, id));
  }
  function chooseOpponent() {
    if (started) return;
    range.reset(opponent.value,mapChoice.value);
    const area=FLIGHT_MAPS[range.mapId];
    el('map-description').textContent=area.description;
    const spec = ENEMIES[opponent.value];
    el('opponent-description').textContent = spec ? spec.exercise : area.route ? '沿亮框穿过两座航门，在第三标停泊；T 可切换监视的信标。' : '自由练习推进、漂移、瞄准与制动。';
    const hangarQuery=new URLSearchParams();
    if(range.mapId!=='station')hangarQuery.set('map',range.mapId);
    if(spec)hangarQuery.set('opponent',opponent.value);
    el('enemy-book').href='敌机识别册.html'+(hangarQuery.size?'?'+hangarQuery:'');
    el('menu-desc').textContent = spec ? '一对一标记对练。命中敌机得分，橙灯亮起时对方正在取景。先得三分者胜。'
      : area.route ? '从驾驶座辨认地标，穿越航门并反推停泊。' : preparationDescription;
    dirty = true;
  }
  opponent.addEventListener('change', chooseOpponent);
  mapChoice.addEventListener('change',chooseOpponent);
  const query=new URLSearchParams(location.search);
  if(Object.hasOwn(FLIGHT_MAPS,query.get('map')))mapChoice.value=query.get('map');
  if(Object.hasOwn(ENEMIES,query.get('opponent')))opponent.value=query.get('opponent');
  chooseOpponent();
  function announceSelection(changed) {
    if (changed) {
      syncArmament();
      audio.play('button');
      notify(info.weaponLabel);
    } else if (arms.lastNotice) notify(arms.lastNotice);
    return changed;
  }
  function measure() {
    hull.muzzle(flight, muzzle);
    info.lastRange = range.measure(muzzle, flight.weaponDirection);
    audio.play('button');
    if (info.lastRange !== null) audio.play('ping', { delay: .08 });
    notify(info.lastRange === null ? '测距 · 无回波' : '测距 · ' + info.lastRange.toFixed(1) + ' m');
  }
  function selectCabin(id, announce = false) {
    const choice = choices.find(button => button.dataset.cabin === id);
    if (!choice) return;
    preset = info.preset = id;
    cockpit.setPreset(id);
    hud.setPreset(id);
    optics.setPreset(id);
    panorama.setPreset(id);
    setWallInspection(false);
    for (const button of choices) button.setAttribute('aria-pressed', String(button === choice));
    document.body.dataset.preset = id;
    el('cabin-description').textContent = choice.dataset.description;
    try { localStorage.setItem('regz.cabin', id); } catch { /* Optional preference. */ }
    dirty = true;
    if (announce) notify(choice.querySelector('strong').textContent);
  }
  function setWallInspection(value) {
    inspectingWall = value;
    panorama.setPowered(!value);
    body.getObjectByName('frontDisplay').visible = !value;
    el('wall-check').setAttribute('aria-pressed', String(value));
    el('wall-check').textContent = value ? '恢复环幕外景' : '查看熄屏舱体';
    el('wall-check').hidden = preset !== 'panorama';
  }
  el('wall-check').addEventListener('click', () => {
    setWallInspection(!inspectingWall);
    showPreview('cockpit');
    dirty = true;
  });
  for (const button of choices) button.addEventListener('click', () => {
    selectCabin(button.dataset.cabin);
    showPreview('cockpit');
  });
  selectCabin(preset);
  const input = createInput(view, {
    active: () => running,
    pause,
    help: openHelp,
    sound: toggleSound,
    pose: () => {
      poseVisible = !poseVisible;
      audio.play('button');
    },
    reversePose: () => {
      rear = !rear;
      poseVisible = true;
      audio.play('button');
    },
    holdInstrument: () => panels.request(),
    toggleGrip: () => {
      audio.play('button');
      const held=arms.state.held;
      notify(held==='hammer'?'流星锤由右手持握':held==='saber'?'军刀由右手竖握':
        input.intent.twoHand ? '请求双手持握' : '请求单手持握');
    },
    equip: (step) => announceSelection(arms.cycle(step)),
    selectSlot: (index) => {
      const id = LOADOUTS[arms.state.loadout][index];
      return id !== arms.state.selected && announceSelection(arms.select(id));
    },
    toggleFunnels: () => {
      const accepted = arms.commandRemote();
      if (accepted) {
        audio.play('button');
        if (arms.state.units.some(unit => unit.phase === 'launching')) {
          audio.play('latch', { gain: .75, pan: 0, delay: .08 });
          audio.play('valve', { gain: .80, delay: .14 });
        }
      }
      notify(arms.lastNotice || arms.state.status);
      return accepted;
    },
    measure,
    select: () => {
      range.selectNext();
      audio.play('button');
      notify('监测目标 · ' + range.target.name);
    },
  });

  function resize() {
    const w = view.clientWidth,
      h = view.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35, 1800 / Math.max(w, h)));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function start() {
    if (running || manual.open) return;
    setWallInspection(false);
    audio.start();
    audio.play('button');
    input.clear();
    running = true;
    started = true;
    for (const b of loadoutButtons) b.disabled = true;
    opponent.disabled = true;
    mapChoice.disabled = true;
    dirty = true;
    lastTime = performance.now();
    document.body.classList.remove('paused');
    document.body.classList.add('flying');
    resize();
    el('status').textContent = '驾驶中';
    view.focus();
    try {
      const lock = view.requestPointerLock?.();
      lock?.catch?.(() => notify('鼠标捕获不可用，可在视窗内移动瞄准，按 P 暂停'));
    } catch {
      notify('可在视窗内移动瞄准，按 P 暂停');
    }
  }
  function pause() {
    if (!running) return;
    running = false;
    input.clear();
    panels.reset(false);
    view.parentElement.classList.remove('looking');
    audio.pause();
    dirty = true;
    document.body.classList.remove('flying');
    document.body.classList.add('paused');
    showPreview('cockpit');
    resize();
    el('menu-title').textContent = '驾驶暂停';
    const drill = range.drill.state;
    el('menu-desc').textContent = drill
      ? drill.name + ' · ' + (drill.outcome || '对练暂停') + '　我方 ' + drill.playerPoints + ' / 对手 ' + drill.enemyPoints
      : FLIGHT_MAPS[range.mapId].name+' · '+(range.course?.finished?'停泊完成':'恢复后从当前姿态与速度继续。');
    el('start-label').textContent = '继续驾驶';
    el('reset').hidden = false;
    el('status').textContent = '已暂停';
    if (document.pointerLockElement === view) document.exitPointerLock();
    el('start').focus({ preventScroll: true });
  }
  function reset() {
    const loadout = arms.state.loadout;
    input.clear(true);
    flight.reset();
    headForce.set(0, 0, 0);
    clock = 0;
    lastImpactSound = -Infinity;
    info.lastRange = null;
    poseVisible = false;
    rear = false;
    panels.reset(true);
    dirty = true;
    document.body.classList.remove('paused');
    showPreview('airframe');
    el('menu-title').textContent = preparationTitle;
    el('start-label').textContent = '进入驾驶舱';
    el('reset').hidden = true;
    el('status').textContent = '驾驶舱待机';
    started = false;
    for (const b of loadoutButtons) b.disabled = false;
    opponent.disabled = false;
    mapChoice.disabled = false;
    chooseOpponent();
    selectLoadout(loadout);
    cockpit.update(1, flight, input.intent, { ...info, speed: 0, accel: 0, hits: 0 });
    el('start').focus({ preventScroll: true });
  }
  function openHelp() {
    pause();
    if (!manual.open) manual.showModal();
  }
  function toggleSound() {
    soundOn = !soundOn;
    audio.setEnabled(soundOn);
    el('sound').textContent = '声音 ' + (soundOn ? '开' : '关');
    el('sound').setAttribute('aria-pressed', String(soundOn));
  }
  el('start').addEventListener('click', start);
  el('reset').addEventListener('click', reset);
  el('help').addEventListener('click', openHelp);
  el('close-help').addEventListener('click', () => manual.close());
  el('sound').addEventListener('click', toggleSound);
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat) return;
    if (!manual.open && /^Digit[123]$/.test(e.code) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      selectCabin(choices[Number(e.code.slice(-1)) - 1].dataset.cabin, running);
      if (!running) showPreview('cockpit');
    }
    if (e.code === 'KeyH') {
      e.preventDefault();
      if (manual.open) manual.close();
      else openHelp();
    }
    if (!running && !manual.open && e.code === 'KeyP') {
      e.preventDefault();
      start();
    }
  });
  new ResizeObserver(resize).observe(view);
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === view;
    if (lockedBefore && !locked && running) pause();
    lockedBefore = locked;
  });
  view.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    pause();
    notify('图形设备连接中断，请重新载入页面');
  });
  function sync(dt) {
    const i = input.intent,
      target = range.target;
    body.position.copy(flight.bodyOrigin);
    body.quaternion.copy(flight.orientation);
    const k = 1 - Math.exp(-12 * Math.max(dt, 0.001));
    rotationInverse.copy(flight.orientation).invert();
    headForce.lerp(
      deltaV.copy(flight.acceleration).applyQuaternion(rotationInverse).multiplyScalar(-0.0011),
      k,
    );
    if (headForce.length() > 0.022) headForce.setLength(0.022);
    camera.position.copy(headForce);
    camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
    panels.update(dt, camera, i, () => audio.play('button'));
    info.pinnedPanel = panels.pinned;
    info.panelPress = panels.reach;
    view.parentElement.classList.toggle('looking', running && input.looking);
    lineOfSight.copy(target.position).sub(flight.position);
    info.range = lineOfSight.length();
    lineOfSight.normalize();
    info.speed = flight.velocity.length();
    info.accel = flight.acceleration.length();
    deltaV.copy(flight.velocity).sub(target.velocity);
    info.relativeSpeed = deltaV.length();
    info.closing = deltaV.dot(lineOfSight);
    syncArmament();
    info.hits = range.hits;
    info.targetName = target.name;
    info.drill = range.drill.state;
    info.course = range.course;
    info.touching = range.touching;
    hull.update(flight);
    hull.muzzle(flight, muzzle);
    // The solid reticle includes sight-to-hand parallax at the selected range.
    sightRay
      .copy(muzzle)
      .addScaledVector(flight.weaponDirection, Math.max(2, target.position.distanceTo(muzzle)))
      .sub(body.position)
      .normalize();
    cockpit.update(dt, flight, i, info);
    hud.update(dt, flight, info, target);
    poseMonitor.update(dt, flight, poseVisible, { rear, preset, eye: camera, looking: input.looking,
      glance: running && input.looking && panels.focus === 'limb', pinned: panels.pinned === 'limb' });
    optics.update(dt);
    panorama.update();
  }
  function dockedUnits() {
    return arms.state.units.filter(unit => unit.phase === 'docked' || unit.phase === 'charging').length;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastTime ? Math.min(dtMax, Math.max(0, (now - lastTime) / 1000)) : 1 / 60;
    lastTime = now;
    if (!running && !dirty) return;
    if (running) {
      const i = input.sample(dt, flight);
      const previousHits = range.hits;
      const drill = range.drill.state;
      const previousPoints = drill?.playerPoints, previousExposures = drill?.exposures;
      const previousEnemyPoints = drill?.enemyPoints, previousWarning = drill?.warning;
      const course = range.course;
      const previousGate = course?.stage, previouslyParked = course?.finished;
      const previousGrip = flight.gripEngaged;
      const previousHeld = arms.state.held, previousPhase = arms.state.phase;
      const previousContact = arms.contacted, previouslyDocked = dockedUnits();
      flight.update(dt, i);
      range.update(dt, flight);
      arms.update(dt);
      clock += dt;
      if (range.impactSpeed >= .9 && clock - lastImpactSound > .28) {
        const strength = Math.min(1, .24 + range.impactSpeed / 12);
        audio.play('hullHit', { gain: strength });
        lastImpactSound = clock;
      }
      if (flight.gripEngaged && !previousGrip) audio.play('latch', { gain: .65, pan: -.27 });
      if (arms.state.held !== previousHeld) audio.play('latch');
      if (dockedUnits() > previouslyDocked) audio.play('latch', { gain: .78, pan: 0 });
      if (arms.state.phase === 'retracting' && previousPhase !== 'retracting') audio.play('retract');
      if (arms.contacted && !previousContact) audio.play('strike');
      const tap = input.consumeShot();
      if (tap || i.trigger) {
        if (arms.trigger()) audio.play(arms.state.selected);
        else if (tap && arms.lastNotice) notify(arms.lastNotice);
      }
      if (drill && (drill.enemyPoints > previousEnemyPoints || drill.warning > .18 && previousWarning <= .18)) {
        audio.play('warning');
      }
      const scored = drill ? drill.playerPoints > previousPoints : range.hits > previousHits;
      const courseAdvanced = course && (course.stage !== previousGate || course.finished !== previouslyParked);
      if (scored || courseAdvanced) audio.play('confirm', { delay: .05 });
      if (drill && (drill.playerPoints !== previousPoints || drill.exposures !== previousExposures))
        notify(drill.outcome ? drill.outcome + ' · 按 P 可复位重赛' : drill.notice);
      else if (!drill && range.hits > previousHits) notify('训练信标命中');
      audio.update(flight);
    }
    sync(running ? dt : 1 / 24);
    renderer.render(scene, camera);
    lastFrameMs = lastPaint ? now - lastPaint : 0;
    lastPaint = now;
    dirty = false;
  }
  const objectNames = [
    'leftGrip',
    'rightGrip',
    'leftHand',
    'rightHand',
    'leftPedal',
    'rightPedal',
    'leftThumbRocker',
    'rightThumbRocker',
    'rightTrigger',
    'rightSelector',
    'instrumentHoldKey',
    'leftIndexContact',
  ];
  // A read-only snapshot measures the same objects and state that are rendered.
  function telemetry() {
    const fixtures = {};
    body.updateWorldMatrix(true, true);
    for (const name of objectNames) {
      const mesh = body.getObjectByName(name);
      if (!mesh) continue;
      const p = body.worldToLocal(mesh.getWorldPosition(new THREE.Vector3()));
      const q = body
        .getWorldQuaternion(new THREE.Quaternion())
        .invert()
        .multiply(mesh.getWorldQuaternion(new THREE.Quaternion()));
      fixtures[name] = { p: p.toArray(), q: q.toArray() };
    }
    return {
      running,
      started,
      time: clock,
      frameMs: lastFrameMs,
      position: flight.position.toArray(),
      velocity: flight.velocity.toArray(),
      acceleration: flight.acceleration.toArray(),
      orientation: flight.orientation.toArray(),
      aim: flight.aimDirection.toArray(),
      weapon: flight.weaponDirection.toArray(),
      bodyTarget: flight.bodyTarget.toArray(),
      mode: flight.mode,
      thrust: flight.thrustLevel,
      jet: flight.jetLevel,
      ambac: flight.ambacLevel,
      head: [input.yaw, input.pitch],
      grip: flight.gripEngaged,
      velocityMarker: hud.velocityMarker,
      markers: hud.markers,
      intent: { ...input.intent },
      joints: Object.fromEntries(Object.entries(flight.joints).map(([n, a]) => [n, a.toArray()])),
      shots: info.shotCount,
      hits: info.hits,
      range: info.range,
      closing: info.closing,
      target: info.targetName,
      opponent: range.drill.snapshot(),
      map: range.mapId,
      course: range.course && {...range.course},
      touchingScenery: range.touching,
      device: info.weaponLabel,
      armament: JSON.parse(JSON.stringify(arms.state)),
      massKg: flight.body.mass,
      lastRange: info.lastRange,
      poseVisible,
      rear,
      preset,
      opticalFeeds: optics.snapshot(),
      wallInspection: inspectingWall,
      diagnosticDisplayed: poseMonitor.visible,
      attention: { ...panels.attention },
      focus: panels.focus,
      pinnedPanel: panels.pinned,
      panelPress: panels.reach,
      pressPhase: panels.phase,
      nozzles: flight.nozzles.map(({id, level, force, bank}) => ({
        id, level, force, bank, plume: body.getObjectByName('plume:' + id)?.visible,
      })),
      fixtures,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    };
  }
  Object.defineProperty(window, 'msFlight', { value: Object.freeze({ snapshot: telemetry }) });
  resize();
  requestAnimationFrame(frame);
}
try {
  boot();
} catch (error) {
  console.error(error);
  el('menu-title').textContent = '驾驶舱启动失败';
  el('menu-desc').textContent = '三维画面初始化失败，请检查显卡驱动及 WebGL 2 图形加速支持。错误：' + error.message;
  el('start').disabled = true;
}
