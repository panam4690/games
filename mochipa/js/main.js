// 画面の流れと部屋の進行。親だけが進行を決め、全員は状態 S を受け取って描く。
import { TAU, clamp, lerp, ease, rng, store, settings, saveSettings, audio, sfx } from './core.js';
import { INK, LOOKS, rr, circle, fs, text, shadow, mochi, Fx, hand, quiet } from './draw.js';
import { SOLO } from './games-solo.js';
import { ARENA } from './games-arena.js';
import { openRoom, joinRoom, newCode, canNet } from './net.js';

const VER = 1, $ = id => document.getElementById(id), stage = $('stage'), cv = $('cv'), g = cv.getContext('2d'), ui = $('ui'), sheet = $('sheet');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const clean = s => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\u2028\u2029]/gu, '').trim()].slice(0, 8).join('');
export const GAMES = [...SOLO.map(G => ({ meta: G.meta, G })), ...ARENA];
const byId = id => GAMES.find(q => q.meta.id === id);
const POINTS = [10, 6, 3, 1], SKILL = [.72, 1, 1.28], CPU = ['こはる', 'ごんた', 'まめきち', 'おふく', 'さすけ', 'ちよ'];
const me = Object.assign({ name: '', look: 0, token: Math.random().toString(36).slice(2) + Date.now().toString(36) }, store.get('me', {})); store.set('me', me); me.look = clamp(me.look | 0, 0, 7);
const best = store.get('best', {});
let W = 400, H = 700, k = 1;
let S = null, host = false, link = null, myIdx = 0, off = 0, rtts = [], code = '', screen = 'title';
const now = () => performance.now() / 1000 + off;

// ---- 大きさ ----
function size() { const w = innerWidth, cs = getComputedStyle(stage), h = innerHeight - (parseFloat(cs.top) || 0) - (parseFloat(cs.bottom) || 0), sw = Math.min(w, h / 1.5); stage.style.width = sw + 'px'; k = sw / 400; H = Math.round(h / k); const d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(sw * d); cv.height = Math.round(h * d); cv._s = k * d; }
addEventListener('resize', size); size();

// ---- 遊んでいるあいだ ----
let fx = new Fx(), game = null, lives = [], input = [], sim = null, snaps = [], cpuF = [], ended = 0, sentDone = false, lastSend = 0, gameKey = '', lastCount = 9;
const ctxFor = s => ({ W, H, seed: s.seed, rng: rng(s.seed), me: myIdx, players: s.slots, fx, lives, t: 0 });
function setupGame() {
  const q = byId(S.game); fx = new Fx(); lives = S.slots.map(() => null); input = []; snaps = []; ended = 0; sentDone = false; lastCount = 9; sim = null;
  const sk = SKILL[S.level] ?? 1;
  if (q.Sim) { const c = { seed: S.seed, players: S.slots, skill: sk }; const s0 = new q.Sim(c); game = new q.View(ctxFor(S)); game.meta = q.meta; snaps = [{ t: 0, s: s0.snap() }]; if (host) { sim = s0; sim.acc = 0; } }
  else { game = new q.G(ctxFor(S)); game.meta = q.meta; cpuF = S.slots.map((p, i) => q.G.cpu(rng(S.seed + 7919 * (i + 1)), sk * (1 + (i - 1.5) * .05), q.meta.time, S.seed)); }
}
const playing = () => S?.phase === 'play' && game;
const gt = () => now() - S.start;
function snapNow(t) { // 受け取った位置のあいだをつなぐ
  if (host) return snaps.at(-1).s; const T = t - .09; let a = snaps[0], b = a; for (const s of snaps) { if (s.t <= T) a = s; else { b = s; break; } b = s; } if (a === b || b.t <= a.t) return b.s; const q = clamp((T - a.t) / (b.t - a.t), 0, 1);
  return { ...b.s, p: b.s.p.map((p, i) => [lerp(a.s.p[i][0], p[0], q), lerp(a.s.p[i][1], p[1], q), ...p.slice(2)]) };
}
function stepPlay(dt) {
  const t = gt(), T = game.meta.time, c = Math.ceil(-t); if (t < 0) { if (c !== lastCount && c <= 3) { lastCount = c; sfx.count(); } return; }
  if (lastCount !== 0) { lastCount = 0; sfx.go(); }
  if (fx.stop > 0) { fx.stop -= dt; } else if (game.meta.arena) {
    if (host && !sim.over) { if (S.solo && !sim.p[myIdx].alive) S.start -= dt * 2; input[myIdx] = game.input; while (sim.t < t && !sim.over) sim.step(1 / 60, input); snaps = [{ t: sim.t, s: sim.snap() }]; }
    game.t = t; const s = snapNow(t); game.ev(s); game.s = s;
  } else { const end = Math.min(t, T); while (game.t < end - 1e-4 && !ended) { const d = Math.min(1 / 60, end - game.t); game.t += d; game.update(d); if (fx.stop > 0) break; } }
  S.slots.forEach((p, i) => { if (!game.meta.arena && p.cpu) lives[i] = cpuF[i](Math.min(t, T)); });
  const left = Math.ceil(T - t); if (left <= 3 && left > 0 && left !== game.lc && !ended) { game.lc = left; sfx.tick(); }
  const over = t >= T || (game.meta.arena ? (host ? sim.over : S.over) : allDone()); if (over && !ended) { ended = now(); if (t >= T || game.meta.arena) { game.up?.({}); } sfx.end(); fx.shake(5); }
  // 送る
  const n = now(); if (link && n - lastSend > (game.meta.arena ? .045 : .1)) { lastSend = n; if (host) { if (game.meta.arena) link.cast({ k: 'snap', g: gameKey, t: Math.round(sim.t * 1000) / 1000, s: snaps[0].s }); else { lives[myIdx] = game.live(); link.cast({ k: 'lives', g: gameKey, l: lives }); } } else if (game.meta.arena) up({ k: 'in', g: gameKey, i: game.input }); else up({ k: 'live', g: gameKey, l: game.live(), d: game.finished || ended ? 1 : 0 }); }
  if (!game.meta.arena) lives[myIdx] = game.live();
  if (host) judge(t, T);
}
const done = {}; // 親: 終わった人
function allDone() { return S.slots.every((p, i) => p.cpu || (i === myIdx ? game.finished : host ? done[i] : S.over)); }
function judge(t, T) {
  if (S.judged) return; const arena = game.meta.arena, all = S.slots.every((p, i) => p.cpu || (i === myIdx ? game.finished : done[i])), lim = arena ? sim.over : t >= T;
  if (!arena && all && !S.over) { S.over = 1; push(); }
  if (!(arena ? sim.over : (lim && (all || t > T + 1.2 || S.slots.every((p, i) => p.cpu || i === myIdx))) || (all && S.over))) return;
  if (arena && !S.over) { S.over = 1; push(); }
  S.judged = 1; setTimeout(() => { if (S?.phase === 'play') finishRound(); }, 1250);
}
function finishRound() {
  const q = byId(S.game), sc = q.meta.arena ? sim.scores() : S.slots.map((p, i) => num((p.cpu ? cpuF[i](q.meta.time) : i === myIdx ? game.live() : lives[i])?.[0], -9999));
  const info = q.meta.arena ? [] : S.slots.map((p, i) => (p.cpu ? cpuF[i](q.meta.time) : i === myIdx ? game.live() : lives[i]) || []); let rank;
  if (q.meta.team) { const tm = q.G.teams(S.seed, 4), s = [0, 0]; sc.forEach((v, i) => s[tm[i]] += v); rank = sc.map((_, i) => s[0] === s[1] ? 1 : s[tm[i]] > s[1 - tm[i]] ? 0 : 2); }
  else rank = sc.map(v => sc.filter(o => o > v).length);
  const mul = S.mode === 'party' && S.round === S.rounds ? 2 : 1, gain = rank.map(r => POINTS[r] * mul); S.slots.forEach((p, i) => p.pts += gain[i]);
  S.res = { sc, info, rank, gain }; go('result', 9);
}
const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;

