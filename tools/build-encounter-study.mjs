import { writeFile } from 'node:fs/promises';
import { Group, Scene } from 'three';
import { createAirframe } from '../src/airframe.js';
import { Armament } from '../src/armament.js';
import { Flight } from '../src/flight.js';
import { createRange } from '../src/range.js';

const hz = 90;
const count = Math.ceil(1.15 * hz);
const topView = v => [v.x, v.z].map(x => Number(x.toFixed(4)));

function record(speed) {
  const flight = new Flight();
  const range = createRange(new Scene());
  const hull = createAirframe(new Group(), flight);
  const arms = new Armament(flight, range, hull);
  const input = {hold: true};
  function step() {
    flight.update(1 / hz, input);
    range.update(1 / hz, flight);
    arms.update(1 / hz);
    hull.update(flight);
  }
  arms.reset('close');
  arms.select('saber');
  for (let i = 0; i < hz * 2; i++) step();
  for (let i = 0; i < 3; i++) range.selectNext();
  if (range.target.name !== '近接练习标') throw Error('训练信标已更换');
  flight.velocity.set(speed, 0, 0);
  if (!arms.trigger()) throw Error('军刀未就绪');
  let first = null;
  const frames = [];
  for (let i = 0; i <= count; i++) {
    if (i > 0) step();
    if (range.hits && first === null) first = i;
    // moveUnits reuses arms.tip. lastBase and lastTip retain the segment just swept.
    const blade = arms.state.saberLength > .1;
    frames.push({
      body: topView(flight.position),
      base: topView(blade ? arms.lastBase : arms.origin),
      tip: blade ? topView(arms.lastTip) : null,
    });
  }
  return {speed, first, frames, target: topView(range.target.position)};
}

const runs = [-8, 0, 8].map(record);
const payload = {hz, runs};

