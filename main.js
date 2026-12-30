// Input, the ring menu, the setup screen, the bots and the frame loop.
{
const $ = id => document.getElementById(id);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const board = $('board'), land = $('land'), ctx = board.getContext('2d'), stage = $('stage'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The chosen battle is remembered by the map's id, so it survives new maps. Older saves held a place in the old list of eight.
const FIRST8 = ['poppy', 'bridge', 'ridge', 'night', 'salient', 'gas', 'rail', 'noman'], pick = { map: 0, mode: 'campaign', diff: 'regular' };
function recall() { const p = store.get('pf-pick') || {}, i = MAPS.findIndex(m => m.id === (p.id || FIRST8[p.map])); pick.map = Math.max(0, i); pick.mode = p.id && MODES[p.mode] ? p.mode : 'campaign'; pick.diff = DIFFS[p.diff] ? p.diff : 'regular'; }
const keep = () => store.set('pf-pick', { id: MAPS[pick.map].id, mode: pick.mode, diff: pick.diff }); recall();
let bests = Accounts.bests(), g = newGame(pick.map, pick.mode, pick.diff), me = { best: 0, time: null, runs: 1 }, paused = false, auto = store.get('pf-auto') !== false, sound = false, tipT = 0, seen = new Set();
const ui = { pad: null, sel: null, hover: null, spell: null, mouse: null, r: 0, rally: null, tags: true }; let watch = null;
const ses = { get() { try { return JSON.parse(sessionStorage.getItem('pf-room')); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem('pf-room', JSON.stringify(v)) : sessionStorage.removeItem('pf-room'); } catch {} } };
let crew = null, turns = null; // taking turns on one device. crew: the names while a match is being set up, turns: the match itself
let team = null; // co-op: the shared battle, see coop.js
let room = null, myRace = null, saved = null; // room: the online room, if any. myRace: the race our game belongs to.
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const recKey = () => [MAPS[g.map].id, g.mode, g.diff, ...(g.co ? ['co'] : [])].join('.');
// Everything a player does goes through here. Alone it happens at once; in co-op the host puts it in order for everybody.
let asked = 0;
function act(k, a, b, d) {
  if (team) { if (!team.hosting) { if (performance.now() - asked < 350) return false; asked = performance.now(); } return team.ask([k, a, b, d].filter(v => v !== undefined)); }
  const t = towerAt(g, a); return k === 'b' ? build(g, a, b) : k === 'u' ? upgrade(g, t, b) : k === 'a' ? buyAbility(g, t, b) : k === 's' ? sell(g, t) : k === 'r' ? !!t && rally(g, t, b, d) : cast(g, a, b, d);
}

const icon = (cv, k) => { if (cv.dataset.now === k) return; cv.dataset.now = k; const c = cv.getContext('2d'), z = cv.width / 50; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(z, 0, 0, z, cv.width / 2, cv.height / 2); drawIcon(c, k); };
document.querySelectorAll('canvas[data-i]').forEach(cv => icon(cv, cv.dataset.i));

// ---------- sound ----------
let ac, noise; const last = {};
function beep(k) {
  if (!sound) return; const now = performance.now(), N = { mg: [2400, .05, .08], gun: [260, .3, .4], sniper: [1500, .16, .2], flak: [600, .16, .18], flame: [900, .12, .04], boom: [170, .5, .4], pop: [900, .05, .07], leak: [120, .6, .6], over: [90, 1.4, .8] }[k], T = { build: [260, 420, .12], up: [420, 840, .2], sell: [500, 250, .12], wave: [392, 523, .5], help: [523, 659, .3], rain: [900, 200, .5], won: [523, 1046, .9], rally: [600, 760, .16] }[k];
  if (now - (last[k] || 0) < 80) return; last[k] = now; const t = ac.currentTime, v = ac.createGain(); v.connect(ac.destination);
  if (N) { if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; f.type = 'lowpass'; f.frequency.value = N[0]; v.gain.setValueAtTime(N[2], t); v.gain.exponentialRampToValueAtTime(.0001, t + N[1]); s.connect(f).connect(v); s.start(t); s.stop(t + N[1]); }
  else if (T) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(T[0], t); o.frequency.linearRampToValueAtTime(T[1], t + T[2]); v.gain.setValueAtTime(.09, t); v.gain.exponentialRampToValueAtTime(.0001, t + T[2]); o.connect(v); o.start(t); o.stop(t + T[2]); }
}
function tip(s, secs = 3) { $('tip').textContent = s; tipT = secs; }

// ---------- the camera: the whole map by default, closer with the wheel, a pinch or the magnifier ----------
// cam.x, cam.y is the spot in the middle of the stage and cam.k is screen pixels per world unit there. `to` is where it is heading.
// The 3D view looks down at an angle: lens holds the sine and cosine of that angle and how far away the camera stands. The flat map is the same thing seen from straight above and far off.
let sw = 960, sh = 560, left0 = 0, top0 = 0, q0 = 1, camMap = -1, deep = false; const cam = { x: W / 2, y: H / 2, k: 1 }, to = { x: W / 2, y: H / 2, k: 1 }, lens = { s: 1, c: 0, f: 1e9, p: Math.PI / 2 }, HALF = Math.tan(12.5 * Math.PI / 180);
function aimLens() { if (!deep) return Object.assign(lens, { s: 1, c: 0, f: 1e9 }); const wide = Math.max(0, Math.min(1, (sw / sh - .9) / .7)), p = 1.06 - wide * .22; Object.assign(lens, { p, s: Math.sin(p), c: Math.cos(p), f: innerHeight / 2 / HALF }); } // steeper on upright screens, where the map is small
const down = (sy, H = 0) => (sy * (1 - H * lens.s / lens.f) + H * lens.c) / (lens.s + sy * lens.c / lens.f); // from screen points below the middle to ground points below the middle
const onMap = () => (watch || { g }).g.map, size = () => sizeOf(MAPS[onMap()]), maxK = () => Math.max(deep ? 2.3 : 1.5, fitK() * 2);
function fitK() { const z = size(), a = down(-sh / 2), b = down(sh / 2); let k = (b - a) / z.h; for (let i = 0; i < 4; i++) k = Math.min((b - a) / z.h, sw * (1 - Math.min(b, z.h * k / 2 + (a + b) / 2) * lens.c / lens.f) / z.w); return k; }
const near1 = () => Math.abs(to.k - fitK()) < 1e-3 * fitK(); // showing the whole map?
function hold(c) { // keep the map inside the stage
  const z = size(); c.k = Math.max(fitK(), Math.min(maxK(), c.k)); const a = down(-sh / 2) / c.k, b = down(sh / 2) / c.k; c.y = b - a >= z.h - .5 ? (z.h - a - b) / 2 : Math.max(-a, Math.min(z.h - b, c.y));
  const h = sw / 2 / c.k * (1 - Math.min(b, z.h - c.y) * c.k * lens.c / lens.f); c.x = h * 2 >= z.w - .5 ? z.w / 2 : Math.max(h, Math.min(z.w - h, c.x)); return c;
}
const comfy = () => size().w > W * 1.1 && Math.min(innerWidth, innerHeight) < 600 ? Math.max(fitK(), sw < 460 ? .44 : .56) : fitK(); // big maps on phones start closer
function camHome(start) { const m = MAPS[onMap()]; camMap = onMap(); Object.assign(to, { x: m.hq[0], y: m.hq[1], k: start ? comfy() : fitK() }); hold(to); if (start || still) Object.assign(cam, to); }
const under = (c, sx, sy, h = 0) => { const y = down(sy - sh / 2, h * c.k), q = 1 - (y * lens.c + h * c.k * lens.s) / lens.f; return { x: c.x + (sx - sw / 2) * q / c.k, y: c.y + y / c.k }; }; // the spot of the map under a point of the stage, h above zero
function zoomTo(k, sx = sw / 2, sy = sh / 2, now) { // keep the spot under the pointer where it is
  const p = under(to, sx, sy); to.k = Math.max(fitK(), Math.min(maxK(), k)); const n = under(to, sx, sy); to.x += p.x - n.x; to.y += p.y - n.y; hold(to); if (now || still) Object.assign(cam, to);
}
function pan(x0, y0, x1, y1) { const a = under(to, x0, y0), b = under(to, x1, y1); to.x += a.x - b.x; to.y += a.y - b.y; hold(to); Object.assign(cam, to); }
function glide(dt) { const f = Math.min(1, dt * 14); for (const a of ['x', 'y', 'k']) cam[a] = Math.abs(to[a] - cam[a]) < (a === 'k' ? 1e-4 : .05) ? to[a] : cam[a] + (to[a] - cam[a]) * f; }
const lie = (x, y) => deep && Scene.view && Scene.view.land ? Scene.view.land.foot(x, y) : 0; // how high the ground is there
function toStage(x, y, up = 0) { // up: height above the ground
  if (!deep) return [(x - cam.x) * cam.k + sw / 2, (y - up - cam.y) * cam.k + sh / 2]; const h = (lie(x, y) + up) * cam.k, dy = (y - cam.y) * cam.k, q = 1 - (dy * lens.c + h * lens.s) / lens.f; return [(x - cam.x) * cam.k / q + sw / 2, (dy * lens.s - h * lens.c) / q + sh / 2];
}
const toPage = (x, y, up) => { const [a, b] = toStage(x, y, up); return [a + left0, b + top0]; };
function at(e) { const sx = e.clientX - left0, sy = e.clientY - top0; let p = under(cam, sx, sy); if (deep) for (let i = 0, h = 0; i < 6; i++) { h += (lie(p.x, p.y) - h) * .8; p = under(cam, sx, sy, h); } return p; }
function showSpot(x, y) { const [a, b] = toStage(x, y), m = 70; if (a < m || b < m || a > sw - m || b > sh - m) { Object.assign(to, { x, y }); hold(to); if (still) Object.assign(cam, to); } }
$('bLook').onclick = () => { if (near1()) { const m = MAPS[onMap()], f = g.foes.length && watch == null ? lead(g.foes) : null; Object.assign(to, f ? { x: f.x, y: f.y } : { x: m.hq[0], y: m.hq[1] }); to.k = Math.max(fitK() * 1.6, .8); hold(to); if (still) Object.assign(cam, to); } else camHome(); };
function look1() { const all = near1(), b = $('bLook'); if (b.dataset.all === String(all)) return; b.dataset.all = all; b.title = all ? 'Look closer (or use the wheel)' : 'Show the whole map'; b.setAttribute('aria-label', all ? 'Look closer' : 'Show the whole map'); press('bLook', !all); icon(b.firstChild, all ? 'look' : 'whole'); }

// ---------- the ring: build and upgrade right on the map ----------
let items = [], ringKey = '', armed = -1, touch = false, spot = null; // spot: where the ring is tied to the world, and how much room it needs
const describe = (t, s) => ({ flame: () => `${s.dps} burn damage a second`, wire: () => `slows ${pc(s.slow)}, ${s.dps} damage a second`, command: () => `+${pc(s.buff)} damage to towers in range`, dugout: () => `${s.hp} health and ${s.dmg} damage per soldier`, mg: () => `${Math.round(s.dmg / s.rate)} damage a second` }[t.kind] || (() => `${s.dmg} damage every ${s.rate}s`))();
// The numbers of a tower, as rows for its card: name, value as shown, and the bare value for comparing. f: ground and command post, reach: how far it sees.
function rowsOf(kind, s, f, reach) {
  const n = v => v >= 100 ? Math.round(v) : +v.toFixed(1), R = [], put = (k, v, t = n(v)) => R.push([k, String(t), v]), hit = s.dmg * f;
  if (kind === 'command') { put('Extra damage', s.buff * f, '+' + pc(s.buff * f)); if (s.mint) put('Gold each wave', s.mint, '+' + s.mint); } else if (kind === 'wire') { put('Slows by', s.slow * f, pc(s.slow * f)); put('Damage a second', s.dps * f); } else if (kind === 'flame') put('Damage a second', s.dps * f);
  else if (kind === 'dugout') { put('Health each', s.hp * f); put('Damage each', hit); } else { put('Damage a shot', hit); put('Shots a second', 1 / s.rate, +(1 / s.rate).toFixed(2)); put('Damage a second', hit / s.rate); if (s.splash) put('Blast size', s.splash); }
  put('Range', reach, Math.round(reach)); return R;
}
function cardOf(name, role, rows, was, note) { // was: the rows before an upgrade
  const old = new Map((was || []).map(r => [r[0], r])); return `<h4>${name}${role ? `<i>${role}</i>` : ''}</h4>${rows ? `<dl>${rows.map(r => { const o = old.get(r[0]), up = was && (!o || o[1] !== r[1]); return `<dt>${r[0]}</dt><dd${up ? ` class="${o && r[2] < o[2] ? 'dn' : 'up'}"` : ''}>${up && o ? `<s>${o[1]}</s> ` : ''}${r[1]}</dd>`; }).join('')}</dl>` : ''}${note ? `<p>${note}</p>` : ''}`;
}
const close = () => { ui.pad = ui.sel = ui.boost = null; ui.r = 0; armed = -1; ring(); };
function ring(force) {
  const t = ui.sel, k = t ? ['t', t.id, t.lv, Object.values(t.ab), sw, sh].join() : ui.pad != null ? 'p' + [ui.pad, sw, sh] : ''; if (k === ringKey && !force) return place(); ringKey = k; armed = -1; const el = $('ring'); el.textContent = ''; items = []; spot = null; $('app').classList.remove('over'); $('plate').hidden = !k; if (!k) return;
  const big = sw > 700 && sh > 430, size = big ? 62 : 46, m = MAPS[g.map], side = Math.min(sw / 2 - 40, (sh - size - 30) / 2); let R, x, y, up = 0; el.style.setProperty('--s', size + 'px'); el.style.setProperty('--lf', big ? '14px' : '12px');
  if (!t) {
    R = Math.max(88, Math.min(big ? 124 : 100, side)); [x, y] = m.pads[ui.pad];
    const kinds = KINDS.filter(k => hasTower(g, k)), later = KINDS.filter(k => !hasTower(g, k)).sort((a, b) => towerFrom(a) - towerFrom(b))[0], soon = later ? ` Next tower: ${TOWERS[later].name.toLowerCase()}, in battle ${towerFrom(later)}.` : '';
    items = kinds.map((kind, i) => ({ a: -90 + i * 360 / kinds.length, kind, pill: TOWERS[kind].name, cost: costOf(g, ui.pad, kind), info: `<b>${TOWERS[kind].name}</b> (${TOWERS[kind].role.toLowerCase()}). ${TOWERS[kind].hint} ${describe({ kind }, TOWERS[kind].lv[0]).replace(/^./, c => c.toUpperCase())}.`, card: () => cardOf(TOWERS[kind].name, TOWERS[kind].role, rowsOf(kind, TOWERS[kind].lv[0], groundOf(g, ui.pad).pow, items[i].r), null, TOWERS[kind].hint), r: TOWERS[kind].lv[0].range * groundOf(g, ui.pad).range * (m.dark && kind !== 'command' ? .82 : 1), boost: kind === 'command' ? TOWERS[kind].lv[0] : null, act: () => { if (act('b', ui.pad, kind)) close(); } }));
    const q = groundOf(g, ui.pad); items.base = q.hint ? `<b>${q.name}.</b> ${q.hint}.` : 'Choose a tower.'; items.base += soon; items.card = cardOf(q.hint ? q.name : 'Choose a tower', '', null, null, (q.hint ? q.hint + '.' : 'Point at one to see its numbers and range.') + soon);
  } else {
    const T = TOWERS[t.kind], s = statOf(t); R = big ? 96 : 82; x = t.x; y = t.y; up = 14; const f = (t.pow || 1) * (1 + (t.buff || 0)), rm = t.rm || 1, now = rowsOf(t.kind, s, f, s.range * rm), then = (n, o, note) => cardOf(n, '', rowsOf(t.kind, o, f, o.range * rm), now, note);
    const wing = i => i ? -28 : -152;
    const top = maxLevel(g, t.kind), closed = (a, pill, d, no, what) => ({ a, pill, draw: d, lock: no, info: `<b>${what}</b> comes in battle ${no} of the campaign.`, card: () => cardOf(what, '', null, null, `Comes in battle ${no} of the campaign.`) });
    if (t.lv < 4 && t.lv >= top) items.push(closed(-90, t.lv < 3 ? 'Level ' + (t.lv + 1) : 'Final forms', [t.kind, t.lv + 1, 0], levelFrom(t.kind, t.lv + 1), t.lv < 3 ? 'Level ' + (t.lv + 1) : T.br.map(b => b.name).join(' and ')));
    else if (t.lv < 3) items.push({ a: -90, pill: 'Level ' + (t.lv + 1), draw: [t.kind, t.lv + 1, 0], cost: upgradeCost(t), info: `<b>Level ${t.lv + 1}.</b> ${describe(t, T.lv[t.lv])}, range ${T.lv[t.lv].range}.`, card: () => then('Level ' + (t.lv + 1), T.lv[t.lv]), r: T.lv[t.lv].range * (t.rm || 1), boost: t.kind === 'command' ? T.lv[t.lv] : null, act: () => act('u', t.pad, 0) });
    else if (t.lv === 3) T.br.forEach((b, i) => items.push({ a: wing(i), pill: b.name, draw: [t.kind, 4, i], cost: b.up, info: `<b>${b.name}.</b> ${b.hint}. Then unlocks ${b.ab[0].name} and ${b.ab[1].name}.`, card: () => then(b.name, b, `${b.hint}. Unlocks ${b.ab[0].name} and ${b.ab[1].name}.`), r: b.range * (t.rm || 1), boost: t.kind === 'command' ? b : null, act: () => act('u', t.pad, i) }));
    else s.ab.forEach((a, i) => { const n = t.ab[a.k] || 0; items.push({ a: wing(i), pill: a.name, icon: FX_ICON[a.k], rank: n, cost: abilityCost(t, i) ?? null, lock: n < 3 && n >= maxRank(g) ? rankFrom(n + 1) : 0, info: `<b>${a.name}.</b> ${a.hint}. ${n ? `Now ${a.f(a.v[n - 1])}` : 'Not bought yet'}${n < 3 ? `, next ${a.f(a.v[n])}` : ', fully upgraded'}.${n < 3 && n >= maxRank(g) ? ` Rank ${n + 1} comes in battle ${rankFrom(n + 1)}.` : ''}`, card: () => cardOf(a.name, n ? 'Rank ' + n : '', null, null, `${a.hint}.</p><p>${n ? `Now: <b>${a.f(a.v[n - 1])}</b><br>` : ''}${n < 3 ? `Next: <b>${a.f(a.v[n])}</b>` : 'Fully upgraded'}${n < 3 && n >= maxRank(g) ? `<br>Rank ${n + 1} comes in battle ${rankFrom(n + 1)}.` : ''}`), act: () => act('a', t.pad, i) }); });
    const sells = !team || Coop.maySell(team.T, room.id, t), moves = t.kind === 'dugout';
    if (moves) items.push({ a: sells ? 48 : 90, pill: 'Move squad', icon: 'move', free: true, info: '<b>Move squad.</b> Then tap the road inside the circle. The soldiers hold that spot.', r: rallyReach(t), act: () => { const o = ui.sel; close(); ui.rally = o; tip('Tap the road inside the circle. Tap anywhere else to cancel.', 1e9); } });
    if (sells) items.push({ a: moves ? 132 : 90, pill: 'Sell', icon: 'sell', free: true, gain: refund(t), info: `<b>Sell</b> for ${refund(t)} gold.`, act: () => { act('s', t.pad); close(); } });
    const q = groundOf(g, t.pad); items.base = `<b>${t.lv === 4 ? s.name : T.name}</b>, level ${t.lv}: ${describe(t, s)}.${t.buff ? ` Command post: +${pc(t.buff)}.` : ''}${team && t.owner !== room.id ? ` Built by ${nameOf(t.owner)}. Only they can sell it.` : ''}${q.hint ? ` ${q.name}: ${q.hint.charAt(0).toLowerCase() + q.hint.slice(1)}.` : ''}`;
    items.card = cardOf(t.lv === 4 ? s.name : T.name, 'Level ' + t.lv, now, null, [t.buff ? `Command post: +${pc(t.buff)}.` : '', team && t.owner !== room.id ? `Built by ${nameOf(t.owner)}. Only they can sell it.` : '', q.hint ? `${q.name}: ${q.hint.charAt(0).toLowerCase() + q.hint.slice(1)}.` : ''].filter(Boolean).join(' '));
  }
  spot = { x, y, at: up, big, out: R + size / 2 + (big ? 30 : 0), mx: R + size / 2 + (big ? 22 : 15), up: R + size / 2 + 3, down: R + size / 2 + (big ? 34 : 28) };
  const hoop = document.createElement('i'); hoop.className = 'hoop'; Object.assign(hoop.style, { width: R * 2 + 'px', height: R * 2 + 'px' }); el.append(hoop);
  items.forEach((it, i) => {
    const b = document.createElement('button'), a = it.a * Math.PI / 180; b.style.left = Math.cos(a) * R + 'px'; b.style.top = Math.sin(a) * R + 'px';
    const cv = document.createElement('canvas'), d = it.kind ? [it.kind, 1, 0] : it.draw; b.className = 'k' + (d ? '' : ' ic') + (it.lock ? ' lock' : it.cost === null ? ' max' : ''); cv.width = cv.height = 140; b.append(cv);
    if (d) { const s = towerPic(d); fitPic(cv, s, 1); } else icon(cv, it.icon);
    const price = it.lock ? 'Battle ' + it.lock : it.gain ? '+' + it.gain : it.free ? '' : it.cost == null ? 'Complete' : it.cost, lb = document.createElement('span'); lb.className = 'lb'; lb.textContent = it.pill;
    if (price !== '') { const p = document.createElement('b'); p.textContent = price; lb.append(p); } if (it.rank != null) { const p = document.createElement('s'); for (let j = 0; j < 3; j++) { const o = document.createElement('i'); if (j < it.rank) o.className = 'f'; p.append(o); } lb.append(p); } b.append(lb);
    b.setAttribute('aria-label', it.lock ? `${it.pill}, comes in battle ${it.lock}` : it.gain ? `Sell, get ${it.gain} gold` : it.free ? it.pill : `${it.pill}, ${it.cost == null ? 'complete' : it.cost + ' gold'}`);
    b.onpointerenter = e => { if (e.pointerType === 'mouse') show(i); }; b.onpointerleave = e => { if (e.pointerType === 'mouse') show(-1); }; b.onfocus = () => { if (!touch) show(i); };
    b.onclick = e => { if (touch && armed !== i) { armed = i; show(i); return; } choose(i); }; it.b = b; el.append(b);
  });
  if (tipT < 1e6) $('tip').textContent = ''; show(-1); afford(); place(true);
}
function place(fresh) { // the ring follows its tower while the map moves, and stays on the stage
  if (!spot) return; const [sx, sy] = toStage(spot.x, spot.y, spot.at); if (sx < -30 || sy < -30 || sx > sw + 30 || sy > sh + 30) { if (!fresh) close(); return; }
  const pl = $('plate'), card = spot.big, h = card ? 0 : pl.offsetHeight + 8, need = spot.up + spot.down, low = sy > sh / 2, clip = (v, a, b) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)); let a = spot.up, b = sh - spot.down, out = false;
  if (need + h <= sh) low ? a += h : b -= h; else if (innerHeight > innerWidth) { out = true; b += $('bot').offsetHeight - h; } // make room for the text; on a small upright phone the ring borrows the space of the wave panel
  $('app').classList.toggle('over', out);
  const x = clip(sx, spot.mx, sw - spot.mx), y = clip(sy, a, b); $('ring').style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  if (card) { const w = pl.offsetWidth, H = pl.offsetHeight, right = x < sw / 2; pl.style.left = Math.round(clip(right ? x + spot.out : x - spot.out - w, 4, sw - w - 4)) + 'px'; pl.style.top = Math.round(clip(y - H / 2, 4, sh - H - 4)) + 'px'; pl.style.bottom = 'auto'; $('notes').style.visibility = ''; return; }
  const s = pl.style, up = low && !out; s.left = ''; s.top = out ? sh + $('bot').offsetHeight - h + 4 + 'px' : up ? '6px' : 'auto'; s.bottom = out || up ? 'auto' : '6px'; $('notes').style.visibility = up ? 'hidden' : '';
}
function reachText(st) { // says in words what the map highlights
  if (!st) return ''; const b = boosts(g, ui.sel ? ui.sel.pad : ui.pad, st), n = b.towers.filter(o => b.buff > o.other + .001).length, k = b.pads.length, had = b.towers.length - n;
  return ` <span class="reach">Boosts ${n} ${n === 1 ? 'tower' : 'towers'} by ${pc(b.buff)}${had ? `, ${had} already ${had === 1 ? 'has' : 'have'} as much` : ''}. ${k} free ${k === 1 ? 'place' : 'places'} in reach.</span>`;
}
function show(i) { const it = items[i]; ui.boost = it && it.boost || (ui.sel && ui.sel.kind === 'command' ? statOf(ui.sel) : null); $('ring').classList.toggle('see', !!(it && it.r)); $('plate').classList.toggle('card', !!(spot && spot.big)); items.forEach((o, j) => o.b.classList.toggle('me', j === i)); $('plate').innerHTML = spot && spot.big ? (it ? it.card ? it.card() : `<p>${it.info}</p>` : items.card || '') + (it && !it.lock && it.cost > g.gold ? `<p class="no">You need ${it.cost - Math.floor(g.gold)} more gold.</p>` : '') + (reachText(it ? it.boost : ui.boost) && `<p>${reachText(it ? it.boost : ui.boost)}</p>`) + (touch && armed === i ? '<p><b>Tap again to confirm.</b></p>' : '') : (it ? it.info + reachText(it.boost) + (touch && armed === i ? ' <b>Tap again to confirm.</b>' : '') : (items.base || '') + reachText(ui.boost)) || ''; ui.r = it && it.r || 0; items.forEach((o, j) => o.b.classList.toggle('on', touch && armed === j)); }
function choose(i) { const it = items[i]; if (!it || it.no) return; it.act(); ring(); }
function afford() { for (const it of items) { const no = !!it.lock || !it.free && (it.cost == null || g.gold < it.cost); if (it.b && it.no !== no) { it.no = no; it.b.setAttribute('aria-disabled', no); } } if (!spot) $('notes').style.visibility = ''; }
// Pictures of towers and enemies, trimmed to their edges so that any shape fits any frame.
const pics = new Map();
function trim(key, draw) {
  let v = pics.get(key); if (v) return v; const Z = 520, a = document.createElement('canvas'); a.width = a.height = Z; const c = a.getContext('2d', { willReadFrequently: true }); c.translate(Z / 2, Z / 2); c.scale(2.2, 2.2); draw(c);
  const d = c.getImageData(0, 0, Z, Z).data; let x0 = Z, y0 = Z, x1 = 0, y1 = 0; for (let y = 0; y < Z; y += 2) for (let x = 0; x < Z; x += 2) if (d[(y * Z + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  v = document.createElement('canvas'); v.width = Math.max(1, x1 - x0 + 4); v.height = Math.max(1, y1 - y0 + 4); v.getContext('2d').drawImage(a, 2 - x0, 2 - y0); pics.set(key, v); return v;
}
const towerPic = d => trim('t' + d.join(), c => drawTower(c, 0, 40, ...d, .4, { icon: true }));
function foeIcon(cv, k) { const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); drawFoeIcon(c, k, cv.width, cv.height); }
function fitPic(cv, s, most = 9) { const c = cv.getContext('2d'), k = Math.min(cv.width / s.width, cv.height / s.height, most); c.clearRect(0, 0, cv.width, cv.height); c.imageSmoothingQuality = 'high'; c.drawImage(s, (cv.width - s.width * k) / 2, (cv.height - s.height * k) / 2, s.width * k, s.height * k); }


// ---------- board: a tap builds or aims, a drag moves the map, two fingers or the wheel zoom ----------
addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; }, true);
const BODY = { sniper: 50, command: 30 }; // how tall a tower is to the finger
function padNear(e) { // the building place or tower under the pointer
  const px = e.clientX - left0, py = e.clientY - top0; let b = null, bd = Math.max(Math.min(36 * cam.k, 44), 24);
  MAPS[g.map].pads.forEach((q, i) => { const t = towerAt(g, i), [x, y] = toStage(q[0], q[1], t && !deep ? 16 : 0); let d = Math.hypot(x - px, (y - py) * (deep ? 1.15 : 1)); if (t && deep) { const [x2, y2] = toStage(q[0], q[1], BODY[t.kind] || 16), k = Math.max(0, Math.min(1, ((px - x) * (x2 - x) + (py - y) * (y2 - y)) / ((x2 - x) ** 2 + (y2 - y) ** 2 || 1))); d = Math.min(d, Math.hypot(x + (x2 - x) * k - px, y + (y2 - y) * k - py)); } if (d < bd) { bd = d; b = i; } }); return b;
}
const HELLO = 'Tap a marked place to build. Send the first wave when you are ready.', fingers = new Map(); let grip = null, moved = false;
const drop = () => { if (ui.rally) { ui.rally = null; if (tipT > 1e6) tip(''); } };
const middle = () => { const f = [...fingers.values()], a = f[0], b = f[1] || a; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
board.addEventListener('pointerdown', e => { if (e.button > 1) return; try { board.setPointerCapture(e.pointerId); } catch {} if (!fingers.size) moved = false; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); grip = { ...middle(), x0: e.clientX, y0: e.clientY, far: fingers.size > 1 }; if (fingers.size > 1) moved = true; });
board.addEventListener('pointermove', e => {
  ui.mouse = at(e); if (fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); const n = middle();
    if (!grip.far && Math.hypot(e.clientX - grip.x0, e.clientY - grip.y0) > (e.pointerType === 'mouse' ? 6 : 12) && !(near1() && fingers.size < 2)) { grip.far = moved = true; Object.assign(grip, n); board.classList.add('grab'); }
    if (grip.far) { if (fingers.size > 1 && grip.d > 0) zoomTo(to.k * n.d / grip.d, n.x - left0, n.y - top0, true); pan(grip.x - left0, grip.y - top0, n.x - left0, n.y - top0); Object.assign(grip, n); }
  }
  ui.hover = e.pointerType === 'mouse' && !ui.spell && !ui.rally && !moved && watch == null ? padNear(e) : null;
});
for (const k of ['pointerup', 'pointercancel']) board.addEventListener(k, e => { fingers.delete(e.pointerId); if (k === 'pointercancel') moved = true; if (fingers.size) Object.assign(grip, middle()); else { grip = null; board.classList.remove('grab'); } });
board.addEventListener('pointerleave', () => { ui.hover = ui.mouse = null; });
board.addEventListener('wheel', e => { e.preventDefault(); zoomTo(to.k * Math.exp(-e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .01 : .0016)), e.clientX - left0, e.clientY - top0); }, { passive: false });
board.addEventListener('click', e => {
  if (moved) { moved = false; return; } if (ended(g) || counting() || watch != null || Scene.busy) return; const p = at(e); if (ui.spell) { tip(''); act('x', ui.spell, p.x, p.y); ui.spell = null; return; }
  if (ui.rally) { const t = ui.rally; drop(); if (Math.hypot(p.x - t.x, p.y - t.y) > rallyReach(t) + 8) tip('The squad stays where it is.', 2); else if (!act('r', t.pad, p.x, p.y)) tip('No road there. The squad stays where it is.', 3); return; }
  open(padNear(e));
});
function open(i, keys) {
  const was = ui.sel ? ui.sel.pad : ui.pad; close(); if (i == null || (i === was && !keys)) return; const t = towerAt(g, i), why = t ? '' : padShut(g, i); if (why) return tip(why, 4); if (t) ui.sel = t; else ui.pad = i; ring(true); if (keys && items[0]) (items.find(o => !o.b.disabled) || items[0]).b.focus();
}
function walk(dx, dy) { // arrow keys: the nearest building place that way
  const P = MAPS[g.map].pads, from = ui.hover != null ? P[ui.hover] : [cam.x, cam.y]; let b = null, bs = 1e9; P.forEach((q, i) => { const x = q[0] - from[0], y = q[1] - from[1], f = x * dx + y * dy, s = Math.abs(x * dy) + Math.abs(y * dx); if (i !== ui.hover && (f > 8 || ui.hover == null) && Math.abs(f) + s * 1.8 < bs) { bs = Math.abs(f) + s * 1.8; b = i; } }); if (b != null) { close(); ui.hover = b; showSpot(...P[b]); }
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key;
  if (!$('foeS').hidden) { if (k === 'Escape') shutFoes(); else if (k === 'PageDown' || k === 'PageUp') foeTurn(k === 'PageDown' ? 1 : -1); return; } if (!$('end').hidden) return;
  if (!$('setup').hidden) { if (k === 'Escape') { if (!$('menu').hidden) menu(null); else if (!$('setX').hidden) $('setX').click(); } else if (k === 'PageDown' || k === 'PageUp') turn(k === 'PageDown' ? 1 : -1); return; }
  if (!$('menu').hidden) { if (k === 'Escape') menu(null); return; }
  const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (+k >= 1 && +k <= items.length) choose(+k - 1); else if (k === 'Escape') { if (watch) setWatch(null); close(); drop(); ui.spell = null; board.focus({ preventScroll: true }); } else if (k === 'p') $('bPause').click(); else if (k === 'n') send(); else if (k === ' ') { e.preventDefault(); if (document.activeElement !== board) board.focus({ preventScroll: true }); if (!e.repeat) send(); } // Enter still presses the button in focus
  else if (k === 'q') aim('rain'); else if (k === 'w') aim('help');
  else if (k === '+' || k === '=') zoomTo(to.k * 1.35); else if (k === '-') zoomTo(to.k / 1.35); else if (k === '0') camHome(); else if (watch || ended(g)) return;
  else if (arrow && !(document.activeElement || board).closest('#ring')) { e.preventDefault(); walk(...arrow); } else if (k === 'Enter' && document.activeElement === board && ui.hover != null) { e.preventDefault(); touch = false; open(ui.hover, true); }
});