// ---- 親の進行 ----
function push() { if (!host) return; if (link) link.cast({ k: 'S', S: pub(), now: now() }); changed(); }
const pub = () => ({ ...S, slots: S.slots.map(({ token, cid, ...p }) => p), you: undefined });
function go(phase, wait) { S.phase = phase; S.until = now() + wait; S.over = S.judged = 0; S.slots.forEach(p => p.ready = p.cpu ? 1 : 0); push(); }
function nextGame() {
  S.round++; let id; if (S.pick) id = S.pick; else { if (!S.bag?.length) S.bag = makeBag(S.rounds); id = S.bag.shift(); }
  S.game = id; S.seed = (Math.random() * 2 ** 31) | 0; S.key = S.seed + ':' + S.round; for (const i in done) delete done[i]; go('intro', 14);
}
function makeBag(n) { // 似た操作が続かないように。最後はみんなが同じ場所で競うもの
  const r = rng(Math.random() * 1e9), fin = r.pick(['sumo', 'bakudan', 'nuri', 'daruma', 'nawatobi']), rest = r.shuffle(GAMES.map(q => q.meta.id).filter(i => i !== fin)).sort((a, b) => (S.seen?.[a] || 0) - (S.seen?.[b] || 0)), out = [];
  while (out.length < n - 1) { const i = Math.max(0, rest.findIndex(x => !out.length || byId(x).meta.op !== byId(out.at(-1)).meta.op)); out.push(...rest.splice(i, 1)); } out.push(fin); S.seen ||= {}; out.forEach(i => S.seen[i] = (S.seen[i] || 0) + 1); return out;
}
function hostTick() {
  if (!host || !S) return; const n = now(), hs = S.slots.filter(p => !p.cpu), ready = hs.every(p => p.ready);
  if (S.phase === 'intro' && (ready || n > S.until)) { S.start = now() + 3.1; go('play', 0); }
  else if (S.phase === 'result' && ((ready && n > S.until - 8.2) || n > S.until)) { if (S.mode === 'one') return backLobby(); S.round >= S.rounds ? go('final', 1e9) : nextGame(); }
}
function startMatch() { S.slots.forEach(p => p.pts = 0); S.round = 0; S.bag = null; if (S.pick) { S.mode = 'one'; S.rounds0 = S.rounds; } else S.mode = 'party'; nextGame(); }
function backLobby() { if (S.solo) return S.pick ? (quit(), games()) : quit(); S.phase = 'lobby'; S.round = 0; S.slots.forEach(p => p.pts = 0); push(); }
function newState(solo) {
  const r = rng(Math.random() * 1e9), nm = r.shuffle(CPU), lk = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== me.look));
  return { v: VER, phase: 'lobby', solo, mode: 'party', rounds: 5, level: 1, round: 0, slots: [{ name: me.name || 'あなた', look: me.look, cpu: 0, pts: 0, token: me.token }, ...[0, 1, 2].map(i => ({ name: nm[i], look: lk[i], cpu: 1, pts: 0 }))] };
}
// ---- 通信 ----
const seenAt = {};
function hostMsg(cid, m) {
  if (!S || !link) return;
  seenAt[cid] = performance.now(); if (m.k === 'ping') return link.send(cid, { k: 'pong', a: m.a, n: now() });
  const i = S.slots.findIndex(p => p.cid === cid);
  if (m.k === 'hi') {
    if (m.v !== VER) return link.send(cid, { k: 'no', r: 'ver' }); if (i >= 0) return; const tk = String(m.token || '').slice(0, 60);
    let j = S.slots.findIndex(p => p.token && p.token === tk && p.cid !== undefined); if (j >= 0 && S.slots[j].cid && S.slots[j].cid !== cid) { link.drop(S.slots[j].cid); } if (j < 0) j = S.slots.findIndex(p => p.cpu && !p.token); if (j < 0) j = S.slots.findIndex(p => p.cpu); if (j < 0) return link.send(cid, { k: 'no', r: 'full' });
    const used = S.slots.filter((_, n) => n !== j).map(p => p.look); let lk = clamp(m.look | 0, 0, 7); const live = S.phase === 'play'; if (used.includes(lk) && S.slots.some((p, n) => n !== j && p.look === lk && !p.cpu)) lk = [0, 1, 2, 3, 4, 5, 6, 7].find(l => !used.includes(l)); else { const c = S.slots.find((p, n) => n !== j && p.look === lk); if (c) c.look = [0, 1, 2, 3, 4, 5, 6, 7].find(l => l !== lk && !used.includes(l)); }
    Object.assign(S.slots[j], { name: uniq(clean(m.name) || 'おもち', j), look: lk, cpu: 0, token: tk, cid, ready: 0 }); if (S.phase === 'lobby') S.slots[j].pts = 0; if (live) done[j] = 1; link.send(cid, { k: 'you', i: j }); sfx.pop(); return push();
  }
  if (i < 0) return; const p = S.slots[i];
  if (m.k === 'ready') { if (!p.ready && S.phase === m.p) { p.ready = 1; push(); } }
  else if (m.k === 'bye') { link.drop(cid); leave(cid); }
  else if (S.phase === 'play' && m.g === S.key) { if (m.k === 'live' && Array.isArray(m.l)) { lives[i] = m.l.slice(0, 5).map(v => clamp(num(v), -9999, 9999)); if (m.d) done[i] = 1; } if (m.k === 'in' && m.i) input[i] = { ax: num(m.i.ax), ay: num(m.i.ay), fx: num(m.i.fx), fy: num(m.i.fy), n: num(m.i.n) }; }
}
const uniq = (n, j) => { let o = n, c = 2; while (S.slots.some((p, i) => i !== j && p.name === o)) o = [...n].slice(0, 7).join('') + c++; return o; };
function leave(cid) { const p = S?.slots.find(q => q.cid === cid); if (!p) return; const i = S.slots.indexOf(p); p.cid = ''; p.cpu = 1; p.ready = 1; if (S.phase === 'lobby') { p.token = ''; p.name = uniq(CPU[i], i); } done[i] = 1; toast(`${S.phase === 'lobby' ? '1人 ぬけました' : p.name + 'は コンピューターが かわります'}`); push(); }
function guestMsg(_, m) {
  if (m.k === 'pong') { seenAt.h = performance.now(); const t = performance.now() / 1000, rt = t - m.a; rtts.push([rt, m.n + rt / 2 - t]); rtts = rtts.slice(-10); off = rtts.reduce((a, b) => a[0] < b[0] ? a : b)[1]; }
  else if (m.k === 'you') { myIdx = clamp(m.i | 0, 0, 3); if (S) changed(true); }
  else if (m.k === 'end') leaveRoom('部屋が とじました');
  else if (m.k === 'no') { leaveRoom(m.r === 'full' ? 'この部屋は 4人で いっぱいです' : 'ページを 読みこみ直してください(版が ちがいます)'); }
  else if (m.k === 'S' && m.S?.slots?.length === 4 && typeof m.S.phase === 'string') { if (rtts.length < 2) off = m.now - performance.now() / 1000; S = m.S; S.slots.forEach(p => { p.look = clamp(p.look | 0, 0, 7); p.name = clean(p.name); }); joined?.(); changed(); }
  else if (playing() && m.g === gameKey) { if (m.k === 'lives' && Array.isArray(m.l)) m.l.forEach((l, i) => { if (i !== myIdx && !S.slots[i].cpu) lives[i] = l; }); if (m.k === 'snap' && m.s?.p?.length === 4) { snaps.push({ t: m.t, s: m.s }); if (snaps.length > 12) snaps.shift(); } }
}
const up = m => { for (const c of link?.conns.keys() || []) link.send(c, m); };
let lastBeat = performance.now();
setInterval(() => {
  const t = performance.now(), slept = t - lastBeat > 3500; lastBeat = t; if (!link) return;
  if (slept) { for (const c in seenAt) seenAt[c] = t; } // ほかのアプリから戻ったとき、止まっていた時間で切らない
  if (host) { for (const p of S?.slots || []) if (p.cid && t - (seenAt[p.cid] || t) > 9000) { const c = p.cid; link.drop(c); leave(c); } }
  else { up({ k: 'ping', a: t / 1000 }); const gap = t - (seenAt.h || t); $('net').hidden = gap < 3000; if (gap >= 3000) $('net').textContent = '部屋の人の 電波を まっています…'; if (gap > 9000) lost(); }
}, 1000);
async function create() {
  busy('部屋を つくっています…'); audio.unlock();
  for (let i = 0; i < 4; i++) try { code = newCode(); link = await openRoom(code); break; } catch (e) { link = null; if (e !== 'unavailable-id') break; }
  if (!link) return netFail('部屋を つくれませんでした。電波を たしかめて、もう一度 ためしてください');
  host = true; off = 0; myIdx = 0; S = newState(false); link.onmsg = hostMsg; link.onleave = leave; link.onjoin = c => seenAt[c] = performance.now(); closeSheet(); screen = 'room'; push();
}
let joined = null, tries = 0;
let joinNo = 0;
async function join(c, re, until) {
  code = c; const my = until ? joinNo : ++joinNo; if (!re && !until) { busy('部屋に 入っています…'); audio.unlock(); until = performance.now() + 30000; }
  try { const l = await joinRoom(c); link = l; } catch (e) {
    if (re) return retry(); if (my !== joinNo) return;
    if (performance.now() < until) { open(`<h2>部屋 ${esc(c)} を さがしています…</h2><p>部屋を つくった人は、このゲームの画面を ひらいておいてください</p><button data-a="stop" data-q="1">やめる</button>`, { stop: () => { joinNo++; closeSheet(); } }); return setTimeout(() => my === joinNo && join(c, false, until), 900); }
    return netFail(e === 'peer-unavailable' ? `「${c}」の部屋が 見つかりません` : 'つながりませんでした。もう一度 ためしてください');
  }
  if (!re && my !== joinNo) { const l = link; link = null; return l.close(); }
  host = false; seenAt.h = performance.now(); rtts = []; link.onmsg = guestMsg; link.onclose = lost; joined = () => { joined = null; closeSheet(); $('net').hidden = true; screen = 'room'; if (re) toast('つながりました'); };
  for (let i = 0; i < 5; i++) setTimeout(() => up({ k: 'ping', a: performance.now() / 1000 }), i * 90); up({ k: 'hi', v: VER, name: me.name, look: me.look, token: me.token });
}
let lostAt = 0;
function lost() { if (!link || host) return; const l = link; link = null; l.onclose = () => { }; l.close(); tries = 0; lostAt = performance.now(); $('net').hidden = false; $('net').textContent = 'つなぎ直しています…'; retry(); }
function retry() { if (screen !== 'room') return; if (performance.now() - lostAt > 40000) return leaveRoom('部屋が とじました'); setTimeout(() => screen === 'room' && join(code, true), 800 * Math.min(3, ++tries)); }
function leaveRoom(msg) { quit(); if (msg) note(msg); }
function quit() { if (link) { if (host) link.cast({ k: 'end' }); else up({ k: 'bye' }); const l = link; l.onclose = l.onleave = () => { }; link = null; setTimeout(() => l.close(), 150); } S = null; host = false; game = null; off = 0; gameKey = ''; $('net').hidden = true; screen = 'title'; if (location.search.includes('r=')) history.replaceState(null, '', location.pathname); title(); }
addEventListener('pagehide', () => { if (link && !host) up({ k: 'bye' }); });
function netFail(m) { link = null; closeSheet(); note(m); }

