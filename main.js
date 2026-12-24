// Input, the ring menu, the setup screen, the bots and the frame loop.
{
const $ = id => document.getElementById(id);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const board = $('board'), land = $('land'), ctx = board.getContext('2d'), stage = $('stage'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = Object.assign({ map: 0, mode: 'endless', diff: 'regular' }, store.get('pf-pick') || {}); if (!MAPS[pick.map] || !MODES[pick.mode] || !DIFFS[pick.diff]) Object.assign(pick, { map: 0, mode: 'endless', diff: 'regular' });
let bests = store.get('pf-best') || {}, g = newGame(pick.map, pick.mode, pick.diff), me = { best: 0, time: null, runs: 1 }, paused = false, auto = store.get('pf-auto') !== false, sound = false, tipT = 0, sw = 960, seen = new Set();
const ui = { pad: null, sel: null, hover: null, spell: null, mouse: null, r: 0, tags: true }; let watch = null;
const ses = { get() { try { return JSON.parse(sessionStorage.getItem('pf-room')); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem('pf-room', JSON.stringify(v)) : sessionStorage.removeItem('pf-room'); } catch {} } };
let team = null; // co-op: the shared battle, see coop.js
let room = null, myRace = null, saved = null, head = ['', '']; // room: the online room, if any. myRace: the race our game belongs to.
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const recKey = () => [MAPS[g.map].id, g.mode, g.diff, ...(g.co ? ['co'] : [])].join('.');
// Everything a player does goes through here. Alone it happens at once; in co-op the host puts it in order for everybody.
let asked = 0;
function act(k, a, b, d) {
  if (team) { if (!team.hosting) { if (performance.now() - asked < 350) return false; asked = performance.now(); } return team.ask([k, a, b, d].filter(v => v !== undefined)); }
  const t = towerAt(g, a); return k === 'b' ? build(g, a, b) : k === 'u' ? upgrade(g, t, b) : k === 'a' ? buyAbility(g, t, b) : k === 's' ? sell(g, t) : cast(g, a, b, d);
}

const icon = (cv, k) => { if (cv.dataset.now === k) return; cv.dataset.now = k; const c = cv.getContext('2d'), z = cv.width / 50; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(z, 0, 0, z, cv.width / 2, cv.height / 2); drawIcon(c, k); };
document.querySelectorAll('canvas[data-i]').forEach(cv => icon(cv, cv.dataset.i));

// ---------- sound ----------
let ac, noise; const last = {};
function beep(k) {
  if (!sound) return; const now = performance.now(), N = { mg: [2400, .05, .08], gun: [260, .3, .4], sniper: [1500, .16, .2], flak: [600, .16, .18], flame: [900, .12, .04], boom: [170, .5, .4], pop: [900, .05, .07], leak: [120, .6, .6], over: [90, 1.4, .8] }[k], T = { build: [260, 420, .12], up: [420, 840, .2], sell: [500, 250, .12], wave: [392, 523, .5], help: [523, 659, .3], rain: [900, 200, .5], won: [523, 1046, .9] }[k];
  if (now - (last[k] || 0) < 80) return; last[k] = now; const t = ac.currentTime, v = ac.createGain(); v.connect(ac.destination);
  if (N) { if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; f.type = 'lowpass'; f.frequency.value = N[0]; v.gain.setValueAtTime(N[2], t); v.gain.exponentialRampToValueAtTime(.0001, t + N[1]); s.connect(f).connect(v); s.start(t); s.stop(t + N[1]); }
  else if (T) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(T[0], t); o.frequency.linearRampToValueAtTime(T[1], t + T[2]); v.gain.setValueAtTime(.09, t); v.gain.exponentialRampToValueAtTime(.0001, t + T[2]); o.connect(v); o.start(t); o.stop(t + T[2]); }
}
function tip(s, secs = 3) { $('tip').textContent = s; tipT = secs; }

// ---------- the ring: build and upgrade right on the map ----------
let items = [], ringKey = '', armed = -1, touch = false;
const describe = (t, s) => ({ flame: () => `${s.dps} burn damage a second`, wire: () => `slows ${pc(s.slow)}, ${s.dps} damage a second`, command: () => `+${pc(s.buff)} damage to towers in range`, dugout: () => `${s.hp} health and ${s.dmg} damage per soldier`, mg: () => `${Math.round(s.dmg / s.rate)} damage a second` }[t.kind] || (() => `${s.dmg} damage every ${s.rate}s`))();
const close = () => { ui.pad = ui.sel = null; ui.r = 0; armed = -1; ring(); };
function ring(force) {
  const t = ui.sel, k = t ? ['t', t.id, t.lv, Object.values(t.ab), sw].join() : ui.pad != null ? 'p' + ui.pad + sw : ''; if (k === ringKey && !force) return; ringKey = k; armed = -1; const el = $('ring'); el.textContent = ''; items = []; $('plate').hidden = !k; if (!k) return;
  const z = sw / W, sh = stage.clientHeight, small = sw < 620, m = MAPS[g.map]; let R, x, y;
  if (!t) {
    const size = Math.max(42, Math.min(66, sw * .07)); named = sw > 760; R = named ? Math.min(sw * .13, 122) : Math.max(size * 1.36, Math.min(sw * .1, 98)); el.style.setProperty('--s', size + 'px'); el.style.setProperty('--lf', named ? '13px' : '12px'); const pad = R + size / 2 + (named ? 16 : 4); [x, y] = m.pads[ui.pad]; x = Math.max(pad, Math.min(sw - pad, x * z)); y = Math.max(pad, Math.min(sh - pad - 8, y * z));
    items = KINDS.map((kind, i) => ({ a: -90 + i * 45, kind, cost: costOf(g, ui.pad, kind), title: TOWERS[kind].name, info: `<b>${TOWERS[kind].name}</b> (${TOWERS[kind].role.toLowerCase()}). ${TOWERS[kind].hint}`, r: TOWERS[kind].lv[0].range * groundOf(g, ui.pad).range * (m.dark && kind !== 'command' ? .82 : 1), act: () => { if (act('b', ui.pad, kind)) close(); } }));
    const q = groundOf(g, ui.pad); items.base = q.hint ? `<b>${q.name}.</b> ${q.hint}.` : 'Choose a tower.';
  } else {
    const T = TOWERS[t.kind], s = statOf(t), size = Math.max(42, Math.min(64, sw * .068)); R = Math.max(60, Math.min(sw * .09, 88)); el.style.setProperty('--s', size + 'px'); el.style.setProperty('--lf', small ? '12px' : '15px'); const px = R + size / 2 + (small ? 24 : 34); x = Math.max(px, Math.min(sw - px, t.x * z)); y = Math.max(R + size / 2 + 20, Math.min(sh - R - size / 2 - 14, (t.y - 14) * z));
    if (t.lv < 3) items.push({ a: -90, pill: 'Level ' + (t.lv + 1), draw: [t.kind, t.lv + 1, 0], cost: upgradeCost(t), info: `<b>Level ${t.lv + 1}.</b> ${describe(t, T.lv[t.lv])}, range ${T.lv[t.lv].range}.`, r: T.lv[t.lv].range * (t.rm || 1), act: () => act('u', t.pad, 0) });
    else if (t.lv === 3) T.br.forEach((b, i) => items.push({ a: (i ? 0 : -180) + (small ? -22 : -35) * (i ? 1 : -1), pill: b.name, draw: [t.kind, 4, i], cost: b.up, info: `<b>${b.name}.</b> ${b.hint}. Then unlocks ${b.ab[0].name} and ${b.ab[1].name}.`, r: b.range * (t.rm || 1), act: () => act('u', t.pad, i) }));
    else s.ab.forEach((a, i) => { const n = t.ab[a.k] || 0; items.push({ a: (i ? 0 : -180) + (small ? -22 : -35) * (i ? 1 : -1), pill: a.name, icon: FX_ICON[a.k], pips: '●'.repeat(n) + '○'.repeat(3 - n), cost: abilityCost(t, i) ?? null, info: `<b>${a.name}.</b> ${a.hint}. ${n ? `Now ${a.f(a.v[n - 1])}` : 'Not bought yet'}${n < 3 ? `, next ${a.f(a.v[n])}` : ', fully upgraded'}.`, act: () => act('a', t.pad, i) }); });
    if (!team || Coop.maySell(team.T, room.id, t)) items.push({ a: 90, pill: 'Sell', icon: 'sell', sell: true, gain: refund(t), info: `<b>Sell</b> for ${refund(t)} gold.`, act: () => { act('s', t.pad); close(); } });
    const q = groundOf(g, t.pad); items.base = `<b>${t.lv === 4 ? s.name : T.name}</b>, level ${t.lv}: ${describe(t, s)}.${t.buff ? ` Command post: +${pc(t.buff)}.` : ''}${team && t.owner !== room.id ? ` Built by ${nameOf(t.owner)}. Only they can sell it.` : ''}${q.hint ? ` ${q.name}: ${q.hint.charAt(0).toLowerCase() + q.hint.slice(1)}.` : ''}`;
  }
  const hoop = document.createElement('i'); hoop.className = 'hoop'; Object.assign(hoop.style, { left: x + 'px', top: y + 'px', width: R * 2 + 'px', height: R * 2 + 'px' }); el.append(hoop);
  items.forEach((it, i) => {
    const b = document.createElement('button'), a = it.a * Math.PI / 180; b.style.left = x + Math.cos(a) * R + 'px'; b.style.top = y + Math.sin(a) * R + 'px';
    const cv = document.createElement('canvas'), label = (cls, s) => { const e = document.createElement('span'); e.className = cls; e.textContent = s; b.append(e); }, d = it.kind ? [it.kind, 1, 0] : it.draw; b.className = 'k'; b.style.setProperty('--c', it.sell ? '#7a3a2c' : it.icon ? '#5f4a78' : '#66793f'); cv.width = cv.height = 140; b.append(cv);
    if (d) { const c = cv.getContext('2d'), h = { sniper: .98, command: 1.1, flak: 1.3, dugout: 1.35 }[d[0]] || 1.55; c.translate(70, { sniper: 106, command: 98, flak: 90, dugout: 86 }[d[0]] || 78); c.scale(h, h); drawTower(c, 0, 0, ...d, .4, { icon: true }); } else icon(cv, it.icon);
    b.setAttribute('aria-label', `${it.title || it.pill}, ${it.sell ? 'get ' + it.gain : it.cost == null ? 'complete' : it.cost} gold`); if (it.pill) label('nm', it.pill); label('cost', it.sell ? '+' + it.gain : it.cost == null ? 'Max' : it.kind && sw > 760 ? `${it.title} ${it.cost}` : it.cost); if (it.pips) label('pips', it.pips);
    b.onpointerenter = e => { if (e.pointerType === 'mouse') show(i); }; b.onpointerleave = e => { if (e.pointerType === 'mouse') show(-1); }; b.onfocus = () => { if (!touch) show(i); };
    b.onclick = e => { if (touch && armed !== i) { armed = i; show(i); return; } choose(i); }; it.b = b; el.append(b);
  });
  const pl = $('plate'); $('tip').textContent = ''; if (small && innerHeight > innerWidth) { pl.style.top = 'calc(100% + 6px)'; pl.style.bottom = 'auto'; } else if (y > sh * .5) { pl.style.top = '8px'; pl.style.bottom = 'auto'; } else { pl.style.bottom = '8px'; pl.style.top = 'auto'; } show(-1); afford();
}
function show(i) { const it = items[i]; $('plate').innerHTML = (it ? it.info + (touch && armed === i ? ' <b>Tap again to confirm.</b>' : '') : items.base) || ''; ui.r = it && it.r || 0; items.forEach((o, j) => o.b.classList.toggle('on', touch && armed === j)); }
function choose(i) { const it = items[i]; if (!it || it.b.disabled) return; it.act(); ring(); }
function afford() { for (const it of items) { const no = !it.sell && (it.cost == null || g.gold < it.cost); if (it.b && it.b.disabled !== no) it.b.disabled = no; } }

// ---------- board ----------
addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; }, true);
const at = e => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
function padNear(p) { let b = null, bd = Math.max(36, 26 * W / sw); MAPS[g.map].pads.forEach((q, i) => { const d = Math.hypot(q[0] - p.x, q[1] - (towerAt(g, i) ? 16 : 0) - p.y); if (d < bd) { bd = d; b = i; } }); return b; }
board.addEventListener('pointermove', e => { ui.mouse = at(e); ui.hover = e.pointerType === 'mouse' && !ui.spell && watch == null ? padNear(ui.mouse) : null; });
board.addEventListener('pointerleave', () => { ui.hover = ui.mouse = null; });
board.addEventListener('click', e => {
  if (ended(g) || counting() || watch != null) return; const p = at(e); if (ui.spell) { act('x', ui.spell, p.x, p.y); ui.spell = null; return; }
  const i = padNear(p), was = ui.sel ? ui.sel.pad : ui.pad; close(); if (i == null || i === was) return; const t = towerAt(g, i); if (t) ui.sel = t; else ui.pad = i; ring();
});
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || !$('setup').hidden) return; if (+e.key >= 1 && +e.key <= items.length) choose(+e.key - 1); else if (e.key === 'Escape') { close(); ui.spell = null; document.querySelectorAll('#foeS').forEach(s => s.hidden = true); } else if (e.key === 'p') $('bPause').click(); else if (e.key === 'n') send(); else if (e.key === 'q') aim('rain'); else if (e.key === 'w') aim('help'); });

