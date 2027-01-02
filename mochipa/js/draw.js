// 絵の道具: もちのキャラクター、文字、粒、画面の揺れ
import { TAU, clamp, lerp, settings } from './core.js';
export const INK = '#3a1f35';
export const FONT = '"Mochiy Pop One","Hiragino Maru Gothic ProN",sans-serif';
// 色だけで見分けない。頭の飾りの形も一人ずつ変える
export const LOOKS = [
  { id: 'ichigo', name: 'いちご', c: '#ff9db0', d: '#f0647f' },
  { id: 'yomogi', name: 'よもぎ', c: '#a5d86a', d: '#63a33a' },
  { id: 'soda', name: 'ソーダ', c: '#86d8f2', d: '#37a2cf' },
  { id: 'kinako', name: 'きなこ', c: '#f4c866', d: '#cf9128' },
  { id: 'mikan', name: 'みかん', c: '#fff4e2', d: '#e3c6a4' },
  { id: 'budou', name: 'ぶどう', c: '#c9a3ee', d: '#8e5fc4' },
  { id: 'goma', name: 'ごま', c: '#8f8796', d: '#5d5566' },
  { id: 'isobe', name: 'いそべ', c: '#f0a05c', d: '#c0662a' },
];
export const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
export const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); };
export const ell = (g, x, y, a, b, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
export const fs = (g, fill, lw = 4, stroke = INK) => { if (fill) { g.fillStyle = fill; g.fill(); } if (lw) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } };
export const quiet = { on: false }; // 説明画面では、背景のゲームの文字を出さない
export function text(g, s, x, y, size = 20, { fill = '#fff', stroke = INK, lw = size * .28, align = 'center', max } = {}) {
  if (quiet.on) return;
  g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (stroke && lw) { g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(s, x, y, max); }
  g.fillStyle = fill; g.fillText(s, x, y, max);
}
export const shadow = (g, x, y, r, a = .2) => { ell(g, x, y, r, r * .32); g.fillStyle = `rgba(58,31,53,${a})`; g.fill(); };

