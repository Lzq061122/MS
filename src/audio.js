import cabin from '../assets/audio/cabin.ogg';
import rocket from '../assets/audio/rocket.ogg';
import turbine from '../assets/audio/turbine.ogg';
import air from '../assets/audio/air.ogg';
import drill from '../assets/audio/drill.ogg';
import button from '../assets/audio/button.ogg';
import latch from '../assets/audio/latch.ogg';
import valve from '../assets/audio/valve.ogg';
import rifle from '../assets/audio/rifle.ogg';
import saber from '../assets/audio/saber.ogg';
import hammer from '../assets/audio/hammer.ogg';
import retract from '../assets/audio/retract.ogg';
import bazooka from '../assets/audio/bazooka.ogg';
import funnels from '../assets/audio/funnels.ogg';
import strike from '../assets/audio/strike.ogg';
import hullHit from '../assets/audio/hull-hit.ogg';
import ping from '../assets/audio/ping.ogg';
import confirm from '../assets/audio/confirm.ogg';
import warning from '../assets/audio/warning.ogg';

const loopClips = { cabin, rocket, turbine, air, drill };
const cues = {
  button: { data: button, gain: .35, pan: -.18, variation: .08 },
  latch: { data: latch, gain: .45, pan: .12, variation: .09 },
  valve: { data: valve, gain: .24, variation: .10 },
  rifle: { data: rifle, gain: .66, pan: .21, variation: .07 },
  saber: { data: saber, gain: .57, pan: .24, variation: .02 },
  hammer: { data: hammer, gain: .68, pan: .22, variation: .06 },
  retract: { data: retract, gain: .42, pan: .22, variation: .07 },
  bazooka: { data: bazooka, gain: .94, pan: .24, variation: .05 },
  funnels: { data: funnels, gain: .36, variation: .06 },
  strike: { data: strike, gain: .65, pan: .27, variation: .12 },
  hullHit: { data: hullHit, gain: .83, variation: .10 },
  ping: { data: ping, gain: .24, pan: -.10 },
  confirm: { data: confirm, gain: .31, pan: -.10 },
  warning: { data: warning, gain: .40 },
};

const unit = (value) => Math.min(1, Math.max(0, value));

