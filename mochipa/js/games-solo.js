// 各自の画面で同時に進むミニゲーム。並びは seed で全員同じ。相手には live() の数値だけを送る。
// live()[0] は必ず「大きいほど上位」の点。fmt で画面用の言葉に直す。
import { TAU, clamp, lerp, ease, rng, sfx } from './core.js';
import { INK, LOOKS, rr, circle, ell, fs, text, shadow, mochi, hand } from './draw.js';
export const TOP = 78;
const steps = ev => t => { let v = ev[0][1]; for (const e of ev) { if (e[0] > t) break; v = e[1]; } return v; };
const fill = (g, c, W, H) => { g.fillStyle = c; g.fillRect(-20, -20, W + 40, H + 40); };
const rays = (g, x, y, c, t, n = 14) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = i / n * TAU + t * .08; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 1100, a, a + TAU / n / 2); g.fill(); } };
const tatami = (g, y, W, H) => { g.fillStyle = '#cfd68a'; g.fillRect(-20, y, W + 40, H - y + 20); g.fillStyle = '#4b6b3c'; g.fillRect(-20, y, W + 40, 8); g.strokeStyle = 'rgba(90,110,50,.25)'; g.lineWidth = 2; for (let i = y + 20; i < H; i += 12) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); } };
class Base {
  constructor(c) { Object.assign(this, c); this.score = 0; this.finished = false; this.stun = 0; this.look = this.players[this.me].look; this.pulse = 0; }
  update(dt) { this.stun = Math.max(0, this.stun - dt); this.pulse *= Math.exp(-dt * 12); this.tick?.(dt); }
  down() { } move() { } up() { }
  live() { return [this.score]; }
}

// 1. もちつき: 連打したいが、返し手をたたくと止まる
export class Mochitsuki extends Base {
  static meta = { id: 'mochitsuki', name: 'ぺったんもちつき', rule: '連打! でも手はたたかないで', op: 'mash', time: 12, color: '#e9503f', fmt: s => `${s}回` };
  static cpu(r, k, T) { const ev = [[0, [0]]]; let t = .5, n = 0; while (t < T) { t += r.range(.19, .3) / k; if (r() < .07) t += .7; ev.push([t, [++n]]); } return steps(ev); }
  constructor(c) { super(c); this.w = []; let t = 1.3; while (t < 12) { const d = this.rng.range(.45, .7); this.w.push([t, t + d]); t += d + this.rng.range(.6, 1.35); } this.a = 1; this.hurt = 0; }
  reach(t) { for (const [a, b] of this.w) { if (t > a - .28 && t < b + .16) return t < a ? (t - a + .28) / .28 : t > b ? 1 - (t - b) / .16 : 1; } return 0; }
  tick(dt) { this.a = Math.min(1, this.a + dt * 7); this.hurt = Math.max(0, this.hurt - dt); }
  down() {
    if (this.stun > 0) return; this.a = 0; const x = this.W / 2, y = this.H * .68;
    if (this.reach(this.t) > .55) { this.stun = .95; this.hurt = .95; sfx.bad(); this.fx.shake(12); this.fx.freeze(5); this.fx.say('いたっ!', x + 40, y - 90, 34, '#ffe14d'); this.fx.burst(x, y - 30, 10, ['#ffe14d', '#fff'], 260); return; }
    this.score++; this.pulse = 1; sfx.slap(); this.fx.shake(4); this.fx.burst(x, y - 24, 5, '#fff', 190, 6); if (this.score % 10 === 0) { this.fx.say(this.score + '回!', x, y - 130, 34, '#ffe14d'); sfx.good(this.score / 10); }
  }
  draw(g) {
    const { W, H } = this, x = W / 2, y = H * .68; fill(g, '#e9503f', W, H); rays(g, x, y, '#f0634a', this.t); g.fillStyle = '#b03030'; g.fillRect(-20, y + 84, W + 40, H);
    const h = this.reach(this.t); mochi(g, W - 52 + (1 - h) * 8, y + 20, 50, { ...LOOKS[4], id: 'mikan' }, { face: this.hurt ? 'shock' : 'normal', lx: -1, t: this.t, rot: -h * .15 });
    shadow(g, x, y + 92, 120, .3); g.beginPath(); g.moveTo(x - 104, y - 8); g.quadraticCurveTo(x - 96, y + 92, x - 62, y + 94); g.lineTo(x + 62, y + 94); g.quadraticCurveTo(x + 96, y + 92, x + 104, y - 8); g.closePath(); fs(g, '#b57a45', 6);
    g.strokeStyle = 'rgba(90,50,20,.4)'; g.lineWidth = 4; for (const q of [-50, 0, 50]) { g.beginPath(); g.moveTo(x + q, y + 24); g.lineTo(x + q * .8, y + 82); g.stroke(); }
    ell(g, x, y - 8, 104, 28); fs(g, '#8b5a30', 6);
    const s = Math.min(1, .55 + this.score * .006), p = this.pulse; ell(g, x, y - 16 - 10 * s + p * 8, 84 * s * (1 + p * .16), 30 * s * (1 - p * .45)); fs(g, '#fffaf0', 5);
    if (h > 0) { const hx = x + 190 - h * 168; g.beginPath(); g.moveTo(W + 30, y - 42); g.quadraticCurveTo(hx + 70, y - 72, hx, y - 34); g.quadraticCurveTo(hx - 14, y - 10, hx + 22, y - 12); g.quadraticCurveTo(hx + 80, y - 30, W + 30, y - 2); g.closePath(); fs(g, this.hurt ? '#ff6b6b' : '#fff4e2', 5); }
    const a = lerp(.02, -.95, ease.out(this.a)) - (this.stun ? .1 : 0); g.save(); g.translate(x - 150, y - 50); g.rotate(a); rr(g, -24, -7, 176, 14, 6); fs(g, '#d99a5b', 5); rr(g, 118, -44, 52, 88, 12); fs(g, '#c9834a', 6); g.fillStyle = '#a5632f'; g.fillRect(122, -24, 44, 8); g.restore();
    mochi(g, x - 150, y - 24, 46, this.look, { face: this.stun ? 'shock' : 'happy', sq: (1 - this.a) * .18, lx: 1, t: this.t });
    text(g, this.score, x, TOP + 62, 68 + this.pulse * 12);
  }
}

