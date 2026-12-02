import * as THREE from 'three';
import { visibleModelBounds } from './modelBounds.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Flight } from './flight.js';
import { createAirframe } from './airframe.js';
import { createModelInspection } from './modelInspection.js';
import { JOINT_RANGE } from './ambac.js';
import { FUNNEL_DOCK_ROTATION, FUNNEL_DOCKS, FUNNEL_EXIT_HEIGHT, LOADOUTS, SABER_LENGTH, WEAPON_LABELS } from './armamentLayout.js';
import { readBlenderMeshes } from './blenderMeshes.js';
import authoredModels from './generated/gullBlender.js';
import { GULL_HEAD_HEIGHT, GULL_SCALE, toGullFlight } from './gullFrame.js';

function openStudio() {
  const canvas = document.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const environment = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const reflections = generator.fromScene(environment, 0.035);
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.68;
  generator.dispose();
  environment.dispose();
  const light = (color, strength, x, y, z) => {
    const lamp = new THREE.DirectionalLight(color, strength);
    lamp.position.set(x,y,z);
    scene.add(lamp);
    return lamp;
  };
  const key=light(0xffefd4, 2.25, -8, 12, -8);
  key.castShadow=true;
  key.target.position.set(0,-2,0);
  scene.add(key.target);
  Object.assign(key.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:.1,far:52});
  key.shadow.mapSize.set(2048,2048);
  key.shadow.normalBias=.022;
  key.shadow.bias=-.00015;
  light(0xcbe5ff, 1.55, 5, 4, 6);
  const flight = new Flight();
  const body = new THREE.Group();
  scene.add(body);
  const hull = createAirframe(body, flight);
  hull.update(flight);
  const root = body.getObjectByName('airframe');
  root.traverse(n => {
    n.layers.set(0);
    if(n.isMesh) n.castShadow=n.receiveShadow=true;
  });
  // Idle plume meshes can extend beyond a bell even when hidden. Only the
  // visible hardware belongs in the reported standing dimensions.
  const bounds = visibleModelBounds(root);
  const center = bounds.getCenter(new THREE.Vector3());
  const full = bounds.max.y - bounds.min.y;
  document.querySelector('#head-height').textContent=GULL_HEAD_HEIGHT.toFixed(2)+' m';
  document.querySelector('#height').textContent = full.toFixed(2) + ' m';
  document.querySelector('#mass').textContent = (flight.body.mass / 1000).toFixed(2) + ' t';
  document.querySelector('#ports').textContent = String(flight.nozzles.length);
  const ground = document.createElement('canvas');
  ground.width = ground.height = 128;
  const gc = ground.getContext('2d');
  const fade = gc.createRadialGradient(64,64,2,64,64,63);
  fade.addColorStop(0,'rgba(33,55,48,.27)'); fade.addColorStop(.46,'rgba(33,55,48,.15)'); fade.addColorStop(1,'rgba(33,55,48,0)');
  gc.fillStyle=fade; gc.fillRect(0,0,128,128);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(full,full*.8),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(ground), transparent:true, depthWrite:false}));
  contact.position.set(0,bounds.min.y-.04,0);
  contact.rotation.x=-Math.PI/2;
  scene.add(contact);
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.08,180);
  const orbit = new OrbitControls(camera,canvas);
  orbit.minZoom=.4; orbit.maxZoom=12; orbit.rotateSpeed=.65; orbit.zoomSpeed=.85;
  function detailCenter(...names) {
    const extent=new THREE.Box3();
    for(const name of names) {
      const part=root.getObjectByName(name);
      if(part)extent.union(visibleModelBounds(part));
    }
    return extent.getCenter(new THREE.Vector3()).toArray();
  }
  const shots = {
    sculpt:[null,[-.55,.14,-1],full,'Blender 基础机原始站姿'],
    bindFront:[null,[0,0,-1],full,'游戏骨架 · 放松站姿正面'],
    bindSide:[null,[1,0,0],full,'游戏骨架 · 放松站姿右侧'],
    bindRear:[null,[0,0,1],full,'游戏骨架 · 放松站姿背面'],
    sculptFront:[null,[0,0,-1],full,'美术原型 · 放松站姿正面'],
    sculptSide:[null,[1,0,0],full,'美术原型 · 放松站姿右侧'],
    armament:[null,[.83,.26,-.70],4.1,'武器使用姿势与锁定机构'],
    shieldDetail:[null,null,4.2,'分片盾面与左前臂锁座，拖动可查看盾背'],
    front: [center.toArray(), [-.55,.14,-1], full, '前方四分之三视图'],
    elevation: [center.toArray(), [0,0,-1], full, '正投影 · 正面'],
    rear: [center.toArray(), [0,0,1], full, '正投影 · 背面'],
    side: [center.toArray(), [1,0,0], full, '正投影 · 右侧'],
    head: [detailCenter('headOptics','crewCell'), [-.42,.14,-1], full*.45, '传感器组件、肩座与胸部检修面'],
    knee: [detailCenter('leftLegKnee','leftLegAnkle'), [-1,.08,-.8], full*.49, '膝部外盖、轴承与分趾足甲'],
    pack: [detailCenter('propulsionPack'), [.48,.13,1], full*.47, '背部承力框与主喷口'],
    frame: [center.toArray(), [.65,.15,-1], full, '剥除外甲与设备后的承力件、轴座和肢体骨架'],
    frameRear: [center.toArray(), [-.63,.19,1], full, '背面承力骨架与髋部支座'],
    ports: [center.toArray(), [.78,.28,1], full*1.08, '箭头指向机体受推方向；同组喷口共用颜色'],
    portsFore: [center.toArray(), [-.78,.34,-1], full*1.08, '前侧对应的横向、纵向和垂向喷口'],
    section: [detailCenter('crewCell','powerCassette','avionicsTray'), [1,.10,-.16], full*.46, '沿胸口纵面切开，座椅和驾驶员取自游戏驾驶舱'],
    hand: [null, [1,.12,-.68], 2.7, '右手与训练设备后握把'],
    support: [null, [-.78,.20,-1], 3.8, '发出双手持握指令后，左手机械指与侧握把'],
    gripDetail: [null, [-.68,.70,.88], 1.65, '仅保留右腕、指节和训练设备，旋转可看见握把穿过的掌内空间'],
    sweep: [center.toArray(), [.62,.12,-1], full, '真实控制器执行偏转指令后的机体姿态'],
    sweepOther: [center.toArray(), [.62,.12,-1], full, '反向指向并请求横滚后的四肢姿态'],
    assembly: [center.toArray(), [-.62,.25,-1], full*1.18, '外部护板分开，承力骨架保持装配位置'],
  };
  const inspection=createModelInspection(scene,root,flight,hull);
  const loadoutSelect=document.querySelector('#outfit'),equipmentSelect=document.querySelector('#equipment');
  const actionButton=document.querySelector('#outfit-action');
  let loadout='', selected='rifle', deployed=false;
  let previewProgress=0;
  let previewFrame=0;
  const displayPositions=[[-4.4,4.8,1],[.2,5.5,2.8],[4.6,3.5,-1.2]].map(coords=>new THREE.Vector3(...coords));
  const levelRotation=new THREE.Quaternion();
  let sculpt, sculptCenter, sculptSize;
  const comparisons=new Set(['bindFront','bindSide','bindRear','sculptFront','sculptSide']);
  const temporarilyHidden=[];
  let active = Object.hasOwn(shots,location.hash.slice(1)) ? location.hash.slice(1) : 'front';
  function preview(progress=+deployed) {
    previewProgress=progress;
    const armed=loadout&&!comparisons.has(active)&&!['frame','frameRear','section','sculpt'].includes(active);
    const held=selected==='funnels'?'rifle':selected;
    if(armed) {
      const amount=selected==='funnels'?progress:0;
      const lift=Math.min(1,amount/.42);
      const spread=Math.max(0,(amount-.42)/.58);
      const units=FUNNEL_DOCKS.map((dock,i)=>{
        const place=new THREE.Vector3().fromArray(dock);
        place.y+=lift*FUNNEL_EXIT_HEIGHT;
        return {phase:amount?'deployed':'docked',localPosition:place.lerp(displayPositions[i],spread),
          localRotation:FUNNEL_DOCK_ROTATION.clone().slerp(levelRotation,spread)};
      });
      hull.setArmament({loadout,held,selected,units,
        saberLength:deployed&&held==='saber'?SABER_LENGTH:0,
        hammerLength:deployed&&held==='hammer'?3.6:0});
    }
    document.querySelector('#mass').textContent=(flight.body.mass/1000).toFixed(2)+' t';
    if(armed) {
      const actual=visibleModelBounds(root);
      document.querySelector('#height').textContent=(actual.max.y-actual.min.y).toFixed(2)+' m';
    }else document.querySelector('#height').textContent=full.toFixed(2)+' m';
  }
  function pick(loadoutId,weapon='rifle') {
    cancelAnimationFrame(previewFrame);
    loadout=Object.hasOwn(LOADOUTS,loadoutId)?loadoutId:'';
    selected=loadout&&LOADOUTS[loadout].includes(weapon)?weapon:'rifle';
    loadoutSelect.value=loadout;
    const options=(LOADOUTS[loadout]||[]).map(id=>new Option(WEAPON_LABELS[id],id));
    equipmentSelect.replaceChildren(...options);
    equipmentSelect.value=selected;
    equipmentSelect.hidden=document.querySelector('#equipment-label').hidden=!loadout;
    document.querySelector('[data-shot="shieldDetail"]').hidden=loadout!=='close';
    actionButton.hidden=!loadout||!['saber','hammer','funnels'].includes(selected);
    deployed=false;
    actionButton.textContent=selected==='funnels'?'预览离舱':selected==='hammer'?'预览出索':'预览点刃';
    document.querySelector('#model-download').href='assets/GULL'+(loadout?'-'+loadout:'')+'.glb';
    show(loadout?'armament':'front');
  }
  loadoutSelect.onchange=()=>pick(loadoutSelect.value);
  equipmentSelect.onchange=()=>pick(loadout,equipmentSelect.value);
  actionButton.onclick=()=>{
    cancelAnimationFrame(previewFrame);
    deployed=!deployed;
    actionButton.textContent=deployed?'收拢展示':selected==='funnels'?'预览离舱':selected==='hammer'?'预览出索':'预览点刃';
    if(selected!=='funnels'){show('armament');return;}
    const launch=deployed;
    if(launch||active!=='armament')show('armament');
    const start=performance.now();
    preview(launch?0:1);
    render();
    const step=now=>{
      if(selected!=='funnels'||active!=='armament')return;
      const progress=Math.min(1,(now-start)/1160);
      preview(launch?progress:1-progress);
      render();
      if(progress<1)previewFrame=requestAnimationFrame(step);
      else if(!launch)show('armament');
    };
    previewFrame=requestAnimationFrame(step);
  };
  function render() { renderer.render(scene,camera); }
  function show(id) {
    if(id==='armament'&&!loadout){pick('close','rifle');return;}
    if(id==='shieldDetail'&&loadout!=='close')pick('close');
    const compare=comparisons.has(id);
    const sourceView = id.startsWith('sculpt');
    const bindView = id.startsWith('bind');
    if((sourceView||compare) && !sculpt) {
      sculpt=readBlenderMeshes(authoredModels.gull);
      sculpt.scale.set(GULL_SCALE,GULL_SCALE,-GULL_SCALE);
      sculpt.position.copy(toGullFlight([0,0,0]));
      const extent=new THREE.Box3().setFromObject(sculpt,true);
      sculptCenter=extent.getCenter(new THREE.Vector3());
      sculptSize=extent.getSize(new THREE.Vector3());
      scene.add(sculpt);
    }
    if(sculpt) sculpt.visible=sourceView;
    root.visible=!sourceView;
    document.querySelector('#model-download').href=sourceView?'assets/砾鸥-美术原型.glb':
      'assets/GULL'+(loadout?'-'+loadout:'')+'.glb';
    for(const stat of ['mass','ports']) document.querySelector('#'+stat).parentElement.hidden=sourceView;
    for(const node of temporarilyHidden)node.visible=true;
    temporarilyHidden.length=0;
    function hide(node) {
      if(!node?.visible)return;
      node.visible=false;temporarilyHidden.push(node);
    }
    active=id;
    const isolation=selected==='funnels'?'funnelDetail':'armamentPose';
    const technical=compare||['frame','frameRear','section','sculpt'].includes(id);
    if(!loadout||technical)hull.setArmament(null);
    const held=selected==='funnels'?'rifle':selected;
    const outfit=loadout&&!technical?{loadout,held,finsAboard:!(deployed&&selected==='funnels')}:null;
    inspection.apply(({frameRear:'frame',portsFore:'ports',armament:isolation})[id]||id,outfit);
    preview();
    if(bindView) hull.showBindPose();
    if(sourceView||bindView) {
      const viewHeight=sourceView?sculptSize.y:visibleModelBounds(root).getSize(new THREE.Vector3()).y;
      document.querySelector('#height').textContent=viewHeight.toFixed(2)+' m';
    }
    document.querySelector('#compare-tools').style.display=compare?'flex':'none';
    document.querySelector('#compare').setAttribute('aria-pressed',String(compare));
    const rack=root.getObjectByName('missionEquipmentRack');
    if((id==='gripDetail'||id==='armament'&&selected!=='funnels')&&loadout)hide(rack);
    const shield=root.getObjectByName('missionShield');
    if(id==='gripDetail')hide(shield);
    if(id==='shieldDetail'){
      hide(rack);
      hide(root.getObjectByName('trainingDevice'));
    }
    if(id==='armament'&&selected==='funnels'){
      for(const key of ['trainingDevice','longEquipmentLock','module-bazooka','equipmentDorsalSpine'])
        hide(root.getObjectByName(key));
    }
    contact.visible=['front','side','rear','elevation','sculpt'].includes(id);
    if(sourceView)contact.position.y=sculptCenter.y-sculptSize.y/2-.04;
    else contact.position.y=bounds.min.y-.04;
    const [at, angle, height, description]=shots[id];
    const framing=new THREE.Box3();
    const aim=new THREE.Vector3();
    if(id==='shieldDetail'){
      aim.set(-.18,.10,1).applyQuaternion(shield.getWorldQuaternion(new THREE.Quaternion()));
      framing.copy(visibleModelBounds(root.getObjectByName('leftArmElbow')));
      framing.getCenter(orbit.target);
    }else if(id==='armament'){
      aim.fromArray(angle);
      framing.copy(visibleModelBounds(root));
      framing.getCenter(orbit.target);
    }else if(sourceView||compare) orbit.target.copy(sculptCenter);
    else if(at) orbit.target.fromArray(at);
    else {
      const wrist=root.getObjectByName(id==='support'?'leftArmWrist':'rightArmWrist');
      orbit.target.copy(wrist.localToWorld(new THREE.Vector3(0,0,-.34)));
    }
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    const detailHeight=id==='gripDetail'&&held==='hammer'?2.30:height;
    let half=(sourceView||compare?sculptSize.y:detailHeight)*.62*Math.max(1,.72/aspect);
    if(!framing.isEmpty()){
      const direction=aim.clone().normalize();
      const side=new THREE.Vector3().crossVectors(camera.up,direction).normalize();
      const vertical=new THREE.Vector3().crossVectors(direction,side);
      const sizes=framing.getSize(new THREE.Vector3());
      const extent=dir=>sizes.x*Math.abs(dir.x)+sizes.y*Math.abs(dir.y)+sizes.z*Math.abs(dir.z);
      half=Math.max(extent(vertical),extent(side)/aspect)*.62;
    }
    Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half,zoom:1});
    camera.updateProjectionMatrix();
    if(angle)aim.fromArray(angle);
    camera.position.copy(aim).normalize().multiplyScalar(Math.max(32,full*2)).add(orbit.target);
    orbit.update();
    const selectedButton=({frameRear:'frame',portsFore:'ports',sweepOther:'sweep'})[id]||id;
    const buttons=document.querySelectorAll('[data-shot]');
    const shortHandle=!!loadout&&['saber','hammer'].includes(held);
    for(const button of buttons) {
      if(button.dataset.shot==='support')button.textContent=shortHandle?'左手自由姿势':'左手接合';
      button.setAttribute('aria-pressed', String(button.dataset.shot===selectedButton));
      if(button.dataset.shot===selectedButton) document.querySelector('#viewName').textContent=button.textContent;
    }
    document.querySelector('#viewSubtitle').textContent=compare?description+' · 同一眼位、同一倍率':sourceView?'Blender 美术原型 · 按装机尺寸展示':id==='shieldDetail'?description:id==='support'&&shortHandle?'短柄由右手握持，左手可参与 AMBAC。':id==='armament'&&selected==='funnels'?'折翼浮游炮 · '+(deployed?'沿筒口离舱后展翼':'三筒内停泊及充能'):loadout && ['frame','frameRear','section'].includes(id)
      ? description+' · 基础舱体' : loadout ? WEAPON_LABELS[selected]+' · '+description : description;
    render();
  }
  function resize() {
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    show(active);
  }
  orbit.addEventListener('change',render);
  // The plates use coordinates projected through this exact orthographic view.
  function inspect() {
    const anchors={};
    function imagePoint(p) {
      const n=p.clone().project(camera);
      return [(n.x+1)/2,(1-n.y)/2];
    }
    for (const name of ['headOptics','crewCell','powerCassette','avionicsTray','dorsalFrame','propulsionPack',
      'pelvisAndSkirts','rightArm','rightArmElbow','rightArmEnd','leftArmEnd','leftLeg','leftLegKnee',
      'leftLegAnkle','rightLeg','rightLegKnee','rightLegAnkle','rightArmWrist','supportHandle']){
      const obj=root.getObjectByName(name);
      if(obj) {
        const physicalCenter=['headOptics','crewCell','powerCassette','avionicsTray','dorsalFrame','propulsionPack'].includes(name);
        const point=physicalCenter?new THREE.Box3().setFromObject(obj,true).getCenter(new THREE.Vector3()):obj.getWorldPosition(new THREE.Vector3());
        anchors[name]=imagePoint(point);
      }
    }
    const cell=root.getObjectByName('crewCell');
    if(cell) {
      const p=new THREE.Vector3(), wall=new THREE.Vector3();
      let highest=-Infinity;
      cell.traverse(o=>{
        if(!o.isMesh)return;
        const a=o.geometry.attributes.position;
        for(let i=0;i<a.count;i++){
          o.localToWorld(p.fromBufferAttribute(a,i));
          if(p.x>.10)continue;
          const score=p.y+.35*p.z;
          if(score>highest){highest=score;wall.copy(p);}
        }
      });
      if(Number.isFinite(highest))anchors.crewCellWall=imagePoint(wall);
    }
    const ports=flight.nozzles.map(({id,bank,label,position,direction})=>({
      id,bank,label,position:position.toArray(),direction:direction.toArray(),point:imagePoint(position),
    }));
    return {view:active,loadout,selected,deployed,previewProgress,anchors,ports,limits:JOINT_RANGE,
      dimensions:(active.startsWith('sculpt')?sculptSize:visibleModelBounds(root).getSize(new THREE.Vector3())).toArray(),mass:flight.body.mass,
      grip:flight.gripEngaged,wristFollow:flight.body.wristFollow,supportClosure:flight.supportClosure,
      sideHandle:root.getObjectByName('supportHandle').visible,
      angles:Object.fromEntries(Object.entries(flight.joints).map(([k,a])=>[k,a.toArray()])),
      metersPerImageHeight:(camera.top-camera.bottom)/camera.zoom};
  }
  Object.defineProperty(window,'msStudio',{value:Object.freeze({inspect})});
  function readHash() {
    const id=location.hash.slice(1),[kit,weapon]=id.split('-');
    if(kit==='close'&&weapon==='shield'){
      pick(kit);
      show('shieldDetail');
    }else if(Object.hasOwn(LOADOUTS,kit))pick(kit,weapon);
    else if(Object.hasOwn(shots,id))show(id);
  }
  window.addEventListener('hashchange',readHash);
  document.querySelector('#compare').onclick=()=>show('bindFront');
  for (const b of document.querySelectorAll('[data-shot]')) b.onclick=()=>show(b.dataset.shot);
  window.addEventListener('resize',resize);
  resize();
  readHash();
}
try { openStudio(); }
catch (e) { document.querySelector('#viewSubtitle').textContent='展台未能启动 · '+e.message; console.error(e); }
