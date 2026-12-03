import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Matrix4, Scene, Vector3 } from 'three';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';
import { GRIP_WIDTH, GRIP_DEPTH } from '../src/mechanicalHand.js';
import { Armament } from '../src/armament.js';
import { createRange } from '../src/range.js';

function handSamples(wrist) {
  const parts = [];
  wrist.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    const attr = mesh.geometry.attributes.position,
      indices = mesh.geometry.index;
    const unique = new Map();
    const add = (pt) =>
      unique.set(
        pt
          .toArray()
          .map((x) => Math.round(x * 1e6))
          .join(','),
        pt,
      );
    for (let i = 0; i < attr.count; i++) add(new Vector3().fromBufferAttribute(attr, i));
    for (let i = 0; i < (indices?.count ?? attr.count); i += 3) {
      const middle = new Vector3();
      for (let j = 0; j < 3; j++)
        middle.add(new Vector3().fromBufferAttribute(attr, indices ? indices.getX(i + j) : i + j));
      add(middle.multiplyScalar(1 / 3));
    }
    parts.push({ mesh, samples: [...unique.values()] });
  });
  return parts;
}

// Depth inside any of the eight side planes and both end faces of the real
// extruded handle. A zero value means contact, a positive value penetration.
function inwardDepth(p) {
  const x = Math.abs(p.x),
    z = Math.abs(p.z),
    wx = GRIP_WIDTH / 2,
    wz = GRIP_DEPTH / 2;
  return Math.min(wx - x, wz - z, (wx + wz - 0.041 - x - z) / Math.SQRT2, 0.46 - Math.abs(p.y));
}

test('the free hand clears the hip jets during a one-handed hammer cast under thrust', () => {
  const body = new Group(), flight = new Flight();
  const hull = createAirframe(body, flight, { editable: true });
  const range = createRange(new Scene()), arms = new Armament(flight, range, hull);
  arms.select('hammer');
  hull.update(flight);
  body.updateMatrixWorld(true);
  const hand = handSamples(body.getObjectByName('leftArmWrist'));
  const housings = ['vert-LU', 'vert-LD'].map(id => {
    const bounds = new Box3();
    for (const child of hull.nozzles.get(id).holder.children) {
      if (!child.name.startsWith('plume:')) bounds.expandByObject(child, true);
    }
    assert.ok(!bounds.isEmpty());
    return bounds;
  });
  const point = new Vector3();
  let longestCast = 0;
  for (const [yaw, pitch, input] of [
    [0, 0, { z: 1, boost: true }],
    [0, .9, { z: 1, boost: true, hold: true }],
    [1.7, -1.8, { z: 1, hold: true, twoHand: true }],
    [0, 0, { brake: true }],
  ]) {
    flight.aim(yaw, pitch);
    for (let frame = 0; frame < 120; frame++) {
      if (frame === 20 || frame === 65) arms.trigger();
      const dt = 1 / 90;
      flight.update(dt, input);
      range.update(dt, flight);
      arms.update(dt);
      hull.update(flight);
      longestCast = Math.max(longestCast, arms.state.hammerLength);
      if (frame % 6) continue;
      body.updateMatrixWorld(true);
      for (const { mesh, samples } of hand) {
        for (const sample of samples) {
          point.copy(sample).applyMatrix4(mesh.matrixWorld);
          assert.ok(!housings.some(bounds => bounds.containsPoint(point)),
            mesh.name + ' enters a vertical jet housing during the cast');
        }
      }
    }
  }
  assert.ok(longestCast > 9);
});

test('the opposing pads sit on the outside of both grips; moving fingers clear the supporting handle during acquisition, release and a diagonal reversal', () => {
  const flight = new Flight(),
    body = new Group(),
    model = createAirframe(body, flight, { editable: true });
  const get = (n) => body.getObjectByName(n),
    left = handSamples(get('leftArmWrist')),
    right = handSamples(get('rightArmWrist'));
  const transform = new Matrix4(),
    inverse = new Matrix4(),
    point = new Vector3();
  const tolerance = 0.00005;
  function probe(parts, handle, expectContact) {
    inverse.copy(handle.matrixWorld).invert();
    for (const { mesh, samples } of parts) {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      let peak = -Infinity;
      for (const sample of samples)
        peak = Math.max(peak, inwardDepth(point.copy(sample).applyMatrix4(transform)));
      assert.ok(peak <= tolerance, `${mesh.name} penetrates ${handle.name} by ${peak} m`);
      if (expectContact && /palm pad|(index|middle|ring|pinky) segment 3/.test(mesh.name))
        assert.ok(peak >= -tolerance, `${mesh.name} misses ${handle.name} by ${-peak} m`);
    }
  }
  let sawClosure = false,
    sawPartial = false;
  for (const [yaw, pitch, command, seconds] of [
    [0, 0, { twoHand: true }, 1.5],
    [-0.85, 0.71, { twoHand: true, hold: true }, 1.4],
    [0, 0, { hold: true }, 1.5],
    [1.85, -1.46, { hold: true }, 1.4],
    [0, 0, { twoHand: true, hold: true }, 1.5],
  ]) {
    flight.aim(yaw, pitch);
    for (let frame = 0; frame < Math.round(seconds * 90); frame++) {
      flight.update(1 / 90, command);
      if (frame % 6) continue;
      model.update(flight);
      body.updateMatrixWorld(true);
      probe(right, get('primaryHandle'), true);
      probe(left, get('supportHandle'), flight.gripEngaged);
      sawClosure ||= flight.gripEngaged;
      sawPartial ||= flight.supportClosure > 0 && flight.supportClosure < 1;
    }
  }
  assert.ok(sawClosure && sawPartial);
});

