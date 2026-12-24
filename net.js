// Rooms for up to 4 friends. Nothing here touches the page: main.js draws what a Room reports.
// Every device runs its own game. About once a second it sends one small update; nothing else is shared.
const Net = (() => {
const MAX = 4, SILENT = 6000, LOBBY_BEAT = 2000, RACE_BEAT = 1000, COUNT = 3000, NAME = 14, PREFIX = 'paper-towers:';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js', LIB_HASH = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
const rand = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => ABC[x % ABC.length]).join(''); };
const now = () => performance.now();

// ---------- checking what other devices send ----------
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
const isId = s => typeof s === 'string' && /^[A-Z0-9]{4,12}$/.test(s);
const cleanCode = s => { s = String(s || '').toUpperCase(); return /^[A-Z0-9]{6,10}$/.test(s) ? s : null; };
const cleanName = s => typeof s !== 'string' ? '' : [...s.slice(0, 200).replace(/\s+/g, ' ').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim()].slice(0, NAME).join('').trim();
const cleanPick = p => Array.isArray(p) && int(p[0], 0, MAPS.length - 1) && has(MODES, p[1]) && has(DIFFS, p[2]) ? { map: p[0], mode: p[1], diff: p[2], co: p[3] === 1 } : null;
const packPick = p => [p.map, p.mode, p.diff, p.co ? 1 : 0];
function cleanRoom(r) {
  if (!isObj(r) || !int(r.t, 1, 1e6) || !Array.isArray(r.s) || !r.s.length || r.s.length > MAX) return null;
  const pick = cleanPick(r.p), seats = [], ids = new Set(); if (!pick || (r.ph !== 'l' && r.ph !== 'r') || (r.ph === 'r' && !isId(r.r))) return null;
  for (const q of r.s) { if (!Array.isArray(q) || !isId(q[0]) || ids.has(q[0])) return null; ids.add(q[0]); seats.push({ id: q[0], name: cleanName(q[1]) }); }
  return { term: r.t, seats, pick, phase: r.ph === 'r' ? 'race' : 'lobby', race: r.ph === 'r' ? r.r : null, cd: num(r.cd, 0, COUNT) ? r.cd : 0, full: isId(r.full) ? r.full : null };
}
function cleanSnap(s, pick) {
  if (!isObj(s)) return null; const max = pick.mode === 'iron' ? 1 : LIVES, goal = MODES[pick.mode].goal;
  if (!int(s.w, 0, goal || 9999) || !int(s.l, 0, max) || !int(s.b, 0, goal || 9999) || !int(s.n, 1, 9999) || !num(s.c, 0, 1e6)) return null;
  const pads = new Set(), towers = [], foes = [];
  for (const t of Array.isArray(s.t) ? s.t.slice(0, 60) : []) if (Array.isArray(t) && int(t[0], 0, MAPS[pick.map].pads.length - 1) && !pads.has(t[0]) && has(TOWERS, t[1]) && int(t[2], 1, 4) && int(t[3], 0, 1)) { pads.add(t[0]); towers.push(t.slice(0, 4)); }
  for (const f of Array.isArray(s.f) ? s.f.slice(0, 40) : []) if (Array.isArray(f) && has(FOES, f[0]) && num(f[1], -200, sizeOf(MAPS[pick.map]).w + 200) && num(f[2], -200, sizeOf(MAPS[pick.map]).h + 200) && num(f[3], 0, 1)) foes.push(f.slice(0, 4));
  return { wave: s.w, lives: s.l, best: Math.max(s.b, s.w), runs: s.n, clock: s.c, time: goal && num(s.tm, 0, 1e6) ? s.tm : null, over: s.e === 1, won: !!goal && s.e === 2, towers, foes };
}
// The update for our own board.
const packSnap = (g, me) => ({ w: g.wave, l: g.lives, b: Math.max(me.best, g.wave), n: me.runs, c: Math.round(g.wave ? clockOf(g) : 0), tm: me.time == null ? undefined : +me.time.toFixed(1), e: g.won ? 2 : g.over ? 1 : 0, t: g.towers.map(t => [t.pad, t.kind, t.lv, t.br || 0]), f: g.foes.filter(f => f.d > 0 && f.hp > 0).slice(0, 40).map(f => [f.type, Math.round(f.x), Math.round(f.y), +Math.max(0, Math.min(1, f.hp / f.max)).toFixed(2)]) });

