import { Vector3 } from 'three';

// Authoring coordinates use +Z forward. The flight frame is in metres about the pilot eye.
export const GULL_HEAD_HEIGHT = 18;
export const GULL_SCALE = GULL_HEAD_HEIGHT / 13.446999549865723;
export const GULL_EYE = [0, 10.47075479, 0.37845599];

export function gullVector([x, y, z]) {
  return new Vector3(x * GULL_SCALE, y * GULL_SCALE, -z * GULL_SCALE);
}

export function toGullFlight([x, y, z]) {
  return gullVector([x - GULL_EYE[0], y - GULL_EYE[1], z - GULL_EYE[2]]);
}
