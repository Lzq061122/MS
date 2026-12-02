import * as THREE from 'three';
import { paintInstrument } from './instrumentArt.js';
import { retroResolution } from './retroInstruments.js';
import { LINEAR_DISPLAY_MOUNTS } from './linearSeat.js';

const keys = ['navigation', 'actuator', 'limb', 'fire'];
const sizes = { navigation: [900, 330], actuator: [450, 255], limb: [450, 255], fire: [700, 114] };

// Surface centers in torso coordinates, then width/height, inward yaw and tilt.
// In the panoramic bay the legacy .012 m offset keeps the existing dash fit.
const layouts = {
  panorama: {
    navigation: [0, -0.315, -0.956, 0.6, 0.22, 0, -0.28],
    actuator: [-0.445, -0.246, -0.888, 0.251, 0.142, 0.19, -0.28],
    limb: [0.445, -0.246, -0.888, 0.251, 0.142, -0.19, -0.28],
    fire: [0, -0.522, -1.002, 0.46, 0.075, 0, -0.28],
  },
  analog: {
    navigation: [-0.018, -0.373, -0.979, 0.421, 0.202, 0.02, -0.21],
    actuator: [-0.48, -0.278, -0.985, 0.204, 0.209, 0.31, -0.22],
    limb: [0.365, -0.307, -0.959, 0.248, 0.154, -0.35, -0.24],
    fire: [0.055, -0.532, -0.924, 0.265, 0.083, -0.1, -0.49],
  },
  linear: LINEAR_DISPLAY_MOUNTS,
};
function panoramicHousing(group, kit, w, h) {
  const { plate, screw, m } = kit;
  plate(group, 0, 0, -0.028, w + 0.052, h + 0.044, 0.038, 0.016, m.frame);
  plate(group, 0, 0, -0.011, w + 0.018, h + 0.016, 0.018, 0.008, m.rubber);
  for (const x of [-1, 1])
    for (const y of [-1, 1]) screw(group, x * (w / 2 + 0.016), y * (h / 2 + 0.012), -0.005, 0.004);
}

function retroHousing(group, kit, key, w, h) {
  const { plate, box, screw, m } = kit;
  const width = w + (key === 'navigation' ? 0.07 : 0.06),
    height = h + (key === 'navigation' ? 0.066 : 0.052);
  plate(group, 0, 0, -0.046, width, height, 0.081, 0.01, m.dark);
  plate(group, 0, 0, -0.021, width - 0.009, height - 0.008, 0.036, 0.008, m.sill);
  plate(group, 0, 0, -0.011, w + 0.015, h + 0.014, 0.02, 0.005, m.rubber);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      screw(group, sx * (width / 2 - 0.011), sy * (height / 2 - 0.009), 0.0006, 0.0055);
  if (key === 'navigation') {
    // The CRT visor projects at the top. Its cheeks taper back at the bottom.
    const top = box(group, 0, h / 2 + 0.014, 0.005, w + 0.051, 0.012, 0.057, m.frame);
    top.rotation.x = -0.1;
    for (const sx of [-1, 1]) {
      const side = box(group, sx * (w / 2 + 0.012), 0.002, -0.002, 0.016, h + 0.018, 0.043, m.frame);
      side.rotation.x = 0.11;
    }
  } else if (key === 'actuator') {
    // Separate side ears and latches make the power distributor a removable unit.
    for (const sy of [-1, 1]) {
      box(group, -width / 2 - 0.003, sy * h * 0.29, -0.012, 0.016, 0.039, 0.033, m.bolt);
      box(group, -width / 2 - 0.004, sy * h * 0.29, 0.003, 0.012, 0.019, 0.012, m.dark);
    }
    for (let n = 0; n < 7; n++)
      box(group, -0.041 + n * 0.013, -h / 2 - 0.012, -0.001, 0.008, 0.003, 0.005, m.rubber);
  } else if (key === 'limb') {
    for (let n = 0; n < 6; n++)
      box(group, w / 2 + 0.014, -h * 0.32 + n * h * 0.126, -0.003, 0.014, 0.003, 0.006, m.rubber);
    box(group, -w / 2 - 0.012, 0, -0.012, 0.014, h * 0.66, 0.028, m.frame);
  } else {
    for (const sx of [-1, 1])
      box(group, sx * (w / 2 + 0.013), 0, -0.003, 0.012, h * 0.66, 0.014, m.frame);
  }
}
function linearHousing(group, kit, w, h) {
  const { plate, box, screw, m } = kit;
  // This thin-backed optical unit bolts to a separate arm. No shelf bridges the
  // two banks. The metallic end lugs stay behind the reading surface.
  plate(group, 0, 0, -0.024, w + 0.035, h + 0.031, 0.036, 0.012, m.sealBlue);
  plate(group, 0, 0, -0.01, w + 0.012, h + 0.01, 0.013, 0.005, m.rubber);
  for (const sx of [-1, 1]) {
    box(group, sx * (w / 2 + 0.01), 0, -0.014, 0.008, h * 0.69, 0.018, m.nickel);
    screw(group, sx * (w / 2 + 0.01), h * 0.411, -0.002, 0.0031);
  }
  box(group, 0, -h / 2 - 0.008, -0.011, w * 0.58, 0.006, 0.012, m.ceramicShade);
}
function makeVariant(kit, key, preset) {
  const [, , , w, h] = layouts[preset][key];
  const hardware = new THREE.Group();
  hardware.name = preset + '-' + key + '-bezel';
  if (preset === 'panorama') panoramicHousing(hardware, kit, w, h);
  else if (preset === 'analog') retroHousing(hardware, kit, key, w, h);
  else linearHousing(hardware, kit, w, h);
  kit.bake(hardware);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = (preset === 'analog' ? retroResolution : sizes)[key];
  const ctx = canvas.getContext('2d', { alpha: false });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return { hardware, ctx, texture, geometry: new THREE.PlaneGeometry(w, h) };
}