// ---------- a friend's board, shaped like a game so drawGame can show it ----------
let vid = 1;
const newView = pick => Object.assign(newGame(pick.map, pick.mode, pick.diff), { at: now(), gap: 1000 });
function feedView(v, s) {
  const t = now(), m = MAPS[v.map]; v.gap = Math.max(400, Math.min(2000, t - v.at)); v.at = t;
  Object.assign(v, { wave: s.wave, lives: s.lives, over: s.over, won: s.won, storm: !!m.storm && s.wave > 0 && s.wave % 3 === 0, gas: !!m.gas && s.wave > 0 && s.wave % 2 === 0 });
  const old = new Map(v.towers.map(o => [o.pad, o]));
  v.towers = s.towers.map(([pad, kind, lv, br]) => { const [x, y] = m.pads[pad], o = old.get(pad), keep = o && o.kind === kind; return Object.assign(keep ? o : { id: vid++, aim: Math.PI }, { pad, kind, lv, br, x, y, ab: {}, spent: 0, cool: 0, aux: 6, shots: 0, kick: 0, born: -99, buff: 0, haste: 0, maps: 0, stun: 0, pow: 1, rm: 1, on: false }); });
  const pool = v.foes.slice();
  v.foes = s.foes.map(([type, x, y, k]) => {
    let b = -1, bd = 170; pool.forEach((f, i) => { if (f.type === type) { const d = Math.hypot(f.x - x, f.y - y); if (d < bd) { bd = d; b = i; } } });
    const f = b < 0 ? { id: vid++, type, x, y, a: 0, d: 999, p: 0, off: 0, road: m.paths[0], armor: 0, slow: 0, slowT: 0, stun: 0, burn: 0, burnT: 0, vuln: 0, vulnT: 0, held: null, flash: 0, under: false } : pool.splice(b, 1)[0];
    f.sx = f.x; f.sy = f.y; f.tx = x; f.ty = y; if (Math.hypot(x - f.x, y - f.y) > 1) f.a = Math.atan2(y - f.y, x - f.x); f.hp = k; f.max = 1; return f;
  });
}
function moveView(v) { // slide enemies to where the last update put them
  const t = now(), k = Math.min(1, (t - v.at) / v.gap); v.time = t / 1000;
  for (const f of v.foes) { f.x = f.sx + (f.tx - f.sx) * k; f.y = f.sy + (f.ty - f.sy) * k; }
  for (const o of v.towers) { let b = null, bd = rangeOf(o); for (const f of v.foes) { const d = Math.hypot(f.x - o.x, f.y - o.y); if (d < bd) { bd = d; b = f; } } if (b) o.aim = Math.atan2(b.y - o.y, b.x - o.x); }
}