// ---------- buttons ----------
const press = (id, v) => $(id).setAttribute('aria-pressed', v);
const NOPAUSE = 'No pausing in a room. Everyone plays at the same time.', NOAUTO = 'Always on in a room, so everyone gets waves on the same schedule.';
$('bPause').onclick = () => { if (room) return tip(NOPAUSE); paused = !paused; press('bPause', paused); icon($('bPause').firstChild, paused ? 'play' : 'pause'); $('bPause').title = paused ? 'Resume' : 'Pause'; $('bPause').setAttribute('aria-label', $('bPause').title); if (paused) tip('Paused', 1e9); else if (tipT > 1e6) tip(''); };
$('bAuto').onclick = () => { if (room) return tip(NOAUTO, 4); auto = !auto; store.set('pf-auto', auto); tools(); tip(auto ? 'The next wave comes by itself when the countdown ends.' : 'The next wave waits until you send it.'); };
function tools() { // buttons that work differently in a room
  const lock = (id, why, title) => { const b = $(id); why ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled'); b.title = why || title; if (id === 'bPause') b.title = why || 'Pause'; };
  press('bAuto', auto || !!room); lock('bPause', room && NOPAUSE, ''); lock('bAuto', room && NOAUTO, 'Send the next wave by itself when the countdown ends'); $('bNew').title = room ? 'Room' : 'New game'; $('bNew').setAttribute('aria-label', $('bNew').title);
}
const counting = () => !!room && room.countdown > 0;
$('bSound').onclick = () => { sound = !sound; press('bSound', sound); icon($('bSound').firstChild, sound ? 'sound' : 'mute'); if (sound) { try { ac = ac || new AudioContext(); ac.resume(); beep('up'); } catch { sound = false; press('bSound', false); icon($('bSound').firstChild, 'mute'); } } };
function aim(k) { if (ended(g) || counting() || g.cd[k] > 0) return; setWatch(null); close(); ui.spell = ui.spell === k ? null : k; if (ui.spell) tip(k === 'rain' ? 'Tap where the shells should land.' : 'Tap the road to drop two soldiers.', 4); }
$('sRain').onclick = () => aim('rain'); $('sHelp').onclick = () => aim('help'); $('sBlow').onclick = () => { if (act('x', 'blow', 0, 0) && !team) tip('Bridges blown! Nothing crosses for 6 seconds.'); };
function send() { if (room && myRace && ended(g)) return again(); if (ended(g) || counting() || g.queue.length) return; if (team) return void team.ask(['w']); const b = callWave(g); if (b) tip(`Sent early: +${b} gold`); } $('bWave').onclick = send;
$('bFoes').onclick = () => { $('foeS').hidden = false; if (!$('foes').firstChild) foeGuide(); }; document.querySelectorAll('[data-shut]').forEach(b => b.onclick = () => { b.closest('.sheet').hidden = true; });
function foeIcon(cv, type) { const F = FOES[type], z = { landship: .34, airship: .36, train: .4, bomber: .6, tank: .72, plane: .85, cavalry: .85 }[type] || (F.wheels ? .85 : 1.02); cv.width = 128; cv.height = 116; const c = cv.getContext('2d'); c.scale(2 * z, 2 * z); drawFoe(c, { type, x: 32 / z + (type === 'train' ? 16 : type === 'bomber' || type === 'plane' ? 6 : 0), y: (F.fly ? 34 : type === 'cavalry' ? 46 : 43) / z, a: 0, id: 0, d: 0, hp: 1, max: 1, flash: 0, burnT: 0 }, 0, true); }
function foeGuide() { $('foes').innerHTML = Object.entries(FOES).map(([k, F]) => `<div><canvas data-f="${k}"></canvas><span><b>${F.name}</b><i>${(F.cost || 1) >= LIVES ? 'Costs every life' : `Costs ${F.cost || 1} ${(F.cost || 1) > 1 ? 'lives' : 'life'}`}.</i> ${F.note}</span></div>`).join(''); $('foes').querySelectorAll('canvas').forEach(c => foeIcon(c, c.dataset.f)); $('grounds').innerHTML = ['high', 'mud', 'front'].map(k => `<b>${GROUND[k].name}:</b> ${GROUND[k].hint}.`).join(' '); }

// ---------- setup ----------
function choices() {
  $('oMode').innerHTML = Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}" aria-pressed="${pick.mode === k}">${m.name}<span>${m.hint}</span></button>`).join('');
  $('oDiff').innerHTML = Object.entries(DIFFS).map(([k, d]) => `<button data-diff="${k}" aria-pressed="${pick.diff === k}">${d.name}<span>${d.hp === 1 ? 'Hard enough' : `Enemies have ${pc(d.hp - 1)} more health`}</span></button>`).join('');
  if (!$('oMap').firstChild) { $('oMap').innerHTML = MAPS.map((m, i) => `<button data-map="${i}"><canvas width="240" height="140"></canvas><i>${m.name}<span class="st">${m.elite ? 'Elite ' + '★'.repeat(m.elite) + '☆'.repeat(3 - m.elite) : '★'.repeat(m.stars) + '☆'.repeat(Math.max(0, 5 - m.stars))}</span></i></button>`).join(''); $('oMap').querySelectorAll('canvas').forEach((cv, i) => setTimeout(() => { const c = cv.getContext('2d'); c.drawImage(ground(240, i), 0, 0); c.scale(.25, .25); drawHQ(c, MAPS[i], null, 0); }, 30 + i * 20)); }
  $('oTeam').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!pick.co === (b.dataset.co === '1'))); $('oMap').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', pick.map === i)); $('mapNote').textContent = MAPS[pick.map].note + '.';
}
function setup(title = '', text = '') { head = [title, text]; close(); $('setup').hidden = false; sheet(); }
function sheet() { // the setup sheet, from the current state
  if ($('setup').hidden) return; choices(); $('lobby').hidden = !room; $('setFriends').hidden = !!room; $('setup').classList.toggle('room', !!room); if (room) return lobby();
  $('choose').hidden = false; $('roomNew').hidden = $('roomLeave').hidden = true; $('setT').textContent = head[0] || 'Choose your battle'; $('setP').textContent = head[1]; $('setX').textContent = 'Keep playing'; $('setX').hidden = ended(g) || !g.wave; $('setGo').textContent = ended(g) ? 'Go again' : 'Start'; $('setGo').disabled = false; $('setGo').removeAttribute('aria-pressed');
}
const samePick = q => pick.map === q.map && pick.mode === q.mode && pick.diff === q.diff && !!pick.co === !!q.co;
$('setup').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.map) pick.map = +d.map; else if (d.mode) pick.mode = d.mode; else if (d.diff) pick.diff = d.diff; else if (d.co) pick.co = d.co === '1'; else return; choices(); if (room) { room.choose(pick); store.set('pf-pick', pick); sheet(); } });
$('setX').onclick = () => { $('setup').hidden = true; }; $('bNew').onclick = () => setup();
$('setGo').onclick = () => {
  if (room) return roomGo(); const same = samePick(g) && ended(g); store.set('pf-pick', pick); g = newGame(pick.map, pick.mode, pick.diff);
  if (same) me.runs++; else { me = { best: 0, time: null, runs: 1 }; seen = new Set(); resetBots(); } setWatch(null); close(); intelKey = ''; $('setup').hidden = true; paused && $('bPause').click(); tip('Tap a pad to build. Send the first wave when you are ready.', 5);
};

