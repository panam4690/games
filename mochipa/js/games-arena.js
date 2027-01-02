// 同じ場所でぶつかり合うミニゲーム。部屋を作った人の端末で計算し、全員に位置を配る。
// sim: step(dt, inputs) / snap() / over / scores()   view: draw(g, s)
import { TAU, clamp, lerp, dist, rng, sfx } from './core.js';
import { INK, LOOKS, rr, circle, ell, fs, text, shadow, mochi } from './draw.js';
import { TOP } from './games-solo.js';
const FW = 400, FH = 480, r1 = v => Math.round(v * 10) / 10;
class Sim {
  constructor({ seed, players, skill }) { this.t = 0; this.rng = rng(seed); this.players = players; this.k = skill; this.ev = []; this.eid = 0; this.over = false; this.p = players.map((_, i) => ({ i, x: 0, y: 0, vx: 0, vy: 0, alive: 1, out: 0, n: 0, think: 0, ax: 0, ay: 0 })); }
  emit(...a) { this.ev.push([++this.eid, ...a.map(v => typeof v === 'number' ? r1(v) : v)]); if (this.ev.length > 14) this.ev.shift(); }
  step(dt, inp) { this.t += dt; this.tick(dt, inp); if (this.t >= this.constructor.meta.time) this.over = true; }
  lastOne() { const a = this.p.filter(p => p.alive); if (a.length <= 1) { this.endAt ??= this.t + .9; if (this.t > this.endAt) this.over = true; } return a; }
  scores() { return this.p.map(p => p.alive ? 10000 : Math.round(p.out * 100)); }
  stick(p, inp, dt, sp) { const c = this.players[p.i].cpu, ax = c ? p.ax : clamp(+inp[p.i]?.ax || 0, -1, 1), ay = c ? p.ay : clamp(+inp[p.i]?.ay || 0, -1, 1), m = Math.max(1, Math.hypot(ax, ay)), k = 1 - Math.exp(-dt * 13); p.vx = lerp(p.vx, ax / m * sp, k); p.vy = lerp(p.vy, ay / m * sp, k); p.x = clamp(p.x + p.vx * dt, 24, FW - 24); p.y = clamp(p.y + p.vy * dt, 26, FH - 24); }
}
class View {
  constructor(c) { Object.assign(this, c); this.oy = TOP + (this.H - TOP - FH) / 2; this.seen = 0; this.sq = []; this.st = null; }
  input = { ax: 0, ay: 0, n: 0, fx: 0, fy: 0 };
  ev(s) { for (const e of s.e || []) if (e[0] > this.seen) { this.seen = e[0]; this.on(e[1], e.slice(2)); } }
  // どこを触ってもスティックになる
  down(p) { this.st = { x: p.x, y: p.y, cx: p.x, cy: p.y }; }
  move(p) { if (!this.st || !p.held) return; const s = this.st; s.cx = p.x; s.cy = p.y; const d = dist(s.x, s.y, p.x, p.y); if (d > 46) { s.x += (p.x - s.x) * (1 - 46 / d); s.y += (p.y - s.y) * (1 - 46 / d); } const e = Math.min(1, d / 30); this.input.ax = d > 6 ? (s.cx - s.x) / Math.max(1, dist(s.x, s.y, s.cx, s.cy)) * e : 0; this.input.ay = d > 6 ? (s.cy - s.y) / Math.max(1, dist(s.x, s.y, s.cx, s.cy)) * e : 0; }
  up() { this.st = null; this.input.ax = this.input.ay = 0; }
  drawStick(g) { const s = this.st; if (!s) return; g.globalAlpha = .55; circle(g, s.x, s.y, 46); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); circle(g, s.cx, s.cy, 22); g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
  mark(g, x, y) { g.beginPath(); g.moveTo(x - 10, y - 13); g.lineTo(x + 10, y - 13); g.lineTo(x, y); g.closePath(); fs(g, '#ffe14d', 4); }
  hud(i, s) { return s.p[i]?.[2] ? 'のこり' : 'アウト'; }
}