// 2. やきもち: 欲張るほど高得点、はじけたら0
export class Yakimochi extends Base {
  static meta = { id: 'yakimochi', name: 'ぷくーっとやきもち', rule: '押して ふくらませ、はじける前にはなす(3つ)', op: 'hold', time: 17, color: '#f4a62a', fmt: s => `${s}点` };
  static cpu(r, k) { const ev = [[0, [0, 0]]]; let t = .3, s = 0; for (let i = 0; i < 3; i++) { t += r.range(2.2, 3.6); if (r() > .22) s += Math.round(r.range(42, 82) * Math.min(1.1, k)); ev.push([t, [s, i + 1]]); t += .8; } return steps(ev); }
  constructor(c) { super(c); this.lim = [0, 1, 2].map(() => this.rng.range(.5, 1)); this.warn = this.lim.map(l => l - this.rng.range(.07, .24)); this.i = 0; this.s = 0; this.hold = false; this.wait = 0; this.res = []; }
  down() { if (this.wait <= 0 && this.i < 3) { this.hold = true; sfx.pop(); } }
  up() { if (!this.hold) return; this.hold = false; if (this.s > .08) this.bank(); }
  bank(p = Math.round(this.s * 100)) { this.score += p; this.res.push(p); this.fx.say('+' + p, this.W / 2, this.H * .36, 46, p > 75 ? '#ffe14d' : '#fff'); p > 75 ? sfx.gold() : sfx.good(3); this.fx.ring(this.W / 2, this.H * .56, 130); this.wait = .85; }
  tick(dt) {
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.i++; this.s = 0; if (this.i >= 3) this.finished = true; } return; }
    if (this.t >= 16.9 && this.hold) this.up();
    if (!this.hold) return; this.s += dt * (.15 + this.s * .36); if (Math.random() < dt * 9) sfx.sizzle();
    if (this.s >= this.lim[this.i]) { this.hold = false; this.res.push(0); sfx.boom(); this.fx.shake(18); this.fx.freeze(7); this.fx.burst(this.W / 2, this.H * .55, 26, ['#fff', '#ffe9c0', '#d88432'], 430, 11); this.fx.say('パーン!', this.W / 2, this.H * .36, 52, '#ffe14d'); this.boom = this.t; this.wait = 1; }
  }
  live() { return [this.score, this.res.length]; }
  draw(g) {
    const { W, H } = this, x = W / 2, y = H * .7; fill(g, '#f4a62a', W, H); rays(g, x, y - 80, '#f7b548', this.t); g.fillStyle = '#8c3b2a'; g.fillRect(-20, y + 30, W + 40, H);
    rr(g, x - 150, y + 6, 300, 92, 20); fs(g, '#5d5566', 7); for (let i = 0; i < 9; i++) { circle(g, x - 120 + i * 30, y + 44 + (i % 2) * 14, 15); g.fillStyle = `hsl(${12 + 12 * Math.sin(this.t * 5 + i)} 95% ${46 + 8 * Math.sin(this.t * 7 + i * 2)}%)`; g.fill(); }
    g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); g.moveTo(x - 168, y); g.lineTo(x + 168, y); g.stroke(); g.lineWidth = 3; for (let i = -7; i < 8; i++) { g.beginPath(); g.moveTo(x + i * 22, y); g.lineTo(x + i * 20, y + 14); g.stroke(); }
    if (this.i < 3 && !(this.boom && this.t - this.boom < 1)) {
      const s = this.s, d = s - this.warn[this.i], sh = d > 0 && this.hold ? 2 + d * 26 : 0, ox = (Math.random() - .5) * sh, r = 46, up = s * 190;
      if (up > 4) { ell(g, x + ox, y - 62 - up * .55, r * .5 + up * .58, 18 + up * .58); fs(g, d > 0 ? '#ffd9a0' : '#fffaf0', 6); ell(g, x + ox - up * .22, y - 74 - up * .8, up * .16, up * .1, -.5); g.fillStyle = '#fff'; g.fill(); }
      mochi(g, x + ox, y - 40, r, this.look, { face: sh ? 'shock' : this.hold ? 'angry' : this.wait > 0 ? 'happy' : 'normal', sq: this.hold ? .08 : 0, t: this.t, top: up < 4 });
      text(g, Math.round(s * 100), x, TOP + 58, 56 + s * 26, { fill: d > 0 ? '#ffe14d' : '#fff' });
    }
    for (let i = 0; i < 3; i++) { rr(g, x - 138 + i * 96, H - 68, 84, 46, 23); fs(g, this.res[i] == null ? '#b9614a' : this.res[i] ? '#fff' : '#5d5566', 4); text(g, this.res[i] == null ? (i === this.i ? '…' : '') : this.res[i] || '0', x - 96 + i * 96, H - 44, 24, { fill: this.res[i] ? INK : '#fff', stroke: null }); }
  }
}

// 3. 串だんご: 3つ並ぶ瞬間を待つか、すぐ刺すか
export class Kushi extends Base {
  static meta = { id: 'kushi', name: 'ぶすっと串だんご', rule: 'ねらって タップ! くりは さわると おれる', op: 'tap', time: 16, color: '#7cc4a0', fmt: s => `${s}点` };
  static cpu(r, k, T) { const ev = [[0, [0]]]; let t = .6, n = 0; while (t < T) { t += r.range(.7, 1.3) / k; n += r.pick([0, 1, 1, 2, 2, 6]); ev.push([t, [n]]); } return steps(ev); }
  constructor(c) {
    super(c); this.ys = [0, 1, 2].map(i => TOP + 66 + i * (this.H - TOP - 210) / 2.6); this.items = [];
    [0, 1, 2].forEach(row => { const dir = row % 2 ? -1 : 1, v = this.rng.range(78, 120) * dir; for (let t = -5; t < 17;) { this.items.push({ row, v, t0: t, kuri: this.rng() < .28, c: this.rng.int(0, 2), gone: 0 }); t += this.rng.range(.62, 1.05) * 90 / Math.abs(v) * 1.5; } });
    this.sx = this.W / 2; this.th = -1; this.got = []; this.shown = 0;
  }
  x(i) { const q = (this.t - i.t0) * i.v; return i.v > 0 ? q - 30 : this.W + 30 + q; }
  down(p) { if (this.stun > 0 || this.th >= 0) return; this.sx = clamp(p.x, 24, this.W - 24); this.th = 0; this.got = []; this.hitK = false; sfx.whoosh(); }
  tip() { const b = this.H - 86, top = TOP + 30; return this.th < 0 ? b : this.th < 1 ? lerp(b, top, ease.out(this.th)) : lerp(top, b, this.th - 1); }
  tick(dt) {
    if (this.th < 0) return; const up = this.th < 1; this.th += dt * (up ? 5.5 : 6);
    if (up && !this.hitK) { const y = this.tip(); for (const i of this.items) if (!i.gone && this.ys[i.row] > y && Math.abs(this.x(i) - this.sx) < (i.kuri ? 24 : 29) && !this.got.includes(i)) { if (i.kuri) { this.hitK = true; this.th = 2; this.stun = 1.05; this.got.forEach(q => q.gone = 1); this.got = []; sfx.bad(); this.fx.shake(13); this.fx.freeze(6); this.fx.say('ボキッ!', this.sx, this.ys[i.row] - 30, 36, '#ffe14d'); this.fx.burst(this.sx, this.ys[i.row], 12, ['#d99a5b', '#7a4a22'], 280); break; } this.got.push(i); sfx.pop(); this.fx.ring(this.sx, this.ys[i.row], 36); } }
    if (this.th >= 2) { this.th = -1; const n = this.got.length; if (n) { const p = n === 3 ? 6 : n; this.score += p; this.got.forEach(i => i.gone = 1); this.fx.say(n === 3 ? '三兄弟! +6' : '+' + p, clamp(this.sx, 80, this.W - 80), this.H - 150, n === 3 ? 40 : 30, n === 3 ? '#ffe14d' : '#fff'); n === 3 ? (sfx.gold(), this.fx.shake(6)) : sfx.good(n); } }
  }
  draw(g) {
    const { W, H } = this; fill(g, '#7cc4a0', W, H); this.ys.forEach((y, i) => { g.fillStyle = i % 2 ? '#8fd0af' : '#6ab58f'; g.fillRect(-20, y - 42, W + 40, 84); rr(g, -20, y + 26, W + 40, 13, 3); fs(g, '#c9834a', 4); }); g.fillStyle = '#3f8f74'; g.fillRect(-20, H - 84, W + 40, 120);
    const dango = (x, y, c, s = 1) => { circle(g, x, y, 25 * s); fs(g, ['#ff9db0', '#fffaf0', '#a5d86a'][c], 5); ell(g, x - 8, y - 9, 7, 4, -.5); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill(); g.fillStyle = INK; circle(g, x - 6, y + 1, 2.6); g.fill(); circle(g, x + 7, y + 1, 2.6); g.fill(); };
    const y = this.tip(); g.lineCap = 'round'; if (!(this.stun && this.hitK)) { g.beginPath(); g.moveTo(this.sx, H - 20); g.lineTo(this.sx, y); g.lineWidth = 15; g.strokeStyle = INK; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#f2c98a'; g.stroke(); }
    for (const i of this.items) { if (i.gone) continue; let x = this.x(i), yy = this.ys[i.row]; if (this.got.includes(i)) { x = this.sx; if (this.th > 1) yy = Math.max(yy, y + 24 + this.got.slice().sort((a, b) => a.row - b.row).indexOf(i) * 46); } if (x < -40 || x > W + 40) continue;
      if (i.kuri) { g.beginPath(); for (let a = 0; a < 20; a++) { const r = a % 2 ? 19 : 31; g.lineTo(x + Math.cos(a / 20 * TAU) * r, yy + Math.sin(a / 20 * TAU) * r); } g.closePath(); fs(g, '#7a4a22', 4); g.strokeStyle = '#fff'; g.lineWidth = 3.5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 11, yy - 7); g.lineTo(x + s * 4, yy - 2); g.stroke(); } } else dango(x, yy, i.c); }
    mochi(g, this.sx, H - 38, 36, this.look, { face: this.stun ? 'sad' : this.th >= 0 ? 'angry' : 'normal', ly: -1, sq: this.th >= 0 && this.th < 1 ? -.25 : 0, t: this.t }); text(g, this.score, W - 50, H - 42, 44);
  }
}

