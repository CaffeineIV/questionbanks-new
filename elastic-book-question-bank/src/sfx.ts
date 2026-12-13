// Tiny synthesized sound engine (no assets). Everything is generated with WebAudio.
let ctx: AudioContext | null = null;
let master: GainNode;
let nbuf: AudioBuffer;
let muted = typeof localStorage !== "undefined" && localStorage.getItem("qb-muted") === "1";

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("qb-muted", m ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (master) master.gain.value = m ? 0 : 0.9;
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nbuf.getChannelData(0);
    // slightly brown-ish noise: softer, more "papery/leathery" than pure white
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = last * 0.35 + w * 0.65;
      d[i] = last;
    }
  }
  if (ctx.state !== "running") void ctx.resume();
}

const ready = () => !!ctx && ctx.state === "running" && !muted;

interface NoiseOpts {
  at?: number;
  dur: number;
  type: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  gain: number;
  attack?: number;
}
function noise(o: NoiseOpts) {
  if (!ready() || !ctx) return;
  const t = ctx.currentTime + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = nbuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type;
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f0, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? o.dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random() * 1.5);
  src.stop(t + o.dur + 0.05);
}

interface ToneOpts {
  at?: number;
  dur: number;
  f0: number;
  f1?: number;
  type?: OscillatorType;
  gain: number;
  attack?: number;
}
function tone(o: ToneOpts) {
  if (!ready() || !ctx) return;
  const t = ctx.currentTime + (o.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

export const sfx = {
  hover() {
    noise({ dur: 0.07, type: "bandpass", f0: 2200, f1: 1100, q: 2, gain: 0.03 });
    tone({ dur: 0.08, f0: 300, f1: 210, gain: 0.025 });
  },
  /** book slides off the shelf */
  pull() {
    noise({ dur: 0.34, type: "bandpass", f0: 450, f1: 1500, q: 1.1, gain: 0.17, attack: 0.14 });
    noise({ at: 0.12, dur: 0.18, type: "highpass", f0: 3000, gain: 0.04 });
  },
  /** leather cover creaking + pages fluttering as it swings */
  cover() {
    noise({ dur: 0.5, type: "bandpass", f0: 240, f1: 560, q: 9, gain: 0.06, attack: 0.2 });
    noise({ at: 0.04, dur: 0.34, type: "bandpass", f0: 1200, f1: 3200, q: 0.8, gain: 0.07 });
    noise({ at: 0.18, dur: 0.22, type: "highpass", f0: 2600, f1: 5200, gain: 0.05 });
  },
  thud(s = 1) {
    tone({ dur: 0.26, f0: 135, f1: 46, gain: 0.4 * s, attack: 0.004 });
    noise({ dur: 0.11, type: "lowpass", f0: 520, f1: 160, gain: 0.26 * s, attack: 0.004 });
  },
  closeSwish() {
    noise({ dur: 0.26, type: "bandpass", f0: 1900, f1: 700, q: 0.9, gain: 0.09, attack: 0.08 });
  },
  click() {
    tone({ dur: 0.06, f0: 620, f1: 430, type: "triangle", gain: 0.09 });
  },
  on() {
    tone({ dur: 0.09, f0: 500, f1: 800, type: "triangle", gain: 0.09 });
  },
  off() {
    tone({ dur: 0.09, f0: 430, f1: 290, type: "triangle", gain: 0.08 });
  },
  page() {
    noise({ dur: 0.15, type: "bandpass", f0: 3600, f1: 1500, q: 0.8, gain: 0.08, attack: 0.04 });
  },
  correct() {
    tone({ dur: 0.18, f0: 660, gain: 0.11 });
    tone({ at: 0.08, dur: 0.26, f0: 990, gain: 0.1 });
  },
  wrong() {
    tone({ dur: 0.26, f0: 250, f1: 150, type: "triangle", gain: 0.16 });
  },
  start() {
    noise({ dur: 0.4, type: "bandpass", f0: 350, f1: 3200, q: 0.9, gain: 0.13, attack: 0.2 });
    tone({ dur: 0.3, f0: 300, f1: 640, type: "triangle", gain: 0.07 });
  },
  finish() {
    [523, 659, 784, 1047].forEach((f, i) => tone({ at: i * 0.1, dur: 0.3, f0: f, gain: 0.1 }));
  },
};