class SumoSim extends Sim {
  static meta = null;
  constructor(c) { super(c); this.p.forEach((p, i) => { const a = i / this.p.length * TAU + Math.PI / 4; p.x = 200 + Math.cos(a) * 105; p.y = 240 + Math.sin(a) * 105; p.cd = 0; p.think = this.rng.range(.5, 1.2); }); }
  R() { return lerp(182, 84, clamp((this.t - 3) / 21, 0, 1)); }
  dash(p, x, y) { const m = Math.hypot(x, y); if (p.cd > 0 || m < .12) return; const k = Math.min(1, m), s = 190 + 310 * k; p.vx = p.vx * .3 + x / m * s; p.vy = p.vy * .3 + y / m * s; p.cd = .42; this.emit('dash', p.x, p.y); }
  tick(dt, inp) {
    const R = this.R(), al = this.lastOne();
    for (const p of al) {
      p.cd -= dt; const q = inp[p.i];
      if (this.players[p.i].cpu) { p.think -= dt; if (p.think < 0) { p.think = this.rng.range(.65, 1.25) / this.k; const d = dist(p.x, p.y, 200, 240); const o = al.filter(a => a !== p).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0]; if (d > R * .55 || !o) this.dash(p, (200 - p.x) / 130, (240 - p.y) / 130); else { const a = Math.atan2(o.y - p.y, o.x - p.x) + this.rng.range(-.35, .35) / this.k, w = this.rng.range(.35, .7) * (d > R * .3 ? .8 : 1); this.dash(p, Math.cos(a) * w, Math.sin(a) * w); } } }
      else if (q && q.n !== p.n) { p.n = q.n; this.dash(p, clamp(+q.fx || 0, -1, 1), clamp(+q.fy || 0, -1, 1)); }
      const f = Math.exp(-dt * 2.5); p.vx *= f; p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) { const a = al[i], b = al[j], d = dist(a.x, a.y, b.x, b.y) || 1; if (d >= 50) continue; const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, o = (50 - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (v > 0) { const J = v * 1.06; a.vx -= nx * J; a.vy -= ny * J; b.vx += nx * J; b.vy += ny * J; if (v > 90) this.emit('hit', (a.x + b.x) / 2, (a.y + b.y) / 2, v, a.i, b.i); } }
    if (al.length > 1) for (const p of al) if (dist(p.x, p.y, 200, 240) > R + 8) { p.alive = 0; p.out = this.t; this.emit('out', p.x, p.y, p.i); }
  }
  snap() { return { p: this.p.map(p => [r1(p.x), r1(p.y), p.alive, p.cd > 0 ? 1 : 0]), e: this.ev, R: r1(this.R()) }; }
}
class SumoView extends View {
  on(k, [x, y, v, a, b]) { y += this.oy; if (k === 'dash') sfx.whoosh(); if (k === 'hit') { const s = clamp(v / 420, .3, 1.4); sfx.hit(); this.fx.shake(5 + s * 8); this.fx.ring(x, y, 40 + s * 40, '#ffe14d'); this.fx.burst(x, y, 6 + s * 8, ['#fff', '#ffe14d'], 220 + s * 160); this.sq[a] = this.sq[b] = .4 * s; } if (k === 'out') { sfx.boom(); this.fx.shake(14); this.fx.burst(x, y, 22, [LOOKS[this.players[v].look].c, '#fff'], 380, 10); this.fx.say('おちた!', clamp(x, 70, 330), y - 20, 34, v === this.me ? '#ffe14d' : '#fff'); this.fall = { ...this.fall, [v]: { x, y, t: this.t } }; } }
  down(p) { this.st = { x: p.x, y: p.y, cx: p.x, cy: p.y }; } move(p) { if (this.st && p.held) { this.st.cx = p.x; this.st.cy = p.y; } }
  up() { const s = this.st; this.st = null; if (!s) return; this.input.fx = clamp((s.cx - s.x) / 105, -1, 1); this.input.fy = clamp((s.cy - s.y) / 105, -1, 1); this.input.n++; }
  draw(g, s) {
    const { W, H, oy } = this, cy = 240 + oy; g.fillStyle = '#37889c'; g.fillRect(-20, -20, W + 40, H + 40); g.strokeStyle = '#4b9db1'; g.lineWidth = 5; for (let y = 20; y < H + 40; y += 46) for (let x = y / 46 % 2 * 30 - 30; x < W + 40; x += 90) { g.beginPath(); g.arc(x + Math.sin(this.t + y) * 6, y, 18, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    circle(g, 200, cy + 20, s.R + 12); fs(g, '#7a4a22', 6); circle(g, 200, cy, s.R + 12); fs(g, '#e0b56c', 6); g.setLineDash([26, 8]); circle(g, 200, cy, s.R - 2); g.lineWidth = 9; g.strokeStyle = '#fff4e2'; g.stroke(); g.setLineDash([]); g.fillStyle = '#fff4e2'; g.fillRect(180, cy - 24, 6, 48); g.fillRect(214, cy - 24, 6, 48);
    for (const i in this.fall) { const f = this.fall[i], k = (this.t - f.t) / .6; if (k < 1) mochi(g, f.x + (f.x - 200) * k * .4, f.y + k * 30, 28 * (1 - k), this.players[i].look, { face: 'shock', rot: k * 9 }); }
    const me = s.p[this.me]; if (this.st && me[2]) { const dx = clamp((this.st.cx - this.st.x) / 105, -1, 1), dy = clamp((this.st.cy - this.st.y) / 105, -1, 1), m = Math.min(1, Math.hypot(dx, dy)); if (m > .1) { const a = Math.atan2(dy, dx); g.save(); g.translate(me[0], me[1] + oy); g.rotate(a); const L = 40 + m * 90; g.beginPath(); g.moveTo(26, -7); g.lineTo(L - 16, -9); g.lineTo(L - 16, -21); g.lineTo(L + 8, 0); g.lineTo(L - 16, 21); g.lineTo(L - 16, 9); g.lineTo(26, 7); g.closePath(); fs(g, m > .9 ? '#ff6b4a' : '#ffe14d', 5); g.restore(); } }
    s.p.map((p, i) => [p, i]).filter(q => q[0][2]).sort((a, b) => a[0][1] - b[0][1]).forEach(([p, i]) => { this.sq[i] = (this.sq[i] || 0) * .86; shadow(g, p[0], p[1] + oy + 22, 27); const near = dist(p[0], p[1], 200, 240) > s.R - 26; mochi(g, p[0], p[1] + oy, 27, this.players[i].look, { face: near ? 'shock' : 'angry', sq: this.sq[i] + (i === this.me && this.st ? .14 : 0), t: this.t + i }); if (i === this.me) this.mark(g, p[0], p[1] + oy - 44); });
  }
}

const CX = 13, CY = 16, CS = 29, GX = 11.5, GY = 8;
class NuriSim extends Sim {
  constructor(c) { super(c); this.g = new Array(CX * CY).fill(-1); const c4 = [[60, 70], [340, 410], [340, 70], [60, 410]]; this.p.forEach((p, i) => { [p.x, p.y] = c4[i]; p.big = 0; }); this.star = null; this.ns = 3; }
  tick(dt, inp) {
    if (!this.star && this.t > this.ns) this.star = { x: this.rng.range(60, 340), y: this.rng.range(70, 410) };
    for (const p of this.p) {
      if (this.players[p.i].cpu) { p.think -= dt; if (p.think < 0 || (p.tx != null && dist(p.x, p.y, p.tx, p.ty) < 14)) { p.think = this.rng.range(.6, 1.2); if (this.star && this.rng() < .5 * this.k) { p.tx = this.star.x; p.ty = this.star.y; } else { let b = -1; for (let n = 0; n < 9; n++) { const c = this.rng.int(0, CX * CY - 1), x = GX + (c % CX + .5) * CS, y = GY + (Math.floor(c / CX) + .5) * CS, v = (this.g[c] === p.i ? 0 : this.g[c] < 0 ? 1 : 1.3) * 200 - dist(x, y, p.x, p.y) * .7 + 300; if (v > b) { b = v; p.tx = x; p.ty = y; } } } } const a = Math.atan2(p.ty - p.y, p.tx - p.x), s = .78 + .14 * this.k; p.ax = Math.cos(a) * s; p.ay = Math.sin(a) * s; }
      this.stick(p, inp, dt, 172); p.big = Math.max(0, p.big - dt); const R = p.big > 0 ? 58 : 25;
      for (let c = 0; c < this.g.length; c++) if (dist(GX + (c % CX + .5) * CS, GY + (Math.floor(c / CX) + .5) * CS, p.x, p.y + 8) < R) this.g[c] = p.i;
      if (this.star && dist(p.x, p.y, this.star.x, this.star.y) < 44) { p.big = 2.6; this.emit('star', p.x, p.y, p.i); this.star = null; this.ns = this.t + 3.2; }
    }
    for (let i = 0; i < this.p.length; i++) for (let j = i + 1; j < this.p.length; j++) { const a = this.p[i], b = this.p[j], d = dist(a.x, a.y, b.x, b.y) || 1; if (d < 46) { const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d; a.vx -= nx * 260; a.vy -= ny * 260; b.vx += nx * 260; b.vy += ny * 260; a.x -= nx * (46 - d) / 2; a.y -= ny * (46 - d) / 2; b.x += nx * (46 - d) / 2; b.y += ny * (46 - d) / 2; this.emit('bump', (a.x + b.x) / 2, (a.y + b.y) / 2); } }
  }
  cnt() { const c = this.p.map(() => 0); for (const v of this.g) if (v >= 0) c[v]++; return c; }
  scores() { return this.cnt(); }
  snap() { const c = this.cnt(); return { p: this.p.map((p, i) => [r1(p.x), r1(p.y), 1, p.big > 0 ? 1 : 0, c[i]]), g: this.g.map(v => v < 0 ? '-' : v).join(''), s: this.star ? [r1(this.star.x), r1(this.star.y)] : 0, e: this.ev }; }
}
class NuriView extends View {
  on(k, [x, y, i]) { y += this.oy; if (k === 'bump') { sfx.thud(.5); this.fx.ring(x, y, 30); } if (k === 'star') { sfx.gold(); this.fx.shake(7); this.fx.ring(x, y, 90, '#ffe14d'); this.fx.say('でっかく!', x, y - 30, 30, '#ffe14d'); } }
  hud(i, s) { return s.p[i]?.[4] ?? 0; }
  draw(g, s) {
    const { W, H, oy } = this; g.fillStyle = '#e88a4c'; g.fillRect(-20, -20, W + 40, H + 40); rr(g, 5, oy + 2, 390, 476, 18); fs(g, '#fffaf0', 6); this.pop ||= []; this.old ||= '';
    for (let c = 0; c < CX * CY; c++) { const v = s.g[c], x = GX + c % CX * CS, y = oy + GY + Math.floor(c / CX) * CS; if (v !== this.old[c]) this.pop[c] = 1; this.pop[c] = (this.pop[c] || 0) * .86; if (v === '-') { g.fillStyle = '#eadfca'; circle(g, x + CS / 2, y + CS / 2, 3); g.fill(); continue; } const L = LOOKS[this.players[v].look], q = this.pop[c] * 5; rr(g, x + .5 - q / 2, y + .5 - q / 2, CS - 1 + q, CS - 1 + q, 7); g.fillStyle = L.id === 'mikan' ? '#ff9419' : L.c; g.fill(); g.fillStyle = L.d; const cx = x + CS / 2, cy = y + CS / 2; g.beginPath(); if (v === '0') g.arc(cx, cy, 4, 0, TAU); else if (v === '1') g.rect(cx - 4, cy - 4, 8, 8); else if (v === '2') { g.moveTo(cx, cy - 5); g.lineTo(cx + 5, cy + 4); g.lineTo(cx - 5, cy + 4); } else g.rect(cx - 6, cy - 2, 12, 4); g.fill(); }
    this.old = s.g; if (s.s) { const k = 1 + Math.sin(this.t * 9) * .1; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, r = (i % 2 ? 11 : 24) * k; g.lineTo(s.s[0] + Math.cos(a) * r, s.s[1] + oy + Math.sin(a) * r); } g.closePath(); fs(g, '#ffe14d', 5); }
    s.p.map((p, i) => [p, i]).sort((a, b) => a[0][1] - b[0][1]).forEach(([p, i]) => { const r = p[3] ? 36 : 25; shadow(g, p[0], p[1] + oy + r * .8, r); mochi(g, p[0], p[1] + oy, r, this.players[i].look, { face: p[3] ? 'happy' : 'normal', sq: Math.sin(this.t * 16 + i) * .07, t: this.t + i }); if (i === this.me) this.mark(g, p[0], p[1] + oy - r - 18); }); this.drawStick(g);
  }
}

class BakuSim extends Sim {
  constructor(c) { super(c); this.p.forEach((p, i) => { const a = i / this.p.length * TAU + .8; p.x = 200 + Math.cos(a) * 140; p.y = 240 + Math.sin(a) * 165; p.fz = 0; }); this.h = -1; this.brk = .9; this.fuse = 1; this.from = -1; this.im = 0; }
  tick(dt, inp) {
    const al = this.lastOne(); if (this.h < 0 && al.length > 1) { this.brk -= dt; if (this.brk <= 0) { this.h = this.rng.pick(al).i; this.fuse = this.max = this.rng.range(5.5, 8.5); this.p[this.h].fz = .5; this.from = -1; this.emit('give', this.p[this.h].x, this.p[this.h].y, this.h); } }
    const H = this.p[this.h]; this.im -= dt;
    for (const p of al) {
      if (this.players[p.i].cpu) { p.think -= dt; if (p.think < 0) { p.think = this.rng.range(.1, .24) / this.k; let ax = 0, ay = 0; if (p === H) { const o = al.filter(a => a !== p && !(a.i === this.from && this.im > 0)).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0]; if (o) { ax = o.x - p.x; ay = o.y - p.y; } } else if (H) { const d = dist(p.x, p.y, H.x, H.y); ax = (p.x - H.x) / d * (d < 190 ? 1 : .15); ay = (p.y - H.y) / d * (d < 190 ? 1 : .15); ax += (200 - p.x) / 190 * (Math.abs(p.x - 200) > 130 ? 1 : .2); ay += (240 - p.y) / 230 * (Math.abs(p.y - 240) > 160 ? 1 : .2); } ax += this.rng.range(-.25, .25); ay += this.rng.range(-.25, .25); const m = Math.max(1, Math.hypot(ax, ay)), s = .82 + .13 * this.k; p.ax = ax / m * s; p.ay = ay / m * s; } }
      p.fz -= dt; this.stick(p, inp, dt, p.fz > 0 ? 0 : p === H ? 196 : 162); const d = dist(p.x, p.y, 200, 240); if (d < 72) { p.x = 200 + (p.x - 200) / (d || 1) * 72; p.y = 240 + (p.y - 240) / (d || 1) * 72; }
    }
    for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) { const a = al[i], b = al[j], d = dist(a.x, a.y, b.x, b.y) || 1; if (d < 48) { const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, o = (48 - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; if ((a === H || b === H) && H.fz <= 0) { const q = a === H ? b : a; if (!(q.i === this.from && this.im > 0)) { this.from = this.h; this.im = .9; this.h = q.i; q.fz = .42; this.emit('give', q.x, q.y, q.i); break; } } } }
    if (this.h >= 0 && al.length > 1) { this.fuse -= dt; if (this.fuse <= 0) { const p = this.p[this.h]; p.alive = 0; p.out = this.t; this.emit('boom', p.x, p.y, p.i); this.h = -1; this.brk = 1.3; } }
  }
  snap() { return { p: this.p.map(p => [r1(p.x), r1(p.y), p.alive, p.fz > 0 ? 1 : 0]), h: this.h, f: r1(this.fuse), e: this.ev }; }
}
class BakuView extends View {
  on(k, [x, y, i]) { y += this.oy; if (k === 'give') { sfx.slap(); this.fx.ring(x, y, 50, '#ffe14d'); this.fx.shake(i === this.me ? 9 : 3); this.sq[i] = .35; if (i === this.me) this.fx.say('わたして!', x, y - 50, 32, '#ffe14d'); } if (k === 'boom') { sfx.boom(); this.fx.flash = 1; this.fx.shake(24); this.fx.burst(x, y, 20, ['#fff', '#ffe14d', '#ff7a3a'], 480, 13); this.fx.burst(x, y, 12, ['#5d5566', '#3a1f35'], 220, 16); this.fx.ring(x, y, 130, '#ff7a3a'); this.fx.say('ドカーン!', clamp(x, 90, 310), y - 40, 44, '#ffe14d'); } }
  draw(g, s) {
    const { W, H, oy } = this; g.fillStyle = '#5b4b8a'; g.fillRect(-20, -20, W + 40, H + 40); rr(g, 4, oy + 4, 392, 472, 24); fs(g, '#cfd68a', 7); g.strokeStyle = '#7d9150'; g.lineWidth = 6; g.beginPath(); g.moveTo(200, oy + 8); g.lineTo(200, oy + 472); g.moveTo(8, oy + 240); g.lineTo(392, oy + 240); g.stroke();
    circle(g, 200, oy + 246, 60); g.fillStyle = 'rgba(58,31,53,.3)'; g.fill(); g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, r = 52 + (i % 4 < 2 ? 4 : -2); g.lineTo(200 + Math.cos(a) * r, oy + 240 + Math.sin(a) * r); } fs(g, '#e9503f', 6); circle(g, 200, oy + 236, 34); fs(g, '#c9834a', 5); ell(g, 200, oy + 230, 11, 10); fs(g, '#ff9419', 4);
    s.p.map((p, i) => [p, i]).filter(q => q[0][2]).sort((a, b) => a[0][1] - b[0][1]).forEach(([p, i]) => {
      const h = s.h === i, x = p[0], y = p[1] + oy; this.sq[i] = (this.sq[i] || 0) * .88; shadow(g, x, y + 22, 27); mochi(g, x, y, 26, this.players[i].look, { face: h ? 'angry' : s.h >= 0 && dist(x, p[1], s.p[s.h][0], s.p[s.h][1]) < 110 ? 'shock' : 'normal', sq: this.sq[i] + Math.sin(this.t * 17 + i) * .06, t: this.t + i });
      if (h) { const u = s.f < 2.2, k = 1 + Math.abs(Math.sin(this.t * (u ? 22 : 9))) * (u ? .24 : .1), q = Math.floor(this.t * (u ? 7 : 2.5)); if (q !== this.bq) { this.bq = q; sfx.tick(); } const by = y - 48; g.beginPath(); g.moveTo(x + 8, by - 16); g.quadraticCurveTo(x + 14, by - 34, x + 26, by - 30); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); circle(g, x + 27, by - 30, 6 + Math.random() * 5); fs(g, '#ffe14d', 3, '#ff7a3a'); circle(g, x, by, 21 * k); fs(g, u && q % 2 ? '#e9503f' : '#4a3f55', 5); circle(g, x - 7, by - 8, 5); g.fillStyle = 'rgba(255,255,255,.7)'; g.fill(); } else if (i === this.me) this.mark(g, x, y - 40);
    }); this.drawStick(g);
  }
}
const last = s => s >= 10000 ? 'さいごまで のこった!' : `${(s / 100).toFixed(1)}秒`;
const mk = (Sim, View, meta) => { Sim.meta = { ...meta, arena: true }; return { meta: Sim.meta, Sim, View }; };
export const ARENA = [
  mk(SumoSim, SumoView, { id: 'sumo', name: 'おしだせ! もちずもう', rule: 'スワイプで たいあたり。外へ おとそう', op: 'swipe', time: 28, color: '#37889c', fmt: last }),
  mk(NuriSim, NuriView, { id: 'nuri', name: 'ぬりぬり もちフロア', rule: 'ゆびで うごいて、床を たくさん ぬろう', op: 'drag', time: 22, color: '#e88a4c', fmt: s => `${s}マス` }),
  mk(BakuSim, BakuView, { id: 'bakudan', name: 'ばくだん おにごっこ', rule: 'ばくだんは、さわって わたして にげろ!', op: 'drag', time: 34, color: '#5b4b8a', fmt: last }),
];