// 4. もちタワー
export class Tower extends Base {
  static meta = { id: 'tower', name: 'つみつみ かがみもち', rule: 'タイミングよく タップで つむ', op: 'tap', time: 18, color: '#6aa9e6', fmt: s => `${s}だん` };
  static cpu(r, k, T) { const ev = [[0, [0]]]; let t = .7, n = 0; while (t < T) { t += r.range(.85, 1.4) / k; if (r() > .13) n++; ev.push([t, [n]]); } return steps(ev); }
  constructor(c) { super(c); this.st = [{ x: this.W / 2, w: 190, c: 4 }]; this.cam = 0; this.combo = 0; this.fall = []; this.spawn(); }
  spawn() { const w = this.st.at(-1).w; this.cur = { w, ph: 0, c: this.st.length % 2 ? 0 : 4, v: Math.min(3.6, 1.75 + this.st.length * .1), s: this.st.length % 2 ? 1 : -1 }; }
  cx() { return this.W / 2 - this.cur.s * Math.cos(this.cur.ph) * 150; }
  tick(dt) { if (!this.stun) this.cur.ph += dt * this.cur.v; this.cam = lerp(this.cam, Math.max(0, this.st.length - 7) * 34, 1 - Math.exp(-dt * 8)); for (const f of this.fall) { f.y += f.vy * dt; f.vy += 1500 * dt; f.r += dt * f.vr; } this.fall = this.fall.filter(f => f.y < this.H + 100); }
  base() { return this.H - 92 + this.cam; }
  down() {
    if (this.stun) return; const p = this.st.at(-1), x = this.cx(), d = x - p.x, w = this.cur.w, y = this.base() - this.st.length * 34;
    if (Math.abs(d) >= w * .94) { this.fall.push({ x, y, w, vy: 0, r: 0, vr: d > 0 ? 3 : -3, c: this.cur.c }); this.stun = .6; this.combo = 0; sfx.bad(); this.fx.shake(8); this.fx.say('ずるっ', this.W / 2, y - 30, 32); this.cur.ph = 0; return; }
    if (Math.abs(d) < 7) { this.combo++; const nw = Math.min(190, w + (this.combo > 1 ? 14 : 0)); this.st.push({ x: p.x, w: nw, c: this.cur.c }); sfx.good(this.combo + 1); this.fx.ring(p.x, y, w * .7, '#ffe14d'); this.fx.say(this.combo > 1 ? `ぴったり×${this.combo}` : 'ぴったり!', this.W / 2, y - 34, 30, '#ffe14d'); }
    else { this.combo = 0; const nw = Math.max(44, w - Math.abs(d)), nx = p.x + d / 2; this.st.push({ x: nx, w: nw, c: this.cur.c }); const o = Math.abs(d); this.fall.push({ x: x + Math.sign(d) * (w / 2 - o / 2), y, w: o, vy: 0, r: 0, vr: Math.sign(d) * 5, c: this.cur.c }); sfx.thud(.8); }
    this.fx.shake(3); this.pulse = 1; this.score++; this.spawn();
  }
  slab(g, x, y, w, c, r = 0) { g.save(); g.translate(x, y); g.rotate(r); const h = 34; rr(g, -w / 2, -h / 2, w, h, Math.min(17, w / 2)); fs(g, LOOKS[c].c, 5); g.globalAlpha = .7; rr(g, -w / 2 + Math.min(12, w * .2), -h / 2 + 6, w * .3, 6, 3); g.fillStyle = '#fff'; g.fill(); g.restore(); }
  draw(g) {
    const { W, H } = this, b = this.base(); fill(g, '#6aa9e6', W, H); g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const y = ((i * 173 + this.cam * .5) % (H + 120)) - 60, x = (i * 139 + this.t * 9) % (W + 160) - 80; g.globalAlpha = .35; ell(g, x, y, 46, 17); g.fill(); ell(g, x + 16, y - 12, 24, 17); g.fill(); } g.globalAlpha = 1;
    rr(g, W / 2 - 130, b + 17, 260, 22, 5); fs(g, '#d94f3c', 5); g.beginPath(); g.moveTo(W / 2 - 90, b + 39); g.lineTo(W / 2 - 74, b + 130); g.lineTo(W / 2 + 74, b + 130); g.lineTo(W / 2 + 90, b + 39); fs(g, '#f0e0c0', 5);
    this.st.forEach((s, i) => this.slab(g, s.x, b - i * 34 + (i === this.st.length - 1 ? this.pulse * 5 : 0), s.w, s.c)); this.fall.forEach(f => this.slab(g, f.x, f.y, f.w, f.c, f.r));
    const top = b - this.st.length * 34; this.slab(g, this.cx(), top - (this.stun ? 10 : 4), this.cur.w, this.cur.c); mochi(g, this.cx(), top - 44, 26, this.look, { face: this.stun ? 'shock' : this.combo ? 'happy' : 'normal', lx: Math.sin(this.cur.ph) * this.cur.s, t: this.t }); text(g, this.score, W - 48, H - 44, 48);
  }
}