// ---------- rooms: net.js does the talking, this part shows it ----------
const friends = new Map(); let raidAt = 0, armNew = 0, copyT = 0;
function enterRoom(code, create) {
  const old = ses.get(); saved = old && old.code === code ? old : null; myRace = null; friends.clear(); if (paused) $('bPause').click(); setWatch(null);
  room = new Net.Room(code, { create, name: store.get('pf-name') || '', id: saved && saved.id, back: saved && { pick: saved.pick, race: saved.race }, pick, onChange: onRoom, onNewId: () => { saved = null; myRace = null; team = null; }, onCo: m => { if (team && myRace === room.race) team.hear(m); }, snap: r => r === myRace && !team ? Net.packSnap(g, me) : null,
    onRaid: name => { if (myRace && !counting() && raid(g)) tip(`${name} sent a raid at you!`, 4); } });
  try { const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u); } catch {}
  $('roomName').value = room.name; tools(); setup();
}
function leaveRoom() {
  if (room) room.leave(); room = myRace = saved = team = null; friends.clear(); ses.set(null); try { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); } catch {}
  Object.assign(pick, store.get('pf-pick') || {}, { co: false }); fresh(); setWatch(null); resetBots(); tools(); setup();
}
function fresh(keep) { g = newGame(pick.map, pick.mode, pick.diff); g.co = !!pick.co; if (!keep) { me = { best: 0, time: null, runs: 1 }; seen = new Set(); } intelKey = ''; worth0 = 0; }
function onRoom() {
  if (room.status === 'in' && room.phase === 'race') {
    if (room.race !== myRace) {
      team = null; Object.assign(pick, room.pick); friends.clear(); setWatch(null); const was = saved && saved.race === room.race ? saved : null; saved = null;
      if (was && pick.co) { join(was.co || true); }
      else if (was) { myRace = room.race; restore(was); if (!ended(g)) { $('setup').hidden = true; tip('Welcome back. The race went on without you.', 4); } }
      else if (room.countdown || room.wasReady) join(); else { myRace = null; fresh(); if ($('setup').hidden) setup(); }
    }
  } else if (room.status === 'in') { saved = team = null; Object.assign(pick, room.pick); if (myRace || !samePick(g)) { myRace = null; fresh(); friends.clear(); setWatch(null); } if ($('setup').hidden) setup(); }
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
  if (who === room.id) return; const n = nameOf(who), s = k === 'b' ? `built a ${TOWERS[b].name.toLowerCase()}` : k === 'x' ? { rain: 'called in artillery', help: 'sent reinforcements', blow: 'blew the bridges' }[a] : k === 'w' ? `sent wave ${g.wave}` : k === 's' ? 'sold a tower' : k === 'j' ? 'joined the battle' : k === 'q' ? 'is gone. Their towers stay' : k === 'n' ? 'started a new battle' : ''; if (s) tip(`${n} ${s}.`, 2.5);
}
function advanceTeam(dt) {
  const ev = team.update(dt); if (team.hosting && !team.T) { try { team.load(team.back); } catch { team.start(pick, room.seats.map(s => s.id)); } team.sync(null); }
  if (team.stuck) tip('Catching up with your friends...', 1); if (!team.T) return;
  if (g !== team.T.g) { const was = g, sel = ui.sel && ui.sel.id, pad = ui.pad; g = team.T.g; if (sel != null) { ui.sel = g.towers.find(t => t.id === sel) || null; if (!ui.sel) close(); else ring(true); } else if (pad == null) ringKey = ''; intelKey = ''; if (ended(was) && !ended(g)) { me.runs++; seen = new Set(); $('setup').hidden = true; } else if (ended(g) && !ev.includes('over') && !ev.includes('won') && $('setup').hidden) finish(); }
  if (g.wave > me.best) me.best = g.wave; for (const k of ev) beep(k); if (g.log.length) { tip(newsOf(g.log.pop()), 2); g.log.length = 0; } if (ev.includes('over') || ev.includes('won')) finish();
}
const COLS = ['#d8432f', '#9a66c8', '#4a90d0', '#e8a02c'];
function squad() { // the race panel, as a list of teammates
  const ps = room.players().sort((a, b) => b.me - a.me); ui.own = {}; $('race').classList.add('co');
  rows.forEach((el, i) => { const p = ps[i]; el.hidden = !p; if (!p) return; ui.own[p.id] = COLS[i]; const n = g.towers.filter(t => t.owner === p.id).length, s = (c, v) => { const e = el.querySelector(c); if (e.textContent !== v) e.textContent = v; }; el.style.order = i; el.title = ''; el.classList.remove('low'); el.classList.toggle('out', p.gone); s('.name', p.me ? 'You' : p.name); s('.wv', p.gone ? '' : `${Math.floor(p.me ? g.gold : team.T && team.T.purse[p.id] || 0)} gold`); s('.news', p.gone ? 'Disconnected' : `${n} ${n === 1 ? 'tower' : 'towers'}`); });
}
function join(back) { myRace = room.race; fresh(); close(); $('setup').hidden = true; if (pick.co) joinTeam(back === true ? null : back); room.beat(); if (!room.countdown) tip(pick.co ? 'Joining the battle...' : 'Tap a pad to build. Send the first wave when you are ready.', 5); }
function again() { if (team) return void team.ask(['n']); fresh(true); me.runs++; setWatch(null); close(); $('setup').hidden = true; room.beat(); tip('Your best result still counts.', 4); }
function roomGo() {
  if (room.status === 'full' || room.status === 'failed') leaveRoom(); else if (room.phase === 'lobby') { if (room.isHost) room.start(); else room.setReady(!room.ready); }
  else if (!myRace) join(); else if (ended(g)) again(); else $('setup').hidden = true;
}
function lobby() {
  const r = room, inn = r.status === 'in' || r.status === 'lost', race = r.phase === 'race', host = r.isHost && inn, done = race && myRace && ended(g), ps = r.players(), wait = r.waitingFor, joining = r.status === 'connecting' || r.status === 'joining';
  $('setT').textContent = done && head[0] || { full: 'This room is full', failed: 'Could not connect' }[r.status] || `Room ${r.code}`; $('setP').textContent = done ? head[1] : '';
  $('roomNote').textContent = { connecting: 'Connecting...', joining: 'Looking for the room...', full: `Rooms hold ${Net.MAX} players. Ask your friends to start another one.`, failed: 'The online service did not answer. You can still play solo.', lost: 'Connection lost. Trying again.' + (race && myRace ? r.pick.co ? ' You will be put back in step with your friends.' : ' Your own game keeps running.' : '') }[r.status]
    || (race ? myRace ? '' : r.pick.co ? 'This battle is already running. You can jump in now.' : 'This race is already running. You can start now.' : host ? ps.length < 2 ? 'Send the link to your friends, then wait for them here.' : wait.length ? `Waiting for ${wait.join(', ')} to press ready.` : r.canStart ? 'Everyone is ready.' : 'Waiting for your friends to come back.' : r.ready ? 'Waiting for the host to start.' : 'Press ready when you are set. The host picks the battle.');
  $('roomLocal').hidden = Net.kind === 'online'; $('roomLocal').textContent = (Net.badKey ? 'The key in config.js is a secret key, so it was not used. ' : '') + 'Online play is not set up yet. For now this room only connects tabs in this browser, not other devices.';
  $('roomBox').hidden = !inn; $('choose').hidden = !(host && !race); $('roomPick').hidden = !inn || !$('choose').hidden; $('roomPick').textContent = `${r.pick.co ? 'Co-op' : 'Race'}: ${MAPS[r.pick.map].name}, ${MODES[r.pick.mode].name}, ${DIFFS[r.pick.diff].name}`;
  const ul = $('roomList'); while (ul.children.length < Net.MAX) { const li = document.createElement('li'); li.append(document.createElement('b'), document.createElement('span')); ul.append(li); }
  [...ul.children].forEach((li, i) => { const p = ps[i]; li.className = !p ? 'none' : p.gone ? 'gone' : p.ready || p.host ? 'ok' : ''; li.children[0].textContent = p ? p.name + (p.me ? ' (you)' : '') : 'Open seat'; li.children[1].textContent = !p ? '' : p.gone ? 'Disconnected' : [p.host && 'Host', race ? (p.me ? myRace : p.snap || r.pick.co) ? 'Playing' : 'Not started' : !p.host && (p.ready ? 'Ready' : 'Not ready')].filter(Boolean).join(', '); });
  const go = $('setGo'); go.textContent = joining ? 'Joining...' : !inn ? 'Play solo' : race ? !myRace ? r.pick.co ? 'Jump in' : 'Start now' : ended(g) ? 'Go again' : 'Back to the game' : host ? r.pick.co ? 'Start battle' : 'Start race' : r.ready ? 'Ready!' : 'Ready'; go.disabled = joining || (r.status === 'lost' && !(race && myRace)) || (inn && !race && host && !r.canStart);
  if (inn && !race && !host) go.setAttribute('aria-pressed', r.ready); else go.removeAttribute('aria-pressed');
  $('setX').hidden = !done || !!r.pick.co; $('setX').textContent = 'Watch the race'; $('roomLeave').hidden = !inn && !joining; $('roomNew').hidden = !(host && race); if (Date.now() - armNew > 4000) $('roomNew').textContent = r.pick.co ? 'New battle' : 'New race';
}
$('setFriends').onclick = () => { if (!Net.kind) { $('setP').textContent = 'Playing with friends does not work in this preview. Open the game at its own web address.'; return; } enterRoom(Net.newCode(), true); };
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
  if (!room || (room.status !== 'in' && room.status !== 'lost')) return; const v = { code: room.code, id: room.id, pick: [room.pick.map, room.pick.mode, room.pick.diff, room.pick.co ? 1 : 0], race: myRace };
  if (myRace && team) { v.co = team.T ? Coop.pack(team.T) : team.back; } else if (myRace) Object.assign(v, { at: Date.now(), me, ended: ended(g), won: !!g.won, wave: g.wave, cd: g.cd, run: { ...packRun(), gold: Math.max(0, g.gold - (midWave() ? Math.max(0, worth() - worth0) : 0)) } }); ses.set(v);
}
function restore(s) {
  loadRun(s.run); me = Object.assign({ best: 0, time: null, runs: 1 }, s.me); intelKey = ''; if (s.ended) { if (s.won) g.won = true; else { g.over = true; g.lives = 0; } g.wave = s.wave; if ($('setup').hidden) setup(); return; }
  Object.assign(g.cd, s.cd); if (g.wave) g.time += Math.max(0, Math.min(3600, (Date.now() - s.at) / 1000)); worth0 = worth();
}
addEventListener('pagehide', () => { if (room) { remember(); room.hide(); } }); addEventListener('pageshow', e => { if (e.persisted && room) location.reload(); });