// ---- 画面(文字とボタン)----
const ICON = { gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>', back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5l-7 7 7 7"/></svg>' };
const av = (look, face = 'normal', s = 44) => `<canvas class="av" width="${s * 2}" height="${s * 2}" style="width:${s}px;height:${s}px" data-l="${look}" data-f="${face}"></canvas>`;
function paint(root) { for (const c of root.querySelectorAll('canvas.av:not([data-ok])')) { c.dataset.ok = 1; const q = c.getContext('2d'), s = c.width; mochi(q, s / 2, s * .6, s * .33, +c.dataset.l, { face: c.dataset.f }); } for (const c of root.querySelectorAll('canvas.op:not([data-ok])')) { c.dataset.ok = 1; opAnim(c); } }
function set(html, map = {}) { ui.innerHTML = html; paint(ui); bind(ui, map); }
function bind(root, map) { for (const b of root.querySelectorAll('[data-a]')) b.addEventListener('click', () => { audio.unlock(); (b.dataset.q ? sfx.back : sfx.tap)(); map[b.dataset.a]?.(b.dataset.v, b); }); }
function open(html, map = {}) { sheet.hidden = false; sheet.innerHTML = `<div class="veil"><div class="card">${html}</div></div>`; paint(sheet); bind(sheet, { close: closeSheet, ...map }); }
function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; }
const busy = m => open(`<h2 style="text-align:center;padding:20px 0">${esc(m)}</h2>`), note = m => open(`<h2>${esc(m)}</h2><button class="main" data-a="close">わかった</button>`);
let toastT; function toast(m) { $('net').hidden = false; $('net').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => $('net').hidden = true, 2400); }

