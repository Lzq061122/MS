import {Flight} from '../src/flight.js';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const flight=new Flight();
const deg=n=>Math.round(n*180/Math.PI*10)/10;
const samples=[];
function sample(action) {
  const {leftLeg,rightLeg}=flight.body.limbs;
  samples.push({action,speed_mps:Number(flight.velocity.length().toFixed(2)),
    left_hip_deg:deg(leftLeg.angle.x),right_hip_deg:deg(rightLeg.angle.x),
    left_spread_deg:deg(leftLeg.angle.z),right_spread_deg:deg(rightLeg.angle.z),
    left_knee_deg:deg(leftLeg.elbow),right_knee_deg:deg(rightLeg.elbow),
    com_local_m:flight.body.center.toArray().map(x=>Number(x.toFixed(3)))});
}
function move(t,control){for(let i=0;i<120*t;i++)flight.update(1/120,control);}
sample('free float');
move(1.9,{z:1,boost:true});sample('main burn');
move(1.1,{brake:true,hold:true});sample('braking');
move(1.0,{roll:1});sample('roll');
move(1.6,{twoHand:true,hold:true});sample('two handed');
assert.ok(samples[0].left_knee_deg<-10 && samples[0].right_knee_deg<-20);
assert.ok(Math.abs(samples[1].left_knee_deg-samples[0].left_knee_deg)>4);
assert.ok(Math.abs(samples[2].left_spread_deg-samples[1].left_spread_deg)>7);
assert.ok(Math.abs(samples[3].right_hip_deg-samples[3].left_hip_deg)>6);
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(samples,null,2)+'\n');
console.log(samples);