// ---------- buttons ----------
const press = (id, v) => $(id).setAttribute('aria-pressed', v);
const TURNAUTO = 'When you take turns, you send your own wave.', NOPAUSE = 'No pausing in a room. Everyone plays at the same time.', NOAUTO = 'Always on in a room, so everyone gets waves on the same schedule.';
$('bPause').onclick = () => { if (room) return tip(NOPAUSE); paused = !paused; press('bPause', paused); icon($('bPause').firstChild, paused ? 'play' : 'pause'); $('bPause').title = paused ? 'Resume' : 'Pause'; $('bPause').setAttribute('aria-label', $('bPause').title); if (paused) tip('Paused', 1e9); else if (tipT > 1e6) tip(''); };
$('bAuto').onclick = () => { if (room || turns) return tip(turns ? TURNAUTO : NOAUTO, 4); auto = !auto; store.set('pf-auto', auto); tools(); tip(auto ? 'The next wave comes by itself when the countdown ends.' : 'The next wave waits until you send it.'); };
function tools() { // buttons that work differently in a room
  const lock = (id, why, title) => { const b = $(id); why ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled'); b.title = why || title; if (id === 'bPause') b.title = why || 'Pause'; };
  press('bAuto', !turns && (auto || !!room)); lock('bPause', room && NOPAUSE, ''); lock('bAuto', turns ? TURNAUTO : room && NOAUTO, 'Send the next wave by itself when the countdown ends'); $('bNew').title = room ? 'Room' : 'Campaign map'; $('bNew').setAttribute('aria-label', $('bNew').title);
}
const counting = () => !!room && room.countdown > 0;
$('bSound').onclick = () => { sound = !sound; press('bSound', sound); icon($('bSound').firstChild, sound ? 'sound' : 'mute'); if (sound) { try { ac = ac || new AudioContext(); ac.resume(); beep('up'); } catch { sound = false; press('bSound', false); icon($('bSound').firstChild, 'mute'); } } };
function aim(k) { if (ended(g) || counting() || g.cd[k] > 0) return; setWatch(null); close(); ui.spell = ui.spell === k ? null : k; if (ui.spell) tip(k === 'rain' ? 'Tap where the shells should land.' : 'Tap the road to drop two soldiers.', 4); }
$('sRain').onclick = () => aim('rain'); $('sHelp').onclick = () => aim('help'); $('sBlow').onclick = () => { const k = trickOf(g); if (act('x', 'blow', 0, 0) && !team && k) tip(k.hint); };
function send() { if (room && myRace && ended(g)) return again(); if (ended(g) || counting() || g.queue.length || (turns && (turns.done || g.wave >= turns.round))) return; if (team) return void team.ask(['w']); const b = callWave(g); if (b && !turns) tip(`Sent early: +${b} gold`); } $('bWave').onclick = send;

// ---------- the enemy guide: a page of small portraits, one large one ----------
let foeOn = Object.keys(FOES)[0], foeAt = 0, foeN = 12, foeTab = 'foes';
function openFoes(k, tab = 'foes') { foeTab = tab; if (k) foeOn = k; $('foeS').hidden = false; foeGuide(true); (k ? $('foes').querySelector('[aria-pressed=true]') : $('foeS').querySelector('[data-shut]')).focus(); }
function shutFoes() { $('foeS').hidden = true; }
$('bFoes').onclick = $('bFoes2').onclick = () => openFoes(); document.querySelectorAll('[data-shut]').forEach(b => b.onclick = shutFoes);
$('foeTabs').onclick = e => { const b = e.target.closest('button'); if (b) { foeTab = b.dataset.tab; foeGuide(); } };
function foeTurn(d) { foeAt += d; foeOn = Object.keys(FOES)[Math.max(0, foeAt) * foeN] || foeOn; foeGuide(true); } $('foePrev').onclick = () => foeTurn(-1); $('foeNext').onclick = () => foeTurn(1);
$('foes').onclick = e => { const b = e.target.closest('button'); if (b) { foeOn = b.dataset.f; $('foes').querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b)); foeCard(); } };
function foeGuide(seek) {
  const all = Object.keys(FOES), ground = foeTab === 'ground', el = $('foes'); $('foeTabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === foeTab)); $('foeBody').hidden = ground; $('grounds').hidden = !ground; $('foePrev').hidden = $('foeNext').hidden = ground; $('foePage').textContent = '';
  if (ground) { $('grounds').innerHTML = Object.entries(GROUND).filter(q => q[1].hint).map(([k, q]) => `<div><canvas width="260" height="168" data-k="${k}"></canvas><h3>${q.name}</h3><p>${q.hint}.</p></div>`).join(''); $('grounds').querySelectorAll('canvas').forEach(cv => fitPic(cv, trim('g' + cv.dataset.k, c => { const was = pen; pen = c; paintGround(c, 0, 0, cv.dataset.k, Object.values(LOOK)[0]); drawPad(c, 0, 0, false, 0); pen = was; }))); return; }
  foeCard(); const w = el.clientWidth, h = el.clientHeight, cols = Math.max(3, Math.min(6, Math.floor(w / 96))), rows = Math.max(2, Math.min(4, Math.floor(h / (h < 260 ? 74 : 104)))); foeN = cols * rows; const pages = Math.ceil(all.length / foeN); if (seek) foeAt = Math.floor(all.indexOf(foeOn) / foeN); foeAt = Math.max(0, Math.min(pages - 1, foeAt));
  el.style.setProperty('--c', cols); el.style.setProperty('--r', rows); el.innerHTML = all.slice(foeAt * foeN, foeAt * foeN + foeN).map(k => `<button data-f="${k}" aria-pressed="${k === foeOn}"><canvas width="150" height="112"></canvas>${FOES[k].name}</button>`).join(''); el.querySelectorAll('button').forEach(b => foeIcon(b.firstChild, b.dataset.f));
  $('foePage').textContent = pages > 1 ? `Page ${foeAt + 1} of ${pages}` : ''; $('foePrev').hidden = $('foeNext').hidden = pages < 2; $('foePrev').disabled = !foeAt; $('foeNext').disabled = foeAt === pages - 1;
}
function foeCard() {
  const F = FOES[foeOn], c = F.cost || 1, top = { hp: Math.log(3200 / 20), sp: 130 }, row = (n, k) => `<span>${n}</span><i class="hp"><u style="width:${Math.round(Math.max(4, Math.min(100, k * 100)))}%"></u></i>`;
  $('foeCard').innerHTML = `<canvas width="560" height="300"></canvas><h3>${F.name}</h3><p class="cost">${c >= LIVES ? 'Costs every life' : `Costs ${c} ${c > 1 ? 'lives' : 'life'}`} if it gets through.</p><p>${F.note}</p><div class="bars">${row('Health', Math.log(F.hp / 20) / top.hp)}${row('Speed', F.sp / top.sp)}${row('Armor', F.armor / .8)}</div>`; foeIcon($('foeCard').firstChild, foeOn);
}
addEventListener('resize', () => { if (!$('foeS').hidden) foeGuide(true); });


// ---------- the campaign map: one chapter at a time on a paper chart ----------
let chap = null, chartKey = '', thumbs = [], picT = 0; const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'], chapOf = i => MAPS[i].chapter ?? 0, noOf = i => MAPS[i].no ?? i + 1;
const bestOf = (m, mode, diff, co) => bests[[m.id, mode, diff, ...(co ? ['co'] : [])].join('.')] || {};
const medalsOn = m => Math.max(...Object.keys(DIFFS).flatMap(d => [bestOf(m, 'campaign', d).medals || 0, bestOf(m, 'campaign', d, true).medals || 0]));
const reach = () => { let n = -1; MAPS.forEach((m, i) => { if (medalsOn(m)) n = i; }); return n + 3; }, isOpen = i => !!room || !!crew || tester() || !MODES[pick.mode].campaign || i <= reach(); // three maps past the furthest one won
const disc = n => [0, 1, 2].map(i => `<svg aria-hidden="true"><use href="#m${i < n ? 1 : 0}"/></svg>`).join('');
const canPick = () => !room || (room.isHost && room.phase === 'lobby' && room.status === 'in');
function chart() {
  if (chap == null || chap >= CHAPTERS.length) chap = chapOf(pick.map); const box = $('chart'), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; const camp = MODES[pick.mode].campaign, open = tester() ? MAPS.length : reach(), key = [chap, w, h, pick.mode, pick.diff, !!pick.co, !!room || !!crew, open].join();
  $('oMap').querySelectorAll('.m').forEach(b => b.setAttribute('aria-pressed', +b.dataset.map === pick.map)); $('oMap').classList.toggle('look', !canPick()); const C = CHAPTERS[chap]; $('chSub').textContent = room ? `Chosen: ${noOf(pick.map)}. ${MAPS[pick.map].name}` : C.sub; if (key === chartKey) return; chartKey = key;
  const ids = MAPS.map((_, i) => i).filter(i => chapOf(i) === chap), small = w < 620 || h < 330, pad = small ? 14 : 30, aw = w - pad * 2;
  $('chName').textContent = `${ROMAN[chap]}. ${C.name}`; const band = $('plateT').offsetTop + $('plateT').offsetHeight + (small ? 4 : 14), ah = h - band - (small ? 14 : 26); $('chPrev').disabled = !chap; $('chNext').disabled = chap === CHAPTERS.length - 1;
  $('chNav').innerHTML = CHAPTERS.map((c, i) => `<button data-ch="${i}" aria-pressed="${i === chap}" title="${c.name}">${ROMAN[i]}</button>`).join('');
  // the grid that gives the largest pictures
  const n = ids.length; let G = null; for (let rows = 1; rows <= Math.min(n, 6); rows++) { const cols = Math.ceil(n / rows), cw = aw / cols, ch = ah / rows, named = cw >= 104 && ch >= 84, lab = named ? (small ? 50 : 58) : (small ? 38 : 44), tw = Math.min(cw - (named ? 18 : 12), (ch - lab) * 12 / 7, 168), s = tw + (named ? small ? 6 : 14 : 0); if (!G || s > G.s) G = { s, rows, cols, cw, ch, named, lab, tw: Math.max(30, tw) }; }
  const r = rngOf(chap * 131 + 9), jx = Math.max(0, Math.min(26, (G.cw - G.tw) / 2 - 8)) * (small ? .5 : 1), jy = Math.max(0, Math.min(18, (G.ch - G.tw * 7 / 12 - G.lab) / 2)), pts = ids.map((_, i) => { const row = i / G.cols | 0, inRow = row === G.rows - 1 ? n - row * G.cols : G.cols, k = i % G.cols, col = row % 2 ? inRow - 1 - k : k, step = aw / inRow; return [pad + step * (col + .5) + (r() * 2 - 1) * jx, band + G.ch * (row + .5) + (r() * 2 - 1) * jy]; });
  const el = $('oMap'); el.style.setProperty('--w', G.tw + 'px'); el.style.setProperty('--cw', Math.min(G.cw - 6, G.tw + 60) + 'px'); el.style.setProperty('--mf1', small ? '14px' : '17px'); thumbs = [];
  el.innerHTML = ids.map((i, j) => { const m = MAPS[i], ok = isOpen(i), won = medalsOn(m), wave = bestOf(m, pick.mode, pick.diff, pick.co).wave; return `<button class="m${ok ? '' : ' shut'}" data-map="${i}" style="left:${pts[j][0].toFixed(1)}px;top:${pts[j][1].toFixed(1)}px" aria-pressed="${i === pick.map}" title="${m.name}" aria-label="Battle ${noOf(i)}, ${m.name}${ok ? camp ? `, ${won} of 3 medals` : '' : ', not open yet'}"><canvas width="240" height="140"></canvas>${ok ? '' : '<svg class="lk" viewBox="0 0 20 20"><path d="M4 9h12v9H4zM6 9V6a4 4 0 0 1 8 0v3h-2V6a2 2 0 0 0-4 0v3z"/></svg>'}<span class="n">${G.named ? `${noOf(i)}. ${m.name}` : noOf(i)}</span><span class="aw">${camp ? disc(won) : wave ? `Wave ${wave}` : ''}</span></button>`; }).join('');
  el.querySelectorAll('canvas').forEach((cv, j) => thumbs.push([cv, ids[j]])); let last = -1; ids.forEach((i, j) => { if (i <= open && camp) last = j; }); paper($('paper'), w, h, chap, pts, camp ? last : n, band, G.tw); setTimeout(thumb, 0);
}
function thumb() { const q = thumbs.shift(); if (!q) return; if (q[0].isConnected) mini(q[0], q[1], 240); setTimeout(thumb, 6); } // one small picture at a time
function mini(cv, i, px) { const c = cv.getContext('2d'), z = cv.width / sizeOf(MAPS[i]).w; c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = 'high'; c.drawImage(ground(px, i), 0, 0, cv.width, cv.height); const [x, y] = MAPS[i].hq, s = cv.width / 240; c.fillStyle = '#8c3a28'; c.strokeStyle = '#fff6df'; c.lineWidth = 1.4 * s; c.beginPath(); c.moveTo(x * z - 3 * s, y * z + 3 * s); c.lineTo(x * z - 3 * s, y * z - 17 * s); c.lineTo(x * z + 13 * s, y * z - 11 * s); c.lineTo(x * z - 1.5 * s, y * z - 5 * s); c.lineTo(x * z - 1.5 * s, y * z + 3 * s); c.closePath(); c.stroke(); c.fill(); }
function paper(cv, w, h, seed, pts, last, band, tw) { // an old staff map: contours, a river, woods, a neat line round the edge and the road through the chapter
  const q = Math.min(2, devicePixelRatio || 1), c = cv.getContext('2d'), r = rngOf(seed * 977 + 41), INKED = '#54442a'; cv.width = w * q; cv.height = h * q; c.setTransform(q, 0, 0, q, 0, 0); c.fillStyle = '#d3c5a0'; c.fillRect(0, 0, w, h);
  const wv = Array.from({ length: 8 }, () => [(r() * .015 + .004) * (r() < .5 ? -1 : 1), r() * .015 + .004, r() * 7, r() * .8 + .4]), S = 7, nx = Math.ceil(w / S) + 1, ny = Math.ceil(h / S) + 1, Z = new Float32Array(nx * ny); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let s = 0; for (const [a, b, p, k] of wv) s += Math.sin(x * S * a + y * S * b + p) * k; Z[y * nx + x] = s; }
  const hill = document.createElement('canvas'), hc = hill.getContext('2d'); hill.width = nx; hill.height = ny; const px = hc.createImageData(nx, ny); for (let i = 0; i < Z.length; i++) { px.data.set([116, 82, 38, Math.max(0, Math.min(66, (Z[i] - .8) * 20))], i * 4); } hc.putImageData(px, 0, 0); c.imageSmoothingQuality = 'high'; c.drawImage(hill, 0, 0, nx * S, ny * S);
  let n = 0; for (let l = -4.2; l <= 4.4; l += .6, n++) { c.beginPath(); for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { const a = Z[y * nx + x] - l, b = Z[y * nx + x + 1] - l, d = Z[(y + 1) * nx + x + 1] - l, e = Z[(y + 1) * nx + x] - l, p = []; if (a * b < 0) p.push((x + a / (a - b)) * S, y * S); if (b * d < 0) p.push((x + 1) * S, (y + b / (b - d)) * S); if (e * d < 0) p.push((x + e / (e - d)) * S, (y + 1) * S); if (a * e < 0) p.push(x * S, (y + a / (a - e)) * S); if (p.length >= 4) { c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); } } c.strokeStyle = INKED; c.globalAlpha = n % 4 ? .2 : .42; c.lineWidth = .8; c.stroke(); }
  c.globalAlpha = 1; const up = r() < .5, wet = curve(up ? [[w * (.3 + r() * .4), -20], [w * (.25 + r() * .5), h * .3], [w * (.3 + r() * .4), h * .65], [w * (.25 + r() * .5), h + 20]] : [[-20, h * (.35 + r() * .3)], [w * .3, h * (.3 + r() * .4)], [w * .65, h * (.35 + r() * .4)], [w + 20, h * (.3 + r() * .4)]]).pts, path = (P, W2, col) => { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.lineWidth = W2; c.strokeStyle = col; c.lineJoin = 'round'; c.stroke(); }, rw = Math.max(6, w / 70); path(wet, rw + 2, '#6f8587'); path(wet, rw, '#a9b8ac'); c.globalAlpha = .5; path(wet, .8, '#6f8587'); c.globalAlpha = 1;
  c.strokeStyle = INKED; c.lineWidth = 1; for (let i = 0; i < w * h / 26000; i++) { const X = r() * w, Y = r() * h; c.globalAlpha = .4; for (let j = 0; j < 7; j++) { const x = X + (r() * 2 - 1) * 26, y = Y + (r() * 2 - 1) * 15; c.beginPath(); c.arc(x, y, 3, Math.PI * .9, Math.PI * 2.1); c.moveTo(x, y); c.lineTo(x, y + 4); c.stroke(); } } c.globalAlpha = 1;
  const way = pts.length > 1 ? curve(pts).pts : [], cutAt = last < 0 ? 0 : Math.min(way.length, last * 20 + 1); path(way, 5, 'rgba(211,197,160,.8)'); path(way.slice(0, cutAt), 2, '#8c3a28'); c.setLineDash([7, 6]); path(way.slice(Math.max(0, cutAt - 1)), 1.6, 'rgba(84,68,42,.75)'); c.setLineDash([]); for (const [x, y] of pts) { c.save(); c.translate(x, y + tw * .29 + 4); c.scale(tw / 60, 1); const g1 = c.createRadialGradient(0, 0, 4, 0, 0, 30); g1.addColorStop(0, 'rgba(214,201,167,.95)'); g1.addColorStop(.6, 'rgba(214,201,167,.8)'); g1.addColorStop(1, 'rgba(214,201,167,0)'); c.fillStyle = g1; c.fillRect(-40, -40, 80, 80); c.restore(); }
  const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .4, w / 2, h / 2, Math.hypot(w, h) * .56); v.addColorStop(0, 'rgba(110,80,36,0)'); v.addColorStop(1, 'rgba(96,66,28,.38)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, band / 2 + 4); c.scale(Math.min(w, 560) / band, 1); const g0 = c.createRadialGradient(0, 0, 0, 0, 0, band * .62); g0.addColorStop(0, 'rgba(211,197,160,.95)'); g0.addColorStop(.55, 'rgba(211,197,160,.8)'); g0.addColorStop(1, 'rgba(211,197,160,0)'); c.fillStyle = g0; c.fillRect(-band, -band / 2, band * 2, band * 1.3); c.restore();
  c.strokeStyle = '#4a3b22'; for (const [i, W2] of [[4.5, 1.8], [9.5, .8]]) { c.lineWidth = W2; c.strokeRect(i, i, w - i * 2, h - i * 2); } c.fillStyle = '#4a3b22'; for (let x = 10, i = 0; x < w - 10; x += 30, i++) if (i % 2) { c.fillRect(x, 6, Math.min(30, w - 10 - x), 2.6); c.fillRect(x, h - 8.6, Math.min(30, w - 10 - x), 2.6); } for (let y = 10, i = 0; y < h - 10; y += 30, i++) if (i % 2) { c.fillRect(6, y, 2.6, Math.min(30, h - 10 - y)); c.fillRect(w - 8.6, y, 2.6, Math.min(30, h - 10 - y)); }
}
function turn(d) { chap = Math.max(0, Math.min(CHAPTERS.length - 1, chap + d)); chart(); } $('chPrev').onclick = () => turn(-1); $('chNext').onclick = () => turn(1); $('chNav').onclick = e => { const b = e.target.closest('button'); if (b) { chap = +b.dataset.ch; chart(); } };
function brief() {
  const i = pick.map, m = MAPS[i], M2 = MODES[pick.mode], goal = goalOf(pick), b = bestOf(m, pick.mode, pick.diff, pick.co), ok = isOpen(i), hard = m.stars || 1, no = noOf(i);
  $('mapNo').textContent = `Battle ${no} of ${MAPS.length}`; $('mapHard').innerHTML = `Difficulty ${hard} of 8`; $('mapName').textContent = m.name; $('mapNote').textContent = m.note.replace(/\.?$/, '.');
  $('mapGoal').textContent = !ok ? `Not open yet. Win battle ${Math.max(1, no - 3)} or a later one first.` : M2.campaign ? `Hold out for ${goal} waves. Keep 9 lives for three medals, 5 for two.` : M2.hint;
  { const l = ok && M2.campaign && !tester() ? issueOf(no) : [], e = $('mapNew'); e.hidden = !l.length; e.innerHTML = l.length ? `<b>New here</b> ${l.map(n => n.name).join(', ')}` : ''; }
  $('mapBest').innerHTML = `<div><dt>Best wave</dt><dd>${b.wave ? goal ? `${Math.min(b.wave, goal)} of ${goal}` : b.wave : 'None yet'}</dd></div>` + (M2.campaign ? `<div><dt>Medals</dt><dd aria-label="${b.medals || 0} of 3">${disc(b.medals || 0)}</dd></div>` : b.time != null ? `<div><dt>Best time</dt><dd>${mmss(b.time)}</dd></div>` : '');
  $('fMode').lastChild.textContent = M2.name; $('fDiff').lastChild.textContent = DIFFS[pick.diff].name; $('fMode').title = M2.hint; const cv = $('mapPic'); if (cv.offsetParent && cv.dataset.at !== String(i)) { cv.dataset.at = i; mini(cv, i, 240); clearTimeout(picT); picT = setTimeout(() => { if (cv.dataset.at === String(i)) mini(cv, i, 400); }, 120); }
}
const MENUS = { mode: ['fMode'], diff: ['fDiff'], gfx: ['bGfx', 'bGfx2'], way: ['setFriends'] }, WAYS = [['net', 'Online', 'Everyone on their own device. Race or co-op'], ['here', 'On this device', 'Take turns, one wave at a time']];
function menu(k, by) { // the list behind Mode, Difficulty and Graphics
  const el = $('menu'), all = Object.values(MENUS).flat(); by = by || (k ? $(MENUS[k][0]) : null); for (const id of all) $(id).setAttribute('aria-expanded', $(id) === by); if (!k) { if (!el.hidden && el.contains(document.activeElement)) (MENUS[el.dataset.k] || []).map($).find(b => b.offsetParent && !b.closest('[inert]'))?.focus(); el.hidden = true; return; }
  const list = k === 'way' ? WAYS : k === 'gfx' ? Object.entries(Scene.LEVELS).map(([v, [name, hint]]) => [v, name, v === 'auto' && !Scene.flat && Scene.pick === 'auto' ? `${hint}. Now ${Scene.LEVELS[Scene.level[0]][0].toLowerCase()}` : hint]) : Object.entries(k === 'mode' ? MODES : DIFFS).map(([v, o]) => [v, o.name, k === 'mode' ? o.hint : o.hp === 1 ? 'Hard enough' : `Enemies have ${pc(o.hp - 1)} more health`]), now = k === 'gfx' ? Scene.pick : k === 'way' ? '' : pick[k];
  el.dataset.k = k; el.innerHTML = list.map(([v, name, hint]) => `<button data-${k}="${v}" aria-pressed="${now === v}"><b>${name}</b><span>${hint}</span></button>`).join('');
  el.hidden = false; const r = by.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight; el.style.left = Math.max(8, Math.min(innerWidth - w - 8, k === 'gfx' || k === 'way' ? r.right - w : r.left)) + 'px'; el.style.top = Math.max(8, r.top - h - 6 > 8 ? r.top - h - 6 : Math.min(innerHeight - h - 8, r.bottom + 6)) + 'px'; (el.querySelector('[aria-pressed=true]') || el.firstChild).focus();
}
for (const id of MENUS.gfx) $(id).onclick = () => $('menu').hidden || $('menu').dataset.k !== 'gfx' ? menu('gfx', $(id)) : menu(null);
$('fMode').onclick = () => menu($('menu').hidden || $('menu').dataset.k !== 'mode' ? 'mode' : null); $('fDiff').onclick = () => menu($('menu').hidden || $('menu').dataset.k !== 'diff' ? 'diff' : null);
$('menu').onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const a = [...$('menu').children]; a[(a.indexOf(document.activeElement) + d + a.length) % a.length].focus(); } };
addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu,.field,.gfx,#setFriends')) menu(null); });
const shutAll = () => { $('setup').hidden = $('end').hidden = true; menu(null); board.focus({ preventScroll: true }); };
function setup() { setTimeout(() => Scene.warm(), 700); close(); drop(); $('end').hidden = true; if ($('setup').hidden) chap = null; $('setup').hidden = false; sheet(); }
function sheet() { // the campaign screen, from the current state
  if ($('setup').hidden) return; whoTag(); $('setup').classList.toggle('room', !!room || !!crew); $('setup').classList.toggle('solo', !room); $('lobby').hidden = !room; $('crew').hidden = !crew; $('setFriends').hidden = !!room || !!crew; $('oTeam').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!pick.co === (b.dataset.co === '1'))); brief(); if (room) lobby(); else {
    $('battle').hidden = $('choose').hidden = false; $('roomNew').hidden = $('roomLeave').hidden = $('setT').hidden = true; $('setX').textContent = 'Back to battle'; $('setX').hidden = turns ? turns.done : ended(g) || !g.wave; $('setGo').textContent = 'Begin battle'; $('setGo').disabled = !isOpen(pick.map); $('setGo').removeAttribute('aria-pressed'); $('crewX').hidden = !crew; if (crew) crewGo(); }
  chart();
}
new ResizeObserver(() => { if (!$('setup').hidden) { menu(null); chart(); brief(); } }).observe($('chart'));
const samePick = q => pick.map === q.map && pick.mode === q.mode && pick.diff === q.diff && !!pick.co === !!q.co;
for (const id of ['setup', 'menu']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.gfx) { Scene.choose(d.gfx); return menu(null); } if (d.way) { menu(null); return d.way === 'here' ? setCrew(true) : online(); } if (d.map) { if (!canPick()) return; pick.map = +d.map; } else if (d.mode) pick.mode = d.mode; else if (d.diff) pick.diff = d.diff; else if (d.co) pick.co = d.co === '1'; else return; menu(null); if (room) room.choose(pick); keep(); $('setP').hidden = true; sheet(); });
$('setX').onclick = () => { shutAll(); if (turns && !turns.done && !turns.live) hand(); }; $('bNew').onclick = () => setup(); $('setGo').onclick = () => room ? roomGo() : crew ? beginTurns() : begin();
// what this battle adds to the campaign
const newsNow = () => MODES[g.mode].campaign && !g.free ? issueOf(noOf(g.map)) : [], saysNew = l => l.map(n => `${n.name}: ${n.text.charAt(0).toLowerCase() + n.text.slice(1).replace(/\.$/, '')}`).join('. '), hello = () => { const l = newsNow(); return l.length ? `New in this battle. ${saysNew(l)}. ${g.map ? '' : HELLO}`.trim() : HELLO; };
function begin() {
  turns = null; saveTurns(); tools();
  const same = samePick(g) && ended(g); keep(); g = newGame(pick.map, pick.mode, pick.diff); g.free = tester();
  if (same) me.runs++; else { me = { best: 0, time: null, runs: 1 }; seen = new Set(); resetBots(); } setWatch(null); close(); camHome(true); intelKey = ''; shutAll(); paused && $('bPause').click(); $('app').classList.toggle('alone', alone()); tip(near1() ? hello() : hello() + ' Drag to look around, ' + (matchMedia('(pointer: coarse)').matches ? 'pinch' : 'scroll') + ' to zoom.', newsNow().length ? 10 : 6);
}
// ---------- taking turns on one device: everybody has their own map and gold, and plays the same wave one after another ----------
const crewNames = () => crew.map((n, i) => Net.cleanName(n) || (i < 2 ? `Player ${i + 1}` : '')).filter(Boolean);
function setCrew(on) { crew = on ? [0, 1, 2, 3].map(i => (store.get('pf-crew') || [])[i] || '') : null; if (crew) document.querySelectorAll('#crew input').forEach((e, i) => { e.value = crew[i]; }); chap = null; sheet(); if (crew) $('crew').querySelector('input').focus({ preventScroll: true }); }
document.querySelectorAll('#crew input').forEach((e, i) => { e.oninput = () => { crew[i] = e.value; store.set('pf-crew', crew); crewGo(); }; e.onkeydown = v => { if (v.key === 'Enter') beginTurns(); v.stopPropagation(); }; });
$('crewX').onclick = () => setCrew(false);
function crewGo() { $('setGo').textContent = `Start with ${crewNames().length} players`; $('setGo').disabled = false; }
function beginTurns() {
  keep(); turns = { who: crewNames().map((name, i) => ({ name, i, g: newGame(pick.map, pick.mode, pick.diff), me: { best: 0, time: null, runs: 1 }, seen: new Set(), lost: 0 })), at: -1, round: 1, done: false, said: '', rest: 0, had: 0 };
  if (paused) $('bPause').click(); tip(''); nextTurn();
}
const mine = () => turns && turns.who[turns.at], turnOver = () => g.over || g.won || (g.wave >= turns.round && !g.queue.length && !g.foes.length);
function nextTurn() { // the next one still standing. After the last one the round is over
  const T = turns, n = T.who.length; do { if (++T.at >= n) { const up = T.who.filter(p => !ended(p.g)); if (up.length < 2) return endTurns(); T.at = 0; T.round++; } } while (ended(T.who[T.at].g));
  takeSeat(); saveTurns(); hand();
}
function takeSeat() { const p = mine(); setWatch(null); close(); drop(); ui.spell = null; g = p.g; me = p.me; seen = p.seen; acc = 0; tip(''); if (g.wave && !ended(g)) g.next = 1 / 30; turns.had = g.lives; turns.rest = 0; intelKey = ''; tools(); camHome(true); }
function turnDone() { // our wave is over: one more second to see how it ended, then the next player
  const T = turns, p = mine(); close(); drop(); ui.spell = null; p.lost = T.had - g.lives; T.said = g.over ? `${p.name} fell on wave ${g.wave}.` : `${p.name} held wave ${T.round}${p.lost ? ` and lost ${p.lost} ${p.lost > 1 ? 'lives' : 'life'}` : ' without losing a life'}.`; nextTurn();
}
// Who is ahead: still standing first, then waves, then lives (in Blitz the clock, once finished), between two who fell on the same wave the one who stopped more, and between two with the same lives at the very end the faster one
const scoreOf = p => p.g.over ? [0, p.g.wave, p.g.kills] : p.g.won && p.g.mode === 'speed' ? [1, -Math.round(clockOf(p.g) * 10), 0] : [1, p.g.lives, p.g.won ? -Math.round(p.g.time) : 0];
const byScore = (a, b) => { const x = scoreOf(a), y = scoreOf(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; }, placeOf = p => 1 + turns.who.filter(o => byScore(o, p) < 0).length, NTH = ['1st', '2nd', '3rd', '4th'], rankOf = p => turns.who.every(o => placeOf(o) === 1) ? '' : NTH[placeOf(p) - 1]; // no places while all are level
function table(list) { // the standings on the sheet between turns
  $('endR').hidden = false; $('endR').replaceChildren(...list.map(p => { const li = document.createElement('li'), k = p.g.lives / p.g.max, add = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; li.append(e); return e; }; li.className = [p === mine() && !turns.done ? 'on' : '', p.g.over ? 'out' : ''].join(' '); add('b', 'pl', rankOf(p)); add('b', 'nm', p.name); const u = document.createElement('u'); u.style.cssText = `width:${k * 100}%;background:${hpCol(k)}`; add('i', 'hp').append(u); add('span', '', p.g.over ? `Fell on wave ${p.g.wave}` : p.g.won && p.g.mode === 'speed' ? mmss(clockOf(p.g)) : `${p.g.lives} of ${p.g.max} lives`); return li; }));
}
function turnSheet(title, text, go, does) { // the same sheet that ends a battle
  $('setup').hidden = true; $('end').hidden = false; $('end').className = 'sheet turns'; $('endE').textContent = `${MAPS[g.map].name}, ${MODES[g.mode].name.toLowerCase()}, ${DIFFS[g.diff].name.toLowerCase()}`; $('endT').textContent = title; $('endM').hidden = true; $('endP').textContent = text; $('endS').innerHTML = '';
  const t0 = performance.now(); endDo = { go: () => { if (performance.now() - t0 > 500) does(); }, map: () => setup() }; $('endGo').textContent = go; $('endGo').hidden = false; $('endAgain').hidden = true; $('endMap').hidden = false; $('endMap').textContent = 'Leave'; $('endGo').focus(); raceT = 0; // a late press of Space must not start the next turn
}
function hand() { const T = turns, p = mine(), goal = goalOf(g); table(T.who.slice().sort(byScore)); turnSheet(`${p.name}'s turn`, `${T.said ? T.said + ' ' : ''}${T.round === 1 ? `Pass the device to ${p.name}. Build first, then send the wave.` : `Next up: wave ${T.round}${goal ? ` of ${goal}` : ''}.`}`, 'Start turn', () => { shutAll(); tip(`${p.name}, build, then send wave ${T.round}.`, 5); }); }
function endTurns() {
  const T = turns; T.done = true; const l = T.who.slice().sort(byScore), top = l.filter(p => placeOf(p) === 1), w = top[0]; T.at = w.i; takeSeat(); saveTurns(); table(l); const all = l.every(p => p.g.over);
  turnSheet(top.length > 1 ? 'A draw' : `${w.name} wins`, [T.said, top.length > 1 ? `${top.map(p => p.name).join(' and ')} did equally well.` : all && l[1].g.wave === w.g.wave ? `${w.name} stopped more enemies.` : w.g.won ? w.g.mode === 'speed' ? 'Fastest of all.' : l[1].g.won && l[1].g.lives === w.g.lives ? `The same lives as ${l[1].name}, but faster.` : 'More lives left than anyone else.' : `Held out longest.`].filter(Boolean).join(' '), 'Play again', () => { crew = T.who.map(p => p.name); while (crew.length < 4) crew.push(''); Object.assign(pick, { map: g.map, mode: g.mode, diff: g.diff }); beginTurns(); }); if (w.g.won) beep('won');
}
function saveTurns() { // between turns the whole match is kept, so a closed tab does not lose it
  const T = turns; if (!T || T.done) { try { localStorage.removeItem('pf-turns'); } catch {} return; }
  store.set('pf-turns', { v: 1, when: Date.now(), id: MAPS[g.map].id, at: T.at, round: T.round, said: T.said, who: T.who.map(p => ({ name: p.name, seen: [...p.seen], s: Coop.pack({ pick: p.g, g: p.g, on: [], purse: {}, cds: {}, tick: 0 }) })) });
}
function loadTurns() { // true when a match was picked up again
  const d = store.get('pf-turns'); try {
    if (!d || d.v !== 1 || Date.now() - d.when > 432e5 || !(d.who.length > 1 && d.who.length < 5)) return false; const who = d.who.map((p, i) => { const q = Coop.unpack(p.s).g; if (MAPS[q.map].id !== d.id) throw 0; return { name: Net.cleanName(p.name) || `Player ${i + 1}`, i, g: q, me: { best: q.wave, time: null, runs: 1 }, seen: new Set(p.seen), lost: 0 }; });
    if (!who[d.at] || ended(who[d.at].g)) return false; turns = { who, at: d.at, round: d.round, said: String(d.said || ''), done: false, rest: 0, had: 0 }; Object.assign(pick, { map: who[0].g.map, mode: who[0].g.mode, diff: who[0].g.diff }); crew = who.map(p => p.name); while (crew.length < 4) crew.push(''); document.querySelectorAll('#crew input').forEach((e, i) => { e.value = crew[i]; }); takeSeat(); hand(); return true;
  } catch { turns = crew = null; return false; }
}
function seats() { // the panel at the side: everyone's lives, and a tap shows their map
  $('race').classList.remove('co'); $('race').classList.add('turns'); ui.own = null; if (watch) set('watchT', `This is ${watch.name}'s map.`);
  rows.forEach((el, i) => { const p = turns.who[i]; el.hidden = !p; if (!p) return; const q = p.g, k = q.lives / q.max, on = p === mine() && !turns.done, s = (c, v) => { const e = el.querySelector(c); if (e.textContent !== v) e.textContent = v; }; el.style.order = i; el.classList.toggle('me', on); el.classList.toggle('out', q.over); el.classList.toggle('low', !q.over && k <= .3); s('.pos', rankOf(p)); el.querySelector('.pos').hidden = !rankOf(p); s('.name', p.name); s('.wv', 'Wave ' + q.wave); s('.life .num', q.over ? 'Out' : `${q.lives} / ${q.max}`); const u = el.querySelector('.hp u'); u.style.width = k * 100 + '%'; u.style.background = hpCol(k); s('.news', q.over ? `Fell on wave ${q.wave}` : on ? 'Playing now' : q.wave >= turns.round ? 'Done with this wave' : 'Still to play'); el.title = on ? '' : `See ${p.name}'s map`; });
}
// ---------- the end of a battle ----------
let endDo = {}; for (const [id, k] of [['endGo', 'go'], ['endAgain', 'again'], ['endMap', 'map']]) $(id).onclick = () => endDo[k] && endDo[k]();
function finish() {
  if (turns) return; // the turn itself ends in advance()
  close(); ui.spell = null; setWatch(null); me.best = Math.max(me.best, g.wave); if (g.won) me.time = Math.min(me.time ?? 1e9, clockOf(g)); const camp = !!MODES[g.mode].campaign, goal = goalOf(g), n = g.won && camp ? medals(g) : 0, r = bests[recKey()] || {}, was = r.wave || 0, had = r.medals || 0;
  r.wave = Math.max(was, g.wave); if (g.won) r.time = Math.min(r.time ?? 1e9, clockOf(g)); if (n) r.medals = Math.max(had, n); bests[recKey()] = r; Accounts.save(bests); race();
  const next = camp && g.won && g.map + 1 < MAPS.length ? g.map + 1 : null, onward = () => { pick.map = next; begin(); }, host = room && room.isHost && g.co, stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, place = rows[0].querySelector('.pos').textContent;
  $('setup').hidden = true; $('end').hidden = false; $('end').classList.toggle('lost', !g.won); $('endE').textContent = `${MAPS[g.map].name}, ${MODES[g.mode].name.toLowerCase()}, ${DIFFS[g.diff].name.toLowerCase()}`; $('endT').textContent = g.won ? 'Victory' : 'Headquarters fell';
  $('endR').hidden = true; $('end').classList.remove('turns'); $('endM').hidden = !(camp && g.won); $('endM').innerHTML = ''; for (let i = 0; i < 3; i++) { const cv = document.createElement('canvas'); cv.width = cv.height = 208; $('endM').append(cv); icon(cv, i < n ? 'medal' : 'nomedal'); } $('endM').setAttribute('aria-label', `${n} of 3 medals`);
  $('endP').textContent = [g.won ? camp ? n === 3 ? 'The line held and hardly anything got through.' : `The line held. Keep ${n === 2 ? 9 : 5} lives for ${n === 2 ? 'the third medal' : 'another medal'}.` : `All ${goal} waves cleared.` : goal ? `You held ${Math.max(0, g.wave - 1)} of ${goal} waves.` : `Fallen on wave ${g.wave}.`, next != null && !g.free && issueOf(noOf(next)).length ? `The next battle brings: ${issueOf(noOf(next)).map(n => n.name).join(', ')}.` : '', g.co ? g.won ? 'Your team did it.' : 'Your team went down together.' : alone() ? '' : `You are ${place} in this race.`, !g.won && was && g.wave > was ? 'That is a new personal best here.' : '', g.co ? 'Anyone can restart for the whole team.' : room ? 'Your best result still counts if you go again.' : ''].filter(Boolean).join(' ');
  $('endS').innerHTML = (g.won ? stat('Lives kept', `${g.lives} of ${g.max}`) + stat('Time', mmss(clockOf(g))) + (g.mode === 'speed' ? stat('Best time', mmss(r.time)) : '') : stat('Wave', goal ? `${g.wave} of ${goal}` : g.wave) + stat('Best wave', r.wave)) + stat('Enemies stopped', g.kills);
  const say = (id, text) => { $(id).hidden = !text; if (text) $(id).textContent = text; };
  if (room) { endDo = { go: again, again: () => shutAll(), map: setup }; say('endGo', 'Go again'); say('endAgain', g.co ? '' : 'Watch the race'); say('endMap', 'Room'); if (host && next != null) { endDo = { go: () => { room.toLobby(); pick.map = next; room.choose(pick); chap = null; sheet(); }, again, map: setup }; say('endGo', 'Next battle'); say('endAgain', 'Play again'); } }
  else { endDo = { go: next != null ? onward : begin, again: begin, map: setup }; say('endGo', next != null ? 'Next battle' : g.won ? 'Play again' : 'Try again'); say('endAgain', next != null ? 'Play again' : ''); say('endMap', 'Campaign map'); }
  $('endGo').focus();
}