// ---------- practice bots: they play the same game with the same rules ----------
const bots = ['Archie', 'Mabel', 'Stan'].map((name, i) => ({ name, plan: PLANS[i], i }));
function resetBots() { for (const b of bots) Object.assign(b, { g: newGame(pick.map, pick.mode, pick.diff), best: 0, time: null, runs: 1, wait: 0, news: 'Digging in', think: 0, acc: 0 }); }
resetBots();
const newsOf = l => l[2] || `Lost ${l[0]} ${l[0] > 1 ? 'lives' : 'life'} to ${/^[aeiou]/i.test(FOES[l[1]].name) ? 'an' : 'a'} ${FOES[l[1]].name.toLowerCase()}`;
function stepBots(dt) {
  if (!g.wave && !bots[0].g.wave) return;
  for (const b of bots) {
    if (ended(b.g)) { if (b.g.over && (b.wait -= dt) <= 0) { b.g = newGame(b.g.map, b.g.mode, b.g.diff); b.runs++; b.news = 'Starting over'; b.warm = 3; if (watch === b) close(); } continue; }
    b.warm = (b.warm ?? 1 + b.i * 1.5) - dt; b.acc += dt; while (b.acc >= 1 / 30) { step(b.g, 1 / 30); b.acc -= 1 / 30; }
    if ((b.think -= dt) <= 0) { b.think = .6; autoPlay(b.g, b.plan); if (!b.g.wave && b.warm <= 0) callWave(b.g); }
    if (b.g.log.length) { const l = b.g.log.pop(); b.news = newsOf(l); b.g.log.length = 0; b.newsT = 6; } else if ((b.newsT -= dt) <= 0) b.news = b.g.lives > b.g.max * .6 ? 'Holding the line' : b.g.lives > b.g.max * .3 ? 'Taking losses' : 'About to fall';
    if (b.g.wave > b.best) b.best = b.g.wave;
    if (b.g.ev.includes('over')) { b.wait = 8; b.news = `Fell on wave ${b.g.wave}. Restarting`; tip(`${b.name} fell on wave ${b.g.wave}.`, 4); } if (b.g.ev.includes('won')) { b.time = clockOf(b.g); b.news = 'Cleared all 10 waves'; tip(`${b.name} finished in ${mmss(b.time)}.`, 4); } b.g.ev.length = 0;
  }
}