// 5. なかまはずれ
export class Nakama extends Base {
  static meta = { id: 'nakama', name: 'ひとりだけ ちがうもち', rule: 'ちがう ひとつを はやく タップ', op: 'tap', time: 16, color: '#b28ae0', fmt: s => `${s}こ` };
  static cpu(r, k, T) { const ev = [[0, [0]]]; let t = .5, n = 0; while (t < T) { t += r.range(1, 1.7) * (1 + n * .06) / k; ev.push([t, [++n]]); } return steps(ev); }
  constructor(c) { super(c); this.next(); }
  next() { const k = this.score, n = k < 2 ? 2 : k < 5 ? 3 : k < 11 ? 4 : 5, r = this.rng, look = r.int(0, 7); this.n = n; this.odd = r.int(0, n * n - 1); this.a = { look, face: 'normal' }; const ty = r.int(0, k < 3 ? 1 : 3); this.b = ty === 0 ? { look, face: 'happy' } : ty === 1 ? { look: (look + r.int(1, 7)) % 8, face: 'normal' } : ty === 2 ? { look, face: 'sad' } : { look, face: 'sleep' }; if (k > 6 && ty > 1) { this.a.face = 'sad'; this.b.face = ty === 2 ? 'angry' : 'normal'; } this.born = this.t || 0; }
  cell(i) { const s = (this.W - 28) / this.n, y0 = TOP + (this.H - TOP - s * this.n) / 2 + 6; return [14 + s * (i % this.n + .5), y0 + s * (Math.floor(i / this.n) + .5), s]; }
  down(p) { if (this.stun) return; for (let i = 0; i < this.n ** 2; i++) { const [x, y, s] = this.cell(i); if (Math.abs(p.x - x) < s / 2 && Math.abs(p.y - y) < s / 2) { if (i === this.odd) { this.score++; sfx.good(this.score % 8); this.fx.ring(x, y, s * .6, '#ffe14d'); this.fx.burst(x, y, 10, ['#ffe14d', '#fff'], 240); this.next(); } else { this.stun = .8; this.wrong = i; sfx.bad(); this.fx.shake(8); this.fx.say('ちがうよ', x, y - s * .4, 28); } return; } } }
  draw(g) { const { W, H } = this; fill(g, '#b28ae0', W, H); g.fillStyle = '#a67cd6'; for (let y = 0; y < H; y += 50) for (let x = (y / 50 % 2) * 25; x < W + 20; x += 50) { circle(g, x, y, 9); g.fill(); } const pop = ease.back(clamp((this.t - this.born) * 6, 0, 1)); for (let i = 0; i < this.n ** 2; i++) { const [x, y, s] = this.cell(i), o = i === this.odd ? this.b : this.a; rr(g, x - s * .46, y - s * .46, s * .92, s * .92, 16); g.fillStyle = this.stun && this.wrong === i ? '#e9503f' : 'rgba(255,255,255,.28)'; g.fill(); mochi(g, x, y + s * .07, s * .29 * pop, o.look, { face: o.face, t: 0 }); } if (this.stun) { g.fillStyle = 'rgba(58,31,53,.25)'; g.fillRect(0, TOP, W, H); } text(g, this.score, W / 2, Math.min(TOP + 34, this.cell(0)[1] - this.cell(0)[2] / 2 - 4), 40); }
}

// 6. もちキャッチ
export class Catch extends Base {
  static meta = { id: 'catch', name: 'ふってきた! おもち', rule: '左右に うごかして キャッチ', op: 'drag', time: 17, color: '#59c3d6', fmt: s => `${s}点` };
  static cpu(r, k, T) { const ev = [[0, [0]]]; let t = 1.4, n = 0; while (t < T) { t += r.range(.4, .8) / k; n = Math.max(0, n + r.pick([1, 1, 1, 1, 3, -2, 0])); ev.push([t, [n]]); } return steps(ev); }
  constructor(c) { super(c); this.x = this.tx = this.W / 2; this.items = []; for (let t = .2; t < 15.4;) { const r = this.rng, x = r.range(34, this.W - 34), g = r() < .13; this.items.push({ t, x, v: r.range(250, 330) + t * 11, k: g ? 2 : r() < .24 ? 1 : 0, l: r.int(0, 7), sp: r.range(-3, 3) }); if (g) this.items.push({ t: t + .05, x: clamp(x + r.pick([-1, 1]) * 62, 30, this.W - 30), v: 300 + t * 11, k: 1, sp: 3 }); t += r.range(.28, .5) - t * .008; } }
  move(p) { if (p.held) this.tx = clamp(this.tx + p.dx * 1.35, 36, this.W - 36); }
  tick(dt) {
    const ox = this.x; this.x = lerp(this.x, this.tx, 1 - Math.exp(-dt * 26)); this.vx = (this.x - ox) / dt; const by = this.H - 108;
    for (const i of this.items) { if (i.gone || this.t < i.t) continue; const py = i.y ?? -40; i.y = TOP - 30 + (this.t - i.t) * i.v; if (py < by + 6 && i.y >= by - 14 && Math.abs(i.x - this.x) < (i.k === 1 ? 46 : 62)) { i.gone = 1; this.pulse = 1; if (i.k === 1) { this.score = Math.max(0, this.score - 2); sfx.bad(); this.fx.shake(11); this.fx.freeze(4); this.fx.say('-2', i.x, by - 30, 36, '#ff8d7a'); } else { const p = i.k ? 3 : 1; this.score += p; i.k ? sfx.gold() : sfx.pop(); this.fx.say('+' + p, i.x, by - 30, i.k ? 40 : 28, i.k ? '#ffe14d' : '#fff'); if (i.k) this.fx.burst(i.x, by, 14, '#ffe14d', 260); } } if (i.y > this.H + 40) i.gone = 1; }
  }
  draw(g) {
    const { W, H } = this, by = H - 108; fill(g, '#59c3d6', W, H); rays(g, W / 2, H, '#6fcfdf', this.t); g.fillStyle = '#3f8f74'; g.fillRect(-20, H - 46, W + 40, 80); g.fillStyle = '#59ab83'; g.fillRect(-20, H - 46, W + 40, 10);
    for (const i of this.items) { if (i.gone || this.t < i.t || i.y == null) continue; if (i.k === 1) { g.beginPath(); for (let a = 0; a < 20; a++) { const r = a % 2 ? 16 : 27, q = a / 20 * TAU + this.t * i.sp; g.lineTo(i.x + Math.cos(q) * r, i.y + Math.sin(q) * r); } g.closePath(); fs(g, '#7a4a22', 4); } else if (i.k === 2) { ell(g, i.x, i.y, 42 + Math.sin(this.t * 14) * 4, 42 + Math.sin(this.t * 14) * 4); g.fillStyle = 'rgba(255,240,150,.45)'; g.fill(); mochi(g, i.x, i.y, 25, { c: '#ffd52e', d: '#e39a00' }, { face: 'happy' }); } else mochi(g, i.x, i.y, 20, { c: '#fffaf0', d: '#e3c6a4' }, { rot: Math.sin(this.t * i.sp) * .3 }); }
    shadow(g, this.x, H - 36, 50, .3); mochi(g, this.x, H - 62, 36, this.look, { face: 'happy', ly: -1, sq: this.pulse * .22, rot: clamp(this.vx * .0005, -.25, .25), t: this.t, top: false }); g.beginPath(); g.moveTo(this.x - 62, by); g.lineTo(this.x - 46, by + 22); g.lineTo(this.x + 46, by + 22); g.lineTo(this.x + 62, by); g.closePath(); fs(g, '#d94f3c', 5); rr(g, this.x - 68, by - 9, 136, 12, 5); fs(g, '#f0e0c0', 5); text(g, this.score, W / 2, TOP + 46, 54);
  }
}