function title() {
  screen = 'title'; audio.music('title'); const net = canNet();
  set(`<div class="top"><button class="me" data-a="prof">${av(me.look)}<span>${esc(me.name || 'なまえを きめる')}</span></button><button class="round" data-a="opt" aria-label="設定">${ICON.gear}</button></div>
  <div class="bottom"><button class="main" data-a="multi">みんなで あそぶ</button><div class="row"><button data-a="solo">ひとりで</button><button data-a="pick">えらんで あそぶ</button></div></div>`, {
    prof: () => profile(), opt: options, solo: () => { host = true; myIdx = 0; off = 0; S = newState(true); S.rounds = 5; S.level = store.get('level', 1); soloSetup(); }, pick: games,
    multi: () => net ? multi() : note('みんなで あそぶのは、公開ページが できてからです。いまは「ひとりで」と「えらんで あそぶ」で ためせます'),
  });
}
const seg = (a, list, v) => `<div class="seg">${list.map(([x, l]) => `<button data-a="${a}" data-v="${x}" class="${x == v ? 'sel' : ''}">${l}</button>`).join('')}</div>`;
const LV = [[0, 'よわい'], [1, 'ふつう'], [2, 'つよい']], RD = [[3, '3回'], [5, '5回'], [8, '8回']];
function soloSetup() { open(`<h2>ひとりで あそぶ</h2><div class="lab">ゲームの数${seg('r', RD, S.rounds)}</div><div class="lab">あいて${seg('l', LV, S.level)}</div><button class="main" data-a="go">はじめる</button><button data-a="no" data-q="1">もどる</button>`, { r: v => { S.rounds = +v; soloSetup(); }, l: v => { S.level = +v; store.set('level', +v); soloSetup(); }, go: () => { closeSheet(); screen = 'room'; startMatch(); }, no: () => { closeSheet(); quit(); } }); }
function profile(then) {
  let lk = me.look; open(`<h2>じぶんの おもち</h2><input class="in" id="nm" maxlength="12" placeholder="なまえ(8文字まで)" autocomplete="off" value="${esc(me.name)}"><div class="looks">${LOOKS.map((l, i) => `<button data-a="l" data-v="${i}" class="${i === lk ? 'sel' : ''}">${av(i, i === lk ? 'happy' : 'normal', 50)}${l.name}</button>`).join('')}</div><button class="main" data-a="ok">これにする</button>`, {
    l: (v, b) => { lk = +v; sheet.querySelectorAll('.looks button').forEach(x => x.classList.toggle('sel', x === b)); sfx.pop(); }, ok: () => { me.name = clean($('nm').value); me.look = lk; store.set('me', me); closeSheet(); then ? then() : title(); }
  });
}
function options() { const V = [[0, 'なし'], [1, '小'], [2, '中'], [3, '大']], f = () => { saveSettings(); options(); }; open(`<h2>設定</h2><div class="lab">音楽${seg('b', V, settings.bgm)}</div><div class="lab">効果音${seg('s', V, settings.se)}</div><div class="lab">画面の ゆれ${seg('k', [[1, 'あり'], [0, 'なし']], +settings.shake)}</div><button class="main" data-a="close">とじる</button>`, { b: v => { settings.bgm = +v; f(); }, s: v => { settings.se = +v; f(); }, k: v => { settings.shake = !!+v; f(); } }); }
function multi() { if (!me.name) return profile(multi); open(`<h2>みんなで あそぶ</h2><button class="main" data-a="new">部屋を つくる</button><button data-a="in" style="min-height:64px">部屋に 入る</button><button class="" data-a="close" data-q="1">もどる</button>`, { new: create, in: enter }); }
function enter() { open(`<h2>5けたの 番号</h2><input class="in num" id="cd" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="部屋の番号"><button data-a="close" data-q="1">もどる</button>`); const i = $('cd'); i.focus(); i.addEventListener('input', () => { i.value = i.value.normalize('NFKC').replace(/\D/g, '').slice(0, 5); if (i.value.length === 5) { i.blur(); join(i.value); } }); }
function games() { screen = 'games'; const q = S?.phase === 'lobby' && !S.solo; set(`<div class="top"><button class="round" data-a="back" data-q="1" aria-label="もどる">${ICON.back}</button><h2 style="color:#fff">ゲームを えらぶ</h2><span style="width:52px"></span></div><div class="games scroll">${GAMES.map(({ meta: m }) => `<button data-a="g" data-v="${m.id}" style="background:${m.color}">${esc(m.name)}<small>${best[m.id] != null ? 'ベスト ' + esc(bestText(m, best[m.id])) : 'まだ あそんでいない'}</small></button>`).join('')}</div>`, { back: () => { if (q) { screen = 'room'; lobby(); } else title(); }, g: v => { if (q) { screen = 'room'; S.pick = v; push(); } else { host = true; myIdx = 0; off = 0; S = newState(true); S.level = store.get('level', 1); S.pick = v; screen = 'room'; startMatch(); } } }); }
const bestText = (m, v) => m.id === 'count' && v === 0 ? 'ぴったり' : m.fmt(v, []);
function link2() { const u = location.origin + location.pathname + '?r=' + code + (location.hostname === 'localhost' ? location.search.replace('?', '&').replace(/&r=\d+/, '') : ''); return u; }
function lobby() {
  audio.music('title'); const n = S.slots.filter(p => !p.cpu).length;
  set(`<div class="top"><button class="round" data-a="quit" data-q="1" aria-label="部屋を出る">${ICON.back}</button><button class="round" data-a="opt" aria-label="設定">${ICON.gear}</button></div>
  <div class="bottom" style="padding:0 12px 16px"><div class="card lobby" style="display:flex;flex-direction:column;gap:12px"><div class="head"><div><div class="dots">部屋の 番号</div><div class="code">${esc(code)}</div></div><button data-a="share">リンクを<br>送る</button></div>
  <div class="slots">${S.slots.map((p, i) => `<div class="slot" style="${p.cpu ? 'opacity:.55' : ''}">${av(p.look, p.cpu ? 'sleep' : 'happy', 62)}<b>${esc(p.cpu ? 'CPU' : p.name)}</b>${i === myIdx ? '<small>じぶん</small>' : ''}</div>`).join('')}</div>
  ${host ? `<div class="lab">ゲーム<button data-a="pick" style="font-size:16px;min-height:46px;white-space:normal;line-height:1.2;box-shadow:none">${S.pick ? esc(byId(S.pick).meta.name) : 'おまかせ'}</button></div>${S.pick ? '' : `<div class="lab">ゲームの数${seg('r', RD, S.rounds)}</div>`}${n < 4 ? `<div class="lab">CPU${seg('l', LV, S.level)}</div>` : ''}` : ''}</div>
  ${host ? `<button class="main" data-a="go">${n}人で はじめる</button>` : `<div class="hd" style="font-size:20px;padding:0">はじまるのを まっています</div>`}</div>`, {
    quit: () => open(`<h2>部屋を 出ますか?</h2>${host ? '<p>部屋は とじて、みんなも 出ます。</p>' : ''}<button class="main" data-a="close">のこる</button><button data-a="y" data-q="1">出る</button>`, { y: () => { closeSheet(); quit(); } }), opt: options, r: v => { S.rounds = +v; push(); }, l: v => { S.level = +v; push(); }, go: startMatch,
    pick: () => S.pick ? (S.pick = null, push()) : games(),
    share: async (_, b) => { const url = link2(); try { if (navigator.share && /iPhone|iPad|Android/.test(navigator.userAgent)) await navigator.share({ title: 'もちパ!', text: `もちパ! 部屋 ${code}`, url }); else { await navigator.clipboard.writeText(url); b.textContent = 'コピーしました'; } } catch (e) { if (e.name !== 'AbortError') open(`<h2>このリンクを 送ってください</h2><input class="in" style="font-size:16px" readonly value="${esc(url)}"><button class="main" data-a="close">とじる</button>`); } },
  });
}
function opAnim(c) { const q = c.getContext('2d'), op = byId(S.game).meta.op; const f = () => { if (!c.isConnected) return; const t = performance.now() / 1000; q.setTransform(2, 0, 0, 2, 0, 0); q.clearRect(0, 0, 90, 90); let x = 40, y = 30, d = false; if (op === 'mash') d = t * 6 % 1 < .5; else if (op === 'tap' || op === 'beat') d = t * 1.1 % 1 < .25; else if (op === 'hold') d = t * .6 % 1 < .7; else if (op === 'drag') { d = true; x += Math.sin(t * 3) * 22; } else if (op === 'swipe') { const u = t * .9 % 1; d = u < .55; x = 22 + Math.min(1, u / .5) * 44; y = 46 - Math.min(1, u / .5) * 20; } else { q.lineWidth = 5; q.strokeStyle = INK; q.beginPath(); q.ellipse(45, 45, 36, 22, 0, 0, TAU); q.fillStyle = '#fff'; q.fill(); q.stroke(); circle(q, 45 + Math.sin(t * 2) * 14, 45, 11); q.fillStyle = INK; q.fill(); requestAnimationFrame(f); return; } if (d) { circle(q, x, y, 17); q.fillStyle = '#ffd93b'; q.fill(); if (op === 'hold') { q.beginPath(); q.arc(x, y, 24, -1.57, -1.57 + TAU * Math.min(1, (t * .6 % 1) / .7)); q.lineWidth = 5; q.strokeStyle = '#e9503f'; q.stroke(); } } hand(q, x, y, .78, d); requestAnimationFrame(f); }; f(); }
const waitText = () => { const h = S.slots.filter(p => !p.cpu); return h.length > 1 ? `じゅんびOK ${h.filter(p => p.ready).length}/${h.length}人` : ''; };
function sendReady(p) { if (host) { S.slots[myIdx].ready = 1; push(); } else up({ k: 'ready', p }); }
function intro() {
  const m = byId(S.game).meta, last = S.mode === 'party' && S.round === S.rounds, rd = S.slots[myIdx].ready; if (rd && $('wt')) { $('wt').textContent = waitText(); $('okb').disabled = true; $('okb').textContent = 'まってね'; return; }
  if ($('okb') && ui.dataset.k === S.key) { $('wt').textContent = waitText(); return; } ui.dataset.k = S.key;
  set(`${S.solo ? `<div class="top"><button class="round" data-a="q" data-q="1" aria-label="やめる">${ICON.back}</button></div>` : ''}<div class="intro"><div class="card">${S.mode === 'party' ? `<span class="pill ${last ? 'hot' : ''}">${last ? 'さいごの しょうぶ! 点が2倍' : `${S.round} / ${S.rounds}`}</span>` : ''}<h1>${esc(m.name)}</h1><div class="how"><canvas class="op" width="180" height="180" style="width:90px;height:90px;flex:none"></canvas><span>${esc(m.rule)}</span></div><button class="main" id="okb" data-a="ok">じゅんびOK</button><div class="dots" id="wt">${waitText()}</div></div></div>`, { ok: () => sendReady('intro'), q: () => quit() });
}
function result() {
  const R = S.res, m = byId(S.game).meta; if (ui.dataset.k === 'r' + S.key && $('wt')) { $('wt').textContent = waitText(); if (S.slots[myIdx].ready) { $('okb').disabled = true; $('okb').textContent = 'まってね'; } return; } ui.dataset.k = 'r' + S.key;
  const ord = S.slots.map((p, i) => i).sort((a, b) => R.rank[a] - R.rank[b] || S.slots[b].pts - S.slots[a].pts), mine = R.rank[myIdx], v = R.sc[myIdx]; let nb = false; if (!m.team && v > -900 && (best[m.id] == null || v > best[m.id])) { nb = best[m.id] != null; best[m.id] = v; store.set('best', best); }
  const hd = m.team ? ['チームの かち!', 'ひきわけ', 'チームの まけ'][mine] : mine === 0 ? '1位! やったね' : `${mine + 1}位`;
  set(`<div class="hd">${hd}</div><div class="res">${nb ? '<div class="best">じこベスト!</div>' : ''}${ord.map((i, n) => { const p = S.slots[i], lastRank = Math.max(...R.rank); return `<div class="line ${i === myIdx ? 'mine' : ''}" style="animation-delay:${(3 - n) * .13}s"><span class="rk r${R.rank[i] + 1}">${m.team ? (R.rank[i] === 0 ? '勝' : R.rank[i] === 1 ? '分' : '負') : R.rank[i] + 1}</span>${av(p.look, R.rank[i] === 0 ? 'happy' : R.rank[i] === lastRank ? 'sad' : 'normal', 48)}<div><b>${esc(p.name)}</b><small>${esc(m.fmt(R.sc[i], R.info[i]))}</small></div><span class="pt">+${R.gain[i]}${S.mode === 'party' ? `<small>合計 ${p.pts}</small>` : ''}</span></div>`; }).join('')}</div>
  <div class="bottom" style="margin-top:16px;gap:10px"><button class="main" id="okb" data-a="ok">${S.mode === 'one' ? 'おわる' : S.round >= S.rounds ? 'けっか はっぴょう' : 'つぎへ'}</button>${S.mode === 'one' && host ? '<button data-a="again">もう一度</button>' : ''}<div class="dots" id="wt" style="color:#fff">${waitText()}</div></div>`, { ok: () => sendReady('result'), again: () => { S.round = 0; nextGame(); } });
  mine === 0 ? sfx.cheer() : sfx.good(2);
}
let finalAt = 0;
function final() {
  if (ui.dataset.k === 'f' + S.key) return; ui.dataset.k = 'f' + S.key; finalAt = now(); fx = new Fx(); const rk = finalRank(); setTimeout(() => S?.phase === 'final' && sfx.drum(), 300); setTimeout(() => S?.phase === 'final' && sfx.fanfare(), 2300);
  set(`<div class="bottom" id="fb" style="visibility:hidden">${host ? `<button class="main" data-a="re">もう一度</button><button data-a="lb">${S.solo ? 'おわる' : '部屋に もどる'}</button>` : '<div class="hd" style="font-size:20px">つぎを まっています</div>'}</div>`, { re: startMatch, lb: backLobby }); setTimeout(() => { const b = $('fb'); if (b) b.style.visibility = ''; }, 2900);
}
const finalRank = () => S.slots.map(p => S.slots.filter(q => q.pts > p.pts).length);
let lastPhase = '';
function changed(force) {
  if (!S) return; const ph = S.phase, np = ph + (S.key || ''); if ((ph === 'intro' || ph === 'play') && (gameKey !== S.key || force)) { gameKey = S.key; setupGame(); } if (host) for (const p of S.slots) if (p.cpu) p.ready = 1;
  if (np !== lastPhase || force) { lastPhase = np; ui.dataset.k = ''; if (!sheet.hidden && ph !== 'lobby') closeSheet(); }
  if (ph === 'lobby') { if (screen !== 'games') lobby(); game = null; gameKey = ''; }
  else if (ph === 'intro') { audio.music('calm'); intro(); } else if (ph === 'play') { if (ui.dataset.k !== 'p') { ui.dataset.k = 'p'; set(''); } audio.music(S.mode === 'party' && S.round === S.rounds ? 'final' : 'play'); }
  else if (ph === 'result') { audio.music('title'); result(); } else if (ph === 'final') { audio.music('title'); final(); }
}

