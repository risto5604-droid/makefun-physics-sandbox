// SpanLab sound: tiny WebAudio bleeps, synthesised at run time — no audio
// files, no network. A click when a part is placed, a crack when a beam
// snaps, and a little chime when a load test is survived.

let ctx = null;
let muted = false;

function audio() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function blip(freq, dur, type, vol, slideTo = null) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  place() {
    blip(520, 0.07, 'triangle', 0.12);
  },
  snap() {
    blip(180, 0.16, 'sawtooth', 0.16, 60);
  },
  drop() {
    blip(300, 0.12, 'sine', 0.14, 140);
  },
  win() {
    blip(523, 0.12, 'triangle', 0.14);
    setTimeout(() => blip(659, 0.12, 'triangle', 0.14), 110);
    setTimeout(() => blip(784, 0.22, 'triangle', 0.16), 220);
  },
  fail() {
    blip(220, 0.3, 'sawtooth', 0.12, 90);
  },
  setMuted(m) {
    muted = m;
  },
};