test('the supporting wrist leaves its grip when the carrying arm is at a stop', () => {
  for (const [yaw, pitch] of [[0, -0.7], [-1, -1.4], [-0.85, 0.71], [1.85, -1.46]]) {
    const flight = new Flight();
    const step = (controls) => {
      for (let i = 0; i < 150; i++) flight.update(1 / 90, controls);
    };
    step({ twoHand: true });
    assert.equal(flight.gripEngaged, true);
    flight.aim(yaw, pitch);
    step({ hold: true, twoHand: true });
    assert.equal(flight.gripEngaged, true);
    let exitedAlongHandle = false;
    for (let i = 0; i < 150; i++) {
      flight.update(1 / 90, { hold: true });
      const body = flight.body;
      if (flight.supportClosure !== 0 || body.wristFollow !== 1) continue;
      const offset = new Vector3().subVectors(body.limbs.leftArm.endpoint, body.supportWrist)
        .applyQuaternion(body.device.rot.clone().invert());
      exitedAlongHandle ||= offset.x < -0.5 && Math.hypot(offset.y, offset.z) < 1e-5;
    }
    assert.ok(exitedAlongHandle, `wrist skipped its exit corridor at ${yaw}, ${pitch}`);
    assert.equal(flight.body.wristFollow, 0, `support hand remained attached at ${yaw}, ${pitch}`);
  }
});

test('both shoulder weapons brake into the grip, wrap fingers in sequence and can reverse during withdrawal', () => {
  for (const [loadout,weapon] of [['close','rifle'],['remote','bazooka']]) {
    const flight = new Flight();
    const hull = createAirframe(new Group(),flight);
    flight.mountEquipment(loadout,weapon,[true,true,true]);
    hull.setArmament({loadout,held:weapon});
    const dt = 1/120;
    function frame(hold) {
      flight.update(dt,{twoHand:hold});
      hull.update(flight);
    }
    const middle = hull.root.getObjectByName('leftArmDigit2Base');
    const thumb = hull.root.getObjectByName('leftArmThumbBase');
    frame(false);
    const openThumb = thumb.rotation.y;
    let previousGap = flight.body.gripDistance;
    let transitSpeed = 0, contactSpeed = Infinity, intermediate;
    for (let i=0;i<210;i++) {
      frame(true);
      const gap = flight.body.gripDistance;
      const speed = (previousGap-gap)/dt;
      if (gap>.2 && gap<.85) transitSpeed = Math.max(transitSpeed,speed);
      if (gap>.00001 && gap<.002) contactSpeed = Math.min(contactSpeed,speed);
      if (!intermediate && flight.supportClosure>=.38)
        intermediate = [middle.rotation.y,thumb.rotation.y];
      previousGap = gap;
    }
    assert.ok(flight.gripEngaged && contactSpeed>=0 && contactSpeed<transitSpeed*.3,weapon+' did not brake at contact');
    const middleProgress = intermediate[0]/middle.rotation.y;
    const thumbProgress = (intermediate[1]-openThumb)/(thumb.rotation.y-openThumb);
    assert.ok(middleProgress-thumbProgress>.35,weapon+' closed its fingers in lockstep');
    for (let i=0;i<100 && flight.body.gripDistance<.5;i++) frame(false);
    assert.ok(flight.body.gripDistance>=.5 && flight.supportClosure===0);
    const interruptedGap = flight.body.gripDistance;
    frame(true);
    assert.ok(flight.body.gripDistance>interruptedGap,weapon+' reversed in one frame');
    for (let i=0;i<150;i++) frame(true);
    assert.ok(flight.gripEngaged && flight.body.gripDistance<.00005);
  }
});