// ---------- race panel ----------
const RAID = 40;
$('race').innerHTML = ['You', ...bots.map(b => b.name)].map((n, i) => `<div class="r panel${i ? '' : ' me'}"><span class="pos"></span><span class="name">${n}</span><span class="wv"></span><div class="hp"><i><u></u></i><b class="num"></b></div><canvas width="100" height="100" aria-hidden="true"></canvas><span class="news"></span>${i ? `<div class="act"><button data-w="${i - 1}">Watch</button><button data-t="${i - 1}">Raid ${RAID}</button></div>` : '<div class="act"></div>'}</div>`).join('');
const rows = [...$('race').children]; rows.forEach((el, i) => { const c = el.querySelector('canvas').getContext('2d'); c.scale(2, 2); c.translate(25, 25); drawFace(c, ['#c23b2c', '#8a5bb0', '#3f7fb8', '#d8922a'][i], i); }); let shown = bots; // who is in rows 2 to 4 right now
$('race').addEventListener('click', e => { if (team) return; const b = e.target.closest('button'); if (!b) { const o = shown[rows.indexOf(e.target.closest('.r')) - 1]; if (o) setWatch(watch === o ? null : o); return; } if (b.disabled) return; const o = shown[+(b.dataset.w || b.dataset.t)]; if (!o) return; if (b.dataset.w) setWatch(watch === o ? null : o); else if (g.gold >= RAID && (o.friend ? sendRaid(o) : raid(o.g))) { g.gold -= RAID; tip(`Raid sent to ${o.name}.`); } });
function sendRaid(o) { const t = performance.now(); if (o.gone || ended(o.g) || !o.g.wave || t - raidAt < 1000 || room.status !== 'in') return false; raidAt = t; room.raid(o.id); return true; }
function setWatch(o) { watch = o; close(); ui.spell = null; $('watchbar').hidden = !o; if (o) watchText(); }
function watchText() { set('watchT', watch.gone ? `${watch.name} is disconnected. This is their last board.` : `Watching ${watch.name}. Your own game is still running.`); }
$('unwatch').onclick = () => setWatch(null);
const hpCol = k => k > .6 ? '#5bb832' : k > .3 ? '#f09a1c' : '#e2342a';
function race() {
  if (team) return squad(); $('race').classList.remove('co'); ui.own = null;
  shown = rivals(); if (watch) { if (shown.includes(watch)) watchText(); else setWatch(null); }
  const all = [{ g, best: me.best, time: me.time, runs: me.runs, news: '' }, ...shown]; rows.forEach((el, i) => el.hidden = i >= all.length);
  const val = p => p.time != null ? 1e6 - p.time : p.best * 100 + (ended(p.g) || p.g.wave < p.best ? 0 : p.g.lives), order = all.map((_, i) => i).sort((a, b) => val(all[b]) - val(all[a]) || a - b), top = all[order[0]];
  all.forEach((p, i) => {
    const el = rows[i], place = order.indexOf(i), q = p.g, k = q.lives / q.max; el.style.order = place; el.classList.toggle('low', !!i && !q.over && k <= .3); el.classList.toggle('out', !!i && (q.over || !!p.gone));
    const s = (c, v) => { const e = el.querySelector(c); if (e.textContent !== v) e.textContent = v; }; s('.pos', ['1st', '2nd', '3rd', '4th'][place]); s('.wv', p.time != null ? mmss(p.time) : 'Wave ' + q.wave); s('.name', i ? p.name : 'You'); s('.hp .num', p.gone ? 'Disconnected' : q.over ? 'Out' : `${q.lives} / ${q.max}`);
    const u = el.querySelector('.hp u'); u.style.width = k * 100 + '%'; u.style.background = hpCol(k);
    let gap = p === top ? 'In the lead.' : top.time != null ? `Leader finished in ${mmss(top.time)}.` : top.best - p.best > 0 ? `${top.best - p.best} ${top.best - p.best > 1 ? 'waves' : 'wave'} behind.` : 'Level with the leader.'; if (all.every(o => !o.g.wave && !o.best)) gap = 'Waiting for the first wave.';
    s('.news', `Best wave ${p.best}${p.runs > 1 ? `, try ${p.runs}` : ''}`); el.title = i ? p.news : gap;
    el.querySelectorAll('[data-t]').forEach(b => b.disabled = ended(g) || ended(q) || !!p.gone || !q.wave || g.gold < RAID); el.querySelectorAll('[data-w]').forEach(b => { b.setAttribute('aria-pressed', watch === p); });
  });
}

