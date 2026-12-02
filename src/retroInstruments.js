import * as THREE from 'three';

const inks = {
  black: '#182019',
  letters: '#e0e0c8',
  paper: '#d5c7a6',
  dull: '#789b73',
  green: '#bded9c',
  phosphor: '#8fd17f',
  amber: '#ffd08a',
  tube: '#10271c',
};
const mono = '"Consolas","Microsoft YaHei UI",monospace',
  face = '"Microsoft YaHei UI","Segoe UI",sans-serif';
const pi = Math.PI,
  rad = THREE.MathUtils.radToDeg;
const inverse = new THREE.Quaternion(),
  localSpeed = new THREE.Vector3();
const banks = [
  ['main', '主推'],
  ['lateral', '横向'],
  ['vertical', '垂向'],
  ['axial', '轴向'],
];
const joints = [
  ['leftArm', '左肩'],
  ['rightArm', '右肩'],
  ['leftLeg', '左髋'],
  ['rightLeg', '右髋'],
];
const modeName = { TRACK: '手臂指向', FOLLOW: '机身跟转', ALIGN: '主动对正', HOLD: '姿态保持' };
export const retroResolution = {
  navigation: [680, 326],
  actuator: [320, 332],
  limb: [460, 278],
  fire: [440, 138],
};

function txt(c, s, x, y, size, col = inks.letters, opt = {}) {
  c.font = (opt.number ? 600 : 700) + ' ' + size + 'px ' + (opt.number ? mono : face);
  c.fillStyle = col;
  c.textAlign = opt.align || 'left';
  c.fillText(String(s), x, y, opt.max || 999);
}
function rect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function ln(c, x1, y1, x2, y2, col, width = 1) {
  c.strokeStyle = col;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}