function topping(g, id, r) { // 原点は頭のてっぺん
  const l = Math.max(1.5, r * .09);
  if (id === 'ichigo') {
    g.beginPath(); g.moveTo(0, r * .18); g.bezierCurveTo(-r * .5, -r * .1, -r * .36, -r * .5, 0, -r * .42); g.bezierCurveTo(r * .36, -r * .5, r * .5, -r * .1, 0, r * .18); fs(g, '#e8263f', l);
    g.fillStyle = '#ffe28a'; for (const [x, y] of [[-.16, -.2], [.14, -.24], [0, -.04]]) { ell(g, x * r, y * r, r * .035, r * .055); g.fill(); }
    g.beginPath(); g.moveTo(-r * .3, -r * .5); g.lineTo(0, -r * .32); g.lineTo(r * .3, -r * .5); g.lineTo(0, -r * .6); g.closePath(); fs(g, '#4ea53b', l);
  } else if (id === 'yomogi') {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, r * .08); g.quadraticCurveTo(s * r * .12, -r * .55, s * r * .62, -r * .5); g.quadraticCurveTo(s * r * .56, -r * .02, 0, r * .08); fs(g, '#3f9440', l); }
  } else if (id === 'soda') {
    g.beginPath(); g.moveTo(0, -r * .1); g.quadraticCurveTo(r * .06, -r * .5, r * .34, -r * .66); g.lineWidth = l * 1.2; g.strokeStyle = INK; g.stroke();
    circle(g, 0, -r * .08, r * .25); fs(g, '#e8263f', l); circle(g, -r * .08, -r * .16, r * .06); g.fillStyle = '#fff'; g.fill();
  } else if (id === 'kinako') {
    g.beginPath(); g.moveTo(-r * .62, r * .24); g.quadraticCurveTo(-r * .5, -r * .16, 0, -r * .2); g.quadraticCurveTo(r * .5, -r * .16, r * .62, r * .24);
    for (let i = 3; i >= -3; i--) g.quadraticCurveTo((i + .25) * r * .19, r * (i % 2 ? .44 : .3), (i - .2) * r * .19, r * .2); g.closePath(); fs(g, '#8a4a1f', l);
  } else if (id === 'mikan') {
    ell(g, 0, -r * .16, r * .4, r * .32); fs(g, '#ff9419', l);
    g.beginPath(); g.moveTo(0, -r * .42); g.quadraticCurveTo(r * .3, -r * .74, r * .46, -r * .48); g.quadraticCurveTo(r * .24, -r * .32, 0, -r * .42); fs(g, '#4ea53b', l);
  } else if (id === 'budou') {
    for (const [x, y] of [[-.24, -.2], [.24, -.2], [0, -.26], [-.12, 0], [.12, 0]]) { circle(g, x * r, y * r, r * .17); fs(g, '#7a3fb5', l); }
  } else if (id === 'goma') {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .12, r * .06); g.lineTo(s * r * .58, -r * .44); g.lineTo(s * r * .74, r * .28); g.closePath(); fs(g, '#8f8796', l); }
  }
}
// face: normal happy sad shock angry sleep / sq>0 で平たく、<0 で縦長(体積はほぼ保つ)
export function mochi(g, x, y, r, look = 0, { face = 'normal', sq = 0, rot = 0, lx = 0, ly = 0, t = 0, alpha = 1, top = true } = {}) {
  if (!(r > 0)) return;
  const L = typeof look === 'object' ? look : LOOKS[look] || LOOKS[0], k = clamp(1 + sq, .45, 1.9), w = r * 1.08 * k, h = r * .9 / k, lw = Math.max(1.8, r * .12);
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= alpha; g.lineJoin = g.lineCap = 'round';
  const body = () => { g.beginPath(); g.moveTo(-w * .78, h * .94); g.bezierCurveTo(-w * 1.22, h * .86, -w * 1.06, -h, 0, -h); g.bezierCurveTo(w * 1.06, -h, w * 1.22, h * .86, w * .78, h * .94); g.quadraticCurveTo(0, h * 1.06, -w * .78, h * .94); g.closePath(); };
  body(); fs(g, null, lw * 2); g.fillStyle = L.c; g.fill();
  g.save(); body(); g.clip(); ell(g, 0, h * 1.25, w * 1.15, h * .7); g.fillStyle = L.d; g.globalAlpha *= .45; g.fill(); g.globalAlpha = alpha;
  if (L.id === 'isobe') { g.fillStyle = '#24402f'; g.fillRect(-w * 1.2, h * .42, w * 2.4, h * .7); }
  ell(g, -w * .46, -h * .52, w * .24, h * .15, -.5); g.fillStyle = 'rgba(255,255,255,.75)'; g.fill(); g.restore();
  if (top && L.id) { g.save(); g.translate(0, -h * .95); topping(g, L.id, r); g.restore(); }
  const ex = w * .36, ey = -h * .04 + ly * r * .12, ox = lx * r * .2, e = r * .125, blink = face === 'normal' && (t * .31 + r * .013) % 1 > .965;
  g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = r * .1;
  for (const s of [-1, 1]) {
    const px = s * ex + ox;
    if (face === 'happy') { g.beginPath(); g.arc(px, ey + e * .7, e * 1.25, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    else if (face === 'sad') { ell(g, px, ey, e, e * 1.25); g.fill(); g.beginPath(); g.moveTo(px - s * e * 1.4, ey - e * 2.7); g.lineTo(px + s * e * 1.3, ey - e * 1.9); g.stroke(); }
    else if (face === 'shock') { circle(g, px, ey, e * 1.7); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.fillStyle = INK; circle(g, px, ey, e * .6); g.fill(); }
    else if (face === 'sleep' || blink) { g.beginPath(); g.moveTo(px - e * 1.2, ey); g.lineTo(px + e * 1.2, ey); g.stroke(); }
    else {
      ell(g, px, ey, e, e * 1.35); g.fill(); g.fillStyle = '#fff'; circle(g, px - e * .25, ey - e * .5, e * .4); g.fill(); g.fillStyle = INK;
      if (face === 'angry') { g.beginPath(); g.moveTo(px - s * e * 1.5, ey - e * 1.5); g.lineTo(px + s * e * 1.4, ey - e * 2.6); g.stroke(); }
    }
    ell(g, s * w * .62 + ox * .6, ey + r * .25, r * .14, r * .085); g.save(); g.fillStyle = 'rgba(240,70,95,.5)'; g.fill(); g.restore(); g.fillStyle = INK;
  }
  const my = ey + r * .24; g.beginPath();
  if (face === 'happy') { g.moveTo(ox - r * .17, my); g.quadraticCurveTo(ox, my + r * .42, ox + r * .17, my); g.closePath(); g.fillStyle = '#c22743'; g.fill(); g.stroke(); }
  else if (face === 'shock') { ell(g, ox, my + r * .12, r * .1, r * .15); g.fillStyle = '#c22743'; g.fill(); g.stroke(); }
  else if (face === 'sad') { g.arc(ox, my + r * .2, r * .13, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
  else { g.moveTo(ox - r * .13, my); g.quadraticCurveTo(ox - r * .06, my + r * .13, ox, my + r * .02); g.quadraticCurveTo(ox + r * .06, my + r * .13, ox + r * .13, my); g.stroke(); }
  g.restore();
}

// 粒、浮かぶ文字、揺れ、止め
export class Fx {
  constructor() { this.p = []; this.s = 0; this.stop = 0; this.flash = 0; }
  burst(x, y, n = 10, color = '#fff', pow = 200, size = 7) { const cs = [].concat(color); for (let i = 0; i < n && this.p.length < 180; i++) { const a = Math.random() * TAU, v = pow * (.35 + Math.random() * .75); this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pow * .25, r: size * (.5 + Math.random() * .7), c: cs[i % cs.length], t: 0, d: .35 + Math.random() * .3, g: 600 }); } }
  ring(x, y, r = 50, c = '#fff') { this.p.push({ ring: r, x, y, c, t: 0, d: .28 }); }
  say(s, x, y, size = 26, fill = '#fff') { this.p = this.p.filter(q => !(q.say && Math.abs(q.y0 - y) < 24 && Math.abs(q.x - x) < 60)); this.p.push({ say: s, x, y, y0: y, size, c: fill, t: 0, d: .75 }); }
  shake(v) { if (settings.shake) this.s = Math.max(this.s, v); }
  freeze(f) { this.stop = Math.max(this.stop, f / 60); }
  update(dt) { this.s *= Math.exp(-dt * 11); this.flash = Math.max(0, this.flash - dt * 5); for (const q of this.p) { q.t += dt; if (q.vx != null) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; } } this.p = this.p.filter(q => q.t < q.d); }
  offset(g) { if (this.s > .3) g.translate((Math.random() - .5) * 2 * this.s, (Math.random() - .5) * 2 * this.s); }
  draw(g) {
    for (const q of this.p) {
      const k = q.t / q.d;
      if (q.ring) { circle(g, q.x, q.y, q.ring * (.3 + .9 * (1 - (1 - k) ** 3))); g.lineWidth = 9 * (1 - k) + .5; g.strokeStyle = q.c; g.stroke(); }
      else if (q.say) { const s = k < .15 ? lerp(.4, 1.25, k / .15) : k < .3 ? lerp(1.25, 1, (k - .15) / .15) : 1; g.globalAlpha = k > .7 ? (1 - k) / .3 : 1; text(g, q.say, q.x, q.y - 26 * (1 - (1 - k) ** 2), q.size * s, { fill: q.c }); g.globalAlpha = 1; }
      else { circle(g, q.x, q.y, q.r * (1 - k * k)); fs(g, q.c, 2); }
    }
  }
}
// 操作の絵(文字が読めなくても見当がつくように)
export function hand(g, x, y, s = 1, down = false) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-.28); if (down) g.scale(.92, .92); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-9, 0); g.arc(0, 0, 9, Math.PI, 0); g.lineTo(9, 26); g.lineTo(27, 30); g.quadraticCurveTo(38, 33, 36, 46); g.lineTo(31, 68); g.lineTo(-5, 68); g.lineTo(-25, 44); g.quadraticCurveTo(-24, 33, -9, 42); g.closePath(); fs(g, '#fff', 5); g.restore();
}
