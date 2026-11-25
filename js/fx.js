// Sound (synthesized with WebAudio, no files), haptics, and visual juice.
export const settings = { sound: true, haptics: true, pace: 1 };
// Game speed presets: multiplier on every pause and bot think time.
export const PACES = [['Turbo', 0.6], ['Fast', 1], ['Normal', 1.5], ['Slow', 2.2], ['Very slow', 3.2]];

let ctx = null, master = null, noiseBuf = null;
function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlockAudio() { ac(); }

function noise({ dur = 0.06, freq = 3000, q = 1, type = 'bandpass', gain = 0.4, at = 0 }) {
  const c = ac(); if (!c || !settings.sound) return;
  const t = c.currentTime + at;
  const src = c.createBufferSource(); src.buffer = noiseBuf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
}
function tone({ freq = 440, dur = 0.15, type = 'sine', gain = 0.25, at = 0, slide = 0, attack = 0.005 }) {
  const c = ac(); if (!c || !settings.sound) return;
  const t = c.currentTime + at;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  chip(n = 1) {
    for (let i = 0; i < Math.min(n, 5); i++) {
      const at = i * 0.035 + Math.random() * 0.01;
      noise({ dur: 0.035, freq: 4200 + Math.random() * 1800, q: 6, gain: 0.35, at });
      tone({ freq: 2400 + Math.random() * 900, dur: 0.05, type: 'triangle', gain: 0.05, at });
    }
  },
  card() { noise({ dur: 0.09, freq: 1800, q: 0.7, gain: 0.25 }); },
  flip() { noise({ dur: 0.03, freq: 3500, q: 2, gain: 0.25 }); tone({ freq: 900, dur: 0.04, type: 'triangle', gain: 0.04 }); },
  check() { tone({ freq: 150, dur: 0.09, gain: 0.35, slide: 0.6 }); tone({ freq: 150, dur: 0.09, gain: 0.3, slide: 0.6, at: 0.11 }); },
  fold() { noise({ dur: 0.18, freq: 900, q: 0.5, type: 'lowpass', gain: 0.25 }); },
  tick() { tone({ freq: 1800, dur: 0.02, type: 'square', gain: 0.025 }); },
  tap() { tone({ freq: 660, dur: 0.05, type: 'triangle', gain: 0.08 }); },
  win(big = false) {
    const notes = big ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
    notes.forEach((f, i) => tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.16, at: i * 0.075 }));
    if (big) notes.forEach((f, i) => tone({ freq: f * 2, dur: 0.4, type: 'sine', gain: 0.05, at: 0.35 + i * 0.05 }));
  },
  lose() { tone({ freq: 330, dur: 0.35, type: 'triangle', gain: 0.14, slide: 0.7 }); tone({ freq: 247, dur: 0.5, type: 'triangle', gain: 0.12, at: 0.18, slide: 0.7 }); },
  heart() { tone({ freq: 65, dur: 0.16, gain: 0.55, slide: 0.7 }); tone({ freq: 60, dur: 0.2, gain: 0.4, slide: 0.7, at: 0.2 }); },
  riser() { tone({ freq: 180, dur: 1.1, type: 'sawtooth', gain: 0.03, slide: 3, attack: 0.6 }); },
  whoosh() { noise({ dur: 0.25, freq: 600, q: 0.6, gain: 0.12 }); },
  level() { [784, 988].forEach((f, i) => tone({ freq: f, dur: 0.18, type: 'square', gain: 0.04, at: i * 0.1 })); },
  ko() {
    noise({ dur: 0.5, freq: 200, q: 0.4, type: 'lowpass', gain: 0.5 });
    tone({ freq: 90, dur: 0.5, gain: 0.5, slide: 0.5 });
    [392, 523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.35, type: 'square', gain: 0.05, at: 0.12 + i * 0.07 }));
    [523, 659, 784].forEach((f) => tone({ freq: f, dur: 0.9, type: 'triangle', gain: 0.1, at: 0.5 }));
  },
  phase() {
    [110, 104, 98].forEach((f, i) => tone({ freq: f, dur: 0.5, type: 'sawtooth', gain: 0.07, at: i * 0.22, slide: 0.98 }));
    tone({ freq: 55, dur: 1.2, gain: 0.35, at: 0.1, slide: 0.8 });
  },
  reveal() { [1319, 1760, 2349].forEach((f, i) => tone({ freq: f, dur: 0.18, type: 'sine', gain: 0.08, at: i * 0.06 })); },
  buy() { [880, 1320].forEach((f, i) => tone({ freq: f, dur: 0.12, type: 'triangle', gain: 0.12, at: i * 0.07 })); sfx.chip(3); },
};

