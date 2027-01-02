// 共通の道具: 乱数、数学、効果音とBGM、設定の保存
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: t => 1 - (1 - t) ** 3, inOut: t => t * t * (3 - 2 * t), back: t => Math.max(0, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2) };
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// 全員の画面で同じ並びになる乱数(種をそろえる)
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = list => list[Math.floor(r() * list.length)];
  r.shuffle = list => { const o = [...list]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return r;
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem('mochipa.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mochipa.' + k, JSON.stringify(v)); } catch { } },
};
export const settings = Object.assign({ bgm: 2, se: 3, shake: true }, store.get('settings', {}));
export const saveSettings = () => { store.set('settings', settings); audio.volumes(); };

// ---- 音。素材は使わず、その場で合成する ----
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freq = s => 440 * 2 ** ((N[s[0]] + (+s[1] + 1) * 12 - 69) / 12);
// 主旋律は一つ。場面ごとに速さ、音色、伴奏を変えて使い回す
const TUNE = 'G4 - A4 C5 D5 - C5 - A4 - C5 A4 G4 - - - E4 - G4 A4 C5 - A4 G4 D4 - E4 G4 D4 - - - G4 - A4 C5 D5 - E5 - G5 - E5 D5 C5 - - - A4 C5 - A4 G4 - E4 - G4 D4 - E4 C4 - - -'.split(' ');
const BASS = 'C3 G3 F3 C3 C3 A2 G2 G2 C3 G3 C3 C3 F3 C3 G2 C3'.split(' ');
const MOOD = {
  title: { bpm: 104, lead: 'triangle', drum: 1, arp: 0 },
  play: { bpm: 148, lead: 'square', drum: 2, arp: 1 },
  final: { bpm: 168, lead: 'square', drum: 3, arp: 1, up: 2 },
  calm: { bpm: 88, lead: 'sine', drum: 0, arp: 0 },
};
class Audio {
  constructor() { this.ctx = null; this.mood = null; this.step = 0; this.next = 0; }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(c.destination);
      this.se = c.createGain(); this.bg = c.createGain(); this.se.connect(comp); this.bg.connect(comp);
      const b = this.noise = c.createBuffer(1, c.sampleRate * .6, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.volumes(); setInterval(() => this.tick(), 40);
    }
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch?.(() => { });
  }
  volumes() { if (!this.ctx) return; this.se.gain.value = [0, .25, .5, .85][settings.se]; this.bg.gain.value = [0, .1, .2, .34][settings.bgm]; }
  tone(f, { t = 0, d = .12, type = 'triangle', v = .4, to = f, out = this.se, a = .004 } = {}) {
    if (!this.ctx) return; const c = this.ctx, s = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, s); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + d);
    g.gain.setValueAtTime(.0001, s); g.gain.linearRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(.0001, s + d);
    o.connect(g).connect(out); o.start(s); o.stop(s + d + .02);
  }
  hiss({ t = 0, d = .1, v = .3, f = 1800, q = 1, type = 'bandpass', out = this.se } = {}) {
    if (!this.ctx) return; const c = this.ctx, s = c.currentTime + t, n = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.0001, s + d); n.connect(fl).connect(g).connect(out); n.start(s); n.stop(s + d);
  }
  music(mood) { if (this.mood === mood) return; this.mood = mood; this.step = 0; this.next = 0; }
  tick() {
    if (!this.mood || !this.ctx || this.ctx.state !== 'running' || !settings.bgm || document.hidden) return;
    const m = MOOD[this.mood], dt = 30 / m.bpm, now = this.ctx.currentTime, up = 2 ** ((m.up || 0) / 12);
    if (this.next < now) this.next = now + .05;
    while (this.next < now + .16) {
      const t = this.next - now, i = this.step % 64, out = this.bg, n = TUNE[i], b = freq(BASS[i >> 2]) * up;
      if (n !== '-') this.tone(freq(n) * up, { t, d: dt * 1.7, type: m.lead, v: m.lead === 'square' ? .2 : .5, out });
      if (i % 4 === 0) this.tone(b, { t, d: dt * 2.4, type: 'triangle', v: .6, out });
      if (m.arp && i % 2) this.tone(b * (i % 4 === 1 ? 3 : 4), { t, d: dt * .6, type: 'triangle', v: .22, out });
      if (m.drum && i % 4 === 0) this.tone(150, { t, d: .14, to: 45, type: 'sine', v: .8, out });
      if (m.drum > 1 && i % 4 === 2) this.hiss({ t, d: .09, v: .35, f: 2200, out });
      if (m.drum > 2 || (m.drum && i % 2)) this.hiss({ t, d: .03, v: .14, f: 7500, type: 'highpass', out });
      this.step++; this.next += dt;
    }
  }
}
export const audio = new Audio();
const T = (...a) => audio.tone(...a), H = a => audio.hiss(a);
// 大事な音ほど大きく。出だしを強く、残響は短く
export const sfx = {
  tap() { T(520, { d: .07, to: 760, v: .3 }); },
  back() { T(520, { d: .09, to: 300, v: .25 }); },
  pop() { T(380, { d: .1, to: 980, v: .4, type: 'sine' }); },
  good(n = 0) { const k = 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, n)] / 12); T(523 * k, { d: .1, v: .4 }); T(784 * k, { t: .05, d: .16, v: .4 }); },
  gold() { [784, 988, 1175, 1568].forEach((f, i) => T(f, { t: i * .045, d: .16, v: .36 })); },
  bad() { T(220, { d: .26, to: 90, type: 'sawtooth', v: .4 }); H({ d: .12, v: .25, f: 500 }); },
  thud(p = 1) { T(170, { d: .16, to: 48, type: 'sine', v: .9 * p }); H({ d: .05, v: .4 * p, f: 900 }); },
  slap() { H({ d: .07, v: .6, f: 1300 }); T(260, { d: .12, to: 90, type: 'sine', v: .8 }); },
  hit() { H({ d: .12, v: .7, f: 800 }); T(300, { d: .2, to: 60, type: 'square', v: .35 }); },
  boom() { H({ d: .55, v: 1, f: 320, q: .5 }); T(130, { d: .5, to: 28, type: 'sine', v: 1 }); },
  whoosh() { H({ d: .18, v: .3, f: 1100, q: .7 }); },
  jump() { T(300, { d: .16, to: 720, type: 'square', v: .18 }); },
  tick() { T(1200, { d: .04, v: .2, type: 'square' }); },
  count() { T(440, { d: .14, v: .45, type: 'square' }); },
  go() { T(880, { d: .45, v: .45, type: 'square' }); T(1320, { d: .45, v: .25 }); },
  end() { H({ d: .3, v: .35, f: 3000 }); T(1046, { d: .3, v: .4, type: 'square' }); T(1046, { t: .16, d: .4, v: .4, type: 'square' }); },
  cheer() { [523, 659, 784, 1046].forEach((f, i) => T(f, { t: i * .09, d: .3, v: .4 })); H({ t: .2, d: .6, v: .12, f: 2600, q: .4 }); },
  fanfare() { [523, 523, 523, 698, 880, 784, 880, 1046].forEach((f, i) => T(f, { t: [0, .11, .22, .33, .5, .66, .78, .9][i], d: i === 7 ? .8 : .18, v: .36, type: 'square' })); },
  step(n) { T(330 * 2 ** (n * 2 / 12), { d: .1, v: .3, type: 'square' }); },
  note(i) { T([392, 523, 659, 784][i], { d: .26, v: .5 }); T([392, 523, 659, 784][i] * 2, { d: .12, v: .16 }); },
  sizzle() { H({ d: .2, v: .12, f: 5200 }); },
  drum() { T(190, { d: .3, to: 70, type: 'sine', v: 1 }); H({ d: .06, v: .35, f: 500 }); },
};