// ---------- who is playing: accounts.js keeps the results ----------
const tally = b => { const l = MAPS.map(m => Math.max(0, ...Object.keys(DIFFS).map(d => (b[[m.id, 'campaign', d].join('.')] || {}).medals || 0))); return { won: l.filter(n => n).length, medals: l.reduce((a, n) => a + n, 0) }; };
function whoTag() { const b = $('bWho'), n = Accounts.who; b.textContent = n || 'Guest'; b.classList.toggle('local', !!n && n !== Accounts.TEST && Accounts.state === 'local'); b.title = !n ? 'Choose a player' : n === Accounts.TEST ? 'Test player: everything is unlocked' : { saved: 'Your progress is saved online', local: 'Your progress is on this device only for now', wait: 'Saving your progress' }[Accounts.state]; b.disabled = !!room || !!crew || !!(turns && !turns.done); }
function whoCards() {
  const old = tally(Accounts.of('')), first = old.won && !Accounts.who; $('whoP').textContent = first ? `This device already has ${old.won} ${old.won > 1 ? 'battles' : 'battle'} won. The player you pick now keeps them.` : 'Pick your name on any device and your progress comes with you.';
  $('whos').innerHTML = Accounts.NAMES.map(n => { const t = tally(Accounts.of(n)); return `<button data-who="${n}" aria-pressed="${n === Accounts.who}"><b>${n}</b><span>${t.won ? `${t.won} of ${MAPS.length} battles won` : 'No battles won yet'}</span><span class="md"><canvas width="60" height="60" aria-hidden="true"></canvas>${t.medals}</span></button>`; }).join('');
  $('whoMax').setAttribute('aria-pressed', Accounts.who === Accounts.TEST);
  $('whos').querySelectorAll('canvas').forEach(cv => icon(cv, 'medal')); $('whoGuest').textContent = Accounts.who == null ? 'Play as guest' : Accounts.who ? 'Switch to guest' : 'Stay guest';
}
function whoOpen() { menu(null); $('whoS').hidden = false; whoCards(); ($('whos').querySelector('[aria-pressed=true]') || $('whos').firstElementChild).focus({ preventScroll: true }); Accounts.peek().then(ok => { if (ok && !$('whoS').hidden) { const f = document.activeElement && document.activeElement.dataset.who; whoCards(); if (f) $('whos').querySelector(`[data-who=${f}]`).focus({ preventScroll: true }); } }); }
function whoPick(n) {
  const was = Accounts.who; $('whoS').hidden = true; Accounts.choose(n); bests = Accounts.bests();
  if (n) { store.set('pf-name', n); if (room) { room.setName(n); $('roomName').value = n; } }
  if (was != null && was !== Accounts.who && !room && !turns && g.wave) { recall(); fresh(); resetBots(); } chap = null; whoTag(); sheet(); // a battle belongs to whoever began it
}
$('bWho').onclick = whoOpen; $('whos').onclick = e => { const b = e.target.closest('button'); if (b) whoPick(b.dataset.who); }; $('whoGuest').onclick = () => whoPick(''); $('whoMax').onclick = () => whoPick(Accounts.TEST);
$('whoS').onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape' && Accounts.who != null) { $('whoS').hidden = true; $('bWho').focus(); } };
$('bWho').hidden = Accounts.OPEN; Accounts.watch(news => { bests = Accounts.bests(); whoTag(); if (news && !crew) sheet(); }); Accounts.sync();