// ---------- ways to reach the others ----------
// A transport is { send(message), close() } and calls on.open(), on.lost(), on.fail(), on.message(m).
function viaTabs(code, on) {
  const ch = new BroadcastChannel(PREFIX + code); ch.onmessage = e => on.message(e.data);
  setTimeout(on.open, 0); return { send: m => { try { ch.postMessage(m); } catch {} }, close: () => setTimeout(() => ch.close(), 50) };
}
let lib = null;
const loadLib = () => lib = lib || new Promise((ok, no) => {
  if (window.supabase && window.supabase.createClient) return ok(window.supabase);
  const s = document.createElement('script'), t = setTimeout(no, 12000); s.src = LIB; s.integrity = LIB_HASH; s.crossOrigin = 'anonymous';
  s.onload = () => { clearTimeout(t); window.supabase ? ok(window.supabase) : no(); }; s.onerror = () => { clearTimeout(t); no(); }; document.head.append(s);
}).catch(() => { lib = null; throw new Error('no library'); });
function viaSupabase(code, on) { // public broadcast only: no presence, no tables, no accounts
  let ch = null, db = null, up = false, shut = false;
  const live = () => navigator.onLine !== false && db.realtime.isConnected() && ch.state === 'joined'; // the library is slow to say when a line drops
  const watch = setInterval(() => { if (shut || !ch) return; if (up && !live()) { up = false; on.lost(); } else if (!up && was && live()) { up = true; on.open(); } }, 1000); let was = false;
  loadLib().then(S => {
    if (shut) return; db = S.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'paper-towers' } });
    ch = db.channel(PREFIX + code, { config: { private: false, broadcast: { self: false, ack: false } } });
    ch.on('broadcast', { event: 'm' }, e => on.message(e && e.payload))
      .subscribe(s => { if (shut) return; if (s === 'SUBSCRIBED') { was = true; if (!up) { up = true; on.open(); } } else { up = false; on.lost(); } }); // it keeps retrying by itself
  }).catch(() => { if (!shut) on.fail(); });
  return { send: m => { if (up) ch.send({ type: 'broadcast', event: 'm', payload: m }); }, close: () => { shut = true; up = false; clearInterval(watch); setTimeout(() => { try { if (db) { db.removeAllChannels(); db.realtime.disconnect(); } } catch {} }, 150); } };
}
// Only a public key may be used in a page.
const cfg = (() => {
  const c = typeof ONLINE === 'object' && ONLINE || {}, url = String(c.url || '').trim().replace(/\/+$/, ''), key = String(c.key || '').trim(); let secret = /^sb_secret_/.test(key);
  try { if (key.startsWith('eyJ')) secret = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role !== 'anon'; } catch { secret = true; }
  return { url, key, secret, ok: !secret && !!key && /^https?:\/\/[\w.-]+(:\d+)?$/.test(url) };
})();
// 'online', 'tabs' (this browser only) or null (rooms cannot work here, for example in a locked-down preview).
const kind = (() => { if (!/^https?:/.test(location.href)) return null; if (cfg.ok) return 'online'; if (self.origin === 'null') return null; try { new BroadcastChannel(PREFIX + 'test').close(); return 'tabs'; } catch { return null; } })();

// ---------- a room ----------
// One player is the host. The host's updates carry the room: seats, chosen battle, lobby or race. If the host goes, the
// first player still connected in seat order takes over with a higher term. Highest term wins, then lowest id.
class Room {
  constructor(code, o) { // o: name, id, pick, create, back (what we remember from before a reload), snap(race), onChange, onRaid(name), onCo(message), onNewId(id)
    Object.assign(this, { code, id: isId(o.id) ? o.id : rand(8), q: rand(6), name: cleanName(o.name), snap: o.snap, onChange: o.onChange, onRaid: o.onRaid, onCo: o.onCo, onNewId: o.onNewId, making: !!o.create, back: o.back || null, pick: { ...o.pick }, status: 'connecting', sent: 0, lastTick: now(), openAt: 0 }); this.blank();
    this.link = (kind === 'online' ? viaSupabase : viaTabs)(code, { open: () => this.opened(), lost: () => { const s = this.status; this.status = s === 'in' ? 'lost' : s === 'joining' ? 'connecting' : s; if (s !== this.status) this.onChange(); }, fail: () => { this.status = 'failed'; this.onChange(); }, message: m => this.hear(m) });
    this.timer = setInterval(() => this.tick(), 400);
  }
  blank() { Object.assign(this, { host: null, term: 0, seats: [], phase: 'lobby', race: null, startAt: 0, ready: false, wasReady: false, peers: new Map() }); }
  opened() {
    this.openAt = now(); this.grace(); this.status = this.status === 'lost' || this.seats.length ? 'in' : 'joining';
    if (this.making) { this.making = false; this.claim(); } else { this.beat(); this.onChange(); }
  }
  get isHost() { return this.host === this.id; }
  gone(id) { if (id === this.id) return false; const p = this.peers.get(id); return !p || now() - p.last > SILENT; }
  goneFor(id) { const p = this.peers.get(id); return p ? now() - Math.max(p.last, p.byeAt || -1e9) : 1e9; }
  grace() { for (const p of this.peers.values()) p.last = now(); }
  players() { return this.seats.map((s, i) => { const p = this.peers.get(s.id), me = s.id === this.id; return { id: s.id, me, name: (me ? this.name : s.name) || 'Player ' + (i + 1), host: s.id === this.host, ready: me ? this.ready : !!(p && p.ready), gone: this.gone(s.id), snap: p && p.snap || null }; }); }
  get waitingFor() { return this.players().filter(p => !p.me && !p.gone && !p.ready).map(p => p.name); }
  get canStart() { return this.isHost && this.status === 'in' && this.phase === 'lobby' && this.players().some(p => !p.me && !p.gone) && !this.waitingFor.length; }
  get countdown() { return Math.max(0, this.startAt - now()); }