// ---------- what is coming ----------
let intelKey = '';
function intel() {
  const now = g.queue.length > 0 || (g.foes.length > 0 && g.next == null), n = now ? g.wave : g.wave + 1, k = [g.map, n, now].join(); if (k === intelKey) return; intelKey = k; const goal = MODES[g.mode].goal; if (goal && n > goal) { $('intel').textContent = 'Last wave. Clear the road to win.'; return; }
  const c = {}; makeWave(n, MAPS[g.map].stars).forEach(q => c[q.type] = (c[q.type] || 0) + 1);
  $('intel').innerHTML = `<b>${now ? 'Attacking' : 'Next'}</b>` + Object.entries(c).map(([t, m]) => `<span title="${FOES[t].name}: ${FOES[t].note}"><canvas data-f="${t}"></canvas>${m} <s>${FOES[t].name}</s><em>-${FOES[t].cost || 1}♥</em></span>`).join(''); $('intel').querySelectorAll('canvas').forEach(cv => foeIcon(cv, cv.dataset.f));
  if (now) { const nw = Object.keys(c).filter(t => t !== 'infantry' && !seen.has(t)); Object.keys(c).forEach(t => seen.add(t)); if (nw.length) tip(`New enemy: ${FOES[nw[0]].name}. ${FOES[nw[0]].note}`, 5); else if (g.storm) tip('Blizzard! Towers see 20% less this wave.', 4); else if (g.gas) tip('Gas! Soldiers choke, and towers off high ground hit 30% weaker.', 4); else if (n === 1 && MAPS[g.map].elite) tip(MAPS[g.map].note + '.', 6); }
}