// ---------- rooms: net.js does the talking, this part shows it ----------
const friends = new Map(); let raidAt = 0, armNew = 0, copyT = 0;
function enterRoom(code, create) {
  const old = ses.get(); saved = old && old.code === code && old.v === 2 && old.pick && (MAPS[old.pick[0]] || {}).id === old.map ? old : null; myRace = null; friends.clear(); if (paused) $('bPause').click(); setWatch(null);
  crew = turns = null; saveTurns(); room = new Net.Room(code, { create, name: store.get('pf-name') || '', id: saved && saved.id, back: saved && { pick: saved.pick, race: saved.race }, pick: { ...pick }, onChange: onRoom, onNewId: () => { saved = null; myRace = null; team = null; }, onCo: m => { if (team && myRace === room.race) team.hear(m); }, snap: r => r === myRace && !team ? Net.packSnap(g, me) : null,
    onRaid: name => { if (myRace && !counting() && raid(g)) tip(`${name} sent a raid at you!`, 4); } });
  try { const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u); } catch {}
  $('roomName').value = room.name; tools(); setup();
}
function leaveRoom() {
  if (room) room.leave(); room = myRace = saved = team = null; friends.clear(); ses.set(null); try { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); } catch {}
  recall(); pick.co = false; chap = null; fresh(); setWatch(null); resetBots(); tools(); setup();
}
function fresh(keep) { g = newGame(pick.map, pick.mode, pick.diff); g.free = tester(); g.co = !!pick.co; if (!keep) { me = { best: 0, time: null, runs: 1 }; seen = new Set(); } intelKey = ''; worth0 = 0; }
function onRoom() {
  if (room.status === 'in' && room.phase === 'race') {
    if (room.race !== myRace) {
      team = null; Object.assign(pick, room.pick); chap = null; friends.clear(); setWatch(null); const was = saved && saved.race === room.race ? saved : null; saved = null;
      if (was && pick.co) { join(was.co || true); }
      else if (was) { myRace = room.race; restore(was); if (!ended(g)) { shutAll(); tip('Welcome back. The race went on without you.', 4); } }
      else if (room.countdown || room.wasReady) join(); else { myRace = null; fresh(); if ($('setup').hidden) setup(); }
    }
  } else if (room.status === 'in') { saved = team = null; if (pick.map !== room.pick.map) chap = null; Object.assign(pick, room.pick); if (myRace || !samePick(g)) { myRace = null; fresh(); friends.clear(); setWatch(null); } if ($('setup').hidden) setup(); }
  else if (room.status === 'full' || room.status === 'failed') setup();
  remember(); sheet();
}
// ---------- co-op ----------
const nameOf = id => { const p = room && room.players().find(p => p.id === id); return p ? p.me ? 'You' : p.name : 'a friend who left'; };
function joinTeam(back) { // back: our copy of the battle from before a reload, used only if nobody else is left to ask
  team = new Coop.Team({ me: room.id, race: room.race, host: () => room.host, gone: id => !room.seats.some(s => s.id === id) || room.gone(id), send: m => room.send(m), now: () => performance.now(), onDone: teamNews }); team.back = back;
  if (room.countdown && !back) team.start(pick, room.seats.map(s => s.id));
}
function teamNews(who, [k, a, b]) {
  if (who === room.id) return; const n = nameOf(who), s = k === 'b' ? `built a ${TOWERS[b].name.toLowerCase()}` : k === 'x' ? { rain: 'called in artillery', help: 'sent reinforcements', blow: `used ${((trickOf(g) || {}).name || 'the special order').toLowerCase()}` }[a] : k === 'w' ? `sent wave ${g.wave}` : k === 's' ? 'sold a tower' : k === 'r' ? 'moved a squad' : k === 'j' ? 'joined the battle' : k === 'q' ? 'is gone. Their towers stay' : k === 'n' ? 'started a new battle' : ''; if (s) tip(`${n} ${s}.`, 2.5);
}
function advanceTeam(dt) {
  const ev = team.update(dt); if (team.hosting && !team.T) { try { team.load(team.back); } catch { team.start(pick, room.seats.map(s => s.id)); } team.sync(null); }
  if (team.stuck) tip('Catching up with your friends...', 1); if (!team.T) return;
  if (g !== team.T.g) { const was = g, sel = ui.sel && ui.sel.id, pad = ui.pad; g = team.T.g; if (sel != null) { ui.sel = g.towers.find(t => t.id === sel) || null; if (!ui.sel) close(); else ring(true); if (ui.rally) ui.rally = g.towers.find(t => t.id === ui.rally.id) || null; } else if (pad == null) ringKey = ''; intelKey = ''; if (ended(was) && !ended(g)) { me.runs++; seen = new Set(); shutAll(); } else if (ended(g) && !ev.includes('over') && !ev.includes('won') && $('setup').hidden && $('end').hidden) finish(); }
  if (g.wave > me.best) me.best = g.wave; for (const k of ev) beep(k); if (g.log.length) { tip(newsOf(g.log.pop()), 2); g.log.length = 0; } if (ev.includes('over') || ev.includes('won')) finish();
}
const COLS = ['#a5402f', '#6f5490', '#35638a', '#a8752a'];
function squad() { // the race panel, as a list of teammates
  const ps = room.players().sort((a, b) => b.me - a.me); ui.own = {}; $('race').classList.add('co');
  rows.forEach((el, i) => { const p = ps[i]; el.hidden = !p; if (!p) return; ui.own[p.id] = COLS[i]; const n = g.towers.filter(t => t.owner === p.id).length, s = (c, v) => { const e = el.querySelector(c); if (e.textContent !== v) e.textContent = v; }; el.style.order = i; el.style.setProperty('--own', COLS[i]); el.title = ''; el.classList.remove('low'); el.classList.toggle('out', p.gone); s('.name', p.me ? 'You' : p.name); s('.wv', p.gone ? '' : `${Math.floor(p.me ? g.gold : team.T && team.T.purse[p.id] || 0)} gold`); s('.news', p.gone ? 'Disconnected' : `${n} ${n === 1 ? 'tower' : 'towers'}`); });
}
function join(back) { myRace = room.race; fresh(); close(); shutAll(); camHome(true); if (pick.co) joinTeam(back === true ? null : back); room.beat(); if (!room.countdown) tip(pick.co ? 'Joining the battle...' : HELLO, 5); }
function again() { if (team) return void team.ask(['n']); fresh(true); me.runs++; setWatch(null); close(); shutAll(); room.beat(); tip('Your best result still counts.', 4); }
function roomGo() {
  if (room.status === 'full' || room.status === 'failed') leaveRoom(); else if (room.phase === 'lobby') { if (room.isHost) room.start(); else room.setReady(!room.ready); }
  else if (!myRace) join(); else if (ended(g)) again(); else $('setup').hidden = true;
}
function lobby() {
  const r = room, inn = r.status === 'in' || r.status === 'lost', race = r.phase === 'race', host = r.isHost && inn, done = race && myRace && ended(g), ps = r.players(), wait = r.waitingFor, joining = r.status === 'connecting' || r.status === 'joining';
  $('setT').hidden = false; $('setT').textContent = { full: 'This room is full', failed: 'Could not connect' }[r.status] || `Room ${r.code}`; $('setP').hidden = !done; $('setP').textContent = done ? g.won ? 'You won this battle.' : `You fell on wave ${g.wave}.` : '';
  $('roomNote').textContent = { connecting: 'Connecting...', joining: 'Looking for the room...', full: `Rooms hold ${Net.MAX} players. Ask your friends to start another one.`, failed: 'The online service did not answer. You can still play solo.', lost: 'Connection lost. Trying again.' + (race && myRace ? r.pick.co ? ' You will be put back in step with your friends.' : ' Your own game keeps running.' : '') }[r.status]
    || (race ? myRace ? '' : r.pick.co ? 'This battle is already running. You can jump in now.' : 'This race is already running. You can start now.' : host ? ps.length < 2 ? 'Send the link to your friends, then wait for them here.' : wait.length ? `Waiting for ${wait.join(', ')} to press ready.` : r.canStart ? 'Everyone is ready.' : 'Waiting for your friends to come back.' : r.ready ? 'Waiting for the host to start.' : 'Press ready when you are set. The host picks the battle.');
  $('roomLocal').hidden = Net.kind === 'online'; $('roomLocal').textContent = (Net.badKey ? 'The key in config.js is a secret key, so it was not used. ' : '') + 'Not online yet: this room only connects tabs in this browser.';
  $('roomBox').hidden = !inn; $('choose').hidden = !(host && !race); $('roomPick').hidden = !inn || !$('choose').hidden; $('battle').hidden = !inn; $('roomPick').textContent = `${r.pick.co ? 'Co-op' : 'Race'}: ${MAPS[r.pick.map].name}, ${MODES[r.pick.mode].name}, ${DIFFS[r.pick.diff].name}`;
  const ul = $('roomList'); while (ul.children.length < Net.MAX) { const li = document.createElement('li'); li.append(document.createElement('b'), document.createElement('span')); ul.append(li); }
  [...ul.children].forEach((li, i) => { const p = ps[i]; li.className = !p ? 'none' : p.gone ? 'gone' : p.ready || p.host ? 'ok' : ''; li.children[0].textContent = p ? p.name + (p.me ? ' (you)' : '') : 'Open seat'; li.children[1].textContent = !p ? '' : p.gone ? 'Disconnected' : [p.host && 'Host', race ? (p.me ? myRace : p.snap || r.pick.co) ? 'Playing' : 'Not started' : !p.host && (p.ready ? 'Ready' : 'Not ready')].filter(Boolean).join(', '); });
  const go = $('setGo'); go.textContent = joining ? 'Joining...' : !inn ? 'Play solo' : race ? !myRace ? r.pick.co ? 'Jump in' : 'Start now' : ended(g) ? 'Go again' : 'Back to the game' : host ? r.pick.co ? 'Start battle' : 'Start race' : r.ready ? 'Ready!' : 'Ready'; go.disabled = joining || (r.status === 'lost' && !(race && myRace)) || (inn && !race && host && !r.canStart);
  if (inn && !race && !host) go.setAttribute('aria-pressed', r.ready); else go.removeAttribute('aria-pressed');
  $('setX').hidden = !done || !!r.pick.co; $('setX').textContent = 'Watch the race'; $('roomLeave').hidden = !inn && !joining; $('roomNew').hidden = !(host && race); if (Date.now() - armNew > 4000) $('roomNew').textContent = r.pick.co ? 'New battle' : 'New race';
}
$('setFriends').onclick = () => menu($('menu').hidden || $('menu').dataset.k !== 'way' ? 'way' : null);
const online = () => { if (!Net.kind) { $('setP').hidden = false; $('setP').textContent = 'Playing with friends does not work in this preview. Open the game at its own web address.'; return; } enterRoom(Net.newCode(), true); };
$('roomLeave').onclick = leaveRoom;
$('roomNew').onclick = () => { if (Date.now() - armNew > 4000) { armNew = Date.now(); $('roomNew').textContent = room.pick.co ? 'End this battle for all?' : 'End this race for all?'; setTimeout(sheet, 4100); } else { armNew = 0; room.toLobby(); } };
$('roomName').oninput = e => { const n = Net.cleanName(e.target.value); store.set('pf-name', n); room.setName(n); sheet(); };
$('roomCopy').onclick = async () => {
  const link = location.origin + location.pathname + '?room=' + room.code, box = $('roomLink'); box.value = link; let ok = false; try { await navigator.clipboard.writeText(link); ok = true; } catch { box.hidden = false; box.select(); try { ok = document.execCommand('copy'); } catch {} }
  $('roomCopy').textContent = ok ? 'Link copied' : 'Copy it below'; box.hidden = ok; clearTimeout(copyT); copyT = setTimeout(() => { $('roomCopy').textContent = 'Copy invite link'; }, 2500);
};
// Friends as race rows: the same shape as the practice bots.
function rivals() {
  if (!room) return bots; const now = performance.now();
  return room.players().filter(p => !p.me).map(p => {
    let f = friends.get(p.id); if (!f || !samePick(f.g)) friends.set(p.id, f = { id: p.id, friend: true, g: Net.newView(pick), best: 0, time: null, runs: 1, news: 'Not started yet', newsT: 0, ref: null }); f.name = p.name; f.gone = p.gone;
    if (p.snap && p.snap !== f.ref) {
      const s = p.snap, lost = f.ref && f.runs === s.runs ? f.g.lives - s.lives : 0; f.ref = s; if (f.runs !== s.runs) f.newsT = 0; if (s.over && !f.g.over) tip(`${f.name} fell on wave ${s.wave}.`, 4); if (s.won && !f.g.won) tip(`${f.name} finished in ${mmss(s.time ?? s.clock)}.`, 4);
      Net.feedView(f.g, s); Object.assign(f, { best: s.best, time: s.time, runs: s.runs }); if (lost > 0) { f.news = `Lost ${lost} ${lost > 1 ? 'lives' : 'life'}`; f.newsT = now + 6000; }
      if (now > f.newsT || s.over || s.won) f.news = s.over ? `Fell on wave ${s.wave}` : s.won ? 'Cleared every wave' : !s.wave ? 'Digging in' : s.lives > f.g.max * .6 ? 'Holding the line' : s.lives > f.g.max * .3 ? 'Taking losses' : 'About to fall';
    }
    return f;
  });
}
// What a reload needs to pick the run up again. Gold earned in an unfinished wave is taken back, because that wave starts over.
let worth0 = 0, saveT = 0; const worth = () => g.towers.reduce((s, t) => s + t.spent, g.gold), midWave = () => g.wave > 0 && (g.queue.length > 0 || g.foes.length > 0);
function remember() {
  if (!room || (room.status !== 'in' && room.status !== 'lost')) return; const v = { v: 2, map: MAPS[room.pick.map].id, code: room.code, id: room.id, pick: [room.pick.map, room.pick.mode, room.pick.diff, room.pick.co ? 1 : 0], race: myRace };
  if (myRace && team) { v.co = team.T ? Coop.pack(team.T) : team.back; } else if (myRace) Object.assign(v, { at: Date.now(), me, ended: ended(g), won: !!g.won, wave: g.wave, cd: g.cd, run: { ...packRun(), gold: Math.max(0, g.gold - (midWave() ? Math.max(0, worth() - worth0) : 0)) } }); ses.set(v);
}
function restore(s) {
  loadRun(s.run); me = Object.assign({ best: 0, time: null, runs: 1 }, s.me); intelKey = ''; if (s.ended) { if (s.won) g.won = true; else { g.over = true; g.lives = 0; } g.wave = s.wave; if ($('setup').hidden) setup(); return; }
  Object.assign(g.cd, s.cd); if (g.wave) g.time += Math.max(0, Math.min(3600, (Date.now() - s.at) / 1000)); worth0 = worth();
}
addEventListener('pagehide', () => { if (room) { remember(); room.hide(); } }); addEventListener('pageshow', e => { if (e.persisted && room) location.reload(); });