  // what the player does
  setName(n) { this.name = cleanName(n); this.sent = Math.min(this.sent, now() - LOBBY_BEAT + 500); }
  setReady(v) { this.ready = !!v; this.beat(); this.onChange(); }
  choose(p) { if (this.isHost && this.phase === 'lobby') { this.pick = { ...p }; this.beat(); } }
  start() { if (!this.canStart) return; this.seats = this.seats.filter(s => !this.gone(s.id)); this.phase = 'race'; this.race = rand(6); this.startAt = now() + COUNT; this.newRace(); this.beat(); this.onChange(); }
  toLobby() { if (!this.isHost) return; this.phase = 'lobby'; this.race = null; this.startAt = 0; this.newRace(); this.beat(); this.onChange(); }
  raid(to) { this.send({ k: 'raid', to, r: this.race }); }
  leave() { this.send({ k: 'bye', out: 1 }); this.stop(); }
  hide() { this.send({ k: 'bye' }); this.stop(); } // closing or reloading the page: the seat stays for a while
  stop() { clearInterval(this.timer); this.status = 'closed'; this.link.close(); }

  // sending
  send(m) { this.link.send({ ...m, id: this.id, q: this.q }); }
  beat(full) {
    if (this.status !== 'in' && this.status !== 'joining') return; this.sent = now(); const m = { k: 'u', n: this.name, y: this.ready ? 1 : 0 };
    if (this.isHost) m.room = { t: this.term, s: this.seats.map(s => [s.id, s.id === this.id ? this.name : s.name]), p: packPick(this.pick), ph: this.phase === 'race' ? 'r' : 'l', r: this.race || undefined, cd: Math.round(this.countdown), full: full || undefined };
    if (this.phase === 'race') { const s = this.snap(this.race); if (s) { m.r = this.race; m.s = s; } } this.send(m);
  }
  tick() {
    const t = now(); if (t - this.lastTick > 3000) this.grace(); this.lastTick = t; // we were asleep, not them
    const wait = this.status === 'joining' ? 800 : this.phase === 'race' && !this.pick.co ? RACE_BEAT : LOBBY_BEAT; if (t - this.sent >= wait - 150) this.beat();
    if (this.status === 'joining' && t - this.openAt > (kind === 'online' ? 4000 : 2500)) this.claim(); this.check();
  }