// ---- 指の入力 ----
let pid = null, last = null; const pos = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / k, y: (e.clientY - b.top) / k }; };
cv.addEventListener('pointerdown', e => { e.preventDefault(); audio.unlock(); const p = pos(e); if (S?.phase === 'play' && game) { if (gt() < 0 || ended || game.finished) return; if (pid == null || ['drag', 'swipe'].indexOf(game.meta.op) < 0) { pid = e.pointerId; last = p; try { cv.setPointerCapture(pid); } catch { } game.down(p); } } else if (!S) tapCrowd(p); });
cv.addEventListener('pointermove', e => { if (e.pointerId !== pid || !playing()) return; const p = pos(e); game.move({ ...p, dx: p.x - last.x, dy: p.y - last.y, held: true }); last = p; });
const rel = e => { if (e.pointerId !== pid) return; pid = null; if (playing()) game.up(pos(e)); }; cv.addEventListener('pointerup', rel); cv.addEventListener('pointercancel', rel);
addEventListener('keydown', e => { if (e.repeat || e.code !== 'Space' || !playing() || gt() < 0 || ended) return; e.preventDefault(); game.down({ x: W / 2, y: H / 2 }); }); addEventListener('keyup', e => { if (e.code === 'Space' && playing()) game.up({}); });
for (const ev of ['touchend', 'pointerup', 'click']) document.addEventListener(ev, () => audio.unlock(), { passive: true });
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault()); document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { audio.unlock(); if (link && !host) { seenAt.h = performance.now() - 2000; up({ k: 'ping', a: performance.now() / 1000 }); } } });