// ---------- practice bots: they play the same game with the same rules ----------
const bots = ['Archie', 'Mabel', 'Stan'].map((name, i) => ({ name, plan: PLANS[i], i }));
const tester = () => Accounts.who === Accounts.TEST && !room && !crew && !turns; // Max plays alone with everything unlocked. With friends everybody gets the same
function resetBots() { for (const b of bots) Object.assign(b, { g: Object.assign(newGame(pick.map, pick.mode, pick.diff), { free: tester() }), best: 0, time: null, runs: 1, wait: 0, news: 'Digging in', think: 0, acc: 0 }); }
resetBots();
const newsOf = l => l[2] || `Lost ${l[0]} ${l[0] > 1 ? 'lives' : 'life'} to ${/^[aeiou]/i.test(FOES[l[1]].name) ? 'an' : 'a'} ${FOES[l[1]].name.toLowerCase()}`;
function stepBots(dt) {
  if (turns || alone() || (!g.wave && !bots[0].g.wave)) return;
  for (const b of bots) {
    if (ended(b.g)) { if (b.g.over && (b.wait -= dt) <= 0) { b.g = Object.assign(newGame(b.g.map, b.g.mode, b.g.diff), { free: b.g.free }); b.runs++; b.news = 'Starting over'; b.warm = 3; if (watch === b) close(); } continue; }
    b.warm = (b.warm ?? 1 + b.i * 1.5) - dt; b.acc += dt; while (b.acc >= 1 / 30) { step(b.g, 1 / 30); b.acc -= 1 / 30; }
    if ((b.think -= dt) <= 0) { b.think = .6; autoPlay(b.g, b.plan); if (!b.g.wave && b.warm <= 0) callWave(b.g); }
    if (b.g.log.length) { const l = b.g.log.pop(); b.news = newsOf(l); b.g.log.length = 0; b.newsT = 6; } else if ((b.newsT -= dt) <= 0) b.news = b.g.lives > b.g.max * .6 ? 'Holding the line' : b.g.lives > b.g.max * .3 ? 'Taking losses' : 'About to fall';
    if (b.g.wave > b.best) b.best = b.g.wave;
    if (b.g.ev.includes('over')) { b.wait = 8; b.news = `Fell on wave ${b.g.wave}. Restarting`; tip(`${b.name} fell on wave ${b.g.wave}.`, 4); } if (b.g.ev.includes('won')) { b.time = clockOf(b.g); b.news = `Cleared all ${goalOf(b.g)} waves`; tip(`${b.name} finished in ${mmss(b.time)}.`, 4); } b.g.ev.length = 0;
  }
}
// The campaign is played alone against the war. Every other solo battle is a race with the practice bots.
const alone = () => !room && !turns && !!MODES[g.mode].campaign;

