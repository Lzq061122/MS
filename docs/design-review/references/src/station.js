import * as THREE from 'three';

// Static modules share a draw call for every repeated geometry/material pair.
export function createStation() {
  const root = new THREE.Group();
  root.position.set(60, 18, -151);
  root.rotation.set(-0.16, -0.79, 0.13);

  const structural = new THREE.MeshStandardMaterial({
    color: 0x657584,
    roughness: 0.77,
    metalness: 0.36,
  });
  const shell = new THREE.MeshStandardMaterial({ color: 0xc1c8c5, roughness: 0.75, metalness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x36414d, roughness: 0.9, metalness: 0.32 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xb27550, roughness: 0.63, metalness: 0.34 });
  const cell = new THREE.MeshStandardMaterial({
    color: 0x273856,
    emissive: 0x061526,
    roughness: 0.55,
    metalness: 0.38,
  });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffb775 });
  const ice = new THREE.MeshBasicMaterial({ color: 0xc1f2ff });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const drum = new THREE.CylinderGeometry(1, 1, 1, 16);
  const ring = new THREE.TorusGeometry(16, 1.24, 6, 72);
  const rim = new THREE.TorusGeometry(16, 0.24, 5, 72);
  const rotation = new THREE.Quaternion();
  const upright = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const batches = new Map();

  function add(shape, material, x, y, z, sx, sy, sz, q) {
    const key = shape.uuid + material.uuid;
    if (!batches.has(key)) batches.set(key, { shape, material, matrices: [] });
    const matrix = new THREE.Matrix4().compose(
      pos.set(x, y, z),
      q || rotation.identity(),
      scale.set(sx, sy, sz),
    );
    batches.get(key).matrices.push(matrix);
  }
  function block(mat, x, y, z, w, h, d) {
    add(box, mat, x, y, z, w, h, d);
  }
  function strut(mat, a, b, r) {
    direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const length = direction.length();
    rotation.setFromUnitVectors(upright, direction.normalize());
    add(drum, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, length, r, rotation);
  }
  function module(z, radius, length) {
    const joint = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    add(drum, shell, 0, 0, z, radius, length, radius, joint);
    for (const dz of [-0.47, -0.32, 0.32, 0.47]) {
      add(
        drum,
        dz === -0.32 ? copper : structural,
        0,
        0,
        z + dz * length,
        radius * 1.045,
        0.56,
        radius * 1.045,
        joint,
      );
    }
    for (let angle = 0; angle < Math.PI * 2 - 0.01; angle += Math.PI / 4) {
      const x = Math.cos(angle) * (radius - 0.12);
      const y = Math.sin(angle) * (radius - 0.12);
      strut(dark, [x, y, z - length * 0.4], [x, y, z + length * 0.4], 0.22);
    }
  }

  // The service spine and its docking collars are longitudinal. The habitable
  // ring, radiator banks and photovoltaic wings each have a distinct silhouette.
  block(dark, 0, 0, -2, 4, 4, 94);
  for (const [z, radius, length] of [
    [-43, 4.2, 17],
    [-23, 5.4, 17],
    [1, 5.1, 23],
    [24, 6.4, 18],
    [42, 4.2, 12],
  ]) {
    module(z, radius, length);
  }
  for (const z of [-1.7, 1.7]) {
    add(ring, shell, 0, 0, z, 1, 1, 1);
    add(rim, copper, 0, 0, z * 1.65, 1, 1, 1);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const x = 16 * Math.cos(a);
    const y = 16 * Math.sin(a);
    strut(structural, [x, y, -2.7], [x, y, 2.7], 0.78);
    block(i % 4 === 0 ? amber : ice, x, y, 2.87, 0.56, 0.43, 0.32);
    if (i % 2 === 0) {
      strut(structural, [0.27 * x, 0.27 * y, 5], [x, y, 0.8], 0.53);
      strut(dark, [0.3 * x, 0.3 * y, -4.4], [x, y, -0.8], 0.31);
    }
  }

  for (const side of [-1, 1]) {
    for (let segment = 0; segment < 7; segment++) {
      const x1 = side * (4 + segment * 5);
      const x2 = x1 + side * 5;
      const z0 = -25;
      for (const h of [0, 2.2]) {
        strut(shell, [x1, h, z0], [x2, h, z0], 0.24);
        strut(structural, [x1, h, z0 - 2], [x2, h, z0 - 2], 0.18);
      }
      strut(copper, [x1, 0, z0], [x2, 2.2, z0], 0.18);
      strut(structural, [x2, 2.2, z0], [x2, 0, z0 - 2], 0.18);
    }
    for (const x0 of [14, 24, 34]) {
      const x = side * x0;
      for (const wing of [-1, 1]) {
        const angle = wing * 0.2;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle);
        const y = 1.0 + wing * 8;
        const z = -26 + Math.sin(angle) * 8 * wing;
        add(box, structural, x, y, z, 9.5, 14.8, 0.42, q);
        for (let col = 0; col < 3; col++) {
          for (let row = 0; row < 5; row++) {
            const offY = (row - 2) * 2.83;
            for (const face of [-1, 1]) {
              add(
                box,
                cell,
                x + (col - 1) * 3.04,
                y + Math.cos(angle) * offY,
                z + Math.sin(angle) * offY + face * 0.24,
                2.91,
                2.69,
                0.09,
                q,
              );
            }
          }
        }
        if (x0 === 34) block(ice, x + side * 4.65, y + wing * 6.92, z, 0.35, 0.38, 0.49);
      }
    }
    block(structural, side * 7, -3, 25, 7.5, 3.3, 13.0);
    for (let i = 0; i < 7; i++) {
      block(i === 0 ? copper : shell, side * 9.1, -4.35, 19 + i * 1.75, 6.0, 0.57, 1.05);
      if (i % 2 === 0) block(ice, side * 7.25, -0.94, 20 + i * 1.5, 0.86, 0.14, 0.55);
    }
    // These raised ducts bridge the seams between the fore pressure sections.
    for (const offset of [0, 1.0]) {
      const x = side * (4.15 + offset);
      strut(copper, [x, 3.62, 12], [x, 3.62, 32], 0.21);
      strut(copper, [x, 3.62, 32], [x, 1.45, 35], 0.21);
      strut(structural, [x, 1.45, 35], [x, 1.45, 42], 0.22);
      for (const z of [14, 19, 25, 31]) block(dark, x, 3.63, z, 0.65, 0.63, 0.48);
    }
  }
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  // A service gantry, its cantilever braces, and separate insulated cargo
  // canisters break up the spine. Their docking-side ends are visible on approach.
  for (const z of [16, 28]) {
    strut(shell, [-4, 3.2, z], [-15, 5.4, z], 0.56);
    strut(structural, [-5, -2.7, z], [-15, 4.9, z], 0.37);
    strut(structural, [-5, 3, z + 2], [-13, 5.1, z], 0.3);
  }
  strut(dark, [-14.6, 5.3, 12], [-14.6, 5.3, 32], 0.88);
  for (const z of [14, 23]) {
    add(drum, copper, -15.6, 5.25, z, 2.15, 7.45, 2.15, q);
    for (const dz of [-3.1, 2.93]) add(drum, structural, -15.6, 5.25, z + dz, 2.23, 0.58, 2.23, q);
    add(drum, shell, -15.6, 5.25, z + 3.79, 1.68, 0.18, 1.68, q);
  }
  for (let i = 0; i < 4; i++) {
    block(dark, -4.6, 2.1, 34.5 + i * 2.6, 1.75, 2.8, 2.15);
    block(shell, -5.46, 2.04, 34.5 + i * 2.6, 0.38, 2.28, 1.74);
  }
  add(drum, dark, 0, 0, 48.24, 3.56, 0.42, 3.56, q);
  add(drum, structural, 0, 0, 48.55, 2.42, 0.42, 2.42, q);
  add(drum, dark, 0, 0, 48.84, 1.89, 0.45, 1.89, q);
  block(amber, -2.8, 0, 48.68, 0.32, 0.85, 0.29);
  block(amber, 2.8, 0, 48.68, 0.32, 0.85, 0.29);
  for (const side of [-1, 1]) {
    block(shell, side * 0.8, 0, 49.12, 1.33, 2.37, 0.12);
    block(copper, side * 0.86, -0.25, 49.21, 0.15, 1.55, 0.08);
  }
  // Paired antenna feeds and the radiator frame use separate booms.
  strut(structural, [0.8, 4, 37], [0.8, 15, 37], 0.28);
  strut(dark, [0.8, 13, 37], [0.8, 18, 37], 0.11);
  block(amber, 0.8, 18.1, 37, 0.34, 0.45, 0.34);
  strut(structural, [4.8, 2.6, 18], [8, 10, 15], 0.22);
  strut(shell, [8, 10, 15], [13, 10, 15], 0.2);
  block(dark, 12.4, 10.8, 15, 2.75, 1.0, 2.15);
  for (const x of [11.5, 12.4, 13.3]) strut(structural, [x, 11, 15], [x, 13.2, 15], 0.1);

  for (const { shape, material, matrices } of batches.values()) {
    const mesh = new THREE.InstancedMesh(shape, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  return root;
}