export function createAudio() {
  let context, output, loading;
  let active = false, enabled = true, playGeneration = 0;
  let mainFiring = false, trimFiring = false, nextValveTime = 0;
  const loops = {}, buffers = {}, voices = new Set();

  function makeLoop(buffer, level, withPan) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = level;
    source.connect(gain);
    const pan = withPan ? context.createStereoPanner() : null;
    if (pan) gain.connect(pan).connect(output);
    else gain.connect(output);
    source.start();
    return { source, gain, pan, level, rate: 1, balance: 0 };
  }

  async function loadClip(data) {
    // The clips travel inside the HTML, including when it is opened as a file.
    try {
      return await context.decodeAudioData(data.slice().buffer);
    } catch (error) {
      console.warn('驾驶舱音效解码失败', error);
      return null;
    }
  }

  function start() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      output = context.createGain();
      output.gain.value = 0;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -9;
      compressor.knee.value = 12;
      compressor.ratio.value = 8;
      compressor.attack.value = .003;
      compressor.release.value = .12;
      output.connect(compressor).connect(context.destination);
      loading = Promise.all([
        ...Object.entries(loopClips).map(async ([name, data]) => {
          const buffer = await loadClip(data);
          if (buffer) loops[name] = makeLoop(buffer, name === 'cabin' ? .105 : 0, name !== 'cabin');
        }),
        ...Object.entries(cues).map(async ([name, { data }]) => {
          buffers[name] = await loadClip(data);
        }),
      ]);
    }
    active = true;
    setOutput();
    if (context.state !== 'running') context.resume().catch(() => {});
  }

  function setOutput() {
    if (!context) return;
    const now = context.currentTime;
    output.gain.setTargetAtTime(active && enabled ? .82 : 0, now, .011);
    if (active && enabled) return;
    playGeneration++;
    for (const source of voices) source.stop(now + .025);
    voices.clear();
  }

  function setLoop(loop, level, rate = 1, balance = 0) {
    if (!loop) return;
    const now = context.currentTime;
    if (Math.abs(level - loop.level) > .001 || level === 0 && loop.level !== 0) {
      loop.gain.gain.setTargetAtTime(level, now, level > loop.level ? .046 : .075);
      loop.level = level;
    }
    if (Math.abs(rate - loop.rate) > .005) {
      loop.source.playbackRate.setTargetAtTime(rate, now, .10);
      loop.rate = rate;
    }
    if (Math.abs(balance - loop.balance) > .012) {
      loop.pan.pan.setTargetAtTime(balance, now, .06);
      loop.balance = balance;
    }
  }

  function play(name, { gain = 1, pan, delay = 0 } = {}) {
    if (!context || !active || !enabled || !Object.hasOwn(cues, name)) return;
    const cue = cues[name];
    const generation = playGeneration, requestedAt = context.currentTime;
    function playClip() {
      const buffer = buffers[name];
      if (!buffer || generation !== playGeneration || context.currentTime - requestedAt > .28) return;
      const source = context.createBufferSource();
      const volume = context.createGain();
      const position = context.createStereoPanner();
      source.buffer = buffer;
      source.playbackRate.value = 1 + (Math.random() - .5) * (cue.variation ?? 0);
      volume.gain.value = gain * cue.gain;
      position.pan.value = pan ?? cue.pan ?? 0;
      source.connect(volume).connect(position).connect(output);
      voices.add(source);
      source.onended = () => {
        voices.delete(source);
        source.disconnect();
        volume.disconnect();
        position.disconnect();
      };
      source.start(Math.max(context.currentTime, requestedAt + delay));
    }
    if (buffers[name]) playClip();
    else loading.then(playClip);
  }

  function update(flight) {
    if (!context || !active) return;
    // Use real nozzle output. Inertial drift and head movement add no thrust sound.
    let mainLoad = 0, trimPower = 0, trimSide = 0, reversePower = 0;
    for (const port of flight.nozzles) {
      if (port.kind === 'main') mainLoad += port.level * .5;
      else {
        const power = port.level ** 2;
        trimPower += power;
        trimSide += power * port.position.x;
        if (port.direction.z > 0) reversePower += power;
      }
    }
    const main = unit((mainLoad - .025) / .975);
    const trim = unit((Math.sqrt(trimPower) - .045) / 1.18);
    const reverse = unit(Math.sqrt(reversePower) / .55);
    const trimPan = trimPower > .0025 ? Math.max(-.56, Math.min(.56, trimSide / trimPower * .32)) : 0;
    const hullRumble = .69 * main ** .83 + .37 * (1 - main) * reverse ** 1.16;
    setLoop(loops.rocket, hullRumble, .88 + .20 * main - .08 * reverse);
    setLoop(loops.turbine, .18 * main + .24 * main ** 2, .84 + .23 * main);
    setLoop(loops.air, .46 * trim ** .88, .93 + .13 * trim - .18 * reverse, trimPan);

    const { leftArm, rightArm, leftLeg, rightLeg } = flight.body.limbs;
    const left = Math.max(leftArm.speed.length() + Math.abs(leftArm.elbowSpeed) * .38, leftLeg.speed.length());
    const right = Math.max(rightArm.speed.length() + Math.abs(rightArm.elbowSpeed) * .38,
      rightLeg.speed.length(), flight.body.wristSpeed.length() * .46);
    const jointLoad = unit((Math.max(left, right) - .09) / 1.55);
    const jointPan = .43 * (right - left) / Math.max(.25, right + left);
    setLoop(loops.drill, .22 * jointLoad ** .86, .84 + .22 * jointLoad, jointPan);

    // Schmitt thresholds keep tiny trim corrections from rattling the valve.
    const mainOn = main > (mainFiring ? .08 : .17);
    const trimOn = Math.max(trim, reverse * .85) > (trimFiring ? .12 : .28);
    const now = context.currentTime;
    if (now >= nextValveTime && (mainOn && !mainFiring || trimOn && !trimFiring && !mainOn)) {
      play('valve', { gain: mainOn ? 1.05 : .70, pan: mainOn ? 0 : trimPan });
      nextValveTime = now + .24;
    }
    mainFiring = mainOn;
    trimFiring = trimOn;
  }

  function pause() {
    active = false;
    setOutput();
    for (const name of ['rocket', 'turbine', 'air', 'drill']) setLoop(loops[name], 0);
    mainFiring = false;
    trimFiring = false;
    nextValveTime = 0;
  }

  function setEnabled(value) {
    enabled = value;
    setOutput();
    if (value && active && context?.state !== 'running') context?.resume().catch(() => {});
  }

  return { start, pause, update, play, setEnabled };
}