// ---------- race panel ----------
const RAID = 40;
$('race').innerHTML = ['You', ...bots.map(b => b.name)].map((n, i) => `<div class="r panel${i ? '' : ' me'}"><span class="pos"></span><span class="name">${n}</span><span class="wv"></span><div class="life"><i class="hp"><u></u></i><b class="num"></b></div><canvas width="100" height="100" aria-hidden="true"></canvas><span class="news"></span>${i ? `<div class="act"><button data-w="${i - 1}">Watch</button><button data-t="${i - 1}" title="Send six fast troops at them">Raid ${RAID}</button></div>` : '<div class="act"></div>'}</div>`).join('');
const rows = [...$('race').children]; rows.forEach((el, i) => { const c = el.querySelector('canvas').getContext('2d'); c.scale(2, 2); c.translate(25, 25); drawFace(c, COLS[i], i); }); let shown = bots; // who is in rows 2 to 4 right now
$('race').addEventListener('click', e => { if (team) return; if (turns) { const p = turns.who[rows.indexOf(e.target.closest('.r'))]; if (p) setWatch(p === mine() || watch === p ? null : p); return; } const b = e.target.closest('button'); if (!b) { const o = shown[rows.indexOf(e.target.closest('.r')) - 1]; if (o) setWatch(watch === o ? null : o); return; } if (b.disabled) return; const o = shown[+(b.dataset.w || b.dataset.t)]; if (!o) return; if (b.dataset.w) setWatch(watch === o ? null : o); else raidOn(o); });
function raidOn(o) { if (g.gold >= RAID && (o.friend ? sendRaid(o) : raid(o.g))) { g.gold -= RAID; tip(`Raid sent to ${o.name}.`); } }
const noRaid = o => ended(g) || ended(o.g) || !!o.gone || !o.g.wave || g.gold < RAID; $('watchRaid').onclick = () => { if (watch) raidOn(watch); };
function sendRaid(o) { const t = performance.now(); if (o.gone || ended(o.g) || !o.g.wave || t - raidAt < 1000 || room.status !== 'in') return false; raidAt = t; room.raid(o.id); return true; }
function setWatch(o) { watch = o; close(); ui.spell = null; drop(); $('watchbar').hidden = !o; $('watchRaid').hidden = !!turns; if (o && !turns) watchText(); else raceT = 0; }
function watchText() { set('watchT', watch.gone ? `${watch.name} is disconnected. This is their last board.` : `Watching ${watch.name}. Your own battle goes on.`); }
$('unwatch').onclick = () => setWatch(null);
const hpCol = hpTone;
function race() {
  $('app').classList.toggle('alone', alone()); if (alone()) return; if (turns) return seats(); $('race').classList.remove('turns'); if (rows[0].querySelector('.act') && !rows[0].classList.contains('me')) rows.forEach((el, i) => el.classList.toggle('me', !i)); if (team) return squad(); $('race').classList.remove('co'); ui.own = null;
  shown = rivals(); if (watch) { if (shown.includes(watch)) watchText(); else setWatch(null); }
  const all = [{ g, best: me.best, time: me.time, runs: me.runs, news: '' }, ...shown]; rows.forEach((el, i) => el.hidden = i >= all.length);
  const val = p => p.time != null ? 1e6 - p.time : p.best * 100 + (ended(p.g) || p.g.wave < p.best ? 0 : p.g.lives), order = all.map((_, i) => i).sort((a, b) => val(all[b]) - val(all[a]) || a - b), top = all[order[0]];
  all.forEach((p, i) => {
    const el = rows[i], place = order.indexOf(i), q = p.g, k = q.lives / q.max; el.style.order = place; el.classList.toggle('low', !!i && !q.over && k <= .3); el.classList.toggle('out', !!i && (q.over || !!p.gone));
    const s = (c, v) => { const e = el.querySelector(c); if (e.textContent !== v) e.textContent = v; }; el.querySelector('.pos').hidden = false; s('.pos', ['1st', '2nd', '3rd', '4th'][place]); s('.wv', p.time != null ? mmss(p.time) : 'Wave ' + q.wave); s('.name', i ? p.name : 'You'); s('.life .num', p.gone ? 'Disconnected' : q.over ? 'Out' : `${q.lives} / ${q.max}`);
    const u = el.querySelector('.hp u'); u.style.width = k * 100 + '%'; u.style.background = hpCol(k);
    let gap = p === top ? 'In the lead.' : top.time != null ? `Leader finished in ${mmss(top.time)}.` : top.best - p.best > 0 ? `${top.best - p.best} ${top.best - p.best > 1 ? 'waves' : 'wave'} behind.` : 'Level with the leader.'; if (all.every(o => !o.g.wave && !o.best)) gap = 'Waiting for the first wave.'; if (watch === p) $('watchRaid').disabled = noRaid(p);
    s('.news', `Best wave ${p.best}${p.runs > 1 ? `, try ${p.runs}` : ''}`); el.title = i ? p.news : gap;
    el.querySelectorAll('[data-t]').forEach(b => b.disabled = noRaid(p)); el.querySelectorAll('[data-w]').forEach(b => { b.setAttribute('aria-pressed', watch === p); });
  });
}