// 7. だるまさんがころんだ
export class Daruma extends Base {
  static meta = { id: 'daruma', name: 'ねこさんが ころんだ', rule: '押すと すすむ。ふりむいたら はなして!', op: 'hold', time: 24, color: '#7fbf5a', fmt: s => s > 1000 ? `${((24 - (s - 1000) / 100)).toFixed(1)}秒でゴール` : `${Math.round(s / 10)}%` };
  constructor(c) { super(c); this.tl = Daruma.line(this.seed, 24); this.pos = 0; this.hold = false; this.wasLook = false; }
  static line(seed, T) { const r = rng(seed ^ 0x5bd1), o = []; let t = .6; while (t < T) { const a = r.range(1.1, 2.7) * (r() < .25 ? .6 : 1), l = r.range(.8, 1.35); o.push({ s: t, a: t + a, b: t + a + l }); t += a + l; } return o; }
  static state(tl, t) { for (const q of tl) { if (t < q.a) return { look: 0, k: clamp((t - q.s) / (q.a - q.s), 0, 1), turn: clamp((t - q.a + .2) / .2, 0, 1) }; if (t < q.b) return { look: 1, since: t - q.a, turn: 1, left: q.b - t }; } return { look: 0, k: 0, turn: 0 }; }
  static cpu(r, k, T, seed) { const tl = Daruma.line(seed, T); const ev = [[0, [0, 0, 0, 0]]]; let p = 0, goal = 0, st = 0, late = {}; for (let t = 0; t < T; t += .1) { const s = Daruma.state(tl, t); if (s.look && !late[Math.round(t - s.since)]) { const key = Math.round(t - s.since); late[key] = 1; if (r() < .13 && p > 50) { p = Math.max(0, p - 170); st = t + 1; } } const mv = !s.look && t > st && !(s.turn > .1) && p < 1000 && s.k > .1; if (mv) p += 9.2 * k; if (p >= 1000 && !goal) goal = 1000 + (T - t) * 100; ev.push([t, [Math.round(goal || p), Math.min(1000, p), mv ? 1 : 0, t < st ? 1 : 0]]); } return steps(ev); }
  down() { this.hold = true; } up() { this.hold = false; }
  tick(dt) {
    const s = Daruma.state(this.tl, this.t); if (s.look && !this.wasLook) { sfx.hit(); this.fx.shake(5); } this.wasLook = !!s.look; if (!s.look && !this.finished) { const q = Math.floor(s.k * 7); if (q !== this.q) { this.q = q; sfx.tick(); } }
    if (this.finished) return; const mv = this.hold && !this.stun; if (mv && s.look && s.since > .17) { this.pos = Math.max(0, this.pos - 170); this.stun = 1; sfx.bad(); this.fx.shake(14); this.fx.freeze(6); this.fx.say('みつかった!', this.W / 2, this.H * .5, 38, '#ffe14d'); } else if (mv) { this.pos += dt * 100; if (Math.floor(this.pos / 28) !== this.ft) { this.ft = Math.floor(this.pos / 28); sfx.thud(.18); } }
    this.score = Math.round(Math.min(999, this.pos)); if (this.pos >= 1000) { this.pos = 1000; this.score = Math.round(1000 + (24 - this.t) * 100); this.finished = true; sfx.cheer(); this.fx.say('ゴール!', this.W / 2, this.H * .5, 54, '#ffe14d'); }
  }
  live() { return [this.score, Math.round(this.pos), this.hold && !this.stun ? 1 : 0, this.stun ? 1 : 0]; }
  draw(g) {
    const { W, H } = this, y1 = TOP + 190, y0 = H - 58, s = Daruma.state(this.tl, this.t); fill(g, '#7fbf5a', W, H); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#8dcb66' : '#74b350'; g.fillRect(i * W / 4, y1 - 20, W / 4, H); } g.fillStyle = s.look ? '#e9503f' : '#5d9c40'; g.fillRect(-20, -20, W + 40, y1 + 4);
    for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#fff' : INK; g.fillRect(i * W / 20, y1 - 16 + (i % 2) * 0, W / 20, 10); g.fillStyle = i % 2 ? INK : '#fff'; g.fillRect(i * W / 20, y1 - 6, W / 20, 10); }
    const cx = W / 2, cy = TOP + 96, tn = s.turn; g.save(); g.translate(cx, cy); const sx = s.look ? 1 : 1 - tn * .6; g.scale(sx, 1); for (const q of [-1, 1]) { g.beginPath(); g.moveTo(q * 20, -44); g.lineTo(q * 50, -72); g.lineTo(q * 56, -16); g.closePath(); fs(g, '#f0a05c', 6); } rr(g, -62, -50, 124, 108, 50); fs(g, '#f0a05c', 6);
    if (s.look) { for (const q of [-1, 1]) { circle(g, q * 25, -6, 16); fs(g, '#ffe14d', 4); ell(g, q * 25, -6, 4, 12); g.fillStyle = INK; g.fill(); } g.beginPath(); g.moveTo(-12, 20); g.quadraticCurveTo(0, 32, 12, 20); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); } else { g.strokeStyle = '#c0662a'; g.lineWidth = 7; for (const q of [-20, 0, 20]) { g.beginPath(); g.moveTo(q, -44); g.lineTo(q, -18); g.stroke(); } g.beginPath(); g.moveTo(0, 44); g.quadraticCurveTo(40 + Math.sin(this.t * 4) * 30, 40, 38 + Math.sin(this.t * 4) * 34, 0); g.lineWidth = 20; g.strokeStyle = INK; g.stroke(); g.lineWidth = 10; g.strokeStyle = '#f0a05c'; g.stroke(); } g.restore();
    const chant = 'ねこさんがころんだ'; text(g, s.look ? 'ころんだ!' : chant.slice(0, Math.ceil((s.k || 0) * 6)), cx, TOP + 22, s.look ? 38 : 28, { fill: s.look ? '#ffe14d' : '#fff' });
    this.players.forEach((p, i) => { const l = i === this.me ? this.live() : this.lives[i] || [0, 0, 0, 0], sm = this.sm ||= []; sm[i] = i === this.me ? l[1] : lerp(sm[i] ?? 0, l[1] || 0, .18); const x = W / 8 + i * W / 4, y = lerp(y0, y1 - 26, sm[i] / 1000); shadow(g, x, y + 28, 30); if (i === this.me) { g.beginPath(); g.moveTo(x - 10, y - 70); g.lineTo(x + 10, y - 70); g.lineTo(x, y - 57); g.closePath(); fs(g, '#ffe14d', 4); } mochi(g, x, y + (l[2] ? -Math.abs(Math.sin(this.t * 13)) * 12 : 0), 31, p.look, { face: l[3] ? 'sad' : l[1] >= 1000 ? 'happy' : s.look ? 'shock' : 'normal', rot: l[3] ? Math.sin(this.t * 30) * .2 : 0, ly: -1, sq: l[2] ? Math.sin(this.t * 26) * .1 : 0, t: this.t + i }); });
  }
}

