import { Box3, Vector3 } from 'three';

// Hidden plumes and stowed equipment do not count toward the visible dimensions.
export function visibleModelBounds(root) {
  const bounds = new Box3(), point = new Vector3();
  root.updateWorldMatrix(true, true);
  root.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const vertices = mesh.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++)
      bounds.expandByPoint(point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld));
  });
  return bounds;
}
