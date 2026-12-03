import { Matrix4 } from 'three';
import { GULL_EYE, GULL_SCALE } from './gullFrame.js';

const head = /头|盔|面甲|眉|护窗|电路|芯片|感光|成像|传感器|出线接头|镜|线束|板侧螺钉|后段壳体锁钉|遮光|额|天线|防护窗|颊|颈|下颏|双瞳/;

function moduleFor(name) {
  const left = name.startsWith('左');
  const side = left ? 'port' : 'starboard';
  if (name === '胸部承力壳') return 'crewCell';
  if (head.test(name)) {
    if (/天线/.test(name)) return 'communicationsTab';
    if (/镜|护窗|传感器|感光|成像|遮光|图像|透明/.test(name)) return 'pairedRangefinder';
    if (/承力|电气|颈部/.test(name)) return 'sensorCarriage';
    return 'sensorHood';
  }
  if (/喷管|主推(耐热|深色|钟口)/.test(name)) return 'nozzle:main-' + (left ? 'L' : 'R');
  if (/主推(侧|匣|端面)/.test(name)) return side+'DriveCover';
  if (/背部护肩|背匣外缘|推进匣固定梁/.test(name)) return side+'DriveCassette';
  if (/肩座/.test(name)) return side+'ShoulderBridge';
  if (/锁骨/.test(name)) return side+'CollarPlate';
  if (/侧向|侧裙/.test(name)) return side+'FlankApron';
  if (/后裙/.test(name)) return side+'RearApron';
  if (/前裙|裙甲/.test(name)) return side+'HipApron';
  if (/颈/.test(name)) return 'sensorCarriage';
  if (/换热器|背部菱脊护板/.test(name)) return 'powerCassette';
  if (/背部中央机架/.test(name)) return 'dorsalFrame';
  if (/髋横梁|贯穿式双髋轴|下腰|窄腰|腰部中央|腰外/.test(name)) return 'pelvicCrossmember';
  if (/前中央护甲|后中央护甲|中央裙|前中裙/.test(name)) return 'frontKeel';
  if (/检修门|检修口|检修扳柄/.test(name)) return 'ventralAccessHatch';
  if (/下胸/.test(name)) return side+'AbdomenGuard';
  if (/胸|散热叶|通风口/.test(name)) return side+'ChestCheek';
  throw new Error('Unassigned Blender airframe part: '+name);
}

export function mountGullTrunk({root, remaining, place, named}) {
  const matrix = new Matrix4().makeScale(GULL_SCALE,GULL_SCALE,GULL_SCALE)
    .multiply(new Matrix4().makeTranslation(-GULL_EYE[0],-GULL_EYE[1],GULL_EYE[2]));
  root.updateMatrixWorld(true);
  for (const side of ['L','R']) {
    const port = named('nozzle:main-'+side);
    for (const child of [...port.children]) if (!child.name.startsWith('plume:')) child.removeFromParent();
  }
  for (const part of remaining) {
    const holder = named(moduleFor(part.assembly));
    const local = holder.matrixWorld.clone().invert().multiply(root.matrixWorld).multiply(matrix);
    place([part],holder,local);
  }
}
