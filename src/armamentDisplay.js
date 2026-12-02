const font = '"Microsoft YaHei UI","Microsoft YaHei",sans-serif';
const mono = 'Consolas,"Microsoft YaHei",monospace';
const phaseNames = {docked:'在架', launching:'出舱', deployed:'就位', returning:'返回', charging:'充能'};

export function showsFormation(info) {
  const a=info.armament;
  return a?.loadout==='remote' && (a.selected==='funnels' || info.pinnedPanel==='fire' || info.attention?.fire>=.48);
}

function label(c,value,x,y,size,ink,align='left',digits=false,maxWidth) {
  c.fillStyle=ink;
  c.font='600 '+size+'px '+(digits?mono:font);
  c.textAlign=align;
  c.textBaseline='middle';
  if(maxWidth) c.fillText(String(value),x,y,maxWidth);
  else c.fillText(String(value),x,y);
}
function line(c,x,y,u,v,t,width=1) {
  c.strokeStyle=t;
  c.lineWidth=width;
  c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
}
function inset(c,x,y,w,h,t) {
  c.fillStyle=t.well; c.fillRect(x,y,w,h);
  c.strokeStyle=t.grid; c.lineWidth=1; c.strokeRect(x+.5,y+.5,w-1,h-1);
}

// All radar coordinates are in the torso frame. The two plot axes share
// the same length scale; signed height is shown separately in the table.
export function paintFormation(c,info,t) {
  const a=info.armament, units=a.units;
  const w=630,h=c.canvas.height*w/c.canvas.width;
  c.save();
  c.scale(c.canvas.width/w,c.canvas.width/w);
  c.fillStyle=t.base; c.fillRect(0,0,w,h);
  const head=40,foot=h-31;
  const plotW=Math.min(202,foot-head+9), split=plotW+20;
  const plotLeft=info.preset==='linear'?52:8;
  const radius=Math.min((plotW+8-plotLeft)*.42,(foot-head-19)*.5);
  const cx=(plotLeft+plotW+8)*.5,cy=(head+foot+8)*.5;
  const scale=Math.max(5,...units.map(u=>Math.hypot(u.localPosition.x,u.localPosition.z)));
  const span=Math.ceil(scale/5)*5;
  const ready=units.filter(u=>u.readyToFire).length;
  label(c,'浮游编队',13,21,24,t.ink);
  label(c,'本机俯视',split+6,22,16,t.dim);
  // The panoramic dash has two physical retainers over the upper bezel.
  label(c,'可发 '+ready+'/'+units.length,info.preset==='panorama'?w*.72:w-22,22,18,t.accent,'right');
  line(c,8,head-2,w-8,head-2,t.edge,2);
  inset(c,plotLeft,head+4,plotW+8-plotLeft,foot-head-7,t);
  c.strokeStyle=t.grid;
  for (const factor of [.5,1]) {
    c.beginPath(); c.arc(cx,cy,radius*factor,0,2*Math.PI); c.stroke();
  }
  line(c,cx-radius,cy,cx+radius,cy,t.grid);
  line(c,cx,cy-radius,cx,cy+radius,t.grid);
  c.beginPath(); c.moveTo(cx,cy-6); c.lineTo(cx+5,cy+5); c.lineTo(cx,cy+3); c.lineTo(cx-5,cy+5);
  c.closePath(); c.fillStyle=t.mark; c.fill();
  label(c,'前',plotLeft+8,head+16,13,t.dim);
  label(c,span+' m',plotW,foot-13,14,t.dim,'right',true);
  for(const u of units) {
    const x=cx+u.localPosition.x*radius/span, y=cy+u.localPosition.z*radius/span;
    c.beginPath(); c.arc(x,y,4,0,2*Math.PI);
    c.fillStyle=u.readyToFire?t.accent:t.edge; c.fill();
    if(Math.hypot(x-cx,y-cy)>12) label(c,u.id,x+(x<cx?6:-6),y-7,14,t.ink,x<cx?'left':'right',true);
  }
  const col={unit:split+7,energy:split+86,link:split+194,height:w-24};
  const y0=head+15,row=(foot-y0-12)/3;
  label(c,'单元',col.unit,y0,15,t.dim); label(c,'电量',col.energy,y0,15,t.dim);
  label(c,'链路 / 状态',col.link,y0,15,t.dim); label(c,'高度 m',col.height,y0,15,t.dim,'right');
  units.forEach((u,i)=>{
    const y=y0+(i+.63)*row+9, tint=u.link?t.accent:t.mark;
    label(c,String(u.id).padStart(2,'0'),col.unit,y,25,t.ink,'left',true);
    label(c,Math.round(u.energy*100)+'%',col.energy,y,21,t.ink,'left',true);
    c.fillStyle=t.grid; c.fillRect(col.energy+50,y-6,31,8);
    c.fillStyle=tint; c.fillRect(col.energy+50,y-6,Math.round(31*u.energy),8);
    let state=phaseNames[u.phase]??'—';
    if(u.phase==='deployed')state=u.readyToFire?'待发':!u.link?'失联':!u.aligned?'转向':u.energy<.20?'低电':'复位';
    label(c,(u.link?'通':'断')+' · '+state,col.link,y,17,tint);
    const height=Math.round(u.localPosition.y);
    label(c,(height>0?'+':'')+height,col.height,y,19,t.ink,'right',true);
    line(c,split+4,y+row*.43,w-9,y+row*.43,t.grid);
  });
  label(c,'站速 '+info.speed.toFixed(1)+' m/s',split+6,h-14,17,t.dim);
  label(c,'目标 '+Math.round(info.range)+' m',w-24,h-14,17,t.dim,'right');
  c.restore();
}

