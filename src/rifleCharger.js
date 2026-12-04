import { Group, MathUtils } from 'three';

// Coordinates here belong to the Blender rifle. Its positive X side faces the
// pilot's centreline once the rifle is mounted on the right arm.
export function mountRifleCharger(rifle, k) {
  const art = rifle.getObjectByName('Blender-rifle');
  const box = art.getObjectByName('下方能源盒');
  const button = art.getObjectByName('能源盒橙色释放扣');
  const span = 1.04;
  const radius = span / 2;
  const socketY = -.327;
  const socketZ = -.05;
  function group(parent, name, x=0, y=0, z=0) {
    const node = new Group();
    node.name = name;
    node.position.set(x,y,z);
    parent.add(node);
    return node;
  }
  const fixed = group(art,'rifleCellChanger',0,socketY,socketZ);
  const lift = group(fixed,'rifleCellLift');
  const slide = group(lift,'rifleCellSlide',radius);
  const rotor = group(slide,'rifleCellRotor');
  const guides = [];
  const slides = [];
  k.shell(fixed,span,.25,0,.45,.075,.88,k.mid);
  for (const z of [-.62,.62]) {
    k.shell(fixed,.66,.25,z,.96,.16,.15,k.blue);
    k.shell(fixed,radius,.17,z,.22,.30,.19,k.dark);
    const guide = group(fixed,'rifleCellLiftRod'+(z<0?'Rear':'Front'),radius,.15,z);
    k.block(guide,0,-.5,0,.09,1,.10,k.mid);
    guides.push(guide);
    const rail = group(lift,'rifleCellTraverse'+(z<0?'Rear':'Front'),radius,0,z);
    k.block(rail,.5,0,0,1,.09,.095,k.mid);
    slides.push(rail);
    k.shell(slide,0,0,z,.23,.20,.16,k.dark);
    k.shell(rotor,0,0,z,span+.14,.13,.10,k.blue);
  }
  const latch = group(fixed,'rifleCellLatch',.21,.16,-.51);
  k.shell(latch,.075,-.035,0,.11,.16,.12,k.mid);
  k.shell(latch,.13,-.095,0,.16,.08,.14,k.ochre);

  const spareBox = box.clone();
  const spareButton = button.clone();
  spareBox.name = '备用能源盒';
  spareButton.name = '备用匣橙色释放扣';
  const cells = [];
  for (const [i,shell,release] of [[0,box,button],[1,spareBox,spareButton]]) {
    const cell = group(rotor,'rifleCapacitor'+(i===0?'A':'B'),i===0?-radius:radius);
    cell.add(shell,release);
    for (const part of [shell,release]) {
      part.position.y -= socketY;
      part.position.z -= socketZ;
    }
    // Each end cheek captures a box lip. The journals turn in the exchange
    // beam while the trays stay upright for the keyed electrical contacts.
    for (const z of [-.55,.55]) {
      k.shell(cell,0,-.025,z,.40,.16,.095,k.mid);
      k.shell(cell,0,-.13,z*.91,.43,.08,.16,k.dark);
    }
    const stripe = i===0?k.ochre:k.white;
    k.block(cell,.241,.02,.16,.026,.28,.12,stripe);
    k.block(cell,0,.197,.16,.44,.025,.12,stripe);
    const indicators = [];
    for (let n=0;n<3;n++) {
      const light = group(cell,'rifleCell'+(i===0?'A':'B')+'Charge'+n,.242,-.11,-.30+n*.123);
      k.block(light,0,0,0,.029,.07,.08,k.sensor);
      indicators.push(light);
    }
    cells.push({cell,indicators});
  }
  return state => {
    const t = state?.rifleReloadProgress ?? 0;
    const active = state?.rifleCell ?? 0;
    const ease = (a,b) => MathUtils.smootherstep(t,a,b);
    const drop = .80 * (ease(.08,.27) - ease(.74,.91));
    const extension = .92 * (ease(.21,.36) - ease(.66,.79));
    const turn = Math.PI * (active + ease(.35,.655));
    latch.rotation.z = .96 * (ease(0,.105)-ease(.885,.985));
    lift.position.y = -drop;
    slide.position.x = radius+extension;
    for (const guide of guides) guide.scale.y = .15+drop;
    for (const rail of slides) rail.scale.x = Math.max(.015,extension);
    rotor.rotation.z = turn;
    cells.forEach(({cell,indicators},i) => {
      cell.rotation.z = -turn;
      const charge = i===active ? state?.rifleCharge??1 : state?.rifleReserveCharge??1;
      indicators.forEach((light,n) => { light.visible = charge > n/3 + .001; });
    });
  };
}