  // who is in and who is host
  claim() {
    const b = this.back; if (!this.seats.length) { this.seats = [{ id: this.id, name: this.name }]; if (b && cleanPick(b.pick)) { this.pick = cleanPick(b.pick); if (isId(b.race)) { this.phase = 'race'; this.race = b.race; } } }
    this.term++; this.host = this.id; this.ready = false; this.status = 'in'; this.back = null; this.beat(); this.onChange();
  }
  newRace() { this.wasReady = this.ready; this.ready = false; for (const p of this.peers.values()) { p.snap = null; p.ready = false; } }
  check() {
    if (this.status !== 'in') return;
    if (this.isHost && this.phase === 'lobby') { const keep = this.seats.filter(s => s.id === this.id || this.goneFor(s.id) < 12000); if (keep.length !== this.seats.length) { this.seats = keep; this.beat(); } }
    if (!this.isHost && this.gone(this.host)) { const next = this.seats.find(s => !this.gone(s.id)); if (next && next.id === this.id) return this.claim(); }
    const sig = JSON.stringify([this.host, this.players().map(p => [p.id, p.name, p.ready, p.gone])]); if (this.sig !== sig) { this.sig = sig; this.onChange(); }
  }
  admit(id, name) { // a full room only gives up a seat that has been empty for 20 seconds
    if (this.seats.length >= MAX) { const i = this.seats.findIndex(s => s.id !== this.id && this.gone(s.id) && this.goneFor(s.id) > 20000); if (i < 0) return false; this.peers.delete(this.seats[i].id); this.seats.splice(i, 1); }
    this.seats.push({ id, name }); this.peers.set(id, { last: now() }); return true;
  }
  hear(m) {
    if ((this.status !== 'in' && this.status !== 'joining') || !isObj(m) || !isId(m.id) || !isId(m.q) || m.q === this.q) return;
    if (m.id === this.id) { // a copied tab has our id: the newer one takes a new seat
      if (m.k === 'u' && this.status === 'in') this.send({ k: 'dup', to: m.q });
      else if (m.k === 'dup' && m.to === this.q) { this.id = rand(8); this.back = null; this.blank(); this.status = 'joining'; this.openAt = now(); this.onNewId(this.id); this.beat(); this.onChange(); }
      return;
    }
    const p = this.peers.get(m.id);
    if (m.k === 'u') this.hearUpdate(m);
    else if (m.k === 'bye' && p && (!p.q || p.q === m.q)) {
      p.last = -1e9; p.byeAt = now(); if (m.out === 1) { this.seats = this.seats.filter(s => s.id !== m.id); this.peers.delete(m.id); if (this.isHost) this.beat(); } this.check(); this.onChange();
    } else if ((m.k === 'cot' || m.k === 'coc' || m.k === 'coq' || m.k === 'cos') && p && this.pick.co && this.race && m.r === this.race) { p.last = now(); this.onCo(m); // co-op: see coop.js
    } else if (m.k === 'raid' && p && m.to === this.id && this.race && m.r === this.race && now() - (p.raidAt ?? -1e9) > 500) { p.raidAt = now(); const s = this.players().find(s => s.id === m.id); if (s) this.onRaid(s.name); }
  }
  hearUpdate(m) {
    const room = m.room === undefined ? null : cleanRoom(m.room), sig = () => JSON.stringify([this.host, this.term, this.seats, this.pick, this.phase, this.race, this.status]), was = sig(); let changed = false, turnedAway = false;
    if (room && room.seats.some(s => s.id === m.id)) {
      const wins = !this.seats.length || room.term > this.term || (room.term === this.term && (m.id === this.host || m.id < this.host));
      if (!wins) { if (this.isHost) this.beat(); }
      else if (room.seats.some(s => s.id === this.id)) {
        const old = this.race; Object.assign(this, { host: m.id, term: room.term, seats: room.seats, pick: room.pick, phase: room.phase, race: room.race, status: 'in' });
        for (const s of this.seats) if (s.id !== this.id && !this.peers.has(s.id)) this.peers.set(s.id, { last: now() });
        for (const id of [...this.peers.keys()]) if (!this.seats.some(s => s.id === id)) this.peers.delete(id);
        if (old !== this.race) { this.startAt = room.cd ? now() + room.cd : 0; this.newRace(); }
      } else if (room.full === this.id) { this.status = 'full'; this.seats = []; this.onChange(); return; }
      else if (this.status === 'in') { this.blank(); this.status = 'joining'; this.openAt = now(); this.beat(); } // two rooms met and theirs won: ask for a seat
    }
    const name = cleanName(m.n); let seat = this.seats.find(s => s.id === m.id);
    if (!seat && this.isHost && !room) { turnedAway = !this.admit(m.id, name); seat = this.seats.find(s => s.id === m.id); this.beat(turnedAway ? m.id : null); }
    const p = this.peers.get(m.id);
    if (seat && p) {
      if (this.gone(m.id) || p.ready !== (m.y === 1) || seat.name !== name) changed = true; p.last = now(); p.q = m.q; p.ready = m.y === 1; seat.name = name;
      if (this.phase === 'race' && m.r === this.race) { const s = cleanSnap(m.s, this.pick); if (s) p.snap = s; }
    }
    if (changed || was !== sig()) { this.check(); this.onChange(); }
  }
}
return { MAX, NAME, kind, badKey: cfg.secret, Room, newCode: () => rand(7), cleanCode, cleanName, isId, packSnap, cleanSnap, cleanRoom, newView, feedView, moveView };
})();
