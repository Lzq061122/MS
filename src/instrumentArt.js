import * as THREE from 'three';
import { paintRetroInstrument } from './retroInstruments.js';
import { paintFormation, paintWeaponStrip, showsFormation } from './armamentDisplay.js';

export const displayThemes = {
  panorama: {
    base: '#121024',
    well: '#201a3b',
    grid: '#443a61',
    edge: '#9f8fe3',
    accent: '#8de9ff',
    mark: '#ffc58c',
    ink: '#edeaff',
    dim: '#b0aac7',
  },
  analog: {
    base: '#151c13',
    well: '#232b20',
    grid: '#445744',
    edge: '#869b74',
    accent: '#b6e49b',
    mark: '#f4bf70',
    ink: '#e2ecd5',
    dim: '#a6b99a',
  },
  linear: {
    base: '#081d21',
    well: '#122f33',
    grid: '#2c5254',
    edge: '#5ca69c',
    accent: '#96f7d9',
    mark: '#ff9a88',
    ink: '#e6f6ef',
    dim: '#a1c2ba',
  },
};
const labelFace = '"Microsoft YaHei UI","Microsoft YaHei","Segoe UI",sans-serif';
const numberFace = '"Bahnschrift","Consolas","Microsoft YaHei",sans-serif';
const full = Math.PI * 2;
const limit = THREE.MathUtils.clamp;
const degrees = THREE.MathUtils.radToDeg;
const velocity = new THREE.Vector3(),
  inverse = new THREE.Quaternion();
const limbKeys = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
const limbLabels = ['左肩', '右肩', '左髋', '右髋'];
const bankLabels = [
  ['main', '主推'],
  ['lateral', '横向'],
  ['vertical', '垂向'],
  ['axial', '轴向'],
];
const modes = { HOLD: '姿态保持', ALIGN: '主动对正', FOLLOW: '机身跟转', TRACK: '手臂指向' };

