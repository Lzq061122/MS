import * as THREE from 'three';
import { displayThemes } from './instrumentArt.js';
import { visibleModelBounds } from './modelBounds.js';

const WIDTH = 640;
const HEIGHT = 700;
const PANEL_W = 0.62;
const PANEL_H = 0.67;
const FEED = { x: 15, y: 105, width: 399, height: 485 };
const FACE = '"Segoe UI","Microsoft YaHei",sans-serif';
const MONO = '"Cascadia Mono",Consolas,monospace';

function drawPanel(ctx, flight, preset, rear, automatic) {
  const t = displayThemes[preset];
  const INK = t.ink,
    CYAN = t.accent,
    MUTED = t.dim,
    GOLD = t.mark;
  const text = (label, x, y, size, color = INK, font = FACE, weight = 500) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillText(label, x, y);
  };
  const rule = (x1, y1, x2, y2, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const fill = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  fill.addColorStop(0, t.well);
  fill.addColorStop(1, t.base);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = t.edge;
  ctx.lineWidth = preset === 'analog' ? 9 : 3;
  ctx.strokeRect(2, 2, WIDTH - 4, HEIGHT - 4);
  text(rear ? '喷口监视' : '机体姿态', 25, 52, 39, INK, FACE, 650);
  text(rear ? '胸部坐标  /  斜后视图' : '胸部坐标  /  斜前视图', 27, 83, 21, MUTED);
  ctx.strokeStyle = t.edge;
  ctx.strokeRect(518, 26, 97, 40);
  text(automatic ? '注视' : 'V 收起', 532, 54, 22);
  rule(15, 99, WIDTH - 15, 99, t.grid);

  ctx.save();
  ctx.beginPath();
  ctx.rect(FEED.x, FEED.y, FEED.width, FEED.height);
  ctx.clip();
  const well = ctx.createRadialGradient(203, 289, 12, 205, 313, 334);
  well.addColorStop(0, t.well);
  well.addColorStop(1, t.base);
  ctx.fillStyle = well;
  ctx.fillRect(FEED.x, FEED.y, FEED.width, FEED.height);
  if (preset === 'panorama') {
    ctx.strokeStyle = t.grid;
    ctx.lineWidth = 1.4;
    for (const radius of [75, 141, 191]) {
      ctx.beginPath();
      ctx.arc(211, 337, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    rule(28, 337, 401, 337, t.grid);
    rule(211, 121, 211, 575, t.grid);
  } else if (preset === 'analog') {
    for (let y = FEED.y + 5; y < FEED.y + FEED.height; y += 8)
      rule(FEED.x, y, FEED.x + FEED.width, y, t.well);
    ctx.strokeStyle = t.edge;
    ctx.lineWidth = 4;
    ctx.strokeRect(FEED.x + 4, FEED.y + 3, FEED.width - 8, FEED.height - 7);
  } else {
    for (let y = 124; y < 585; y += 16) {
      const wide = (y - 124) % 64 === 0 ? 25 : 10;
      rule(19, y, 19 + wide, y, t.edge);
      rule(407 - wide, y, 407, y, t.edge);
    }
    rule(210, 124, 210, 575, t.grid);
    rule(30, 337, 394, 337, t.grid);
  }
  ctx.restore();

  const left = 433,
    right = 612;
  text(rear ? '实际推力' : '肩髋偏转', left, 141, 24, CYAN, FACE, 650);
  const limbs = [
    ['左肩', 'leftArm'],
    ['右肩', 'rightArm'],
    ['左髋', 'leftLeg'],
    ['右髋', 'rightLeg'],
  ];
  const rows = rear
    ? [
        ['主推', 'main'],
        ['横向', 'lateral'],
        ['垂向', 'vertical'],
        ['轴向', 'axial'],
      ]
    : limbs;
  const nozzles = flight.nozzles || [];
  rows.forEach(([label, name], index) => {
    const y = 191 + index * 52;
    let value;
    if (rear) {
      const force = nozzles.reduce((s, j) => s + (j.bank === name ? j.force : 0), 0);
      value = (force / 1000).toFixed(1) + ' kN';
    } else {
      const q = flight.body.limbs[name].rotation;
      value = Math.round(THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(q.w))))) + '°';
    }
    text(label, left, y, 24);
    ctx.textAlign = 'right';
    text(value, right, y, rear ? 22 : 27, INK, MONO);
    ctx.textAlign = 'left';
    rule(left, y + 15, right, y + 15, t.grid);
  });
  text('实际出力', left, 412, 24, CYAN, FACE, 650);
  const bar = (label, value, y, tint) => {
    text(label, left, y, 21, INK);
    ctx.textAlign = 'right';
    text(Math.round(value * 100) + '%', right, y, 21, tint, MONO);
    ctx.textAlign = 'left';
    ctx.fillStyle = t.grid;
    ctx.fillRect(left, y + 12, right - left, 7);
    ctx.fillStyle = tint;
    ctx.fillRect(left, y + 12, (right - left) * value, 7);
  };
  bar('肢体', flight.ambacLevel, 457, CYAN);
  bar('姿态喷口', flight.jetLevel, 525, GOLD);

  rule(15, 602, WIDTH - 15, 602, t.grid);
  text(rear ? '点火喷口' : '实际握持', 26, 635, 20, MUTED);
  const active = nozzles.filter((j) => j.level > 0.001).length;
  text(
    rear ? active + ' / ' + nozzles.length : flight.gripEngaged ? '双手接合' : '单手持握',
    26,
    676,
    31,
    INK,
    FACE,
    650,
  );
  const modes = { HOLD: '保持胸口', ALIGN: '主动对正', FOLLOW: '机身跟转', TRACK: '手臂指向' };
  text('胸口控制', 342, 635, 20, MUTED);
  text(modes[flight.mode], 342, 676, 31, INK, FACE, 650);
}