// 8. かぞえて
export class Count extends Base {
  static meta = { id: 'count', name: 'はこの中 なんこ?', rule: 'はこに のこった おもちを かぞえて', op: 'watch', time: 15, hide: true, color: '#f07f9a', fmt: (s, l) => s === 0 ? `ぴったり ${l?.[1] ?? ''}こ!` : `${l?.[1] ?? '?'}こ(${-s}こ ちがい)` };
  static plan(seed) { const r = rng(seed ^ 0x77), ev = []; let n = 0, t = .3; while (t < 7.6) { const out = n > 2 && r() < .32; n += out ? -1 : 1; ev.push({ t, out, l: r.int(0, 7) }); t += r.range(.18, .5); } return { ev, n }; }
  static cpu(r, k, T, seed) { const { n } = Count.plan(seed), a = Math.max(0, n + r.pick(k > 1 ? [0, 0, 1, -1] : [0, 1, -1, 2, -2])); return t => t < 11 ? [-99, 0] : [-Math.abs(a - n), a]; }
  constructor(c) { super(c); const p = Count.plan(this.seed); this.ev = p.ev; this.n = p.n; this.ans = 5; this.score = -Math.abs(5 - p.n); }
  btn() { const y = this.H * .78; return [[this.W / 2 - 128, y, -1], [this.W / 2 + 128, y, 1]]; }
  down(p) { if (this.t < 8.6 || this.finished) return; for (const [x, y, d] of this.btn()) if (Math.hypot(p.x - x, p.y - y) < 62) { this.ans = clamp(this.ans + d, 0, 30); this.score = -Math.abs(this.ans - this.n); this.pulse = 1; sfx.tap(); } }
  live() { return [this.score, this.ans]; }
  tick() { for (const e of this.ev) if (!e.s && this.t > e.t + (e.out ? 0 : .42)) { e.s = 1; this.pulse = .8; e.out ? sfx.jump() : sfx.pop(); } }
  draw(g) {
    const { W, H } = this, x = W / 2, y = H * .5; fill(g, '#f07f9a', W, H); tatami(g, H * .58, W, H); shadow(g, x, y + 76, 108);
    for (const e of this.ev) { const k = (this.t - e.t) / .5; if (k < 0 || k > 1) continue; const a = e.out ? k : 1 - k, xx = x + (e.out ? 1 : -1) * a * 210, yy = y - 60 - Math.sin(k * Math.PI) * 120 + (e.out ? k : 1 - k) * 90; mochi(g, xx, yy, 24, { c: '#fffaf0', d: '#e3c6a4' }, { rot: k * 6 * (e.out ? 1 : 1), face: 'happy' }); }
    const p = this.pulse; g.save(); g.translate(x, y + 74); g.scale(1 + p * .07, 1 - p * .08); rr(g, -88, -124, 176, 124, 12); fs(g, '#d94f3c', 7); g.fillStyle = '#b93b2c'; g.fillRect(-84, -44, 168, 20); rr(g, -96, -138, 192, 24, 8); fs(g, '#f0e0c0', 6); text(g, '?', 0, -66, 54); g.restore();
    if (this.t > 8.2) { text(g, 'なんこ のこってる?', x, TOP + 50, 30); text(g, this.ans, x, H * .78, 76 + this.pulse * 14); for (const [bx, by, d] of this.btn()) { circle(g, bx, by + 6, 46); g.fillStyle = INK; g.fill(); circle(g, bx, by, 46); fs(g, '#ffe14d', 6); g.fillStyle = INK; rr(g, bx - 20, by - 6, 40, 12, 5); g.fill(); if (d > 0) { rr(g, bx - 6, by - 20, 12, 40, 5); g.fill(); } } } else text(g, 'よーく見てて!', x, TOP + 50, 30);
  }
}

// 9. たいこまね
export class Taiko extends Base {
  static meta = { id: 'taiko', name: 'まねっこ たいこ', rule: 'ひかった 順番に たたく', op: 'tap', time: 24, color: '#3f6fb5', fmt: s => `${s}点` };
  static cpu(r, k, T) { const ev = [[0, [0]]]; let t = 0, n = 3, s = 0; while (true) { t += n * .8 / k + .9; if (t > T) break; if (r() < .8) { s += n; n++; } ev.push([t, [s]]); } return steps(ev); }
  constructor(c) { super(c); this.len = 3; this.lit = [0, 0, 0, 0]; this.newSeq(.5); }
  newSeq(w) { this.seq = []; for (let i = 0; i < this.len; i++) { let n; do n = this.rng.int(0, 3); while (i > 1 && n === this.seq[i - 1] && n === this.seq[i - 2]); this.seq.push(n); } this.i = 0; this.mode = 'show'; this.tm = -w; }
  pad(i) { const cy = TOP + (this.H - TOP) * .55; return [this.W / 2 + (i % 2 ? 88 : -88), cy + (i > 1 ? 88 : -88)]; }
  tick(dt) { this.lit = this.lit.map(v => Math.max(0, v - dt * 4)); if (this.mode !== 'show') return; const o = this.tm; this.tm += dt; const G = .4, a = Math.floor(o / G), b = Math.floor(this.tm / G); if (b > a && b >= 0) { if (b < this.len) { this.lit[this.seq[b]] = 1; sfx.note(this.seq[b]); } else this.mode = 'play'; } }
  down(p) { if (this.mode !== 'play' || this.stun) return; for (let i = 0; i < 4; i++) { const [x, y] = this.pad(i); if (Math.hypot(p.x - x, p.y - y) < 86) { this.lit[i] = 1; if (this.seq[this.i] === i) { sfx.note(i); this.fx.ring(x, y, 84); if (++this.i === this.len) { this.score += this.len; this.fx.say('+' + this.len, this.W / 2, TOP + 120, 44, '#ffe14d'); sfx.good(this.len); this.len++; this.newSeq(.55); } } else { sfx.bad(); this.fx.shake(10); this.fx.say('ざんねん', this.W / 2, TOP + 150, 34); this.len = Math.max(3, this.len - 1); this.newSeq(1); } return; } } }
  draw(g) {
    const { W, H } = this; fill(g, '#3f6fb5', W, H); g.fillStyle = '#4a7cc4'; for (let y = 0; y < H + 40; y += 40) for (let x = y / 40 % 2 * 40; x < W + 40; x += 80) { g.beginPath(); g.arc(x, y, 38, Math.PI, 0); g.lineWidth = 5; g.strokeStyle = '#4a7cc4'; g.stroke(); }
    const c = ['#ff7d8f', '#ffd24d', '#8fdc74', '#7fd6f5']; for (let i = 0; i < 4; i++) { const [x, y] = this.pad(i), l = this.lit[i], r = 76 + l * 9; circle(g, x, y + 9, r); g.fillStyle = INK; g.fill(); circle(g, x, y, r); fs(g, '#a33b2c', 7); circle(g, x, y, r - 16); fs(g, l > .05 ? '#fff' : c[i], 5); g.lineWidth = 9; g.strokeStyle = INK; g.lineJoin = 'round'; g.beginPath(); if (i === 0) g.arc(x, y, 20, 0, TAU); else if (i === 1) { g.moveTo(x, y - 24); g.lineTo(x + 24, y + 18); g.lineTo(x - 24, y + 18); g.closePath(); } else if (i === 2) g.rect(x - 19, y - 19, 38, 38); else { g.moveTo(x - 18, y - 18); g.lineTo(x + 18, y + 18); g.moveTo(x + 18, y - 18); g.lineTo(x - 18, y + 18); } g.stroke(); }
    const sh = this.mode === 'show'; text(g, sh ? 'みて おぼえて' : 'まねして!', W / 2, TOP + 40, 34, { fill: sh ? '#fff' : '#ffe14d' }); for (let i = 0; i < this.len; i++) { circle(g, W / 2 + (i - (this.len - 1) / 2) * 24, TOP + 78, 8); fs(g, !sh && i < this.i ? '#ffe14d' : '#2d5390', 3); } mochi(g, 46, H - 40, 32, this.look, { face: sh ? 'normal' : 'happy', lx: 1, ly: -1, t: this.t }); text(g, this.score, W - 48, H - 40, 42);
  }
}