// ---------- loop ----------
const set = (id, v) => { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; };
let prev = performance.now(), acc = 0, raceT = 0;
function hud() {
  const k = g.lives / g.max, goal = MODES[g.mode].goal; set('hLives', `${g.lives} / ${g.max}`); $('hBar').style.width = k * 100 + '%'; $('hBar').style.background = hpCol(k); set('hGold', Math.floor(g.gold)); set('hWave', goal ? `${g.wave}/${goal}` : g.wave); $('hClock').hidden = !goal; if (goal) set('hTime', mmss(g.wave ? clockOf(g) : 0));
  const b = $('bWave'), done = goal && g.wave >= goal; set('bWave', !g.wave ? 'Send wave 1' : done ? 'Last wave' : g.queue.length ? `Wave ${g.wave} attacking` : `Send wave ${g.wave + 1}${bonusOf(g) ? `, +${bonusOf(g)} gold` : ''}${auto || room ? ` (${Math.ceil(g.next || 0)}s)` : ''}`); b.disabled = counting() || ended(g) || g.queue.length > 0 || !!done; if (room && myRace && ended(g)) { set('bWave', 'Go again'); b.disabled = false; }
  $('sBlow').hidden = !MAPS[g.map].blow; for (const [id, k2, m] of [['sRain', 'rain', 45], ['sHelp', 'help', 22], ['sBlow', 'blow', 60]]) { const e = $(id); e.querySelector('u').style.height = g.cd[k2] / m * 100 + '%'; e.disabled = ended(g) || g.cd[k2] > 0 || (k2 === 'blow' && g.gold < BLOW); e.setAttribute('aria-pressed', ui.spell === k2); }
}
let view = null, landKey = '';
function fit() { const e = $('mid'), w = Math.floor(Math.min(e.clientWidth, e.clientHeight * W / H)); if (w > 0 && w !== sw) { sw = w; stage.style.width = w + 'px'; stage.style.height = Math.round(w * H / W) + 'px'; ring(true); } }
// The board covers the whole window. The battlefield sits where the stage is, and the land runs on behind the panels.
function look() {
  const q = Math.min(2, devicePixelRatio || 1, 2400 / innerWidth, 2400 / innerHeight), b = stage.getBoundingClientRect(); view = { w: Math.round(innerWidth * q), h: Math.round(innerHeight * q), ox: Math.round(b.left * q), oy: Math.round(b.top * q), k: b.width * q / W };
  if (board.width !== view.w || board.height !== view.h) { board.width = view.w; board.height = view.h; } const map = (watch || { g }).g.map, k = [map, ...Object.values(view)].join(); if (k !== landKey) { landKey = k; paintLand(land, map, view); }
}
new ResizeObserver(fit).observe($('mid')); addEventListener('resize', fit);
function finish() {
  close(); ui.spell = null; setWatch(null); me.best = Math.max(me.best, g.wave); if (g.won) me.time = Math.min(me.time ?? 1e9, clockOf(g)); const r = bests[recKey()] || {}, was = r.wave || 0; r.wave = Math.max(was, g.wave); if (g.won) r.time = Math.min(r.time ?? 1e9, clockOf(g)); bests[recKey()] = r; store.set('pf-best', bests); race();
  setup(g.won ? `Cleared in ${mmss(clockOf(g))}` : `Headquarters fell on wave ${g.wave}`, `${g.co ? g.won ? 'Your team did it.' : 'Your team went down together.' : `You are ${rows[0].querySelector('.pos').textContent} in this race.`} ${g.won ? `Your best time here is ${mmss(r.time)}.` : g.wave > was && was ? 'That is a new personal best for this battle.' : `Your best here is wave ${r.wave}.`} ${g.co ? 'Anyone can press Go again to restart for the whole team.' : room ? 'Go again to beat it. Your best still counts.' : 'Go again to beat it, or pick another battle.'}`);
}
function advance(dt) { // move our own game on by dt seconds
  acc += dt; while (acc >= 1 / 60) { if (!auto && !room && g.next != null && g.next <= 1 / 30) g.next += 1 / 60; step(g, 1 / 60); acc -= 1 / 60; } if (!room) stepBots(dt); if (g.wave > me.best) me.best = g.wave; // auto start off: hold the countdown
  if (g.ev.includes('wave')) worth0 = worth(); for (const k of new Set(g.ev)) beep(k); if (g.log.length) { tip(newsOf(g.log.pop()), 2); g.log.length = 0; } const end = g.ev.includes('over') || g.ev.includes('won'); g.ev.length = 0; if (end) finish();
}
// In a room the race never stops: menus do not pause it, and a tab in the background catches up.
function pass(now) {
  const real = Math.max(0, (now - prev) / 1000), dt = Math.min(.1, real), busy = !$('setup').hidden; prev = Math.max(prev, now);
  if (room) { if (myRace && !counting()) { if (team) advanceTeam(Math.min(60, real)); else advance(Math.min(60, real)); } if (now - saveT > 2000) { saveT = now; remember(); } }
  else if (!paused && !(busy && !g.wave) && $('foeS').hidden && !(busy && !ended(g))) advance(dt);
  return dt;
}
setInterval(() => { if (room && document.hidden) pass(performance.now()); }, 500);
function frame(now) {
  const dt = pass(now), left = room && myRace ? Math.ceil(room.countdown / 1000) : 0; $('count').hidden = !left; if (left) set('count', left);
  if (ui.sel && !g.towers.includes(ui.sel)) close(); if (tipT > 0 && (tipT -= dt) <= 0) $('tip').textContent = '';
  look();
  const q = watch == null ? g : watch.g; if (watch && watch.friend) Net.moveView(q); drawGame(ctx, view.w, q, watch == null ? { ...ui, view } : { view }, still ? 0 : now / 1000);
  ring(); afford(); hud(); intel(); if ((raceT -= dt) <= 0) { raceT = .3; race(); } requestAnimationFrame(frame);
}