function circle(c, x, y, r, col, width = 2, filled = false) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * pi);
  if (filled) {
    c.fillStyle = col;
    c.fill();
  } else {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
}
function tag(c, s, x, y, w) {
  rect(c, x, y, w, 23, inks.black);
  txt(c, s, x + 4, y + 17, 14, inks.letters, { max: w - 8, number: true });
}
function number(n, d = 1) {
  return Number.isFinite(n) ? n.toFixed(d) : '—';
}
function signed(n, d = 1) {
  return Number.isFinite(n) ? (n > 0 ? '+' : '') + n.toFixed(d) : '—';
}
function distance(n) {
  return Number.isFinite(n) ? (n >= 1000 ? (n / 1000).toFixed(2) + ' km' : n.toFixed(0) + ' m') : '—';
}
function bevel(c, x, y, w, h) {
  rect(c, x - 4, y - 4, w + 8, h + 8, '#80907d');
  rect(c, x - 2, y - 2, w + 4, h + 4, '#15231a');
  ln(c, x - 4, y + h + 4, x + w + 4, y + h + 4, '#c2c3a5', 2);
}
function metal(c, w, h) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#697463');
  g.addColorStop(0.47, '#414e45');
  g.addColorStop(1, '#566153');
  rect(c, 0, 0, w, h, g);
  for (let y = 4; y < h; y += 12) ln(c, 1, y, w - 1, y, 'rgba(229,224,182,.028)');
  for (const x of [6, w - 6])
    for (const y of [6, h - 6]) {
      circle(c, x, y, 2.5, '#263327', 1, true);
      ln(c, x - 1.6, y + 0.4, x + 1.6, y - 0.4, '#abb29c');
    }
}
function tube(c, x, y, w, h) {
  bevel(c, x, y, w, h);
  const g = c.createRadialGradient(x + w * 0.48, y + h * 0.44, 2, x + w * 0.48, y + h * 0.44, w * 0.66);
  g.addColorStop(0, '#243d29');
  g.addColorStop(0.64, '#11271d');
  g.addColorStop(1, '#08160f');
  rect(c, x, y, w, h, g);
}
function scan(c, x, y, w, h) {
  for (let n = 0; n < h; n += 4) rect(c, x, y + n, w, 0.8, 'rgba(4,19,12,.105)');
}
function title(c, label, focus, w) {
  txt(c, label, 13, 27, 20, inks.letters);
  if (focus) txt(c, focus, w - 13, 26, 17, inks.amber, { align: 'right' });
}
function signalRows(c, rows, x, y, w, spacing, tint = inks.phosphor) {
  rows.forEach(([label, value], k) => {
    const yy = y + k * spacing;
    txt(c, label, x, yy, 20, inks.dull);
    txt(c, value, x + w, yy + 1, 25, tint, { number: true, align: 'right', max: w * 0.63 });
    ln(c, x, yy + 9, x + w, yy + 9, '#38533b');
  });
}
function drawNav(c, f, info, focus) {
  const w = 680,
    h = 326;
  metal(c, w, h);
  title(c, '惯性导航', focus, w);
  if (!focus) tag(c, 'INERTIAL NAV', w - 150, 8, 133);
  tube(c, 13, 42, 654, 268);
  localSpeed.copy(f.velocity).applyQuaternion(inverse.copy(f.orientation).invert());
  const cx = 132,
    cy = 167,
    r = 97;
  for (const ratio of [0.31, 0.62, 0.93]) circle(c, cx, cy, r * ratio, '#416a48', 1.4);
  for (let k = 0; k < 36; k++) {
    const a = (k * pi) / 18,
      major = k % 3 === 0;
    ln(
      c,
      cx + Math.sin(a) * (r - (major ? 9 : 4)),
      cy - Math.cos(a) * (r - (major ? 9 : 4)),
      cx + Math.sin(a) * r,
      cy - Math.cos(a) * r,
      major ? '#92b67b' : '#47694b',
      major ? 2 : 1,
    );
  }
  ln(c, cx - r, cy, cx + r, cy, '#47664a');
  ln(c, cx, cy - r, cx, cy + r, '#47664a');
  const v = Math.hypot(localSpeed.x, localSpeed.z);
  if (v > 0.02) {
    const ex = cx + (localSpeed.x / v) * (r - 14),
      ey = cy + (localSpeed.z / v) * (r - 14);
    ln(c, cx, cy, ex, ey, inks.green, 3.4);
    circle(c, ex, ey, 4.2, inks.green, 2);
  } else circle(c, cx, cy, 3.5, inks.green, 2, true);
  txt(c, '前', cx, 65, 15, inks.phosphor, { align: 'center' });
  txt(c, '右', 234, cy + 6, 14, inks.phosphor, { align: 'center' });
  txt(c, '漂移 / 俯视', cx, 291, 19, inks.phosphor, { align: 'center' });
  ln(c, 250, 57, 250, 295, '#5e815b', 2);
  txt(c, info.targetName || '—', 269, 83, 21, inks.phosphor);
  if (focus) {
    txt(c, '机体系分量  m/s', 269, 120, 20, inks.green);
    signalRows(
      c,
      [
        ['向前', signed(-localSpeed.z)],
        ['向右', signed(localSpeed.x)],
        ['向上', signed(localSpeed.y)],
      ],
      269,
      160,
      374,
      49,
    );
  } else {
    const speed = info.speed ?? f.velocity.length();
    const speedChange = speed > 0.02 ? f.velocity.dot(f.acceleration) / speed : null;
    txt(c, '站速  m/s', 269, 117, 20, inks.dull);
    txt(c, number(speed), 267, 162, 53, inks.green, { number: true, max: 360 });
    signalRows(
      c,
      [
        ['距离', distance(info.range)],
        ['接近', signed(info.closing) + ' m/s'],
        ['速率变化', signed(speedChange) + ' m/s²'],
      ],
      269,
      197,
      374,
      42,
    );
  }
  scan(c, 13, 42, 654, 268);
}
function gauge(c, x, y, w, h, level) {
  bevel(c, x, y, w, h);
  rect(c, x, y, w, h, inks.paper);
  const cx = x + w / 2,
    cy = y + h * 0.99,
    r = w * 0.435,
    min = pi * 1.17,
    max = pi * 1.83;
  for (let j = 0; j <= 20; j++) {
    const a = min + ((max - min) * j) / 20,
      major = j % 5 === 0;
    ln(
      c,
      cx + Math.cos(a) * (r - (major ? 13 : 7)),
      cy + Math.sin(a) * (r - (major ? 13 : 7)),
      cx + Math.cos(a) * r,
      cy + Math.sin(a) * r,
      '#41473a',
      major ? 2 : 1,
    );
    if (major)
      txt(c, j * 5, cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24) + 4, 13, '#394438', {
        number: true,
        align: 'center',
      });
  }
  const angle = min + (max - min) * THREE.MathUtils.clamp(level, 0, 1);
  ln(c, cx, cy, cx + Math.cos(angle) * (r - 4), cy + Math.sin(angle) * (r - 4), '#ac5538', 3.2);
  circle(c, cx, cy, 5, '#484a3c', 1, true);
  txt(c, '喷口峰值  %', x + 8, y + h - 9, 17, '#394337');
}
function cabinet(c, f, info, focus) {
  metal(c, 320, 332);
  title(c, '推进分配', focus, 320);
  const jets = f.nozzles || [];
  if (!focus) {
    const peak = jets.reduce((max, j) => Math.max(max, j.level), 0);
    const total = jets.reduce((sum, j) => sum + j.force, 0);
    const active = jets.filter((j) => j.level > 0.001).length;
    gauge(c, 16, 44, 288, 127, peak);
    const values = [
      ['喷力和  kN', number(total / 1000)],
      ['点火喷口', active + ' / ' + jets.length],
    ];
    values.forEach(([l, v], i) => {
      const x = 16 + i * 149;
      bevel(c, x, 192, 137, 49);
      rect(c, x, 192, 137, 49, inks.tube);
      txt(c, l, x + 8, 211, 15, inks.dull);
      txt(c, v, x + 125, 232, 24, inks.green, { number: true, align: 'right' });
    });
  } else {
    tube(c, 13, 44, 294, 201);
    banks.forEach(([bank, label], i) => {
      const set = jets.filter((j) => j.bank === bank),
        sum = set.reduce((s, j) => s + j.force, 0);
      const y = 78 + i * 43;
      txt(c, label, 23, y, 21, inks.dull);
      txt(c, number(sum / 1000) + ' kN', 292, y, 24, inks.green, { number: true, align: 'right' });
      set.forEach((j, k) => rect(c, 24 + k * 13, y + 7, 9, 4, j.level > 0.001 ? inks.green : '#3b5841'));
    });
    scan(c, 13, 44, 294, 201);
  }
  ln(c, 16, 264, 304, 264, '#26332d', 2);
  banks.forEach(([bank, l], k) => {
    const x = 24 + k * 74;
    txt(c, l, x + 25, 291, 16, inks.letters, { align: 'center' });
    // Each lens follows the state of its own bank, even with nearly cancelling
    // jets. The points represent outlets, not an inferred input direction.
    const lit = jets.some((j) => j.bank === bank && j.level > 0.001);
    bevel(c, x + 9, 300, 33, 12);
    rect(c, x + 9, 300, 33, 12, lit ? '#f0ba66' : '#6c5d43');
  });
}
function scopePose(c, f, x, y, s) {
  function pt(v) {
    return [x + (v.x - 0.33 * v.z) * s, y - (v.y - 0.16 * v.z) * s];
  }
  for (let row = -2; row < 5; row++)
    ln(c, x - s * 4.7, y + row * s * 1.5, x + s * 4.7, y + row * s * 1.5, '#2c4939');
  for (let col = -3; col < 4; col++)
    ln(c, x + col * s * 1.4, y - 3.9 * s, x + col * s * 1.4, y + 7.8 * s, '#2c4939');
  rect(c, x - 0.46 * s, y - 4.25 * s, s * 0.92, s * 0.82, inks.phosphor);
  rect(c, x - 0.25 * s, y - 3.48 * s, s * 0.5, s * 0.65, '#74976b');
  c.beginPath();
  c.moveTo(x - 1.9 * s, y - 2.9 * s);
  c.lineTo(x + 1.9 * s, y - 2.9 * s);
  c.lineTo(x + s, y + 0.14 * s);
  c.lineTo(x - s, y + 0.14 * s);
  c.closePath();
  c.strokeStyle = inks.phosphor;
  c.lineWidth = 2.2;
  c.stroke();
  ln(c, x - 1.21 * s, y - 2.12 * s, x + 1.21 * s, y - 2.12 * s, inks.green, 1.7);
  c.beginPath();
  c.moveTo(x - 0.77 * s, y + 0.18 * s);
  c.lineTo(x + 0.77 * s, y + 0.18 * s);
  c.lineTo(x + 1.46 * s, y + 1.85 * s);
  c.lineTo(x, y + 2.12 * s);
  c.lineTo(x - 1.46 * s, y + 1.85 * s);
  c.closePath();
  c.fillStyle = '#496848';
  c.fill();
  c.stroke();
  function segment(a, b, halfWidth, bright) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.max(0.01, Math.hypot(dx, dy));
    const nx = (-dy / len) * halfWidth,
      ny = (dx / len) * halfWidth;
    c.beginPath();
    c.moveTo(a[0] + nx, a[1] + ny);
    c.lineTo(b[0] + nx * 0.66, b[1] + ny * 0.66);
    c.lineTo(b[0] - nx * 0.66, b[1] - ny * 0.66);
    c.lineTo(a[0] - nx, a[1] - ny);
    c.closePath();
    c.fillStyle = bright ? '#54845c' : '#304e38';
    c.fill();
    c.strokeStyle = bright ? inks.green : inks.phosphor;
    c.lineWidth = 1.6;
    c.stroke();
  }
  for (const [name] of joints) {
    const l = f.body.limbs[name],
      pivot = pt(l.pivot),
      midpoint = pt(l.parts[0].pos),
      end = pt(l.endpoint);
    const mid = [2 * midpoint[0] - pivot[0], 2 * midpoint[1] - pivot[1]];
    const width = name.endsWith('Arm') ? s * 0.35 : s * 0.49,
      active = l.speed.length() > 0.05;
    segment(pivot, mid, width, active);
    segment(mid, end, width * 0.85, active);
    circle(c, ...mid, 2.6, inks.green);
  }
  const hand = pt(f.body.limbs.rightArm.endpoint),
    tip = pt(f.body.device.pos);
  segment(hand, [2 * tip[0] - hand[0], 2 * tip[1] - hand[1]], s * 0.22, false);
}
function diagnostic(c, f, i, info, focus) {
  metal(c, 460, 278);
  title(c, '姿态检查', focus, 460);
  if (!focus) tag(c, 'JOINT MONITOR', 310, 8, 136);
  tube(c, 13, 42, 434, 220);
  if (focus) {
    joints.forEach(([name, label], j) => {
      const row = j % 2,
        col = Math.floor(j / 2),
        x = 29 + col * 218,
        y = 80 + row * 70,
        limb = f.body.limbs[name];
      const deg = rad(2 * Math.acos(THREE.MathUtils.clamp(Math.abs(limb.rotation.w), 0, 1)));
      txt(c, label, x, y, 21, inks.dull);
      txt(c, Math.round(deg) + '°', x, y + 33, 31, inks.green, { number: true });
      ln(c, x, y + 43, x + 175, y + 43, '#3b5840');
    });
    txt(c, '机身角速', 30, 239, 18, inks.dull);
    txt(c, number(rad(f.angularVelocity.length())) + ' °/s', 423, 239, 25, inks.green, {
      align: 'right',
      number: true,
    });
  } else {
    scopePose(c, f, 105, 132, 12);
    ln(c, 198, 60, 198, 242, '#446249', 2);
    txt(c, modeName[f.mode] || f.mode, 217, 92, 25, inks.green);
    txt(c, f.gripEngaged ? '双手接合' : i.twoHand ? '接合中' : '单手持握', 217, 136, 23, inks.phosphor);
    txt(c, '机身角速  °/s', 217, 184, 16, inks.dull);
    txt(c, number(rad(f.angularVelocity.length())), 217, 231, 41, inks.green, { number: true });
  }
  scan(c, 13, 42, 434, 220);
}
function equipment(c, f, info, focus) {
  metal(c, 440, 138);
  const pulse = info.weaponLabel !== '测距仪';
  const label = pulse ? '发射 / 命中' : '最近回波';
  const reading = pulse ? (info.shotCount || 0) + ' / ' + (info.hits || 0) : distance(info.lastRange);
  title(c, pulse ? '训练脉冲' : '测距仪', focus, 440);
  tube(c, 14, 43, 412, 80);
  if (focus) {
    txt(c, '指向偏差', 26, 69, 16, inks.dull);
    txt(c, number(rad(f.aimDirection.angleTo(f.weaponDirection))) + '°', 26, 104, 32, inks.green, {
      number: true,
    });
    txt(c, label, 229, 69, 16, inks.dull);
    txt(c, reading, 229, 104, 30, inks.green, { number: true });
  } else {
    txt(c, label, 26, 72, 20, inks.dull);
    txt(c, reading, 409, 103, 38, inks.green, { number: true, align: 'right', max: 250 });
  }
  scan(c, 14, 43, 412, 80);
}

export function paintRetroInstrument(c, key, f, i, info) {
  const [w, h] = retroResolution[key],
    focus = info.pinnedPanel === key ? '已保持' : (info.attention?.[key] || 0) >= 0.48 ? 'R 保持' : '';
  c.save();
  c.scale(c.canvas.width / w, c.canvas.height / h);
  if (key === 'navigation') drawNav(c, f, info, focus);
  else if (key === 'actuator') cabinet(c, f, info, focus);
  else if (key === 'limb') diagnostic(c, f, i, info, focus);
  else equipment(c, f, info, focus);
  c.restore();
}