// 10. ぴったり秒
export class Jikan extends Base {
  static meta = { id: 'jikan', name: 'ぴったり おしるこ', rule: '時計が かくれても、ぴったりで タップ', op: 'tap', time: 11, hide: true, color: '#8a4a52', fmt: s => s <= -900 ? 'おしわすれ' : `${(-s / 100).toFixed(2)}秒 ずれ` };
  static goal(seed) { return rng(seed ^ 0x99).int(5, 8); }
  static cpu(r, k, T, seed) { const q = Jikan.goal(seed), e = Math.round(r.range(4, 70) / k) * r.pick([-1, 1]); return t => t < q + e / 100 ? [-900, 0] : [-Math.abs(e), 1]; }
  constructor(c) { super(c); this.q = Jikan.goal(this.seed); this.score = -900; }
  down() { if (this.at || this.t < .4) return; this.at = this.t; this.score = -Math.abs(Math.round((this.t - this.q) * 100)); const e = -this.score; this.fx.ring(this.W / 2, this.H * .6, 150, '#ffe14d'); this.fx.shake(6); sfx.drum(); setTimeout(() => e < 15 ? sfx.gold() : e > 90 ? sfx.bad() : sfx.good(3), 200); }
  tick() { if (this.at && this.t > this.at + 1.2) this.finished = true; }
  live() { return [this.score, this.at ? 1 : 0]; }
  draw(g) {
    const { W, H } = this, x = W / 2, y = H * .66; fill(g, '#8a4a52', W, H); rays(g, x, y, '#96545c', 0); text(g, `${this.q}.00秒`, x, TOP + 52, 54, { fill: '#ffe14d' }); text(g, 'で とめて!', x, TOP + 98, 26);
    shadow(g, x, y + 92, 130, .35); g.beginPath(); g.moveTo(x - 128, y - 16); g.quadraticCurveTo(x - 110, y + 92, x - 44, y + 94); g.lineTo(x + 44, y + 94); g.quadraticCurveTo(x + 110, y + 92, x + 128, y - 16); g.closePath(); fs(g, '#d94f3c', 7); ell(g, x, y - 16, 128, 36); fs(g, '#b93b2c', 7); ell(g, x, y - 12, 110, 27); g.fillStyle = '#5a2430'; g.fill(); mochi(g, x, y - 34, 40, this.look, { face: this.at ? (-this.score < 15 ? 'happy' : -this.score > 90 ? 'sad' : 'normal') : 'sleep', t: this.t });
    for (let i = 0; i < 5; i++) { const k = (this.t * .4 + i * .2) % 1; g.globalAlpha = (1 - k) * .45; circle(g, x - 80 + i * 40 + Math.sin(k * 6 + i) * 12, y - 60 - k * 110, 14 + k * 22); g.fillStyle = '#fff'; g.fill(); } g.globalAlpha = 1;
    const v = this.at ?? this.t, hid = !this.at && this.t > 2.2; rr(g, x - 88, H * .36 - 34, 176, 68, 18); fs(g, '#fff4e2', 6); text(g, hid ? '?.??' : v.toFixed(2), x, H * .36 + 2, 42, { fill: INK, stroke: null });
  }
}

