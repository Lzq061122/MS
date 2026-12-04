import { Group, Vector3 } from 'three';
import { WEAPON_MOUNTS } from './armamentLayout.js';
import { easeExchange } from './equipmentExchange.js';

// A transverse slide on the backpack feeds a telescoping boom outside the
// right shoulder. The short final slide meets the side of the equipment.
export function makeExchangeCarrier(kit,rack) {
  const group=(parent,name)=>{
    const node=new Group();
    node.name=name;parent.add(node);
    return node;
  };
  const carrier=group(rack,'equipmentTransferCarrier');
  const anchor=new Vector3(2.15,1.1,4.02);
  const parked=new Vector3(3.02,1.36,4.10);
  const slide=new Vector3(), guide=new Vector3(), at=new Vector3(), target=new Vector3();
  const axis=new Vector3(), origin=new Vector3(), z=new Vector3(0,0,1);
  const sleeve=(name,width,finish)=>{
    const link=group(carrier,name);
    kit.shell(link,0,0,0,width,width*.84,1,finish);
    return link;
  };
  const traverse=sleeve('equipmentCrossSlide',.34,kit.blue);
  const housing=sleeve('equipmentBoomSleeve',.30,kit.dark);
  const piston=sleeve('equipmentBoomPiston',.18,kit.mid);
  const nose=sleeve('equipmentSideSlide',.17,kit.blue);
  const clamp=group(carrier,'equipmentTransferClamp');
  kit.shell(clamp,.25,0,0,.21,.49,.43,kit.mid);
  const jaws=[-1,1].map(side=>{
    const jaw=group(clamp,'equipmentClampJaw'+side);
    kit.shell(jaw,.07,0,0,.36,.085,.28,kit.ochre);
    return jaw;
  });
  function span(link,a,b) {
    axis.subVectors(b,a);
    const length=axis.length();
    link.position.lerpVectors(a,b,.5);
    if(length>.001) link.quaternion.setFromUnitVectors(z,axis.multiplyScalar(1/length));
    link.scale.z=Math.max(.05,length+.035);
  }
  function emptyTravel(module,extension) {
    at.lerpVectors(parked,module,extension);
    // Swing the empty clamp around the shoulder on approach and withdrawal.
    at.x+=3.6*Math.sin(Math.PI*extension);
  }
  return function pose(e,oldModule,newModule) {
    let closed=0;
    if(!e) at.copy(parked);
    else {
      const t=e.progress;
      if(t<.46) {
        emptyTravel(oldModule.position,easeExchange(t,0,.09));
      } else if(t<=.55) {
        at.fromArray(WEAPON_MOUNTS[e.from]).lerp(target.fromArray(WEAPON_MOUNTS[e.to]),easeExchange(t,.46,.55));
        at.z+=.44*Math.sin(Math.PI*easeExchange(t,.46,.55));
      } else {
        emptyTravel(newModule.position,1-easeExchange(t,.93,1));
      }
      const rearRelease=easeExchange(t,.455,.48)-easeExchange(t,.52,.55);
      closed=easeExchange(t,.075,.11)-rearRelease-easeExchange(t,.91,.935);
    }
    guide.copy(at);
    guide.x+=.40+(.95*(1-easeExchange(at.z,.15,3.85)));
    if(at.z<4.02)guide.x=Math.max(guide.x,5.85-(3.1*easeExchange(at.z,.2,4.02)));
    slide.set(guide.x,anchor.y,anchor.z);
    origin.lerpVectors(slide,guide,.54);
    span(traverse,anchor,slide);span(housing,slide,origin);span(piston,origin,guide);span(nose,guide,at);
    clamp.position.copy(at);
    for(let i=0;i<2;i++)jaws[i].position.y=(i?1:-1)*(.30-.13*closed);
  };
}
