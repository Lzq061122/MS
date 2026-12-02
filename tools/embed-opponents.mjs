import { ENEMIES } from '../src/enemyMotion.js';
import { writeEmbeddedModels } from './embed-blender.mjs';

export async function embedOpponents() {
  const files = Object.fromEntries(Object.entries(ENEMIES).map(([id, unit]) =>
    [id, 'assets/Blender资产/对练机体/' + unit.name + '.glb']));
  await writeEmbeddedModels('src/generated/enemyBlender.js', files);
}