// 11. なわとび
export class Nawatobi extends Base {
  static meta = { id: 'nawatobi', name: 'みんなで のり縄とび', rule: 'タップで ジャンプ! ひっかかったら おわり', op: 'tap', time: 26, color: '#f2c230', fmt: s => `${s}回` };
  static line(seed) { const r = rng(seed ^ 0x31), o = []; let t = 1.7, p = 1.15; while (t < 25.6) { o.push(t); p = Math.max(.58, p * .965); t += p * (o.length > 7 && r() < .2 ? 1.45 : 1); } return o; }
  static cpu(r, k, T, seed) { const L = Nawatobi.line(seed); let out = L.length; for (let i = 4; i < L.length; i++) if (r() < (.022 + i * .0028) / k) { out = i; break; } return t => { let n = 0; while (n < out && L[n] < t) n++; const dead = out < L.length && t >= L[out]; const near = L.slice(0, out).find(q => Math.abs(q - t) < .24); return [n, near && !dead ? Math.round(Math.sin((t - near + .24) / .48 * Math.PI) * 84) : 0, dead ? 0 : 1]; }; }
  constructor(c) { super(c); this.L = Nawatobi.line(this.seed); this.i = 0; this.y = 0; this.j = -1; this.alive = true; }
  down() { if (this.alive && this.j < 0) { this.j = 0; sfx.jump(); } else if (this.j > .36) this.buf = .12; }
  tick(dt) {
    if (this.j >= 0) { this.j += dt; this.y = Math.sin(Math.min(1, this.j / .5) * Math.PI) * 90; if (this.j >= .5) { this.j = -1; this.y = 0; this.pulse = 1; sfx.thud(.25); if (this.buf > 0) { this.buf = 0; this.down(); } } } this.buf = Math.max(0, (this.buf || 0) - dt);
    while (this.i < this.L.length && this.L[this.i] <= this.t) { sfx.whoosh(); if (this.alive) { if (this.y > 15) { this.score++; if (this.score % 5 === 0) { this.fx.say(this.score + '回!', this.W / 2, TOP + 120, 38, '#fff'); sfx.good(this.score / 5); } } else { this.alive = false; this.finished = true; sfx.hit(); this.fx.shake(16); this.fx.freeze(8); this.fx.say('ひっかかった!', this.W / 2, this.H * .45, 36, '#fff'); } } this.i++; }
  }
  live() { return [this.score, Math.round(this.y), this.alive ? 1 : 0]; }
  draw(g) {
    const { W, H } = this, y = H * .7; fill(g, '#f2c230', W, H); rays(g, W / 2, y, '#f6cf52', this.t); g.fillStyle = '#d98a2b'; g.fillRect(-20, y + 26, W + 40, H); g.fillStyle = '#c47622'; g.fillRect(-20, y + 26, W + 40, 9);
    const n = this.L.findIndex(q => q > this.t), b = n < 0 ? this.t + 1 : this.L[n], a = n > 0 ? this.L[n - 1] : b - 1.15, ph = (this.t - a) / (b - a) * TAU, ry = Math.cos(ph), front = Math.sin(ph) > 0;
    const rope = () => { g.beginPath(); g.moveTo(24, y - 50); g.bezierCurveTo(90, y - 50 + ry * 108, W - 90, y - 50 + ry * 108, W - 24, y - 50); g.lineWidth = 15; g.lineCap = 'round'; g.strokeStyle = INK; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#3f9457'; g.stroke(); };
    if (front) rope(); for (const s of [0, 1]) mochi(g, s ? W - 14 : 14, y - 14, 40, { c: '#fffaf0', d: '#e3c6a4' }, { face: 'happy', rot: Math.sin(ph) * .12, t: this.t });
    this.players.forEach((p, i) => { const l = i === this.me ? this.live() : this.lives[i] || [0, 0, 1], sm = this.sm ||= []; sm[i] = i === this.me ? l[1] : lerp(sm[i] || 0, l[1] || 0, .4); const x = W / 2 + (i - 1.5) * 72; shadow(g, x, y + 28, 30 * (1 - sm[i] / 200)); if (i === this.me) { g.beginPath(); g.moveTo(x - 10, y - 82 - sm[i]); g.lineTo(x + 10, y - 82 - sm[i]); g.lineTo(x, y - 69 - sm[i]); g.closePath(); fs(g, '#e9503f', 4); } mochi(g, x, y - sm[i], 30, p.look, { face: l[2] ? (sm[i] > 20 ? 'happy' : 'normal') : 'sad', sq: l[2] ? (sm[i] > 5 ? -.14 : i === this.me ? this.pulse * .3 : 0) : .5, t: this.t + i }); });
    if (!front) rope(); text(g, this.score, W / 2, TOP + 58, 66);
  }
}

// 12. つなひき(2対2)
export class Tsuna extends Base {
  static meta = { id: 'tsuna', name: '2たい2 つなひき', rule: 'わが かさなったら タップ!', op: 'beat', time: 15, team: true, hide: true, color: '#4fae9b', fmt: s => `ひいた力 ${s}` };
  static line() { const o = []; let t = 1.3, p = .92; while (t < 14.6) { o.push(t); p = Math.max(.5, p * .965); t += p; } return o; }
  static cpu(r, k, T) { const ev = [[0, [0]]]; let s = 0; for (const t of Tsuna.line()) { s += r() < .5 * k ? 3 : r() < .75 ? 1 : 0; ev.push([t, [s]]); } return steps(ev); }
  static teams(seed, n) { const o = rng(seed ^ 0x13).shuffle([...Array(n).keys()]), t = []; o.forEach((p, i) => t[p] = i < n / 2 ? 0 : 1); return t; }
  constructor(c) { super(c); this.L = Tsuna.line(); this.used = {}; this.tm = Tsuna.teams(this.seed, this.players.length); this.r = 0; this.sway = 0; }
  down() { if (this.stun) return; let b = 0, d = 9; this.L.forEach((q, i) => { const e = Math.abs(q - this.t); if (e < d) { d = e; b = i; } }); const x = this.W / 2, y = this.H * .74; if (d > .17 || this.used[b]) { this.stun = .22; sfx.back(); this.fx.say('からぶり', x, y - 90, 26); return; } this.used[b] = 1; const p = d < .075 ? 3 : 1; this.score += p; this.pulse = 1; this.fx.ring(x, y, 84, p === 3 ? '#ffe14d' : '#fff'); this.fx.say(p === 3 ? 'よいしょ!!' : 'よいしょ', x, y - 90, p === 3 ? 36 : 26, p === 3 ? '#ffe14d' : '#fff'); p === 3 ? (sfx.drum(), this.fx.shake(6)) : sfx.thud(.6); }
  diff() { let d = 0; this.players.forEach((p, i) => { const v = i === this.me ? this.score : this.lives[i]?.[0] || 0; d += this.tm[i] ? v : -v; }); return d; }
  tick(dt) { this.r = lerp(this.r, clamp(this.diff() * 3.2, -92, 92), 1 - Math.exp(-dt * 7)); }
  draw(g) {
    const { W, H } = this, y = TOP + (H - TOP) * .33, x = W / 2; fill(g, '#4fae9b', W, H); g.fillStyle = '#f2705c'; g.fillRect(-20, -20, x + 20, y + 60); g.fillStyle = '#5f92dd'; g.fillRect(x, -20, x + 20, y + 60); g.fillStyle = '#e0b56c'; g.fillRect(-20, y + 30, W + 40, 50); g.fillStyle = '#fff'; g.fillRect(x - 3, y + 30, 6, 50);
    g.beginPath(); g.moveTo(-20, y); g.lineTo(W + 20, y); g.lineWidth = 17; g.strokeStyle = INK; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#f2dca8'; g.stroke(); const rx = x + this.r; g.beginPath(); g.moveTo(rx - 15, y - 26); g.lineTo(rx + 15, y - 26); g.lineTo(rx, y + 16); g.closePath(); fs(g, '#e9503f', 5);
    const k = [0, 0], my = this.tm[this.me]; this.players.forEach((p, i) => { const t = this.tm[i], j = k[t]++, s = t ? 1 : -1, px = rx + s * (66 + j * 64), pull = Math.sin(this.t * 8 + i) * .06; shadow(g, px, y + 32, 28); mochi(g, px, y + 4, 29, p.look, { face: i === this.me && this.pulse > .2 ? 'angry' : 'normal', rot: s * (.22 + pull + (i === this.me ? this.pulse * .2 : 0)), lx: -s, t: this.t + i }); if (i === this.me) { g.beginPath(); g.moveTo(px - 10, y - 62); g.lineTo(px + 10, y - 62); g.lineTo(px, y - 49); g.closePath(); fs(g, '#ffe14d', 4); } });
    text(g, my ? 'みぎ チーム' : 'ひだり チーム', x, TOP + 30, 30, { fill: '#ffe14d' });
    const by = H * .74, nx = this.L.find((q, i) => q > this.t - .09 && !this.used[i]); circle(g, x, by + 8, 62); g.fillStyle = INK; g.fill(); circle(g, x, by, 60 + this.pulse * 8); fs(g, this.stun ? '#8f8796' : my ? '#5f92dd' : '#f2705c', 7); text(g, 'ひく!', x, by + 2, 34); if (nx) { const d = clamp((nx - this.t) / .75, 0, 1); circle(g, x, by, 62 + d * 120); g.lineWidth = 9 - d * 5; g.strokeStyle = `rgba(255,225,77,${1 - d * .8})`; g.stroke(); }
  }
}
export const SOLO = [Mochitsuki, Yakimochi, Kushi, Tower, Nakama, Catch, Daruma, Count, Taiko, Jikan, Nawatobi, Tsuna];