// ---- haptics ----
// Android: Vibration API. iOS 18+ Safari has no vibrate(), but toggling a native
// <input type=checkbox switch> gives a light system tick, which we use as a fallback.
const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;
let iosLabel = null;
function iosTick() {
  if (!iosLabel) {
    iosLabel = document.createElement('label');
    iosLabel.style.cssText = 'position:fixed;left:-100px;top:0;opacity:0;pointer-events:none';
    const inp = document.createElement('input'); inp.type = 'checkbox'; inp.setAttribute('switch', '');
    iosLabel.appendChild(inp); document.body.appendChild(iosLabel);
  }
  iosLabel.click();
}
const PATTERNS = {
  tick: 4, tap: 10, chip: 14, deal: 6, flip: 8, check: [12, 50, 12], fold: 18,
  raise: [18, 30, 26], allin: [40, 50, 40, 50, 90], heart: [30, 110, 45],
  win: [20, 40, 30, 40, 70], bigwin: [30, 40, 30, 40, 30, 40, 160], lose: [90], level: [15, 60, 15],
};
export function haptic(kind) {
  if (!settings.haptics) return;
  const p = PATTERNS[kind] ?? 10;
  if (window.AndroidHaptics) { try { window.AndroidHaptics.vibrate(JSON.stringify(Array.isArray(p) ? p : [p])); } catch {} }
  else if (canVibrate) { try { navigator.vibrate(p); } catch {} }
  else if (/iP(hone|ad|od)/.test(navigator.userAgent)) {
    const n = Array.isArray(p) ? Math.ceil(p.length / 2) : 1;
    for (let i = 0; i < n; i++) setTimeout(iosTick, i * 90);
  }
}

// ---- visuals ----
export const wait = (ms) => new Promise((r) => setTimeout(r, ms * settings.pace));

export function shake(el, strength = 6, dur = 380) {
  const k = [];
  for (let i = 0; i < 6; i++) {
    const s = strength * (1 - i / 6);
    k.push({ transform: `translate(${(Math.random() * 2 - 1) * s}px, ${(Math.random() * 2 - 1) * s}px)` });
  }
  k.push({ transform: 'none' });
  return el.animate(k, { duration: dur, easing: 'ease-out' }).finished.catch(() => {});
}

export function tweenNumber(el, from, to, dur = 450, fmt = (n) => n.toLocaleString()) {
  if (!el) return;
  if (el._tw) cancelAnimationFrame(el._tw);
  if (from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1) el._tw = requestAnimationFrame(step);
  };
  el._tw = requestAnimationFrame(step);
}

let confettiCanvas = null;
export function confetti(count = 120, originY = 0.45) {
  if (!confettiCanvas) {
    confettiCanvas = document.createElement('canvas');
    confettiCanvas.className = 'confetti';
    document.body.appendChild(confettiCanvas);
  }
  const cv = confettiCanvas, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const colors = ['#f6c453', '#ff6b6b', '#4fd1a5', '#6aa8ff', '#ffffff', '#c792ea'];
  const ps = Array.from({ length: count }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 60, y: innerHeight * originY,
    vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 13 - 4,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
    w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, c: colors[(Math.random() * colors.length) | 0], life: 1,
  }));
  const t0 = performance.now();
  const frame = (t) => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    let alive = false;
    for (const p of ps) {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      p.life = 1 - (t - t0) / 2600;
      if (p.y < innerHeight + 20 && p.life > 0) alive = true;
      g.save(); g.globalAlpha = Math.max(0, p.life); g.translate(p.x, p.y); g.rotate(p.r);
      g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); g.restore();
    }
    if (alive) requestAnimationFrame(frame); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(frame);
}