test('a melee stroke moves the free arm and scissors the hips, then releases them for the next weapon', () => {
  for (const weapon of ['saber','hammer']) {
    const flight = new Flight({attitudeJets:false,ambacAssist:false});
    const hull = createAirframe(new Group(),flight);
    const range = createRange(new Scene()), arms = new Armament(flight,range,hull);
    const limbs = flight.body.limbs;
    const advance = () => {
      flight.update(1/120,{hold:true});
      range.update(1/120,flight);
      arms.update(1/120);
      hull.update(flight);
    };
    arms.select(weapon);
    for (let i=0;i<240;i++) advance();
    const idleWrist = limbs.leftArm.endpoint.clone();
    assert.ok(arms.trigger());
    let reach = 0, forwardSplit = 0, reverseSplit = 0;
    for (let i=0;i<220;i++) {
      advance();
      reach = Math.max(reach,limbs.leftArm.endpoint.distanceTo(idleWrist));
      const split = limbs.leftLeg.angle.x-limbs.rightLeg.angle.x;
      forwardSplit = Math.max(forwardSplit,split);
      reverseSplit = Math.min(reverseSplit,split);
    }
    assert.ok(reach>.25 && forwardSplit>.025 && reverseSplit<-.05,weapon+' did not counterbalance through the stroke');
    assert.ok(!flight.strokeActive && arms.select('rifle'));
    for (let i=0;i<400;i++) advance();
    assert.equal(arms.state.held,'rifle');
    assert.ok(limbs.leftArm.endpoint.distanceTo(idleWrist)<.01);
    assert.ok(Math.abs(limbs.leftLeg.angle.x)+Math.abs(limbs.rightLeg.angle.x)<.004);
  }
});

test('sword and hammer use different guiding fingers and seat all five tips for the loaded stroke', () => {
  for (const weapon of ['saber','hammer']) {
    const flight=new Flight(), model=createAirframe(new Group(),flight,{editable:true});
    const range=createRange(new Scene()), arms=new Armament(flight,range,model);
    const get=name=>model.root.getObjectByName(name);
    const handle=get('primaryHandle'), pads=handSamples(get('rightArmWrist'));
    const inverse=new Matrix4(), matrix=new Matrix4(), point=new Vector3();
    const advance=()=>{
      flight.update(1/120,{hold:true});
      range.update(1/120,flight);
      arms.update(1/120);
      model.update(flight);
      model.root.updateWorldMatrix(true,true);
    };
    const contacts=()=>{
      inverse.copy(handle.matrixWorld).invert();
      const depth={};
      for (const {mesh,samples} of pads) {
        matrix.multiplyMatrices(inverse,mesh.matrixWorld);
        let peak=-Infinity;
        for (const v of samples) peak=Math.max(peak,inwardDepth(point.copy(v).applyMatrix4(matrix)));
        assert.ok(peak<.00005,weapon+' penetrated at '+mesh.name);
        depth[mesh.name]=peak;
      }
      return depth;
    };
    arms.select(weapon);
    for (let i=0;i<360 && arms.state.held!==weapon;i++) advance();
    const gripAtRest=contacts(), freeFinger=get('leftArmDigit2Base');
    const freeAtRest=freeFinger.rotation.y;
    const guiding=weapon==='saber'?'pinky':'middle';
    const anchors=weapon==='saber'?['middle','ring']:['ring','pinky'];
    assert.ok(gripAtRest['Right '+guiding+' segment 3']<-.025);
    assert.ok(arms.trigger());
    let loadedSamples=0, freeTravel=0;
    for (let i=0;i<400 && flight.strokeActive;i++) {
      advance();
      if (i%4) continue;
      const depth=contacts();
      for (const name of ['Right palm pad',...anchors.map(d=>'Right '+d+' segment 3')])
        assert.ok(Math.abs(depth[name])<.00005,weapon+' lost its bearing surface '+name);
      freeTravel=Math.max(freeTravel,Math.abs(freeFinger.rotation.y-freeAtRest));
      const loaded=weapon==='saber'?arms.state.meleeDrive:arms.state.hammerLength>3;
      if (!loaded) continue;
      for (const digit of ['index','middle','ring','pinky','thumb'])
        assert.ok(Math.abs(depth['Right '+digit+' segment 3'])<.00005,weapon+' lost '+digit+' under load');
      loadedSamples++;
    }
    assert.ok(loadedSamples>4 && freeTravel>.04 && !flight.strokeActive);
    const released=contacts();
    assert.ok(Math.abs(released['Right '+guiding+' segment 3']-gripAtRest['Right '+guiding+' segment 3'])<.00005);
    assert.ok(arms.select('rifle'));
    for (let i=0;i<360 && arms.state.held!=='rifle';i++) advance();
    assert.equal(arms.state.held,'rifle');
    assert.ok(Math.abs(get('rightArmThumbTip').rotation.y-.45)<.00001);
    assert.ok(Math.abs(freeFinger.rotation.y)<.00001);
  }
});