export function createPoseMonitor(renderer, scene, body, airframe) {
  const panel = new THREE.Group();
  panel.name = 'poseMonitor';
  panel.visible = false;
  panel.position.set(0.43, 0.17, -1.15);
  body.add(panel);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  const labels = new THREE.CanvasTexture(canvas);
  labels.colorSpace = THREE.SRGBColorSpace;
  labels.generateMipmaps = false;
  labels.minFilter = THREE.LinearFilter;
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(PANEL_W, PANEL_H),
    new THREE.MeshBasicMaterial({ map: labels, toneMapped: false, depthWrite: true }),
  );
  panel.add(backdrop);

  const target = new THREE.WebGLRenderTarget(480, Math.round((480 * FEED.height) / FEED.width), {
    depthBuffer: true,
    stencilBuffer: false,
    samples: 2,
  });
  const image = new THREE.Mesh(
    new THREE.PlaneGeometry((PANEL_W * FEED.width) / WIDTH, (PANEL_H * FEED.height) / HEIGHT),
    new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, depthWrite: false }),
  );
  image.position.set(
    PANEL_W * ((FEED.x + FEED.width / 2) / WIDTH - 0.5),
    PANEL_H * (0.5 - (FEED.y + FEED.height / 2) / HEIGHT),
    0.0015,
  );
  image.renderOrder = 2;
  panel.add(image);

  const bounds = visibleModelBounds(airframe);
  const center = body.worldToLocal(bounds.getCenter(new THREE.Vector3()));
  const size = bounds.getSize(new THREE.Vector3());
  const aspect = FEED.width / FEED.height;
  const halfHeight = Math.max(size.y, (size.x * .9 + size.z * .45) / aspect) * .59;
  const halfWidth = halfHeight * aspect;
  const camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, .1, 10*halfHeight);
  camera.layers.set(1);
  body.add(camera);
  const cameraMatrix = new THREE.Matrix4();
  const sky = new THREE.HemisphereLight(0xd4f3ff, 0x717b81, 1.4);
  sky.layers.set(1);
  body.add(sky);
  function lamp(color, power, x, y, z) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    light.target.position.set(0, -2, 0);
    light.layers.set(1);
    body.add(light, light.target);
  }
  lamp(0xffe1b9, 2.8, 5, 9, -9);
  lamp(0x9ce4fa, 2.1, -6, 3, 5);

  let elapsed = Infinity,
    lastGrip,
    lastMode,
    lastRear,
    lastPreset, lastManual;
  let glanceTime = 0;
  const eyeRay = new THREE.Raycaster();
  const eyeDirection = new THREE.Vector3(), eyeOrigin = new THREE.Vector3();
  const clear = new THREE.Color(),
    viewport = new THREE.Vector4(),
    scissor = new THREE.Vector4();
  return {
    get visible() { return panel.visible; },
    update(dt, flight, visible, options = {}) {
      const project = options.preset === 'panorama';
      if (project && (options.glance || options.pinned)) glanceTime = .55;
      else if (project && glanceTime > 0 && options.eye && options.looking) {
        eyeRay.set(options.eye.getWorldPosition(eyeOrigin), options.eye.getWorldDirection(eyeDirection));
        backdrop.updateWorldMatrix(true, false);
        glanceTime = eyeRay.intersectObject(backdrop, false).length ? .55 : Math.max(0, glanceTime - dt);
      } else glanceTime = 0;
      if (!visible && !glanceTime) {
        panel.visible = false;
        elapsed = Infinity;
        return;
      }
      panel.visible = true;
      panel.position.set(project ? 0 : .43, project ? .003 : .17, project ? -1.016 : -1.15);
      panel.scale.setScalar(project ? .56 : 1);
      elapsed += dt;
      const rear = !!options.rear;
      const preset = displayThemes[options.preset] ? options.preset : 'panorama';
      // Preserve the rendered frame between samples. The offscreen camera runs
      // only for the enlarged display, on the same physical airframe on layer 1.
      if (
        elapsed < 1 / 24 &&
        flight.gripEngaged === lastGrip &&
        flight.mode === lastMode &&
        lastRear === rear &&
        lastPreset === preset && lastManual === visible
      )
        return;
      elapsed = 0;
      lastGrip = flight.gripEngaged;
      lastMode = flight.mode;
      if (lastRear !== rear) {
        camera.position.set(rear ? .55 : .52, rear ? .31 : .26, rear ? 1 : -1)
          .normalize().multiplyScalar(3.6 * halfHeight).add(center);
        // The observation camera lives in the torso frame. A world-space lookAt
        // would swing off the model after the pilot translates or rolls.
        camera.quaternion.setFromRotationMatrix(cameraMatrix.lookAt(camera.position, center, camera.up));
      }
      lastRear = rear;
      lastPreset = preset;
      lastManual = visible;
      drawPanel(ctx, flight, preset, rear, !visible);
      labels.needsUpdate = true;
      const previousTarget = renderer.getRenderTarget(),
        face = renderer.getActiveCubeFace();
      const mip = renderer.getActiveMipmapLevel(),
        previousBackground = scene.background;
      const alpha = renderer.getClearAlpha(),
        autoClear = renderer.autoClear;
      const hasScissor = renderer.getScissorTest(),
        xr = renderer.xr.enabled;
      renderer.getClearColor(clear);
      renderer.getViewport(viewport);
      renderer.getScissor(scissor);
      try {
        renderer.xr.enabled = false;
        scene.background = null;
        renderer.autoClear = false;
        renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(target);
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(previousTarget, face, mip);
        if (!previousTarget) {
          renderer.setViewport(viewport);
          renderer.setScissor(scissor);
          renderer.setScissorTest(hasScissor);
        }
        scene.background = previousBackground;
        renderer.setClearColor(clear, alpha);
        renderer.autoClear = autoClear;
        renderer.xr.enabled = xr;
      }
    },
  };
}