function makeDisplay(parent, kit, key) {
  const chassis = new THREE.Group();
  chassis.name = key === 'fire' ? 'equipmentDisplay' : key + 'Display';
  parent.add(chassis);
  const initial = makeVariant(kit, key, 'panorama');
  const glass = new THREE.Mesh(initial.geometry, new THREE.MeshBasicMaterial({ toneMapped: false }));
  glass.name = key + 'DisplayGlass';
  chassis.add(glass, initial.hardware);
  const variants = new Map([['panorama', initial]]);
  let active;
  const glassOffset = new THREE.Vector3();
  return {
    place(preset) {
      if (!variants.has(preset)) {
        const variant = makeVariant(kit, key, preset);
        variants.set(preset, variant);
        chassis.add(variant.hardware);
      }
      if (active) active.hardware.visible = false;
      active = variants.get(preset);
      active.hardware.visible = true;
      const [x, y, z, , , yaw, pitch] = layouts[preset][key];
      chassis.position.set(x, y, z);
      chassis.rotation.set(pitch, yaw, 0, 'YXZ');
      if (preset === 'panorama') {
        glassOffset.set(0, 0, 0.012).applyQuaternion(chassis.quaternion);
        chassis.position.add(glassOffset);
      }
      // PanelAttention caches this mesh. Swap geometry in place so intersection
      // runs against the active panel's real local bounds, with no scale correction.
      glass.geometry = active.geometry;
      glass.material.map = active.texture;
      glass.material.needsUpdate = true;
      chassis.updateWorldMatrix(true, true);
    },
    paint(flight, input, info) {
      paintInstrument(active.ctx, key, flight, input, info);
      active.texture.needsUpdate = true;
    },
  };
}

export function createInstruments(parent, kit) {
  const displays = keys.map((key) => makeDisplay(parent, kit, key));
  let preset = '',
    elapsed = Infinity,
    lastMode = '',
    lastSample = null;
  function paint(flight, input, info) {
    const activeInfo = info.preset === preset ? info : { ...info, preset };
    for (const display of displays) display.paint(flight, input, activeInfo);
  }
  function setPreset(id) {
    const next = Object.hasOwn(layouts, id) ? id : 'panorama';
    if (preset === next) return;
    preset = next;
    displays.forEach((display) => display.place(preset));
    elapsed = Infinity;
    if (lastSample) paint(lastSample.flight, lastSample.input, lastSample.info);
  }
  const update = (dt, flight, input, info) => {
    if (info.preset && info.preset !== preset) setPreset(info.preset);
    if (!lastSample) lastSample = { flight, input, info };
    else {
      lastSample.flight = flight;
      lastSample.input = input;
      lastSample.info = info;
    }
    elapsed += dt;
    const detail = keys.map((key) => Number((info.attention?.[key] || 0) >= 0.48)).join('');
    const mode = [
      preset,
      info.pinnedPanel,
      detail,
      flight.mode,
      flight.gripEngaged,
      input.twoHand,
      input.boost,
      input.brake,
      info.hits,
      info.shotCount,
      info.weaponLabel,
      info.lastRange,
      info.targetName,
    ].join('|');
    if (elapsed < 0.075 && mode === lastMode) return;
    lastMode = mode;
    elapsed = 0;
    paint(flight, input, info);
  };
  setPreset('panorama');
  update.setPreset = setPreset;
  return update;
}
