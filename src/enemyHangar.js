import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createEnemyArt } from './enemyArt.js';
import { ENEMIES } from './enemyMotion.js';

const ids = ['pod', 'ms', 'skate', 'drone', 'heavy', 'ma', 'boat'];
const angles = {
  quarter: [.66, .48, -1],
  front: [0, 0, -1],
  side: [1, 0, 0],
  back: [0, 0, 1],
};
const element = id => document.getElementById(id);
const vector = () => new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const cellAspect = 12 / 7;

// Use the rendered vertices so an angled pressure hull or a long pylon
// takes exactly as much room in the photograph as its projected silhouette.
function measureHardware(root) {
  const points = [];
  const bounds = new THREE.Box3();
  root.updateWorldMatrix(true, true);
  root.traverseVisible(node => {
    if (!node.isMesh || node.userData.visualOnly) return;
    const xyz = node.geometry.getAttribute('position');
    for (let i = 0; i < xyz.count; i++) {
      const point = vector().fromBufferAttribute(xyz, i).applyMatrix4(node.matrixWorld);
      points.push(point);
      bounds.expandByPoint(point);
    }
  });
  return { points, size: bounds.getSize(vector()), center: bounds.getCenter(vector()) };
}

function framing(hardware, direction, aspect) {
  const normal = vector().fromArray(direction).normalize();
  const right = vector().crossVectors(up, normal).normalize();
  const vertical = vector().crossVectors(normal, right);
  let left = Infinity, bottom = Infinity, farRight = -Infinity, top = -Infinity;
  for (const point of hardware.points) {
    const x = right.dot(point), y = vertical.dot(point);
    left = Math.min(left, x);
    farRight = Math.max(farRight, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  const center = right.clone().multiplyScalar((farRight + left) / 2)
    .addScaledVector(vertical, (top + bottom) / 2)
    .addScaledVector(normal, normal.dot(hardware.center));
  return { normal, center, height: Math.max(top - bottom, (farRight - left) / aspect) };
}

function openHangar() {
  const canvas = element('model'), viewport = element('viewport');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  const scene = new THREE.Scene();
  const environment = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const reflections = generator.fromScene(environment, .035);
  scene.environment = reflections.texture;
  scene.environmentIntensity = .69;
  generator.dispose();
  environment.dispose();
  const sky = new THREE.HemisphereLight(0xfff2de, 0x7f938c, 1.0);
  scene.add(sky);
  for (const [xyz, color, power] of [
    [[-4, 7, -6], 0xffeada, 2.3],
    [[6, 4, 4], 0xe4efff, 2.05],
  ]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.fromArray(xyz);
    scene.add(light);
  }
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .05, 450);
  camera.layers.enableAll();
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minZoom = .45;
  orbit.maxZoom = 7;
  orbit.rotateSpeed = .72;
  const models = new Map();
  let current = 'ms', direction = 'quarter', comparison = false, changingView = false;
  let needsRender = false, comparePicturesMade = false;

  for (const id of ids) {
    const { root } = createEnemyArt(id);
    const hardware = measureHardware(root);
    root.visible = false;
    scene.add(root);
    models.set(id, { root, ...hardware });
  }
  const commonHeight = Math.max(...ids.map(id => framing(models.get(id), angles.quarter, cellAspect).height)) * 1.13;

  function projection(height, aspect) {
    camera.left = -height * aspect / 2;
    camera.right = -camera.left;
    camera.top = height / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
  }
  function place(fit, height, aspect) {
    projection(height, aspect);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    camera.position.copy(fit.center).addScaledVector(fit.normal, 126);
    camera.lookAt(fit.center);
    camera.updateMatrixWorld();
  }
  function showOnly(id) {
    for (const [key, model] of models) model.root.visible = key === id;
  }
  function photograph(id, width, height, common) {
    showOnly(id);
    const fit = framing(models.get(id), angles.quarter, width / height);
    place(fit, common ? commonHeight : fit.height * 1.13, width / height);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  }
  function registerImage(id, parent, common) {
    const image = new Image();
    image.alt = '';
    image.src = photograph(id, common ? 600 : 224, common ? 350 : 164, common);
    parent.prepend(image);
  }
  function button(id, common) {
    const data = ENEMIES[id];
    const b = document.createElement('button');
    b.dataset.enemy = id;
    b.className = common ? 'plate' : 'entry';
    const caption = document.createElement('span');
    if (common) caption.className = 'caption';
    const title = document.createElement('strong'), type = document.createElement('small');
    title.textContent = data.name;
    type.textContent = data.type;
    caption.append(title, type);
    b.append(caption);
    b.onclick = () => choose(id);
    registerImage(id, b, common);
    return b;
  }
  function showViews() {
    document.querySelectorAll('[data-view]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.view === direction));
    });
  }
  function draw() {
    needsRender = false;
    if (comparison) return;
    renderer.render(scene, camera);
    const pixelsPerMetre = viewport.clientHeight / (camera.top - camera.bottom) * camera.zoom;
    const metres = [1, 2, 5, 10, 20, 50].find(m => m * pixelsPerMetre >= 54) || 50;
    element('scale-label').textContent = metres + ' m';
    element('scale-line').style.width = metres * pixelsPerMetre + 'px';
  }
  function queueDraw() {
    if (changingView || comparison || needsRender) return;
    needsRender = true;
    requestAnimationFrame(draw);
  }
  function setView(view) {
    direction = view;
    changingView = true;
    const width = Math.max(1, viewport.clientWidth), height = Math.max(1, viewport.clientHeight);
    const aspect = width / height, fit = framing(models.get(current), angles[view], aspect);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
    renderer.setSize(width, height, false);
    place(fit, fit.height * 1.16, aspect);
    orbit.target.copy(fit.center);
    orbit.update();
    changingView = false;
    showViews();
    draw();
  }
  function showMode(compare) {
    comparison = compare;
    element('single-mode').setAttribute('aria-pressed', String(!compare));
    element('compare-mode').setAttribute('aria-pressed', String(compare));
    element('detail').hidden = compare;
    element('compare').hidden = !compare;
    if (compare && !comparePicturesMade) {
      const grid = element('plates');
      for (const id of ids) grid.append(button(id, true));
      comparePicturesMade = true;
    }
    if (compare) resizeCompareScale();
    else {
      showOnly(current);
      setView('quarter');
    }
  }
  function resizeCompareScale() {
    const plate = document.querySelector('.plate img');
    if (plate) element('compare-scale').style.width = 5 * (plate.clientWidth / cellAspect) / commonHeight + 'px';
  }
  function choose(id) {
    current = id;
    const data = ENEMIES[id], { size } = models.get(id);
    element('model-name').textContent = data.name;
    element('model-type').textContent = data.type;
    element('signature').textContent = data.signature;
    element('exercise').textContent = data.exercise;
    element('dimensions').textContent = '宽 ' + size.x.toFixed(1) + ' · 高 ' + size.y.toFixed(1) + ' · 长 ' + size.z.toFixed(1) + ' m';
    const destination=new URLSearchParams();
    const map=new URLSearchParams(location.search).get('map');
    if(map)destination.set('map',map);
    destination.set('opponent',id);
    element('launch').href = 'index.html?' + destination;
    element('download-model').href = 'assets/opponents/' + id + '.glb';
    for (const row of element('roster').children) row.setAttribute('aria-current', String(row.dataset.enemy === id));
    showMode(false);
  }

  for (const id of ids) element('roster').append(button(id, false));
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view);
  element('single-mode').onclick = () => showMode(false);
  element('compare-mode').onclick = () => showMode(true);
  orbit.addEventListener('change', () => {
    if (changingView) return;
    direction = null;
    showViews();
    queueDraw();
  });
  window.addEventListener('resize', () => {
    if (comparison) resizeCompareScale();
    else if (direction) setView(direction);
    else {
      const w = viewport.clientWidth, h = viewport.clientHeight;
      renderer.setSize(w, h, false);
      projection(camera.top - camera.bottom, w / h);
      draw();
    }
  });
  const initial = new URLSearchParams(location.search).get('opponent');
  choose(models.has(initial) ? initial : 'ms');
}

try { openHangar(); }
catch (error) {
  element('error').textContent = '机体识别册加载失败。' + error.message;
  console.error(error);
}