// ---------- keep the run when the page is updated ----------
const hot = window.claude && window.claude.hot;
function loadRun(d) { g = newGame(d.map, d.mode, d.diff); Object.assign(g, { wave: d.wave, gold: d.gold, lives: d.lives, kills: d.kills, time: d.time, t0: d.t0 }); if (d.wave) g.next = 10; d.towers.filter(t => MAPS[d.map].pads[t[0]]).forEach(t => addTower(g, ...t)); }
const packRun = () => ({ v: 4, map: g.map, mode: g.mode, diff: g.diff, wave: Math.max(0, g.wave - (g.queue.length || g.foes.length ? 1 : 0)), gold: g.gold, lives: g.lives, kills: g.kills, time: g.time, t0: g.t0, me, towers: g.towers.map(t => [t.pad, t.kind, t.lv, t.br, t.spent, t.ab]) });
function boot(d) {
  const code = Net.cleanCode(new URLSearchParams(location.search).get('room')), inRoom = code && Net.kind;
  if (!inRoom && d && d.v === 4 && MAPS[d.map]) { Object.assign(pick, { map: d.map, mode: d.mode, diff: d.diff }); resetBots(); loadRun(d); me = d.me; }
  pick.co = false; fit(); tools(); pick.co = false; if (inRoom) enterRoom(code); else if (!g.wave) setup('', code ? 'Rooms do not work in this preview. Open the link in its own tab.' : ''); else $('setup').hidden = true; requestAnimationFrame(frame);
}
if (hot && hot.snapshot) hot.snapshot(() => ended(g) || team ? {} : packRun());
hot && hot.ready ? hot.ready(boot) : boot({});
}
