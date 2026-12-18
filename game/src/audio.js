// Lantern sounds, synthesised with WebAudio — no audio files, no network.
// Every sound is a few oscillators with a soft envelope; muted state persists
// only for the visit, and the context starts on the first user gesture.

let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, { at = 0, length = 0.16, type = "sine", gain = 0.12, slideTo = null } = {}) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

function noiseBurst({ at = 0, length = 0.12, gain = 0.08, freq = 900 } = {}) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const start = ctx.currentTime + at;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

export const sounds = {
  unlock() {
    ensureContext();
  },
  select() {
    tone(880, { length: 0.09, type: "triangle", gain: 0.06 });
    tone(1175, { at: 0.05, length: 0.11, type: "triangle", gain: 0.05 });
  },
  deal() {
    noiseBurst({ length: 0.07, gain: 0.05, freq: 2400 });
    tone(660, { length: 0.08, type: "triangle", gain: 0.05 });
  },
  play() {
    tone(220, { length: 0.18, type: "triangle", gain: 0.14, slideTo: 330 });
    noiseBurst({ length: 0.09, gain: 0.06, freq: 700 });
  },
  spell() {
    [523, 659, 784].forEach((freq, i) => tone(freq, { at: i * 0.07, length: 0.22, type: "sine", gain: 0.09 }));
  },
  hit() {
    tone(140, { length: 0.16, type: "square", gain: 0.07, slideTo: 70 });
    noiseBurst({ length: 0.1, gain: 0.09, freq: 420 });
  },
  ward() {
    tone(1180, { length: 0.24, type: "sine", gain: 0.09, slideTo: 1560 });
  },
  heal() {
    [392, 523].forEach((freq, i) => tone(freq, { at: i * 0.09, length: 0.26, type: "sine", gain: 0.08 }));
  },
  turn() {
    tone(440, { length: 0.14, type: "triangle", gain: 0.08 });
    tone(587, { at: 0.1, length: 0.18, type: "triangle", gain: 0.08 });
  },
  win() {
    [523, 659, 784, 1047, 1319].forEach((freq, i) =>
      tone(freq, { at: i * 0.13, length: 0.42, type: "triangle", gain: 0.11 }),
    );
  },
  lose() {
    [392, 330, 262, 196].forEach((freq, i) =>
      tone(freq, { at: i * 0.17, length: 0.4, type: "sine", gain: 0.1 }),
    );
  },
};

export function setMuted(value) {
  muted = value;
  return muted;
}

export function isMuted() {
  return muted;
}
