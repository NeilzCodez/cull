// All game sound is generated live with the Web Audio API. No audio files, nothing to license or download.
//
// Calm:  soft water lapping, a slow warm pad, and the odd distant bird.
// Fight: the pad ducks, a heartbeat drum kicks in and speeds up with line tension,
//        a tension tone rises as you reel, and the drag clicks when the fish takes line.
// Plus one-shot sounds for casts, bites, splashes, snaps, the livewell and the scale.

const PREF_KEY = "cull.sound";
const VOL_KEY = "cull.volume";
const DEFAULT_VOLUME = 0.3; // start quiet; players turn it up
const MAX_GAIN = 0.6;       // the slider at 100% is still well below full scale

let ctx = null;
let master, ambBus, padBus, fxBus, fightBus;
let enabled = readPref();
let volume = readVolume();
let fightOn = false;
let beatTimer = 0, clickTimer = 0;
let tensionOsc, tensionGain, tensionFilter;
let birdTimeout = null;

function readPref() {
  try { return localStorage.getItem(PREF_KEY) !== "off"; } catch { return true; }
}
function writePref(on) {
  try { localStorage.setItem(PREF_KEY, on ? "on" : "off"); } catch {}
}
function readVolume() {
  try {
    const v = parseFloat(localStorage.getItem(VOL_KEY));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_VOLUME;
  } catch { return DEFAULT_VOLUME; }
}
function targetGain() {
  return enabled ? volume * volume * MAX_GAIN : 0; // squared so the slider feels even to the ear
}

export const sound = {
  get enabled() { return enabled; },
  get volume() { return volume; },

  setVolume(v) {
    volume = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch {}
    if (volume > 0 && !enabled) { enabled = true; writePref(true); }
    if (ctx) ramp(master.gain, targetGain(), 0.08);
  },

  // Must be called from a tap or click: iPad Safari only allows audio to start after a user gesture.
  unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      // Lets game audio play on iPad even when the ring/silent switch is on silent (Safari 17+).
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
      ctx = new AC();
      build();
      // iPhone: also play one silent sample inside the tap so iOS fully wakes the audio system.
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = b;
        src.connect(ctx.destination);
        src.start(0);
      } catch {}
      ramp(master.gain, targetGain(), 2.5); // fade in instead of starting at full level
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  },

  // Phones suspend audio when the app goes to the background.
  suspend() { if (ctx && ctx.state === "running") ctx.suspend().catch(() => {}); },
  resume() { if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); },

  toggle() {
    enabled = !enabled;
    writePref(enabled);
    if (ctx) ramp(master.gain, targetGain(), 0.3);
    return enabled;
  },

  calm() {
    if (!ctx) return;
    fightOn = false;
    ramp(padBus.gain, 0.5, 2.5);
    ramp(ambBus.gain, 0.55, 2.5);
    ramp(fightBus.gain, 0, 0.6);
    ramp(tensionGain.gain, 0, 0.4);
  },

  fight() {
    if (!ctx) return;
    fightOn = true;
    beatTimer = 0;
    ramp(padBus.gain, 0.12, 0.4);
    ramp(ambBus.gain, 0.25, 0.4);
    ramp(fightBus.gain, 0.6, 0.4);
  },

  // Called every animation frame during a fight with the fight state.
  fightTick(s, dt) {
    if (!ctx || !fightOn) return;
    const t = Math.min(1, s.tension / 100);

    // Heartbeat drum: about 90 bpm when slack, up to about 170 bpm in the red.
    beatTimer -= dt;
    if (beatTimer <= 0) {
      const bpm = 90 + 80 * t;
      beatTimer = 60 / bpm;
      kick(0.4 + 0.25 * t);
    }

    // Tension tone climbs with tension while you reel.
    const now = ctx.currentTime;
    tensionOsc.frequency.setTargetAtTime(90 + 260 * t, now, 0.05);
    tensionFilter.frequency.setTargetAtTime(400 + 2200 * t, now, 0.05);
    tensionGain.gain.setTargetAtTime(s.holding ? 0.015 + 0.035 * t : 0.005, now, 0.08);

    // Drag clicks when the fish is pulling line off the reel.
    if (!s.holding) {
      clickTimer -= dt;
      if (clickTimer <= 0) {
        clickTimer = s.surge > 0 ? 0.035 : 0.09;
        click(s.surge > 0 ? 0.5 : 0.3);
      }
    }
  },

  // ---------- one-shots ----------
  cast() { if (ctx) { swish(0.25, 1800, 500, 0.25); later(0.28, () => plop(0.35)); } },
  bite() {
    if (!ctx) return;
    thunk(0.9);
    swish(0.35, 300, 2400, 0.35);
    later(0.05, () => chord([220, 277.2, 329.6, 440], 0.5, 0.5, "triangle", 1400));
  },
  miss() { if (ctx) { tone(330, 0.12, 0.25, "triangle", 220); later(0.12, () => tone(247, 0.25, 0.22, "triangle", 160)); } },
  landed() {
    if (!ctx) return;
    splash(0.7);
    later(0.15, () => arpeggio([392, 494, 587, 784], 0.09, 0.35));
  },
  snap() { if (ctx) { tone(1400, 0.08, 0.5, "square", 300); noiseBurst(0.12, 3000, "highpass", 0.4); later(0.15, () => tone(140, 0.5, 0.3, "triangle", 70)); } },
  spooled() { if (ctx) { for (let i = 0; i < 14; i++) later(i * 0.03, () => click(0.45)); later(0.5, () => tone(165, 0.5, 0.3, "triangle", 90)); } },
  keep() { if (ctx) { for (let i = 0; i < 5; i++) later(i * 0.07, () => bubble(500 + Math.random() * 500)); } },
  release() { if (ctx) splash(0.35); },
  cull() { if (ctx) { plop(0.5); later(0.1, () => splash(0.3)); } },
  weigh() { if (ctx) { tone(1320, 0.08, 0.25, "sine"); later(0.12, () => tone(1760, 0.12, 0.25, "sine")); } },
  card() { if (ctx) tone(880, 0.12, 0.18, "triangle"); },
  // Rod bell: a catfish rod tip twitching. Pitch differs per rod so you can tell them apart.
  bell(i = 0) { if (ctx) { const f = [2350, 2700, 3100][i % 3]; tone(f, 0.25, 0.16, "sine"); later(0.04, () => tone(f * 1.5, 0.18, 0.08, "sine")); } },
  load() { if (ctx) { thunk(0.7); swish(0.3, 400, 1600, 0.25); } },
  offer() { if (ctx) arpeggio([523, 659, 784], 0.07, 0.22); },
  motor() { if (ctx) { const n = noiseSource(); const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220; const g = env(0.35, 0.15, 1.3); n.connect(f).connect(g).connect(fxBus); n.start(); n.stop(ctx.currentTime + 1.6); } },
  madeIt() { if (ctx) arpeggio([392, 494, 587, 784, 988], 0.12, 0.4); },
  missedQuota() { if (ctx) arpeggio([392, 349, 311], 0.18, 0.3); },
};