function text(c, value, x, y, size, color, opts = {}) {
  c.fillStyle = color;
  c.textAlign = opts.align || 'left';
  c.font = (opts.weight || 600) + ' ' + size + 'px ' + (opts.number ? numberFace : labelFace);
  if (opts.max) c.fillText(String(value), x, y, opts.max);
  else c.fillText(String(value), x, y);
  c.textAlign = 'left';
}
function path(c, points, color, width = 2, fill = false) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (fill) {
    c.closePath();
    c.fillStyle = color;
    c.fill();
  } else {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
}
function rule(c, x1, y1, x2, y2, col, w = 2) {
  path(
    c,
    [
      [x1, y1],
      [x2, y2],
    ],
    col,
    w,
  );
}
function rect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function frame(c, x, y, w, h, col, line = 2) {
  c.lineWidth = line;
  c.strokeStyle = col;
  c.strokeRect(x, y, w, h);
}
function arc(c, x, y, r, a, b, col, line = 2) {
  c.beginPath();
  c.arc(x, y, r, a, b);
  c.strokeStyle = col;
  c.lineWidth = line;
  c.stroke();
}
function wheelTicks(c, x, y, r, start, end, count, t, pulseEvery = 3) {
  for (let i = 0; i <= count; i++) {
    const a = start + ((end - start) * i) / count,
      major = i % pulseEvery === 0;
    const n = major ? 10 : 5;
    rule(
      c,
      x + Math.cos(a) * (r - n),
      y + Math.sin(a) * (r - n),
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      major ? t.edge : t.grid,
      major ? 2 : 1.2,
    );
  }
}
function meter(c, x, y, w, h, value, t, col = t.accent, segments = 14) {
  const level = limit(value || 0, 0, 1) * segments,
    step = w / segments;
  for (let i = 0; i < segments; i++) {
    rect(c, x + i * step, y, step - 2, h, t.grid);
    if (i < level) rect(c, x + i * step, y, (step - 2) * limit(level - i, 0, 1), h, col);
  }
}
function val(x, n = 1) {
  return Number.isFinite(x) ? x.toFixed(n) : '—';
}
function inMeters(n) {
  return Number.isFinite(n) ? (n >= 1000 ? (n / 1000).toFixed(2) + ' km' : Math.round(n) + ' m') : '—';
}
function signed(n, d = 1) {
  return Number.isFinite(n) ? (n > 0 ? '+' : '') + n.toFixed(d) : '—';
}
function grip(f, i) {
  return f.gripEngaged ? '双手接合' : i.twoHand ? '接合中' : '单手持握';
}
function limbAngle(f, n) {
  const q = f.body?.limbs?.[n]?.rotation;
  return q ? degrees(2 * Math.acos(limit(Math.abs(q.w), 0, 1))) : 0;
}
function fillScreen(c, width, height, preset, t) {
  const g = c.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, t.well);
  g.addColorStop(1, t.base);
  rect(c, 0, 0, width, height, g);
  if (preset === 'linear') {
    rect(c, 0, 0, 5, height, t.edge);
    rect(c, width - 6, 0, 6, height, t.grid);
    rule(c, 10, height - 5, width - 12, height - 5, t.grid);
  } else {
    for (const x of [5, width - 5])
      for (const y of [5, height - 5]) {
        const sx = x < 10 ? 1 : -1,
          sy = y < 10 ? 1 : -1;
        path(
          c,
          [
            [x + sx * 22, y],
            [x + sx * 6, y],
            [x, y + sy * 6],
            [x, y + sy * 17],
          ],
          t.edge,
          2,
        );
      }
  }
}
function title(c, w, t, preset, zh, en, focus) {
  const h = 41;
  if (preset === 'panorama') {
    path(
      c,
      [
        [13, h],
        [w * 0.42, h],
        [w * 0.45, h - 6],
        [w - 14, h - 6],
      ],
      t.grid,
      2,
    );
    rect(c, 14, 13, 4, 17, t.edge);
  } else {
    path(
      c,
      [
        [11, 11],
        [11, 35],
        [29, 35],
      ],
      t.accent,
      2.5,
    );
    rule(c, 19, h - 1, w - 15, h - 1, t.grid);
  }
  text(c, zh, 25, 31, preset === 'linear' ? 28 : 23, t.ink);
  text(c, focus || en, w - 18, 29, focus ? 19 : 15, focus ? t.mark : t.dim, {
    align: 'right',
    number: !focus,
  });
}
function valuePair(c, label, value, x, y, t, preset, max = 198) {
  const large = preset === 'linear';
  text(c, label, x, y, large ? 29 : 21, t.dim);
  text(c, value, x, y + (large ? 62 : 45), large ? 59 : 43, t.ink, { number: true, max });
}
function readRow(c, label, value, x, y, w, t, accent = t.ink) {
  text(c, label, x, y, 21, t.dim);
  text(c, value, x + w, y + 1, 25, accent, { number: true, align: 'right', max: w * 0.61 });
}
function compass(c, cx, cy, r, t, v) {
  arc(c, cx, cy, r, 0, full, t.edge);
  arc(c, cx, cy, r * 0.75, 0, full, t.grid, 1);
  arc(c, cx, cy, r * 0.4, 0, full, t.grid, 1);
  wheelTicks(c, cx, cy, r - 2, 0, full, 36, t);
  rule(c, cx - r + 8, cy, cx + r - 8, cy, t.grid, 1);
  rule(c, cx, cy - r + 7, cx, cy + r - 7, t.grid, 1);
  path(
    c,
    [
      [cx - 6, cy - 2],
      [cx, cy - 12],
      [cx + 6, cy - 2],
    ],
    t.edge,
    3,
  );
  const planar = Math.hypot(v.x, v.z);
  if (planar > 0.015) {
    const dx = v.x / planar,
      dy = v.z / planar;
    const px = cx + dx * (r - 16),
      py = cy + dy * (r - 16);
    rule(c, cx, cy, px, py, t.accent, 4);
    path(
      c,
      [
        [px, py],
        [px - dx * 13 - dy * 6, py - dy * 13 + dx * 6],
        [px - dx * 13 + dy * 6, py - dy * 13 - dx * 6],
      ],
      t.accent,
      1,
      true,
    );
  } else arc(c, cx, cy, 4, 0, full, t.accent, 2);
}
function tape(c, x, y, w, h, value, t, minimum = -Infinity) {
  const step = Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.max(5, Math.abs(value)))) - 1) * 5);
  const center = y + h / 2;
  for (let k = Math.floor(value / step) - 4; k <= Math.ceil(value / step) + 4; k++) {
    if (k * step < minimum) continue;
    const yy = center - ((k * step - value) * h) / (step * 6);
    if (yy < y + 4 || yy > y + h - 2) continue;
    const major = k % 2 === 0;
    rule(c, x, yy, x + (major ? 20 : 10), yy, major ? t.edge : t.grid, 2);
    if (major) text(c, String(k * step), x + 25, yy + 5, 17, t.dim, { number: true });
  }
  path(
    c,
    [
      [x, center - 6],
      [x + 7, center],
      [x, center + 6],
    ],
    t.mark,
    1,
    true,
  );
  rule(c, x + 53, center, x + w, center, t.mark, 2);
}
function navigation(c, f, i, info, p, t, focus) {
  const speed = info.speed ?? f.velocity.length(),
    closure = info.closing ?? 0;
  velocity.copy(f.velocity).applyQuaternion(inverse.copy(f.orientation).invert());
  title(c, 900, t, p, '航行监视', 'NAVIGATION', focus);
  if (p === 'panorama') {
    compass(c, 134, 169, 89, t, velocity);
    text(c, '漂移方位  /  俯视', 134, 297, 21, t.dim, { align: 'center' });
    for (const x of [261, 578]) rule(c, x, 70, x, 263, t.grid);
    valuePair(c, '对站速度 · m/s', val(speed), 286, 99, t, p, 250);
    valuePair(c, info.drill ? '对手距离' : '信标距离', inMeters(info.range), 601, 99, t, p, 248);
    readRow(c, '接近速度', signed(closure) + ' m/s', 285, 205, 266, t, t.accent);
    readRow(c, '加速度', val(info.accel) + ' m/s²', 600, 205, 269, t);
    rule(c, 283, 226, 868, 226, t.grid);
  } else {
    tape(c, 26, 72, 88, 160, speed, t, 0);
    tape(c, 480, 72, 84, 160, closure, t);
    valuePair(c, '对站速度 · m/s', val(speed), 133, 98, t, p, 275);
    valuePair(c, '接近速度 · m/s', signed(closure), 583, 98, t, p, 275);
    readRow(c, info.drill ? '对手距离' : '信标距离', inMeters(info.range), 124, 222, 279, t, t.accent);
    const change = speed > 0.02 ? f.velocity.dot(f.acceleration) / speed : NaN;
    readRow(c, '速率变化', signed(change) + ' m/s²', 541, 222, 304, t);
    rule(c, 437, 58, 437, 256, t.grid, 2);
  }
  const x = p === 'panorama' ? 283 : 26,
    y = 291;
  if (focus) {
    rect(c, 15, 276, 870, 44, t.well);
    rule(c, 19, 276, 880, 276, t.grid);
    text(c, '机体轴速 · m/s', 29, 308, 21, t.mark);
    [
      ['右', velocity.x],
      ['上', velocity.y],
      ['前', -velocity.z],
    ].forEach(([k, n], j) => {
      text(c, k + ' ' + signed(n), 232 + j * 211, 307, 25, t.ink, { number: true });
    });
  } else {
    text(c, info.targetName || '—', x, y, 25, t.mark);
    text(c, '相对标速 ' + val(info.relativeSpeed) + ' m/s', 864, y, 22, t.dim, {
      align: 'right',
      number: true,
    });
  }
}
function actuator(c, f, i, info, p, t, focus) {
  title(c, 450, t, p, focus ? '喷口分配' : '机动出力', 'PROPULSION', focus);
  const banks = f.nozzles || [];
  if (focus) {
    const active = banks.filter((j) => j.level > 0.001);
    for (let k = 0; k < bankLabels.length; k++) {
      const [key, zh] = bankLabels[k],
        bank = banks.filter((j) => j.bank === key);
      const sum = bank.reduce((v, j) => v + j.force, 0);
      const y = 68 + k * 40;
      text(c, zh, 19, y + 6, 21, t.dim);
      const step = 194 / Math.max(1, bank.length);
      bank.forEach((j, idx) => {
        const x = 83 + idx * step,
          w = Math.max(3, step - 4);
        frame(c, x, y - 10, w, 16, t.grid, 2);
        if (j.level > 0.001)
          rect(c, x + 2, y - 8, Math.max(2, (w - 4) * j.level), 12, k === 0 ? t.accent : t.mark);
      });
      text(c, val(sum / 1000, 1) + ' kN', 425, y + 7, 22, t.ink, { align: 'right', number: true });
    }
    rule(c, 18, 206, 429, 206, t.grid);
    const highest = active.reduce((best, j) => (!best || j.force > best.force ? j : best), null);
    text(c, highest ? '最大出力 · ' + highest.label : '点火喷口', 20, 236, 20, t.dim, { max: 298 });
    text(c, active.length + ' / ' + banks.length, 426, 237, 24, t.accent, {
      align: 'right',
      number: true,
    });
    return;
  }
  const channels = [
    ['肢体', f.ambacLevel, t.accent],
    ['姿控', f.jetLevel, t.mark],
    ['推进', f.thrustLevel, t.ink],
  ];
  if (p === 'linear') {
    const totalLevel = (kind) => {
      const ports = banks.filter((port) => port.kind === kind);
      const limit = ports.reduce((sum, port) => sum + port.capacity, 0);
      return limit ? ports.reduce((sum, port) => sum + port.force, 0) / limit : 0;
    };
    const active = banks.filter((port) => port.level > 0.001).length;
    const readings = [
      ['主推', totalLevel('main'), t.accent],
      ['姿控', totalLevel('rcs'), t.mark],
      ['点火', banks.length ? active / banks.length : 0, t.ink],
    ];
    readings.forEach(([label, level, color], k) => {
      const x = 23 + k * 143;
      text(c, label, x, 81, 29, t.dim);
      text(c, k === 2 ? String(active) : Math.round(level * 100) + '%', x, 137, 45, color, {
        number: true,
        max: 125,
      });
      meter(c, x, 153, 112, 17, level, t, color, 9);
    });
  } else {
    channels.forEach(([l, n, col], k) => {
      const y = 76 + 42 * k;
      text(c, l, 23, y + 7, 22, t.dim);
      meter(c, 93, y - 9, 242, 15, n, t, col, 21);
      text(c, Math.round(n * 100) + '%', 430, y + 7, 23, col, { align: 'right', number: true });
    });
  }
  rule(c, 18, 202, 432, 202, t.grid);
  text(
    c,
    i.brake ? '反推制动' : i.boost ? '高推力' : '常规推进',
    21,
    236,
    23,
    i.brake || i.boost ? t.mark : t.dim,
  );
  text(c, '实际输出', 428, 236, 18, t.dim, { align: 'right' });
}
function limbDiagram(c, f, cx, cy, scale, t) {
  const at = (v) => [cx + (v.x - 0.32 * v.z) * scale, cy - (v.y - 0.12 * v.z) * scale];
  function plate(points, col) {
    path(
      c,
      points.map(([x, y]) => [cx + x * scale, cy + y * scale]),
      col,
      1,
      true,
    );
  }
  plate(
    [
      [-0.55, -4.6],
      [0.5, -4.6],
      [0.64, -3.75],
      [-0.4, -3.55],
    ],
    t.edge,
  );
  plate(
    [
      [-2.12, -2.95],
      [1.85, -3],
      [1.37, -0.72],
      [0.8, -0.15],
      [-1, -0.2],
      [-1.78, -0.87],
    ],
    t.edge,
  );
  plate(
    [
      [-1.2, 0.1],
      [1.14, 0.1],
      [1.42, 1.76],
      [-1.2, 1.76],
    ],
    t.grid,
  );
  rule(c, cx - 1.18 * scale, cy - 2.1 * scale, cx + 0.99 * scale, cy - 2.1 * scale, t.accent, 2);
  for (const n of limbKeys) {
    const limb = f.body?.limbs[n];
    if (!limb) continue;
    const pivot = at(limb.pivot),
      center = at(limb.parts[0].pos),
      end = at(limb.endpoint);
    const mid = [center[0] * 2 - pivot[0], center[1] * 2 - pivot[1]];
    path(c, [pivot, mid], t.edge, Math.max(4, scale * 0.62));
    path(c, [mid, end], t.accent, Math.max(3, scale * 0.35));
    arc(c, mid[0], mid[1], scale * 0.24, 0, full, t.ink, 2);
  }
}
function limb(c, f, i, info, p, t, focus) {
  title(c, 450, t, p, focus ? '关节诊断' : '机体姿态', 'AIRFRAME', focus);
  const rate = degrees(f.angularVelocity.length());
  if (focus) {
    limbKeys.forEach((n, k) => {
      const y = 73 + k * 39,
        angle = limbAngle(f, n);
      text(c, limbLabels[k], 18, y, 22, t.dim);
      meter(c, 91, y - 15, 218, 13, angle / 180, t, k < 2 ? t.accent : t.edge, 18);
      text(c, Math.round(angle) + '°', 426, y, 24, t.ink, { number: true, align: 'right' });
    });
    text(c, grip(f, i), 19, 236, 21, t.mark);
    text(c, '转速 ' + val(rate) + ' °/s', 431, 236, 22, t.ink, { align: 'right', number: true });
    return;
  }
  if (p === 'panorama') {
    arc(c, 89, 132, 72, 0, full, t.grid);
    wheelTicks(c, 89, 132, 68, 0, full, 24, t, 4);
  } else {
    rule(c, 25, 67, 25, 221, t.edge, 2);
    for (let k = 0; k < 6; k++) rule(c, 25, 71 + k * 27, 33 + (k % 2) * 8, 71 + k * 27, t.edge);
  }
  limbDiagram(c, f, 89, 116, 12, t);
  rule(c, 175, 61, 175, 224, t.grid);
  text(c, modes[f.mode] || f.mode, 194, 92, 28, t.accent);
  text(c, grip(f, i), 194, 142, 25, t.ink);
  text(c, '转速 ' + val(rate) + ' °/s', 194, 204, 22, t.dim, { number: true });
}
function fire(c, f, i, info, p, t, focus) {
  const pulse = info.weaponLabel !== '测距仪',
    err = degrees(f.aimDirection.angleTo(f.weaponDirection));
  const titleText = focus ? '指向诊断' : pulse ? '训练脉冲' : '测距仪';
  const top = focus
    ? '实际偏差  ' + val(err) + '°'
    : pulse
      ? '已发射  ' + (info.shotCount || 0)
      : '设备回波';
  const lower = focus && pulse
    ? '发射 ' + (info.shotCount || 0) + '  /  命中 ' + (info.hits || 0)
    : '最近测距  ' + inMeters(info.lastRange);
  if (p === 'panorama') {
    arc(c, 58, 58, 36, 0, full, t.edge, 2);
    arc(c, 58, 58, 22, 0, full, t.grid, 2);
    rule(c, 28, 58, 48, 58, t.accent);
    rule(c, 68, 58, 89, 58, t.accent);
    rule(c, 58, 27, 58, 47, t.accent);
  } else {
    for (let k = 0; k < 8; k++) rule(c, 24, 23 + k * 10, k % 2 ? 38 : 50, 23 + k * 10, t.edge, 2);
    path(
      c,
      [
        [51, 53],
        [62, 59],
        [51, 65],
      ],
      t.mark,
      1,
      true,
    );
  }
  const x = p === 'panorama' ? 108 : 76;
  text(c, titleText, x, 51, 30, t.ink);
  text(c, focus || (pulse ? 'PULSE' : 'RANGE'), x, 85, 20, focus ? t.mark : t.accent, {
    number: !focus,
  });
  rule(c, 258, 19, 258, 96, t.grid, 2);
  text(c, top, 279, 49, 25, t.dim);
  text(c, lower, 279, 89, 22, t.ink, { max: 320 });
  if (pulse && !focus) {
    text(c, '命中', 678, 43, 19, t.dim, { align: 'right' });
    text(c, info.hits || 0, 678, 89, 38, t.mark, { align: 'right', number: true });
  }
}

const painters = { navigation, actuator, limb, fire };
export function paintInstrument(ctx, key, flight, input, info) {
  const palette=displayThemes[info.preset] || displayThemes.panorama;
  if(key==='navigation' && showsFormation(info)) return paintFormation(ctx,info,palette);
  if(key==='fire' && info.armament) return paintWeaponStrip(ctx,info,palette);
  if (info.preset === 'analog') return paintRetroInstrument(ctx, key, flight, input, info);
  const preset = displayThemes[info.preset] ? info.preset : 'panorama',
    t = displayThemes[preset];
  const attention = limit(info.attention?.[key] || 0, 0, 1);
  const { width, height } = ctx.canvas;
  ctx.save();
  fillScreen(ctx, width, height, preset, t);
  const focus = info.pinnedPanel === key ? '已保持' : attention >= 0.48 ? 'R 保持' : '';
  painters[key](ctx, flight, input, info, preset, t, focus);
  if (attention > 0.01) {
    ctx.globalAlpha = attention * 0.8;
    rule(ctx, 15, height - 6, width - 15, height - 6, t.accent, 2.5);
  }
  ctx.restore();
}
