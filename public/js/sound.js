// Synthesized sounds (no audio files). The context starts on the first tap (browsers require it).
let ctx = null;

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone({ type = 'square', from, to, dur, gain = 0.2, delay = 0 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource();
  const g = ctx.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  fire() {
    tone({ type: 'sawtooth', from: 1400, to: 160, dur: 0.16, gain: 0.18 });
    tone({ type: 'square', from: 700, to: 90, dur: 0.12, gain: 0.08 });
    noise(0.06, 0.12);
  },
  distantShot() {
    tone({ type: 'sawtooth', from: 900, to: 140, dur: 0.12, gain: 0.04 });
  },
  empty() {
    tone({ type: 'square', from: 220, to: 200, dur: 0.05, gain: 0.08 });
  },
  reload() {
    tone({ type: 'triangle', from: 200, to: 600, dur: 0.25, gain: 0.12 });
    tone({ type: 'square', from: 900, to: 900, dur: 0.04, gain: 0.08, delay: 0.3 });
  },
  hitConfirm() {
    tone({ type: 'square', from: 1200, to: 1500, dur: 0.06, gain: 0.12 });
    tone({ type: 'square', from: 1600, to: 1900, dur: 0.06, gain: 0.1, delay: 0.07 });
  },
  kill() {
    [660, 880, 1320].forEach((f, i) =>
      tone({ type: 'square', from: f, to: f, dur: 0.1, gain: 0.12, delay: i * 0.09 }),
    );
  },
  hurt() {
    tone({ type: 'sawtooth', from: 180, to: 50, dur: 0.3, gain: 0.25 });
    noise(0.2, 0.2);
  },
  /** A drone charging its shot: a rising whine (spec: practice / drones fire back). */
  charge() {
    tone({ type: 'sawtooth', from: 220, to: 1100, dur: 1.15, gain: 0.07 });
    tone({ type: 'square', from: 110, to: 550, dur: 1.15, gain: 0.04 });
  },
  respawn() {
    tone({ type: 'triangle', from: 300, to: 1200, dur: 0.4, gain: 0.15 });
  },
};