// ---------- setup ----------
function build() {
  master = ctx.createGain();
  master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);

  ambBus = bus(0.55);
  padBus = bus(0.5);
  fxBus = bus(0.55);
  fightBus = bus(0);

  buildWater();
  buildPad();
  buildTension();
  scheduleBird();
}

function bus(v) {
  const g = ctx.createGain();
  g.gain.value = v;
  g.connect(master);
  return g;
}

// Water: brown noise through a low filter, swelling slowly like small waves on the hull.
function buildWater() {
  const src = noiseSource(true, "brown");
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 520;
  const g = ctx.createGain();
  g.gain.value = 0.35;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.13;
  const lfoAmt = ctx.createGain();
  lfoAmt.gain.value = 0.22;
  lfo.connect(lfoAmt).connect(g.gain);
  const lfo2 = ctx.createOscillator();
  lfo2.frequency.value = 0.07;
  const lfo2Amt = ctx.createGain();
  lfo2Amt.gain.value = 180;
  lfo2.connect(lfo2Amt).connect(f.frequency);
  src.connect(f).connect(g).connect(ambBus);
  src.start();
  lfo.start();
  lfo2.start();
}

// Pad: a soft open chord (D, A, E, F#) with slow detune and breathing volume.
function buildPad() {
  const notes = [73.4, 110, 164.8, 185];
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 700;
  const g = ctx.createGain();
  g.gain.value = 0.05;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.05;
  const amt = ctx.createGain();
  amt.gain.value = 0.02;
  lfo.connect(amt).connect(g.gain);
  for (const n of notes) {
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = n;
      o.detune.value = det;
      o.connect(f);
      o.start();
    }
  }
  f.connect(g).connect(padBus);
  lfo.start();
}

function buildTension() {
  tensionOsc = ctx.createOscillator();
  tensionOsc.type = "sawtooth";
  tensionOsc.frequency.value = 90;
  tensionFilter = ctx.createBiquadFilter();
  tensionFilter.type = "lowpass";
  tensionFilter.frequency.value = 400;
  tensionGain = ctx.createGain();
  tensionGain.gain.value = 0;
  tensionOsc.connect(tensionFilter).connect(tensionGain).connect(fightBus);
  tensionOsc.start();
}