export function paintWeaponStrip(c,info,t) {
  const a=info.armament, w=c.canvas.width,h=c.canvas.height;
  c.save();
  c.fillStyle=t.base; c.fillRect(0,0,w,h);
  const aspect=w/h, scale=w/500, height=h/scale;
  c.scale(scale,scale);
  const divider=aspect>4?225:232;
  inset(c,3,3,494,height-6,t);
  line(c,divider,10,divider,height-10,t.edge,2);
  const code={rifle:'BR',saber:'BS',hammer:'HM',bazooka:'BZ',funnels:'FN'}[a.selected];
  const cap=Number.isFinite(a.rifleCharge)?Math.round(a.rifleCharge*100)+'%':'—';
  label(c,(a.loadout==='close'?'近接':'远端')+'  /  '+code,14,height*.28,16,t.dim);
  label(c,a.label,14,height*.69,26,t.ink,'left',false,divider-23);
  let resource='';
  if(a.selected==='rifle') resource='电量 '+cap;
  if(a.selected==='bazooka') resource='余弹 '+a.rounds+' / 4';
  if(a.selected==='saber') resource='刃长 '+a.saberLength.toFixed(1)+' m';
  if(a.selected==='hammer') resource='索长 '+a.hammerLength.toFixed(1)+' m';
  if(a.selected==='funnels') resource='离架 '+a.units.filter(u=>!['docked','charging'].includes(u.phase)).length+' / '+a.units.length;
  label(c,a.status,divider+12,height*.28,17,t.mark,'left',false,157);
  label(c,resource,divider+12,height*.69,23,t.accent,'left',false,140);
  const detail=info.pinnedPanel==='fire' || info.attention?.fire>=.48;
  const echo=Number.isFinite(info.lastRange)?Math.round(info.lastRange)+' m':'—';
  label(c,detail?'命中 / 动作':'最近测距',486,height*.28,15,t.dim,'right');
  label(c,detail?info.hits+' / '+a.shots:echo,486,height*.69,21,t.ink,'right',true,86);
  c.restore();
}
