// 通信。部屋を作った人(親)を中心に、スマホどうしを直接つなぐ(WebRTC / PeerJS)。
// 手元の確認用に、同じブラウザのタブ間でつなぐ方式(?net=bc)も持つ。
const PRE = 'mochipa-v1-';
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname), Q = new URLSearchParams(location.search);
const opt = () => { const p = LOCAL && Q.get('peer'); return p ? { host: 'localhost', port: +p, path: '/', secure: false, config: { iceServers: [] } } : {}; };
export const newCode = () => String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
export const canNet = () => (LOCAL && Q.get('net') === 'bc') || (!!window.RTCPeerConnection && !/claude/.test(location.hostname));
const isBC = () => LOCAL && Q.get('net') === 'bc';

class Link { // 共通の受け口
  constructor() { this.onmsg = this.onjoin = this.onleave = this.onclose = () => { }; this.conns = new Map(); this.dead = false; }
  emit(cid, m) { if (m && typeof m === 'object') this.onmsg(cid, m); }
  cast(m, except) { for (const c of this.conns.keys()) if (c !== except) this.send(c, m); }
}
class BCLink extends Link {
  constructor(code, host) { super(); this.id = host ? 'host' : Math.random().toString(36).slice(2); this.host = host; this.ch = new BroadcastChannel(PRE + code); this.ch.onmessage = ({ data: [to, from, m] }) => { if (to !== this.id || this.dead) return; if (m === 'hi') { this.conns.set(from, 1); this.send(from, 'yo'); this.onjoin(from); } else if (m === 'yo') { this.conns.set('host', 1); this.ok?.(); } else if (m === 'bye') { this.conns.delete(from); this.host ? this.onleave(from) : this.onclose(); } else this.emit(from, m); }; }
  send(c, m) { if (!this.dead) this.ch.postMessage([c, this.id, m]); }
  drop(c) { this.send(c, 'bye'); this.conns.delete(c); }
  close() { this.cast('bye'); this.dead = true; this.ch.close(); }
}
class PeerLink extends Link {
  attach(c) { c.on('data', m => this.emit(c.peer, m)); const bye = () => { if (this.conns.get(c.peer) !== c) return; this.conns.delete(c.peer); if (this.dead) return; this.host ? this.onleave(c.peer) : this.onclose(); }; c.on('close', bye); c.on('error', bye); }
  send(c, m) { const k = this.conns.get(c); if (k?.open) try { k.send(m); } catch { } }
  drop(c) { const k = this.conns.get(c); this.conns.delete(c); k?.close(); }
  close() { this.dead = true; this.peer.destroy(); }
}
export function openRoom(code) {
  if (isBC()) return Promise.resolve(Object.assign(new BCLink(code, true)));
  return new Promise((ok, ng) => {
    const l = new PeerLink(); l.host = true; const p = l.peer = new window.Peer(PRE + code, opt()); const tm = setTimeout(() => { p.destroy(); ng('timeout'); }, 12000);
    p.on('open', () => { clearTimeout(tm); ok(l); });
    p.on('connection', c => { c.on('open', () => { l.conns.set(c.peer, c); l.onjoin(c.peer); }); l.attach(c); });
    p.on('disconnected', () => { if (!l.dead) setTimeout(() => !l.dead && !p.destroyed && p.disconnected && p.reconnect(), 1500); });
    p.on('error', e => { if (e.type === 'unavailable-id' || !p.open) { clearTimeout(tm); if (!l.conns.size) ng(e.type); } });
  });
}
export function joinRoom(code) {
  if (isBC()) return new Promise((ok, ng) => { const l = new BCLink(code, false); l.ok = () => ok(l); l.send('host', 'hi'); setTimeout(() => ng('peer-unavailable'), 2500); });
  return new Promise((ok, ng) => {
    const l = new PeerLink(), p = l.peer = new window.Peer(undefined, opt()), fail = e => { clearTimeout(tm); if (!l.conns.size) { l.dead = true; p.destroy(); ng(e); } }, tm = setTimeout(() => fail('timeout'), 15000);
    p.on('open', () => { const c = p.connect(PRE + code, { reliable: true, serialization: 'json' }); l.attach(c); c.on('open', () => { clearTimeout(tm); l.conns.set(c.peer, c); l.hostId = c.peer; ok(l); }); });
    p.on('error', e => fail(e.type));
  });
}
