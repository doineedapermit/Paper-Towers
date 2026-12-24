// Co-op: up to 4 players on one map with shared lives. Nothing here touches the page.
// Every device runs the same battle in small fixed ticks. The room's host decides when each command happens and tells
// the others how far they may run, so everybody sees the same thing. If a device drifts, it asks for the whole state.
const Coop = (() => {
const TICK = 1 / 60, FLUSH = 330, HP = .45, PAY = .5; // each extra player: enemies +45% health, +50% gold to share
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, real = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;

// ---------- the shared battle ----------
const share = (pick, n) => { const g = newGame(pick.map, pick.mode, pick.diff); return Math.round(g.gold * (1 + PAY * (n - 1)) / n); };
const freshCd = () => ({ rain: 0, help: 0, blow: 0 });
function create(pick, ids) {
  const T = { pick: { map: pick.map, mode: pick.mode, diff: pick.diff }, on: ids.slice(), purse: {}, cds: {}, tick: 0, g: null }; begin(T); return T;
}
function begin(T) { const g = T.g = newGame(T.pick.map, T.pick.mode, T.pick.diff); g.co = true; g.gold = 0; g.team = 1 + HP * (T.on.length - 1); T.purse = {}; T.cds = {}; for (const id of T.on) { T.purse[id] = share(T.pick, T.on.length); T.cds[id] = freshCd(); } }
function split(T) { const g = T.g, n = T.on.length; if (g.gold > 0 && n) { const each = g.gold * (1 + PAY * (n - 1)) / n; for (const id of T.on) T.purse[id] += each; } g.gold = 0; }
function advance(T) { const g = T.g; g.gold = 0; g.cd = {}; for (const id in T.cds) for (const k in T.cds[id]) T.cds[id][k] = Math.max(0, T.cds[id][k] - TICK); step(g, TICK); split(T); T.tick++; }
// Commands: b pad kind, u pad branch, a pad ability, s pad, r pad x y (move a dugout's soldiers), x spell x y, w (send wave), n (new game), j (joined), q (left)
function clean(c, T) {
  if (!Array.isArray(c) || !T) return null; const [k, a, b, d] = c, pad = int(a, 0, MAPS[T.pick.map].pads.length - 1);
  if (k === 'b') return pad && own(TOWERS, b) ? [k, a, b] : null; if (k === 'u' || k === 'a') return pad && int(b, 0, 1) ? [k, a, b] : null; if (k === 's') return pad ? [k, a] : null;
  if (k === 'r') { const m = MAPS[T.pick.map]; return pad && real(b, 0, m.w || W) && real(d, 0, m.h || H) ? [k, a, Math.round(b), Math.round(d)] : null; }
  if (k === 'x') return ['rain', 'help', 'blow'].includes(a) && real(b, -50, sizeOf(MAPS[T.pick.map]).w + 50) && real(d, -50, sizeOf(MAPS[T.pick.map]).h + 50) ? [k, a, Math.round(b), Math.round(d)] : null; return k === 'w' || k === 'n' ? [k] : null;
}
function apply(T, who, c) { // the same command on the same tick has the same result everywhere
  const g = T.g, [k, a, b, d] = c;
  if (k === 'j') { if (!T.on.includes(who)) T.on.push(who); if (T.purse[who] == null) { T.purse[who] = share(T.pick, T.on.length); T.cds[who] = freshCd(); } g.team = 1 + HP * (T.on.length - 1); return true; }
  if (k === 'q') { if (T.on.length < 2 || !T.on.includes(who)) return false; T.on = T.on.filter(id => id !== who); g.team = 1 + HP * (T.on.length - 1); return true; }
  if (!T.on.includes(who)) return false; if (k === 'n') { if (!ended(g)) return false; begin(T); return true; } if (ended(g)) return false;
  if (k === 'w') { if (g.queue.length || (goalOf(g) && g.wave >= goalOf(g))) return false; g.gold = 0; callWave(g); split(T); return true; }
  g.gold = T.purse[who]; g.cd = T.cds[who]; const t = k === 'x' ? null : towerAt(g, a); let ok = false;
  if (k === 'b') { const v = build(g, a, b); if (v) v.owner = who; ok = !!v; } else if (k === 'u') ok = !!t && upgrade(g, t, b); else if (k === 'a') ok = !!t && buyAbility(g, t, b); else if (k === 'r') ok = !!t && rally(g, t, b, d);
  else if (k === 's') { if (t && maySell(T, who, t)) { sell(g, t); ok = true; } } else if (k === 'x') ok = !!cast(g, a, b, d);
  T.purse[who] = g.gold; g.gold = 0; return ok;
}
const maySell = (T, who, t) => t.owner === who || !T.on.includes(t.owner); // only the builder sells, unless they left
const check = T => [T.g.wave, T.g.lives, T.g.foes.length, T.g.towers.length, Math.round(T.g.foes.reduce((s, f) => s + f.d, 0)), Math.round(Object.values(T.purse).reduce((a, b) => a + b, 0))];
const agrees = (a, b) => a.length === b.length && a[0] === b[0] && a[1] === b[1] && a[3] === b[3] && Math.abs(a[2] - b[2]) < 1 && Math.abs(a[4] - b[4]) < 12 && Math.abs(a[5] - b[5]) < 4;

// ---------- the whole state as plain data (towers, foes and soldiers point at each other) ----------
function pack(T) {
  const m = MAPS[T.pick.map], roads = [...m.paths, m.air], nodes = [], ids = new Map(), skip = new Set(['fx', 'ev', 'log']);
  const enc = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : { x: String(v) }; if (v === undefined) return { x: 'u' }; if (v === null || typeof v !== 'object') return v; const r = roads.indexOf(v); if (r >= 0) return { r };
    let i = ids.get(v); if (i == null) { i = nodes.length; ids.set(v, i); nodes.push(null); nodes[i] = Array.isArray(v) ? v.map(enc) : { o: Object.entries(v).filter(([k]) => !(v === T.g && skip.has(k))).map(([k, w]) => [k, enc(w)]) }; } return { i }; };
  enc(T.g); return { pick: [T.pick.map, T.pick.mode, T.pick.diff], on: T.on, purse: T.purse, cds: T.cds, tick: T.tick, nodes };
}
function unpack(s) { // throws on anything that is not a state
  if (!s || !Array.isArray(s.pick) || !int(s.pick[0], 0, MAPS.length - 1) || !own(MODES, s.pick[1]) || !own(DIFFS, s.pick[2]) || !Array.isArray(s.nodes) || s.nodes.length > 20000 || !int(s.tick, 0, 1e9) || !Array.isArray(s.on) || s.on.length > 8) throw Error('bad state');
  const m = MAPS[s.pick[0]], roads = [...m.paths, m.air], out = s.nodes.map(n => Array.isArray(n) ? [] : {});
  const dec = v => { if (v === null || typeof v !== 'object') return v; if ('i' in v) return out[v.i]; if ('r' in v) return roads[v.r]; return v.x === 'u' ? undefined : Number(v.x); };
  s.nodes.forEach((n, i) => { if (Array.isArray(n)) n.forEach(v => out[i].push(dec(v))); else for (const [k, v] of n.o) if (k !== '__proto__') out[i][k] = dec(v); });
  const g = out[0]; Object.assign(g, { fx: [], ev: [], log: [] }); if (g.map !== s.pick[0] || !own(MODES, g.mode) || g.towers.some(t => !own(TOWERS, t.kind) || !m.pads[t.pad] || !int(t.lv, 1, 4)) || g.foes.some(f => !own(FOES, f.type)) || g.towers.some(t => t.kind === 'dugout' && !(t.post && real(t.post.x, -1e4, 1e4) && real(t.post.y, -1e4, 1e4)))) throw Error('bad state');
  const T = { pick: { map: s.pick[0], mode: s.pick[1], diff: s.pick[2] }, on: s.on.map(String), purse: {}, cds: {}, tick: s.tick, g }; for (const id of Object.keys(s.purse)) { T.purse[id] = +s.purse[id] || 0; T.cds[id] = { ...freshCd(), ...s.cds[id] }; } return T;
}

// ---------- one player's end of the line ----------
// o: me, race, host() -> id of the host, gone(id), send(message), now(), onDone(who, command)
class Team {
  constructor(o) { Object.assign(this, o, { T: null, hosting: false, boss: null, n: 0, limit: 0, todo: [], out: [], flushAt: 0, askAt: -1e9, acc: 0, ev: new Set(), heard: o.now() }); }
  get ready() { return !!this.T; }
  start(pick, ids) { this.T = create(pick, ids); this.boss = this.host(); this.hosting = this.boss === this.me; this.n = 0; this.limit = 0; this.heard = this.now(); this.face(); }
  load(state) { this.T = unpack(state); this.face(); }
  face() { const g = this.T.g; g.gold = this.T.purse[this.me] || 0; g.cd = this.T.cds[this.me] || freshCd(); } // between ticks, the game shows our own gold and spells
  ask(c) { c = clean(c, this.T); if (!c) return false; if (this.hosting) return this.rule(this.me, c); this.send({ k: 'coc', r: this.race, c }); return true; }
  rule(who, c) { const ok = apply(this.T, who, c); this.face(); if (ok) { this.out.push([this.T.tick, who, c]); this.flushAt = Math.min(this.flushAt, this.now() + 60); this.took(); this.onDone(who, c); } return ok; }
  took() { const g = this.T.g; for (const e of g.ev) this.ev.add(e); g.ev.length = 0; }
  flush() { this.flushAt = this.now() + FLUSH; this.send({ k: 'cot', r: this.race, n: ++this.n, t: this.T.tick, c: this.out, h: check(this.T) }); this.out = []; }
  sync(to) { this.send({ k: 'cos', r: this.race, to, n: this.n, s: pack(this.T) }); }
  want() { if (this.now() - this.askAt < 1500) return; this.askAt = this.now(); this.send({ k: 'coq', r: this.race }); }
  lose() { this.lost = true; this.todo = []; this.want(); }
  hear(m) { // the room has already checked who this is from
    const host = m.id === this.host();
    if (this.hosting) {
      if (!this.T) return; if (m.k === 'coc') { const c = clean(m.c, this.T); if (c) this.rule(m.id, c); }
      else if (m.k === 'coq') { if (!this.T.on.includes(m.id)) this.rule(m.id, ['j']); this.flush(); this.sync(m.id); } return;
    }
    if (!host) return; this.heard = this.now();
    if (m.k === 'cos' && (m.to == null || m.to === this.me) && int(m.n, 0, 1e9)) { try { const old = this.T; this.load(m.s); if (!old || this.lost || m.to == null || m.to === this.me) { this.n = m.n; this.limit = this.T.tick; this.todo = []; this.lost = false; this.boss = m.id; if (!this.T.on.includes(this.me)) this.want(); } } catch { this.want(); } }
    else if (m.k === 'cot') {
      if (!this.T || this.lost || this.boss !== m.id || m.n !== this.n + 1 || !int(m.t, this.limit, 1e9) || !Array.isArray(m.c)) { if (m.n <= this.n && this.boss === m.id && !this.lost) return; return this.lose(); }
      this.n = m.n; this.limit = m.t; for (const q of m.c) if (Array.isArray(q) && int(q[0], 0, m.t) && typeof q[1] === 'string') { const c = Array.isArray(q[2]) && (q[2][0] === 'j' || q[2][0] === 'q') ? [q[2][0]] : clean(q[2], this.T); if (c) this.todo.push([q[0], q[1], c]); } if (Array.isArray(m.h)) this.todo.push([m.t, null, m.h]); // in order, so notes are compared before later commands
    }
  }
  settle() { // do what is due on this tick, then compare notes with the host
    while (this.todo.length && this.todo[0][0] <= this.T.tick) { const [t, who, c] = this.todo.shift(); if (who === null) { if (t === this.T.tick && !agrees(check(this.T), c)) { this.drift = (this.drift || 0) + 1; return this.lose(); } } else if (apply(this.T, who, c)) { this.took(); this.onDone(who, c); } }
  }
  update(dt) { // dt in seconds. Returns the sounds and events since last time
    const host = this.host(), mine = host === this.me;
    if (mine && !this.hosting) { this.hosting = true; this.boss = host; this.lost = false; this.out = []; if (this.T) { while (this.todo.length) { const [, who, c] = this.todo.shift(); if (who !== null) apply(this.T, who, c); } this.sync(null); } }
    else if (!mine && this.hosting) { this.hosting = false; this.lose(); } else if (!mine && host && this.boss !== host && this.T && !this.lost) this.lose();
    if (!this.T || this.lost) { if (!mine) this.want(); if (!this.T) return []; }
    if (this.hosting) {
      for (const id of this.T.on) if (id !== this.me && this.gone(id)) this.rule(id, ['q']); if (!this.T.on.includes(this.me)) this.rule(this.me, ['j']);
      this.acc += dt; while (this.acc >= TICK) { advance(this.T); this.took(); this.acc -= TICK; } if (this.now() >= this.flushAt) this.flush();
    } else if (!this.lost) {
      if (!this.T.on.includes(this.me)) this.want(); // we were silent for a while, busy loading or asleep, and the others went on without us: join again
      const behind = this.limit - this.T.tick; this.acc += dt * (behind < 8 ? .85 : behind > 45 ? 1.6 : behind > 28 ? 1.12 : 1); let go = Math.floor(this.acc / TICK); this.acc -= go * TICK; if (behind > 180) go = Math.min(behind - 20, 1800);
      this.settle(); while (go-- > 0 && !this.lost && this.T.tick < this.limit) { advance(this.T); this.took(); this.settle(); }
    }
    this.face(); const ev = [...this.ev]; this.ev.clear(); return ev;
  }
  get stuck() { return !this.hosting && (this.lost || !this.T) && this.now() - this.heard > 2500; }
}
return { Team, create, apply, advance, pack, unpack, check, clean, maySell };
})();
