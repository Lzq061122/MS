import * as THREE from 'three';

export function createHud(body) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 506;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  let width = 2.3,
    height = 0.91,
    depth = 1.25,
    centerY = 0.09;
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glass.position.set(0, centerY, -depth);
  glass.name = 'frontDisplay';
  body.add(glass);
  const local = new THREE.Vector3(),
    inverse = new THREE.Quaternion(),
    toTarget = new THREE.Vector3();
  const teal = '#a5f4de',
    white = '#def2e9',
    gold = '#ffca78',
    blue = '#8fd7ff';
  let elapsed = 1,
    lastVelocityMarker = null,
    markers = null;
  const chest = new THREE.Vector3();
  function project(direction) {
    local.copy(direction).applyQuaternion(inverse);
    const front = local.z < -0.001;
    const lens = depth / Math.max(0.0001, Math.abs(local.z));
    let x = local.x * lens,
      y = local.y * lens;
    const xmin = -width / 2 + 0.13,
      xmax = width / 2 - 0.13,
      ymin = centerY - height / 2 + 0.075,
      ymax = centerY + height / 2 - 0.075;
    const edge = !front || x < xmin || x > xmax || y < ymin || y > ymax;
    if (edge) {
      if (!front && Math.abs(x) + Math.abs(y) < 0.001) y = -1;
      const reach = Math.max(x >= 0 ? x / xmax : x / xmin, y >= 0 ? y / ymax : y / ymin, 0.000001);
      x /= reach;
      y /= reach;
    }
    return {
      x: (x / width + 0.5) * canvas.width,
      y: (0.5 - (y - centerY) / height) * canvas.height,
      edge,
      rear: !front,
    };
  }
  function path(points, color, line = 2, close = false) {
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
    ctx.stroke();
  }
  function circle(x, y, r, col, filled = false) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (filled) {
      ctx.fillStyle = col;
      ctx.fill();
    } else {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }
  function label(txt, x, y, color = white, size = 15, align = 'left') {
    ctx.font = '600 ' + size + 'px Consolas,"Microsoft YaHei",monospace';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(txt, x, y);
  }
  function update(dt, flight, info, target) {
    elapsed += dt;
    if (elapsed < 1 / 30) return;
    elapsed = 0;
    inverse.copy(flight.orientation).invert();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#062224';
    ctx.shadowBlur = 3;
    // This bearing is relative to the stationary training range; it requests
    // neither an automatic roll nor a new attitude.
    chest.set(0, 0, -1).applyQuaternion(flight.orientation);
    const heading = (THREE.MathUtils.radToDeg(Math.atan2(chest.x, -chest.z)) + 360) % 360;
    const base = Math.floor(heading / 5) * 5;
    for (let angle = base - 30; angle <= base + 30; angle += 5) {
      const x = 640 + (angle - heading) * 5.3,
        major = angle % 10 === 0;
      path(
        [
          [x, 63],
          [x, major ? 71 : 67],
        ],
        teal,
        1.2,
      );
      if (major) label(String((angle + 360) % 360).padStart(3, '0'), x, 55, teal, 13, 'center');
    }
    path(
      [
        [636, 79],
        [640, 73],
        [644, 79],
      ],
      gold,
      1.6,
    );
    const origin = { x: 640, y: (0.5 + centerY / height) * 506 },
      ox = origin.x,
      oy = origin.y;
    path(
      [
        [ox - 24, oy],
        [ox - 12, oy],
        [ox - 7, oy + 5],
      ],
      white,
    );
    path(
      [
        [ox + 7, oy + 5],
        [ox + 12, oy],
        [ox + 24, oy],
      ],
      white,
    );
    path(
      [
        [ox, oy - 16],
        [ox, oy - 10],
      ],
      white,
    );
    const tar = project(toTarget.copy(target.position).sub(flight.bodyOrigin).normalize());
    const radius = tar.edge ? 11 : 18;
    for (const [sx, sy] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ]) {
      const x = tar.x + sx * radius,
        y = tar.y + sy * radius;
      path(
        [
          [x - sx * 7, y],
          [x, y],
          [x, y - sy * 7],
        ],
        gold,
        2.8,
      );
    }
    const tx = THREE.MathUtils.clamp(tar.x + radius + 9, 80, 1110);
    const ty = THREE.MathUtils.clamp(tar.y + radius + 2, 60, 465);
    label((tar.rear ? '后方 · ' : '') + target.name, tx, ty, gold, 15);
    label(info.range.toFixed(0) + ' m', tx, ty + 17, gold, 14);
    const req = project(flight.aimDirection),
      weapon = project(info.weaponSight),
      goal = project(flight.bodyTarget);
    const gapDeg = THREE.MathUtils.radToDeg(flight.aimDirection.angleTo(flight.weaponDirection));
    const offscreenGapVisible =
      req.edge && weapon.edge && gapDeg >= 1 && Math.hypot(req.x - weapon.x, req.y - weapon.y) < 38;
    const remoteUnits = [];
    if (info.armament?.selected === 'funnels') {
      for (const unit of info.armament.units) {
        if (unit.phase === 'docked' || unit.phase === 'charging') continue;
        const point = project(toTarget.copy(unit.position).sub(flight.bodyOrigin));
        remoteUnits.push({ id: unit.id, ...point });
        if (point.edge) continue;
        const color = unit.link ? blue : gold;
        path([[point.x - 8, point.y - 6], [point.x, point.y - 11], [point.x + 8, point.y - 6]], color, 1.6);
        label(String(unit.id).padStart(2, '0'), point.x + 10, point.y - 7, color, 12);
      }
    }
    markers = { target: tar, weapon, requested: req, bodyTarget: goal, gapDeg, offscreenGapVisible, remoteUnits };
    circle(req.x, req.y, 10, white);
    circle(weapon.x, weapon.y, 3.5, gold, true);
    if (req.edge) {
      const note = offscreenGapVisible
        ? '指向差 ' + gapDeg.toFixed(0) + '°'
        : req.rear
          ? '指向 · 后方'
          : '指向 · 屏外';
      label(
        note,
        THREE.MathUtils.clamp(req.x, 112, 1168),
        req.y + (req.y > 415 ? -19 : 28),
        offscreenGapVisible ? gold : white,
        15,
        'center',
      );
    }
    if (Math.hypot(goal.x - ox, goal.y - oy) > 17) {
      path(
        [
          [goal.x - 7, goal.y],
          [goal.x, goal.y - 6],
          [goal.x + 7, goal.y],
        ],
        blue,
        2,
      );
    }
    lastVelocityMarker = null;
    if (info.speed > 0.05) {
      const p = project(flight.velocity);
      lastVelocityMarker = p;
      circle(p.x, p.y, 8, teal);
      path(
        [
          [p.x - 20, p.y],
          [p.x - 8, p.y],
        ],
        teal,
      );
      path(
        [
          [p.x + 8, p.y],
          [p.x + 20, p.y],
        ],
        teal,
      );
      path(
        [
          [p.x, p.y - 15],
          [p.x, p.y - 8],
        ],
        teal,
      );
      if (p.edge) label(p.rear ? '速度 · 后' : '速度', p.x, p.y - 20, teal, 14, 'center');
    }
    label('场区速度', 92, 82, teal, 14);
    label(info.speed.toFixed(1) + ' m/s', 92, 105, white, 20);
    const drill = info.drill;
    if (drill) {
      label('标记   我方 ' + drill.playerPoints + '  /  对手 ' + drill.enemyPoints, 92, 138, white, 17);
      if (drill.outcome) label(drill.outcome + '  ·  P 复位重赛', 640, 115, teal, 20, 'center');
      else if (drill.warning > 0) {
        const ink = '#ffbf88';
        label('对手读标', 640, 115, ink, 18, 'center');
        path([[600,126],[680,126]], '#594c48', 3);
        path([[600,126],[600+80*drill.warning,126]], ink, 3);
      }
    } else if(info.course) {
      const c=info.course;
      label(c.finished?'停泊完成':(c.stage+1)+'/3　'+c.goal,92,138,c.finished?teal:white,16);
      if(c.stage===2 && !c.finished) {
        label(c.holding>0?'停泊确认 '+Math.floor(c.holding*100)+'%':'泊位 8 m 内 · 速度 ≤ 2 m/s',92,157,teal,14);
      }
    }
    if(info.touching) label('机身接触',640,151,gold,16,'center');
    label('接近速度', 1188, 82, teal, 14, 'right');
    label(
      (info.closing > 0 ? '+' : '') + info.closing.toFixed(1) + ' m/s',
      1188,
      105,
      white,
      20,
      'right',
    );
    texture.needsUpdate = true;
  }
  return {
    update,
    setPreset(id) {
      const optical = id === 'analog';
      width = optical ? 1.71 : 2.3;
      height = optical ? .854 : .91;
      depth = optical ? 1.172 : 1.25;
      centerY = optical ? .174 : .09;
      glass.scale.set(width / 2.3, height / .91, 1);
      glass.position.set(0, centerY, -depth);
      elapsed = 1;
    },
    get velocityMarker() {
      return lastVelocityMarker;
    },
    get markers() {
      return markers;
    },
  };
}