function replay({hz, runs}) {
  const get = id => document.getElementById(id);
  const canvas = get('plot');
  const ctx = canvas.getContext('2d');
  const cases = Array.from(document.querySelectorAll('[data-run]'));
  const names = ['向左漂移', '原位挥刀', '向右漂移'];
  const last = runs[0].frames.length - 1;
  let selected = 1, frame = runs[1].first ?? 0, playing = false, start = 0, task;
  const sec = index => (index / hz).toFixed(3);
  get('time').max = last;
  function draw() {
    const run = runs[selected], frames = run.frames, sample = frames[frame];
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const pixels = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * pixels) || canvas.height !== Math.round(height * pixels)) {
      canvas.width = Math.round(width * pixels);
      canvas.height = Math.round(height * pixels);
    }
    ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const unit = Math.min((width - 42) / 25, (height - 60) / 12);
    const x = a => width / 2 + (a - 1.8) * unit;
    const y = b => height / 2 + (b + 4.35) * unit;
    function line(a, b, color, weight = 1, dash = []) {
      ctx.beginPath(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = weight;
      ctx.moveTo(x(a[0]), y(a[1])); ctx.lineTo(x(b[0]), y(b[1])); ctx.stroke();ctx.setLineDash([]);
    }
    for (let a = -14; a <= 18; a += 2) line([a, -14], [a, 5], '#344743');
    for (let b = -14; b <= 5; b += 2) line([-21, b], [24, b], '#344743');
    line([-21,0], [24,0], '#657372', 1, [3,4]);
    line([0,-14], [0,5], '#657372', 1, [3,4]);
    // Muted successive segments depict the actual past blade poses at 1/15-second intervals.
    for (let i = 1; i <= frame; i++) {
      const f = frames[i], prev = frames[i - 1];
      if (f.tip && prev.tip) line(prev.tip, f.tip, '#b97557', 1.6);
      if (f.tip && i % 6 === 0) line(f.base, f.tip, '#98654d', 1);
    }
    line(frames[0].body, sample.body, '#91d2bb', 3);
    const [tx,tz] = run.target;
    const px = x(tx), py = y(tz);
    const hit = run.first !== null && frame >= run.first;
    const beaconColor = hit ? '#ffb57c' : '#d8ddc0';
    ctx.strokeStyle = beaconColor; ctx.lineWidth = 1.5;
    ctx.beginPath();ctx.arc(px,py,7,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle = beaconColor;ctx.fillRect(px-1.5,py-1.5,3,3);
    if (hit) {
      ctx.beginPath();ctx.arc(px,py,11,0,Math.PI*2);ctx.stroke();
    }
    ctx.fillStyle = '#e7e5d7';ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.fillText('信标中心',px+13,py-9);
    const bx = x(sample.body[0]), by = y(sample.body[1]);
    ctx.fillStyle = '#9ce0c9'; ctx.fillRect(bx-4,by-4,8,8);
    // This dashed link connects two measured points, not a drawing of an arm.
    line(sample.body, sample.base, '#89ac9b', 1, [2,4]);
    if (sample.tip) line(sample.base, sample.tip, '#ffe1ba', 3.2);
    ctx.beginPath();ctx.arc(x(sample.base[0]),y(sample.base[1]),3,0,Math.PI*2);
    ctx.fillStyle = '#e8bf9f';ctx.fill();
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#b7c9c1';
    ctx.fillText('↑ 初始前方',14,21);
    ctx.fillText('右 →',width-40,21);
    ctx.beginPath();ctx.strokeStyle = '#b7c9c1';ctx.lineWidth=1;
    ctx.moveTo(15,height-17);ctx.lineTo(15+2*unit,height-17);ctx.stroke();
    ctx.fillText('2 m',15,height-23);
    get('clock').textContent = sec(frame) + ' s';
    get('time').value = frame;
    get('time').setAttribute('aria-valuetext',sec(frame)+' 秒');
    get('result').textContent = hit ? '已触标' : frame === last ? '本次挥空' : '尚未触标';
    get('result').dataset.hit = hit ? 'yes' : 'no';
    get('distance').textContent = Math.abs(sample.body[0]-frames[0].body[0]).toFixed(2) + ' m';
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(task);
    get('play').textContent = '播放';
  }
  function play() {
    if (playing) { stop(); return; }
    if (frame >= last) frame = 0;
    start = performance.now() - (frame / hz) * 1000;
    playing = true;get('play').textContent='暂停';
    function advance(now) {
      frame = Math.max(0,Math.min(last, Math.floor((now - start) * hz / 1000)));
      draw();
      if (frame === last) stop(); else task=requestAnimationFrame(advance);
    }
    task=requestAnimationFrame(advance);
  }
  function select(i) {
    stop();selected = i;
    for (const [n,button] of cases.entries()) button.setAttribute('aria-pressed', String(i===n));
    get('case-name').textContent = names[i];
    get('first').textContent = runs[i].first === null ? '全程未触标' : sec(runs[i].first) + ' s';
    draw();
  }
  cases.forEach((button,i) => button.onclick = () => select(i));
  get('play').onclick = play;
  get('restart').onclick = () => {stop();frame=0;play();};
  get('time').oninput = e => {stop();frame=Number(e.target.value);draw();};
  new ResizeObserver(draw).observe(canvas);
  select(selected);
}