// ---- 絵 ----
const crowd = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ l: i, y: 0, v: 0, s: 0, n: Math.random() * 3 }));
function spot(i) { const row = i < 4 ? 0 : 1, c = i % 4; return [52 + c * 99 + (row ? 0 : 0), H * .5 + row * 78 + (c % 2) * 14, 40]; }
function tapCrowd(p) { crowd.forEach((c, i) => { const [x, y, r] = spot(i); if (Math.hypot(p.x - x, p.y - (y - c.y)) < r * 1.2 && c.y < 30) { c.v = 620; c.s = .4; c.hap = 1.2; sfx.jump(); fx.burst(x, y - c.y - 20, 6, '#fff', 200); } }); }
function drawTitle(dt) {
  const t = performance.now() / 1000; g.fillStyle = '#e9503f'; g.fillRect(-20, -20, W + 40, H + 40); g.fillStyle = '#f0634a'; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + t * .05; g.beginPath(); g.moveTo(200, H * .3); g.arc(200, H * .3, 1100, a, a + TAU / 32); g.fill(); }
  g.fillStyle = '#b93b2c'; g.beginPath(); g.ellipse(200, H * .5 + 190, 380, 170, 0, 0, TAU); g.fill(); g.fillRect(-20, H * .5 + 190, W + 40, H);
  if (S || screen === 'games') return fx.draw(g);
  const ly = H * .255; [...'もちパ!'].forEach((c, i) => { const x = [84, 172, 262, 338][i], b = Math.abs(Math.sin(t * 2.2 - i * .5)) * 12, sz = [104, 104, 108, 104][i]; text(g, c, x, ly + 9 - b, sz, { fill: INK, lw: 30 }); text(g, c, x, ly - b, sz, { fill: ['#fff', '#ffd93b', '#fff', '#ffd93b'][i], lw: 18 }); }); text(g, 'みんなで 15このミニゲーム', 200, ly + 82, 20);
  crowd.forEach((c, i) => { const [x, y, r] = spot(i); c.n -= dt; if (c.n < 0 && c.y <= 0) { c.n = 1.5 + Math.random() * 4; c.v = 260; } if (c.y > 0 || c.v > 0) { c.y += c.v * dt; c.v -= 1900 * dt; if (c.y <= 0) { c.y = 0; c.v = 0; c.s = .32; } } c.s *= Math.exp(-dt * 9); c.hap = (c.hap || 0) - dt; shadow(g, x, y + r * .8, r * (1 - c.y / 260), .28); mochi(g, x, y - c.y, r, c.l, { face: c.hap > 0 || i === me.look ? 'happy' : 'normal', sq: c.y > 0 ? -.12 : c.s + Math.sin(t * 3 + i) * .025, t: t + i * 2, rot: c.y > 0 ? Math.sin(t * 9 + i) * .08 : 0 }); });
}
function hud(t) {
  const T = game.meta.time, left = clamp(T - t, 0, T); rr(g, 4, 5, 326, 60, 20); g.fillStyle = 'rgba(58,31,53,.78)'; g.fill();
  const val = i => game.meta.arena ? game.hud(i, game.s || snaps[0].s) : game.meta.hide ? (game.meta.team ? '' : 'ひみつ') : lives[i] ? (game.meta.id === 'daruma' ? (lives[i][0] >= 1000 ? 'ゴール' : Math.round(lives[i][0] / 10) + '%') : lives[i][0]) : 0;
  const nv = S.slots.map((_, i) => num(game.meta.arena ? game.s?.p[i]?.[4] : lives[i]?.[0]), 0), mx = Math.max(...nv);
  S.slots.forEach((p, i) => { const x = 9 + i * 80; if (i === myIdx) { rr(g, x, 9, 77, 52, 16); g.fillStyle = '#ffd93b'; g.fill(); } mochi(g, x + 19, 34, 14, p.look, { t: t + i, face: !game.meta.hide && !game.meta.arena && nv[i] === mx && mx > 0 ? 'happy' : 'normal' }); const c = { fill: i === myIdx ? INK : '#fff', stroke: null, align: 'left', max: 39 }; text(g, i === myIdx ? 'じぶん' : p.name, x + 37, 22, 11, c); const v = String(val(i)); text(g, v, x + 37, 43, v.length > 3 ? 13 : 21, c); });
  circle(g, 365, 35, 29); fs(g, left <= 3 ? '#ffd93b' : '#fff', 5); g.beginPath(); g.arc(365, 35, 22, -Math.PI / 2, -Math.PI / 2 + TAU * left / T); g.lineWidth = 6; g.strokeStyle = left <= 3 ? '#e9503f' : '#37a2cf'; g.stroke(); text(g, Math.ceil(left), 365, 37, 22 + (left <= 3 && left > 0 ? (left % 1) * 9 : 0), { fill: INK, stroke: null });
}
function drawGame() {
  const t = S.phase === 'play' ? gt() : 0; game.H = H; g.save(); quiet.on = S.phase === 'intro'; if (S.phase === 'intro') { g.fillStyle = game.meta.color; g.fillRect(0, 0, W, H); g.translate(0, -H * .2); } fx.offset(g); if (game.meta.arena) { game.oy = 78 + (H - 78 - 480) / 2; game.draw(g, game.s || snaps[0].s); } else game.draw(g); quiet.on = false; fx.draw(g); g.restore(); if (fx.flash > 0) { g.globalAlpha = fx.flash * .5; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (S.phase === 'result') { g.fillStyle = 'rgba(58,31,53,.62)'; g.fillRect(0, 0, W, H); return; } if (S.phase === 'intro') return; hud(Math.max(0, t));
  if (t < 0) { const c = Math.ceil(-t), f = 1 - (-t % 1), s = f < .2 ? lerp(1.8, 1, f / .2) : 1; if (c <= 3) text(g, c, W / 2, H * .45, 130 * s, { fill: '#ffd93b' }); } else if (t < .7) text(g, 'スタート!', W / 2, H * .45, 64 * ease.back(clamp(t * 6, 0, 1)), { fill: '#ffd93b' });
  if (ended) text(g, 'そこまで!', W / 2, H * .45, 68 * ease.back(clamp((now() - ended) * 6, 0, 1)), { fill: '#ffd93b' });
  else if (game.finished && !game.meta.arena && t < game.meta.time) { rr(g, W / 2 - 120, H - 50, 240, 36, 18); g.fillStyle = 'rgba(58,31,53,.8)'; g.fill(); text(g, 'みんなを まっています', W / 2, H - 31, 17, { stroke: null }); }
}
const conf = Array.from({ length: 60 }, (_, i) => ({ x: Math.random() * 400, y: Math.random(), c: ['#ffd93b', '#fff', '#86d8f2', '#ff9db0', '#a5d86a'][i % 5], r: Math.random() * 6 }));
function drawFinal() {
  const t = now() - finalAt, rk = finalRank(), base = H - 222; g.fillStyle = '#37a2cf'; g.fillRect(-20, -20, W + 40, H + 40); g.fillStyle = '#4db2dc'; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + t * .1; g.beginPath(); g.moveTo(200, H * .4); g.arc(200, H * .4, 1100, a, a + TAU / 32); g.fill(); } g.fillStyle = '#2584ad'; g.fillRect(-20, base, W + 40, H);
  const shown = [2.2, 1.5, .8, .3], ord = S.slots.map((_, i) => i).sort((a, b) => rk[a] - rk[b]), at = [1, 0, 2, 3]; // 1位を中央寄りに
  ord.forEach((i, n) => { const x = 52 + at[n] * 98.6, full = Math.max(56, (base - 250) * [1, .74, .52, .3][rk[i]]), up = ease.out(clamp((t - shown[rk[i]] + .4) / .5, 0, 1)), h = 30 + (full - 30) * up, win = rk[i] === 0 && t > 2.2, y = base - h - 32 - (win ? Math.abs(Math.sin(t * 6)) * 24 : 0); rr(g, x - 46, base - h, 92, h + 4, 12); fs(g, ['#ffd93b', '#fffaf0', '#f0a05c', '#c9a3ee'][rk[i]], 6); mochi(g, x, y, 35, S.slots[i].look, { face: t < shown[rk[i]] ? 'normal' : win ? 'happy' : rk[i] === 3 ? 'sad' : 'normal', t: t + i, sq: win ? -.06 : 0 }); if (t > shown[rk[i]]) { text(g, rk[i] + 1, x, base - h + 36, 44, { fill: '#fff' }); } text(g, S.slots[i].name, x, base + 20, 16, { max: 92 }); text(g, S.slots[i].pts + '点', x, base + 41, 17, { fill: '#ffd93b' }); });
  if (t > 2.2) for (const c of conf) { const y = (c.y * H + t * 130) % (H + 30) - 15; g.save(); g.translate(c.x + Math.sin(t * 2 + c.r) * 18, y); g.rotate(t * 3 + c.r); g.fillStyle = c.c; g.fillRect(-5, -3, 11, 7); g.restore(); }
  const w = ord.filter(i => rk[i] === 0); text(g, t < 2.2 ? 'けっか はっぴょう' : w.length > 1 ? 'なかよく ゆうしょう!' : 'ゆうしょう!', 200, 66, t < 2.2 ? 34 : 42 * ease.back(clamp((t - 2.2) * 5, 0, 1)), { fill: '#ffd93b' }); if (t > 2.2 && w.length === 1) text(g, S.slots[w[0]].name, 200, 110, 28);
}
let pt = performance.now();
function frame(draw = true) {
  const n = performance.now(), dt = Math.min(.1, (n - pt) / 1000); pt = n; hostTick(); if (playing()) stepPlay(dt); fx.update(dt); if (!draw) return;
  g.setTransform(cv._s, 0, 0, cv._s, 0, 0); if (S?.phase === 'final') drawFinal(); else if (S && game && S.phase !== 'lobby') drawGame(); else { drawTitle(dt); if (!S) fx.draw(g); }
}
const loop = () => { try { frame(); } finally { requestAnimationFrame(loop); } }; setInterval(() => { if (performance.now() - pt > 300) frame(false); }, 300);
title(); loop(); document.fonts?.load('20px "Mochiy Pop One"', 'もちパ');
const rc = new URLSearchParams(location.search).get('r'); if (/^\d{5}$/.test(rc || '') && canNet()) { const q = () => open(`<h2>部屋 ${rc}</h2><button class="main" data-a="j">入る</button><button data-a="close" data-q="1">やめる</button>`, { j: () => join(rc) }); me.name ? q() : profile(q); }
// 確認用(自動テストだけが使う)
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__m = { get S() { return S; }, get game() { return game; }, get host() { return host; }, get idx() { return myIdx; }, get lives() { return lives; }, get snaps() { return snaps; }, gt, now, get ended() { return ended; }, start: () => startMatch(), GAMES };