// A distant bird every 10 to 25 seconds while things are calm.
function scheduleBird() {
  clearTimeout(birdTimeout);
  birdTimeout = setTimeout(() => {
    if (ctx && !fightOn && enabled && ctx.state === "running") bird();
    scheduleBird();
  }, 10000 + Math.random() * 15000);
}

function bird() {
  const base = 2600 + Math.random() * 1400;
  const chirps = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < chirps; i++) {
    later(i * 0.16, () => {
      const o = ctx.createOscillator();
      o.type = "sine";
      const t = ctx.currentTime;
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.06);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.11);
      const g = env(0.035, 0.01, 0.12);
      o.connect(g).connect(ambBus);
      o.start(t);
      o.stop(t + 0.15);
    });
  }
}

// ---------- building blocks ----------
function ramp(param, v, secs) {
  const t = ctx.currentTime;
  param.cancelScheduledValues(t);
  param.setValueAtTime(param.value, t);
  param.linearRampToValueAtTime(v, t + secs);
}

function later(secs, fn) { setTimeout(fn, secs * 1000); }

// A gain node with a quick attack and exponential decay, started now.
function env(peak, attack, decay) {
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

function tone(freq, dur, peak, type = "sine", endFreq) {
  const o = ctx.createOscillator();
  o.type = type;
  const t = ctx.currentTime;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  const g = env(peak * 0.5, 0.005, dur);
  o.connect(g).connect(fxBus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function chord(freqs, dur, peak, type, cutoff) {
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = cutoff;
  const g = env(peak * 0.25, 0.01, dur);
  f.connect(g).connect(fxBus);
  const t = ctx.currentTime;
  for (const fr of freqs) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = fr;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

function arpeggio(freqs, step, peak) {
  freqs.forEach((fr, i) => later(i * step, () => tone(fr, 0.35, peak, "triangle")));
}

let noiseBuffers = {};
function noiseBuffer(kind = "white") {
  if (noiseBuffers[kind]) return noiseBuffers[kind];
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else d[i] = w;
  }
  return (noiseBuffers[kind] = buf);
}

function noiseSource(loop = false, kind = "white") {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(kind);
  s.loop = loop;
  return s;
}

function noiseBurst(dur, freq, type, peak) {
  const s = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = env(peak, 0.005, dur);
  s.connect(f).connect(g).connect(fxBus);
  s.start();
  s.stop(ctx.currentTime + dur + 0.05);
}

function splash(peak) {
  const s = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  const t = ctx.currentTime;
  f.frequency.setValueAtTime(2500, t);
  f.frequency.exponentialRampToValueAtTime(500, t + 0.5);
  f.Q.value = 0.7;
  const g = env(peak, 0.01, 0.55);
  s.connect(f).connect(g).connect(fxBus);
  s.start(t);
  s.stop(t + 0.7);
}

function swish(dur, from, to, peak) {
  const s = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 2;
  const t = ctx.currentTime;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = env(peak, dur * 0.4, dur * 0.6);
  s.connect(f).connect(g).connect(fxBus);
  s.start(t);
  s.stop(t + dur + 0.05);
}

function plop(peak) {
  const o = ctx.createOscillator();
  const t = ctx.currentTime;
  o.frequency.setValueAtTime(600, t);
  o.frequency.exponentialRampToValueAtTime(150, t + 0.12);
  const g = env(peak * 0.5, 0.003, 0.14);
  o.connect(g).connect(fxBus);
  o.start(t);
  o.stop(t + 0.2);
}

function bubble(freq) {
  const o = ctx.createOscillator();
  const t = ctx.currentTime;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 1.8, t + 0.06);
  const g = env(0.12, 0.003, 0.07);
  o.connect(g).connect(fxBus);
  o.start(t);
  o.stop(t + 0.1);
}

function thunk(peak) {
  const o = ctx.createOscillator();
  const t = ctx.currentTime;
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
  const g = env(peak * 0.6, 0.003, 0.25);
  o.connect(g).connect(fxBus);
  o.start(t);
  o.stop(t + 0.3);
}

function kick(peak) {
  const o = ctx.createOscillator();
  const t = ctx.currentTime;
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak * 0.5, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(fightBus);
  o.start(t);
  o.stop(t + 0.25);
}

function click(peak) {
  const s = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 4000;
  const g = env(peak * 0.4, 0.001, 0.015);
  s.connect(f).connect(g).connect(fightBus);
  s.start();
  s.stop(ctx.currentTime + 0.03);
}