const documentText = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>近接交会 · 砾鸥</title><style>
*{box-sizing:border-box}html{color-scheme:light}body{margin:0;color:#202e28;background:#f3f1e9;font:15px/1.6 "Microsoft YaHei","PingFang SC",sans-serif}main{max-width:1170px;margin:auto;padding:25px clamp(14px,4vw,55px) 24px}a{color:#41554a;text-underline-offset:4px}header{display:flex;justify-content:space-between;align-items:center;padding:0 0 11px;border-bottom:1px solid #aab2a2;font-size:13px}header b{letter-spacing:.05em}
h1{font-size:clamp(32px,5vw,58px);line-height:1.08;letter-spacing:-.04em;margin:26px 0 6px}p{margin:0}.intro{max-width:62em;color:#535c50}
.workspace{display:grid;grid-template-columns:minmax(0,1fr) 242px;gap:1px;background:#bec4b7;border:1px solid #b7beae;margin-top:20px}figure{margin:0;min-width:0;background:#24332e}figcaption{display:flex;justify-content:space-between;align-items:center;gap:10px;color:#edf0df;padding:12px 17px;border-bottom:1px solid #546258;font-size:14px}.legend{display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:12px;color:#d4dbce}.legend i{font-style:normal}.legend b{color:#acd8c7}.legend em{font-style:normal;color:#e6ab8a}canvas{display:block;width:100%;height:clamp(275px,42vh,400px)}.note{padding:7px 16px 10px;color:#bec9b8;font-size:12px}
aside{background:#f9f8f0;padding:16px}h2,.term{font-size:13px;color:#566052;font-weight:500;letter-spacing:.03em;margin:0}.choices{display:grid;gap:4px;margin:8px 0 14px}button{color:inherit;background:transparent;border:1px solid #a9b3a6;cursor:pointer;font:inherit}button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid #d16d36;outline-offset:2px}.choices button{display:flex;justify-content:space-between;text-align:left;align-items:baseline;padding:5px 11px;font-size:14px}.choices span{font:12px Consolas,monospace}.choices button[aria-pressed=true]{background:#2e4337;color:#fff;border-color:#2e4337}.metrics{display:grid;gap:8px;border-top:1px solid #cdd1c4;padding-top:9px}.metric{display:flex;align-items:baseline;justify-content:space-between;gap:6px}.metric output{font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}#result[data-hit=yes]{color:#a54c29}
.transport{display:grid;grid-template-columns:auto auto minmax(80px,1fr) auto;gap:13px;align-items:center;padding:10px 14px;border:1px solid #b7beae;border-top:0;background:#f9f8f0}.transport button{padding:3px 12px;font-size:14px}.transport #play{background:#26392e;color:#fff}input{width:100%;accent-color:#a54c29;cursor:pointer}#clock{font:15px Consolas,monospace;font-variant-numeric:tabular-nums}.foot{font-size:13px;color:#535c50;margin-top:12px}
@media(max-width:720px){.workspace{grid-template-columns:1fr}aside{padding:10px 12px}.choices{grid-template-columns:repeat(3,1fr);margin:5px 0 8px}.choices button{display:grid;padding:4px 7px}.metrics{grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.metric{display:grid;gap:0}.transport{gap:6px;padding:8px}.transport button{padding:4px 8px}canvas{height:clamp(195px,51vw,330px)}figcaption{padding:8px}.legend{gap:7px}h1{margin-top:17px}.note{padding:4px 8px 6px}}@media(max-width:380px){main{padding:12px 8px}.legend{gap:5px;font-size:11px}}
</style><main><header><b>砾鸥 ／ 驾驶实验</b><a href="index.html">进入驾驶舱 ↗</a></header>
<h1>近接交会</h1><p class="intro">同一信标、同一位置、同一记挥刀。只改变出刀前的横向速度，比较光束刃何时扫过信标。</p>
<div class="workspace"><figure><figcaption><strong>俯视 · <span id="case-name"></span></strong><span class="legend"><i><b>■</b> 机体质心</i><i><em>━</em> 刃迹</i><i>◎ 信标</i></span></figcaption><canvas id="plot" aria-label="固定世界坐标下的机体与军刀俯视轨迹">俯视轨迹</canvas><p class="note">浅色线是当前刀刃，细线保留此前刃迹。信标符号标出中心，三维接触由训练场记录。</p></figure>
<aside><h2>出刀时的侧滑</h2><div class="choices" role="group" aria-label="侧滑试次"><button data-run>向左漂移 <span>8 m/s</span></button><button data-run>原位挥刀 <span>0 m/s</span></button><button data-run>向右漂移 <span>8 m/s</span></button></div>
<div class="metrics"><div class="metric"><span class="term">当前状态</span><output id="result"></output></div><div class="metric"><span class="term">首次触标</span><output id="first"></output></div><div class="metric"><span class="term">已横移</span><output id="distance"></output></div></div></aside></div>
<div class="transport"><button id="play">播放</button><button id="restart">重播</button><input id="time" type="range" min="0" step="1" aria-label="回放时间"><output id="clock"></output></div>
<p class="foot">使用 V0.6 的飞行、机体和军刀模块，每秒采样 90 次。出刀前设置侧滑速度，出刀后保持胸口朝向并松开平移键。切换试次会停在同一时刻，便于逐帧比较。</p></main>
<script>(${replay.toString()})(${JSON.stringify(payload)});</script></html>`;

await writeFile(new URL('../近接交会.html',import.meta.url),documentText,'utf8');
for (const run of runs) console.log(run.speed, run.first === null ? 'no contact' : (run.first / hz).toFixed(3) + ' s');
