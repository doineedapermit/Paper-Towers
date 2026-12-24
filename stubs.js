// STUBS. Delete this file and its script tag once maps.js, sim.js and coop.js bring the real versions.
// Every stub steps aside when the real thing exists, so nothing is ever defined twice.
if (typeof sizeOf === 'undefined') globalThis.sizeOf = m => ({ w: m.w || W, h: m.h || H });
if (typeof CHAPTERS === 'undefined') globalThis.CHAPTERS = [{ id: 'front', name: 'The Western Front', sub: 'Eight battles to hold the line' }];
if (!MODES.campaign) { const rest = Object.entries(MODES); for (const [k] of rest) delete MODES[k]; MODES.campaign = { name: 'Campaign', hint: 'Hold the headquarters until the last wave is beaten.', campaign: true }; for (const [k, m] of rest) MODES[k] = m; }
if (typeof goalOf === 'undefined') globalThis.goalOf = g => MODES[g.mode].campaign ? MAPS[g.map].goal || 10 : MODES[g.mode].goal;
if (typeof medals === 'undefined') globalThis.medals = g => !g.won ? 0 : g.lives >= 9 ? 3 : g.lives >= 5 ? 2 : 1;
if (typeof waveOf === 'undefined') globalThis.waveOf = (g, n) => makeWave(n, MAPS[g.map].stars);
if (typeof trickOf === 'undefined') globalThis.trickOf = g => MAPS[g.map].blow ? { name: 'Blow bridges', hint: 'Nothing crosses the river for 6 seconds.', cost: BLOW, cd: 60, left: g.cd.blow || 0, done: false } : null;
if (typeof padShut === 'undefined') globalThis.padShut = () => '';
if (typeof rallyReach === 'undefined') globalThis.rallyReach = t => 150 * (t.rm || 1);
if (typeof rally === 'undefined') {
  globalThis.rally = (g, t, x, y) => {
    let b = null, bd = 60; for (const r of MAPS[g.map].paths) for (const p of r.pts) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd && Math.hypot(p.x - t.x, p.y - t.y) <= rallyReach(t)) { bd = d; b = p; } } if (!b) return false;
    t.post = { x: b.x, y: b.y }; for (const u of g.units) if (u.tower === t) { u.hx += b.x - (t.postX ?? postFor(g, t).x); u.hy += b.y - (t.postY ?? postFor(g, t).y); } t.postX = b.x; t.postY = b.y; return true;
  };
  const plain = drawGame; drawGame = (c, px, g, ui, t) => { plain(c, px, g, ui, t); const o = ui.rally; if (o) { c.beginPath(); c.arc(o.x, o.y, rallyReach(o), 0, TAU); c.fillStyle = 'rgba(236,227,204,.12)'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ece3cc'; c.setLineDash([8, 6]); c.stroke(); c.setLineDash([]); } };
}