// ---------- what is coming ----------
let intelKey = '';
const room4 = () => innerWidth < innerHeight ? Math.floor((innerWidth - 40) / 62) : innerHeight <= 560 ? alone() ? 6 : 3 : Math.max(3, Math.floor((innerWidth - (innerWidth > 1180 ? 760 : 640)) / 74)); // how many kinds of enemy fit in the preview
function intel() {
  const now = g.queue.length > 0 || (turns && g.wave >= turns.round) || (g.foes.length > 0 && g.next == null), n = now ? g.wave : g.wave + 1, most = room4(), k = [g.map, g.mode, n, now, most].join(); if (k === intelKey) return; intelKey = k; const goal = goalOf(g); if (goal && n > goal) { $('intel').innerHTML = '<em>Last wave. Clear the road to win.</em>'; return; }
  const c = {}; waveOf(g, n).forEach(q => c[q.type] = (c[q.type] || 0) + 1); const all = Object.entries(c).sort((a, b) => !!FOES[b[0]].boss - !!FOES[a[0]].boss), fit = all.length > most ? all.slice(0, most - 1) : all;
  $('intel').innerHTML = `<b>${now ? 'Attacking' : 'Next wave'}</b>` + fit.map(([t, m]) => `<button data-f="${t}" title="${m} x ${FOES[t].name}. ${FOES[t].note}" aria-label="${m} ${FOES[t].name}. Open the enemy guide"><canvas width="92" height="80"></canvas>${m}</button>`).join('') + (fit.length < all.length ? `<button title="${all.slice(fit.length).map(([t, m]) => `${m} x ${FOES[t].name}`).join(', ')}" data-f="${all[fit.length][0]}">+${all.length - fit.length}</button>` : ''); $('intel').querySelectorAll('button').forEach(b => { if (b.firstElementChild) foeIcon(b.firstElementChild, b.dataset.f); });
  if (now) { const nw = Object.keys(c).filter(t => t !== 'infantry' && !seen.has(t)); Object.keys(c).forEach(t => seen.add(t)); if (nw.length) tip(`New enemy: ${FOES[nw[0]].name}. ${FOES[nw[0]].note}`, 5); else if (g.storm) tip('Blizzard! Towers see 20% less this wave.', 4); else if (g.gas) tip('Gas! Soldiers choke, and towers off high ground hit 30% weaker.', 4); else if (n === 1 && MAPS[g.map].elite) tip(MAPS[g.map].note + '.', 6); }
}
$('intel').onclick = e => { const b = e.target.closest('button'); if (b) openFoes(b.dataset.f); };

// ---------- loop ----------
const set = (id, v) => { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; };
let prev = performance.now(), acc = 0, raceT = 0; $('bWave').innerHTML = '<span id="wT"></span><small id="wS"></small>';
function hud() {
  const k = g.lives / g.max, goal = goalOf(g), m = MAPS[g.map]; set('hLives', `${g.lives} / ${g.max}`); $('hBar').style.width = k * 100 + '%'; $('hBar').style.background = hpCol(k); $('hBar').parentNode.style.setProperty('--n', g.max); $('hBar').closest('.life').classList.toggle('low', k <= .3); set('hGold', Math.floor(g.gold)); set('hWave', goal ? `Wave ${g.wave} of ${goal}` : `Wave ${g.wave}`); $('hClock').hidden = g.mode !== 'speed'; if (g.mode === 'speed') set('hTime', mmss(g.wave ? clockOf(g) : 0)); set('place', MODES[g.mode].campaign ? `${noOf(g.map)}. ${m.name}` : m.name);
  const b = $('bWave'), done = goal && g.wave >= goal, again = room && myRace && ended(g), sec = Math.ceil(g.next || 0), held = turns && g.wave >= turns.round, wait = !turns && g.wave && !done && !g.queue.length && !ended(g);
  set('wT', again ? 'Go again' : !g.wave ? 'Send wave 1' : done ? 'Last wave' : g.queue.length || held ? `Wave ${g.wave} attacking` : `Send wave ${g.wave + 1}`); set('wS', wait ? [bonusOf(g) ? `+${bonusOf(g)} gold now` : '', auto || room ? `comes in ${sec}s` : ''].filter(Boolean).join(', ') : ''); b.disabled = !again && (counting() || ended(g) || g.queue.length > 0 || !!held || !!done);
  const tk = trickOf(g), tr = tk && !tk.done ? tk : null; $('sBlow').hidden = !tr; for (const [id, k2, all] of [['sRain', 'rain', 45], ['sHelp', 'help', 22], ['sBlow', 'blow', tr ? tr.cd : 60]]) { const e = $(id), t = id === 'sBlow' ? tr : null; if (id === 'sBlow' && !tr) continue; const left = t ? t.left : g.cd[k2], cd = e.querySelector('.cd'); cd.style.setProperty('--p', left / all); const s = left > 0 ? Math.ceil(left) : ''; if (cd.dataset.s !== String(s)) cd.dataset.s = s; e.disabled = ended(g) || left > 0 || (!!t && g.gold < t.cost); e.setAttribute('aria-pressed', ui.spell === k2); if (t) { const pic = { bridge: 'blow', slide: 'slide', dam: 'dam', mines: 'boom', relic: 'shells' }[t.k] || 'boom'; if (e.dataset.pic !== pic) { e.dataset.pic = pic; icon(e.querySelector('canvas'), pic); } const n = e.querySelector('span'), s2 = `${t.name}${t.cost ? ` ${t.cost}` : ''}`; if (n.textContent !== s2) n.textContent = s2; e.title = t.hint; } }
  const q = (watch || { g }).g, bs = q.foes.filter(f => FOES[f.type].boss && f.hp > 0), big = bs[0]; $('boss').hidden = !big; if (big) { const n = FOES[big.type].name + (bs.length > 1 ? ` and ${bs.length - 1} more` : ''), e = $('boss'); if (e.firstChild.textContent !== n) e.firstChild.textContent = n; e.querySelector('u').style.width = Math.max(0, big.hp / big.max) * 100 + '%'; }
  $('sRain').title = 'Artillery (Q)'; $('sHelp').title = 'Reinforcements (W)'; look1(); board.classList.toggle('aim', !!(ui.spell || ui.rally));
}
let view = null, landKey = '', landR = 1, landT = 0, winH = 0;
function fit(force) { const e = $('stage'), b = e.getBoundingClientRect(), whole = near1(); left0 = b.left; top0 = b.top; if (e.clientWidth < 2 || (force !== true && sw === e.clientWidth && sh === e.clientHeight && winH === innerHeight)) return; sw = e.clientWidth; sh = e.clientHeight; winH = innerHeight; aimLens(); if (whole) to.k = 0; hold(to); Object.assign(cam, to); ring(true); }
function turnTo(on) { // from the flat map to 3D or back, keeping the same part of the battle in view
  if (deep === on) return; const whole = near1(), k = to.k / fitK(); deep = on; aimLens(); to.k = whole ? 0 : fitK() * k; hold(to); Object.assign(cam, to); landKey = ''; if (camMap >= 0) ring(true);
}
// The board covers the whole window and is drawn every frame. The ground under it is painted once and then only moved about,
// and painted again in more detail when the camera has come closer and settled.
function look(wait) {
  const map0 = onMap(); fit(); if (map0 !== camMap) camHome(true); if (deep || wait) return; const w = innerWidth, h = innerHeight, q = q0 = Math.min(2, devicePixelRatio || 1, 2400 / w, 2400 / h), map = map0;
  const ox = left0 + sw / 2 - cam.x * cam.k, oy = top0 + sh / 2 - cam.y * cam.k; view = { w: Math.round(w * q), h: Math.round(h * q), ox: ox * q, oy: oy * q, k: cam.k * q }; if (board.width !== view.w || board.height !== view.h) { board.width = view.w; board.height = view.h; }
  const fk = fitK(), z = size(), fx = left0 + sw / 2 - z.w / 2 * fk, fy = top0 + sh / 2 - z.h / 2 * fk, key = [map, w, h, fx, fy, fk, q].join(), most = Math.max(1, Math.min(Math.sqrt(9e6 / (view.w * view.h)), 4096 / Math.max(view.w, view.h))), want = Math.min(most, Math.ceil(cam.k / fk * 2 - .1) / 2), t = performance.now();
  if (Math.abs(cam.k - to.k) > 1e-3 || fingers.size) landT = t; if (key !== landKey || (want > landR + .01 && t - landT > 250)) { if (key !== landKey || want > landR) landR = want; landKey = key; paintLand(land, map, { w: Math.round(view.w * landR), h: Math.round(view.h * landR), ox: fx * q * landR, oy: fy * q * landR, k: fk * q * landR }); }
  const s = cam.k / fk; land.style.transform = `translate(${ox - fx * s}px,${oy - fy * s}px) scale(${s})`;
}
addEventListener('resize', fit);
function advance(dt) { // move our own game on by dt seconds
  acc += dt; while (acc >= 1 / 60) { if ((!auto || turns) && !room && g.next != null && g.next <= 1 / 30) g.next += 1 / 60; step(g, 1 / 60); acc -= 1 / 60; } if (!room) stepBots(dt); if (g.wave > me.best) me.best = g.wave; // auto start off: hold the countdown
  if (g.ev.includes('wave')) worth0 = worth(); for (const k of new Set(g.ev)) beep(k); if (g.log.length) { tip(newsOf(g.log.pop()), 2); g.log.length = 0; } const end = g.ev.includes('over') || g.ev.includes('won'); g.ev.length = 0; if (end) finish(); if (turns && !turns.done) { turns.live = true; if (!turnOver()) turns.rest = 0; else if ((turns.rest += dt) > 1.6) { turns.live = false; turnDone(); } }
}
// In a room the race never stops: menus do not pause it, and a tab in the background catches up.
const warmAt = [-1, 0]; // in a lobby the chosen map is loaded before the countdown
function pass(now) {
  const real = Math.max(0, (now - prev) / 1000), dt = Math.min(.1, real), busy = !$('setup').hidden || !$('end').hidden; prev = Math.max(prev, now);
  if (room) { if (room.pick && MAPS[room.pick.map] && !$('setup').hidden && room.status === 'in') { if (warmAt[0] !== room.pick.map) { warmAt[0] = room.pick.map; warmAt[1] = now; } else if (now - warmAt[1] > 900 && (!myRace || room.pick.map === g.map)) Scene.warm(room.pick.map); } if (myRace && !counting()) { if (team) advanceTeam(Math.min(60, real)); else advance(Math.min(60, real)); } if (now - saveT > 2000) { saveT = now; remember(); } }
  else if (!paused && !Scene.busy && !(busy && !g.wave) && $('foeS').hidden && !(busy && !ended(g))) advance(dt);
  return dt;
}
setInterval(() => { if (room && document.hidden) pass(performance.now()); }, 500);
const eye = {}, box = [0, 0, 0, 0], NOUI = { pad: null, sel: null, hover: null, spell: null, mouse: null, r: 0, rally: null }; let drawn = 0, endT = 0;
function frame(now) {
  const dt = pass(now), left = room && myRace ? Math.ceil(room.countdown / 1000) : 0; $('count').hidden = !left; if (left) set('count', left);
  if (ui.sel && !g.towers.includes(ui.sel)) close(); if (tipT > 0 && (tipT -= dt) <= 0) $('tip').textContent = '';
  if (ui.rally && !g.towers.includes(ui.rally)) drop(); const up = !$('setup').hidden, guide = !$('foeS').hidden || !$('whoS').hidden; $('app').inert = board.inert = up || guide || !$('end').hidden; $('setup').inert = $('end').inert = guide;
  glide(dt); if (!up) {
  const how = Scene.look(onMap()), real = now - drawn > 0 ? (now - drawn) / 1000 : 0; drawn = now; if (how !== 'wait') turnTo(how === 'deep'); look(how === 'wait'); const q = watch == null ? g : watch.g; if (watch && watch.friend) Net.moveView(q);
  if (how === 'deep') { const go = room || !(paused || guide || (!$('end').hidden && (endT += dt) > 5)); if ($('end').hidden) endT = 0; Object.assign(eye, { x: cam.x, y: cam.y, d: lens.f / cam.k, p: lens.p, cx: left0 + sw / 2, cy: top0 + sh / 2, sh }); Scene.over.box = box; box[0] = left0; box[1] = top0; box[2] = left0 + sw; box[3] = top0 + sh; Scene.draw(ctx, q, watch == null ? ui : NOUI, watch || team || g, eye, go ? Math.min(.1, real) : 0, real); }
  else if (how === 'flat') { SEE = cam.k; drawGame(ctx, view.w, q, watch == null ? { ...ui, view } : { view }, still ? 0 : now / 1000); } else ctx.clearRect(0, 0, board.width, board.height);
  if (tipT <= 0 || !$('tip').textContent) { const w = Scene.word(); if (w) tip(w, 7); }
  ring(); afford(); hud(); intel(); } if ((raceT -= dt) <= 0) { raceT = .3; race(); } requestAnimationFrame(frame);
}

// ---------- keep the run when the page is updated ----------
const hot = window.claude && window.claude.hot;
const homeOf = d => MAPS.findIndex(m => m.id === (d.id || FIRST8[d.map]));
function loadRun(d) { d.map = homeOf(d); g = newGame(d.map, d.mode, d.diff); Object.assign(g, { free: tester(), wave: d.wave, gold: d.gold, lives: d.lives, kills: d.kills, time: d.time, t0: d.t0 }); if (d.wave) g.next = 10; d.towers.filter(t => MAPS[d.map].pads[t[0]]).forEach(t => { const [pad, kind, lv, br, spent, abs, post] = t, o = addTower(g, pad, kind, lv, br, spent, abs); if (post) rally(g, o, ...post); }); g.ev.length = 0; }
const packRun = () => ({ v: 5, id: MAPS[g.map].id, mode: g.mode, diff: g.diff, wave: Math.max(0, g.wave - (g.queue.length || g.foes.length ? 1 : 0)), gold: g.gold, lives: g.lives, kills: g.kills, time: g.time, t0: g.t0, me, towers: g.towers.map(t => [t.pad, t.kind, t.lv, t.br, t.spent, t.ab, ...(t.post && Number.isFinite(t.post.x) ? [[t.post.x, t.post.y]] : [])]) });
function boot(d) {
  const code = Net.cleanCode(new URLSearchParams(location.search).get('room')), inRoom = code && Net.kind;
  if (!inRoom && d && (d.v === 4 || d.v === 5) && MAPS[homeOf(d)]) { Object.assign(pick, { map: homeOf(d), mode: d.mode, diff: d.diff }); resetBots(); loadRun(d); me = d.me; }
  pick.co = false; fit(); tools(); pick.co = false; if (inRoom) enterRoom(code); else if (loadTurns()) {} else if (!g.wave) { setup(); if (code) { $('setP').hidden = false; $('setP').textContent = 'Rooms do not work in this preview. Open the link in its own tab.'; } } else shutAll(); if (Accounts.who == null) whoOpen(); requestAnimationFrame(frame);
}
if (hot && hot.snapshot) hot.snapshot(() => ended(g) || team || turns ? {} : packRun());
hot && hot.ready ? hot.ready(boot) : boot({});
}