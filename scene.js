// The battle in 3D: when its code and its maps are loaded, how much this device can draw, and the way back to the flat map if 3D fails.
// main.js asks Scene.look(map) every frame: 'flat' (draw the 2D map), 'wait' (the curtain is down) or 'deep' (call Scene.draw).
const Scene = (() => {
const $ = id => document.getElementById(id), LEVELS = { auto: ['Automatic', 'Raises and lowers the detail to keep it smooth'], high: ['High', 'Every detail. Stays on High, never lowered for you'], medium: ['Medium', 'A good picture on most computers and newer phones'], low: ['Low', 'Less detail, runs faster'], flat: ['Simple 2D', 'The drawn map. Runs on anything'] };
const get = () => { try { return JSON.parse(localStorage.getItem('pf-gfx')) || {}; } catch { return {}; } }, saved = get(), save = () => { try { localStorage.setItem('pf-gfx', JSON.stringify(saved)); } catch {} };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
// what Automatic may choose from, best first: the level of detail and how finely it is drawn
const RUNGS = [['high', 1], ['high', .8], ['medium', 1], ['medium', .8], ['low', 1], ['low', .75], ['low', .55], ['low', .42]];
let pick = LEVELS[saved.pick] ? saved.pick : 'auto', rung = pick === 'auto' && saved.rung >= 0 && saved.rung < RUNGS.length ? saved.rung : -1;
let V = null, over = null, canvas = null, code = null, job = null, map = -1, want = -1, dead = false, meanwhile = false, lost = 0, since = 0, key = null, word = '', W = 0, H = 0, step = ['Unpacking the maps', 0];

// ---------- can this device do it at all? ----------
let able = null, soft = false, weak = touch || Math.min(innerWidth, innerHeight) < 520 || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
function probe() { // asks once, with a tiny canvas
  if (able != null) return able; able = false; try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); if (/intel(?!.*(arc|iris))|mali|adreno|powervr|videocore|radeon.*(r[2-7] |vega [38])|geforce (gt |[4-9]\d\dm)/i.test(n)) weak = true; soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(n); able = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } } catch {}
  if (rung < 0) rung = weak ? 4 : 1; // a weak device starts on the fast level and climbs when there is time to spare
  return able;
}
const flat = () => pick === 'flat' || dead || !probe() || (pick === 'auto' && soft);
function giveUp(why) { if (dead) return; dead = true; word = why; drop(); }
// said once, the first time a battle opens on a device that cannot do better
function first() { if (pick === 'flat' || dead || saved.told || !flat()) return; saved.told = 1; save(); word = able ? 'This device has no graphics card to draw 3D with, so battles use the simple 2D map.' : 'This browser cannot show 3D, so battles use the simple 2D map.'; }

// ---------- loading ----------
const rest = () => new Promise(r => setTimeout(r));
function fetchCode() { // the files are listed in index.html, in order
  if (code) return code; const list = [...document.querySelectorAll('link.art')].map(l => l.href); let n = 0;
  return code = Promise.all(list.map(src => new Promise((ok, no) => { const s = document.createElement('script'); s.async = false; s.src = src; s.onload = () => { n++; tell('Unpacking the maps', n / list.length * .12); ok(); }; s.onerror = () => { s.remove(); no(new Error('could not load ' + src)); }; document.head.append(s); }))).catch(e => { code = null; throw e; });
}
function tell(s, k) { step = [s, k]; }
const level = () => pick === 'auto' ? RUNGS[Math.max(0, rung)] : [pick, 1];
function open() { // a new canvas each time: one whose graphics were lost is not used again
  const c = document.createElement('canvas'); c.id = 'scene'; c.setAttribute('aria-hidden', 'true'); c.hidden = true; if (canvas) canvas.replaceWith(c); else $('land').after(c); canvas = c;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (canvas === c && V) onLost(); });
  V = new ART.View(c, { quality: level()[0], still }); W = H = 0; over = new ART.Over(V); map = -1;
}
function drop() { const v = V; V = null; key = null; map = want = -1; job = null; if (canvas) canvas.hidden = true; if (v) { try { v.dispose(); v.gl.forceContextLoss(); } catch {} } }
function need(i) { // start showing map i, if that is not under way already
  if (want === i) return job; want = i; since = performance.now(); const mine = job = (async () => {
    try {
      for (let n = 0; ; n++) try { await fetchCode(); break; } catch (e) { if (n > 1) throw e; await new Promise(r => setTimeout(r, 900)); }
      if (job !== mine) return; if (!V) { open(); await rest(); } if (job !== mine) return; map = -1; size(); const v = V;
      if (await v.load(i, (s, k) => { if (job === mine) tell(s, .12 + k * .88); }) && job === mine && v === V) { map = i; key = null; meter.wait(); }
    } catch (e) { if (job === mine) { console.warn('3D:', e); giveUp(window.ART ? 'The 3D picture could not start here, so the battle uses the simple 2D map.' : 'The 3D picture could not be loaded, so the battle uses the simple 2D map.'); } }
  })(); return job;
}
// Graphics can vanish (a sleeping laptop, a busy phone). The flat map takes over at once, and 3D is built again behind it.
function onLost() { lost++; const v = V; V = null; key = null; map = want = -1; job = null; canvas.hidden = true; try { v.job++; v.gl.dispose(); } catch {} meanwhile = true; if (lost > 2) { dead = true; word = 'The graphics card keeps stopping, so the battle goes on in simple 2D.'; } else back = performance.now() + 1500 * lost; }
let back = 0;

// ---------- what main.js asks for ----------
function look(i) {
  if (flat()) { first(); if (V || job) drop(); return hide('flat'); } const now = performance.now(); if (now < back) return hide('flat');
  if (!(map === i && V && V.ready)) { need(i); if (dead) return hide('flat'); if (meanwhile) return hide('flat'); $('veil').hidden = false; $('veil').classList.remove('off'); $('veilName').textContent = MAPS[i].name; $('veilStep').textContent = step[0]; $('veilBar').style.transform = `scaleX(${step[1].toFixed(3)})`; $('veilSkip').hidden = now - since < 5000; canvas && (canvas.hidden = true); return 'wait'; }
  meanwhile = false; if (canvas.hidden) canvas.hidden = false; $('land').hidden = true; if (!$('veil').hidden && !$('veil').classList.contains('off')) { $('veil').classList.add('off'); setTimeout(() => { if ($('veil').classList.contains('off')) $('veil').hidden = true; }, still ? 0 : 600); } return 'deep';
}
function hide(s) { if (canvas && !canvas.hidden) canvas.hidden = true; $('land').hidden = false; if (!$('veil').hidden) { $('veil').hidden = true; } return s; }
function size() { const w = innerWidth, h = innerHeight, [q, k] = level(); if (!V) return; if (V.qName !== q) { V.quality(q); W = 0; } if (w === W && h === H && V.scale === k) return; W = w; H = h; V.size(w, h, k); }
// q: the battle to show, who: whose it is (a new owner starts afresh), run: seconds since the last picture, 0 when nothing moves
let sig = '';
function draw(c, q, ui, who, cam, run, real) {
  size(); if (key !== who || real > 1) { key = who; V.reset(); sig = ''; }
  const r = V.rig; r.x = cam.x; r.z = cam.y; r.d = cam.d; r.p = cam.p; r.y = r.h = 0; const C = V.center || (V.center = [0, 0]); C[0] = cam.cx; C[1] = cam.cy; V.focus = 1 - cam.cy / H; V.focusW = cam.sh / 2 / H + .07; V.blur = .6;
  const now = run > 0 ? '' : [cam.x, cam.y, cam.d, cam.p, cam.cx, cam.cy, W, H, V.scale, V.qName, ui.pad, ui.hover, ui.r, ui.spell, ui.sel && ui.sel.id + '.' + ui.sel.lv, !!ui.boost, ui.boost && ui.boost.buff, ui.rally && ui.rally.id, ui.mouse && ui.mouse.x, ui.mouse && ui.mouse.y, q.gold | 0, q.towers.length].join(); if (now && now === sig) { meter.wait(); return; } sig = now; // a paused battle is not painted again and again
  try { V.live = run > 0; V.follow(q, Math.min(.1, run)); V.draw(); over.draw(c, q, ui, still ? 0 : V.time); } catch (e) { console.warn('3D:', e); return giveUp('The 3D picture stopped, so the battle goes on in simple 2D.'); } if (run > 0) meter.tick(real * 1000); else meter.wait();
}

// ---------- Automatic: measure real frames and step down, or once up again ----------
const meter = { l: new Float32Array(48), n: 0, sum: 0, skip: 1200, last: 0, bad: 0, good: 0, from: 0, capped: false, tried: false, slow: 0,
  wait() { this.n = this.sum = 0; this.skip = Math.max(this.skip, 700); },
  tick(ms) { // looks at about a second at a time, and at less detail when even that is only a few pictures
    if (pick !== 'auto' || document.hidden) return; if (this.skip > 0) { this.skip -= Math.min(ms, 250); return; } const hitch = ms > 300 && this.last < 150; this.last = ms; if (hitch) return; this.l[this.n++] = Math.min(ms, 999); this.sum += ms; if (this.n < 48 && !(this.sum > 2200 && this.n > 4)) return; const N = this.n; this.n = this.sum = 0; const l = this.l.subarray(0, N).sort(), mid = l[N >> 1], most = l[Math.min(N - 1, N * .85 | 0)], limit = this.capped ? 45 : 23;
    if (this.from) { if (Math.abs(mid - 33.3) < 1.2 && Math.abs(this.from - 33.3) < 1.2 && most < 37) { this.capped = true; this.set(rung - 1); this.from = 0; return; } this.from = 0; } // less work changed nothing: this device shows 30 pictures a second on purpose
    if (mid > limit) { this.good = 0; if (++this.bad >= (mid > 40 ? 1 : 2)) { this.bad = 0; if (rung < RUNGS.length - 1) { this.from = mid; if (this.tried) this.stay = true; this.set(rung + (mid > 90 ? 3 : mid > 48 ? 2 : 1)); } else if (mid > 38) { if (++this.slow >= (mid > 150 ? 2 : 4)) giveUp('3D is too slow on this device, so the battle goes on in simple 2D.'); else this.bad = 1; } } }
    else { this.bad = this.slow = 0; if (rung && !this.stay && !this.capped && most < 18.5 && ++this.good >= (this.tried ? 30 : 10)) { this.good = 0; this.tried = true; this.set(rung - 1); } }
  },
  set(n) { rung = Math.max(0, Math.min(RUNGS.length - 1, n)); this.skip = 900; this.n = this.sum = 0; saved.rung = rung; save(); } };

function choose(k) { if (!LEVELS[k]) return; pick = saved.pick = k; saved.told = 1; save(); meter.bad = meter.good = meter.slow = 0; meter.capped = meter.tried = meter.stay = false; meter.wait(); if (k !== 'flat') { dead = false; lost = 0; if (!able) { able = null; probe(); } if (!able) word = 'This browser cannot show 3D, so battles use the simple 2D map.'; else if (k === 'auto' && soft) word = 'This device has no graphics card to draw 3D with, so battles use the simple 2D map.'; meanwhile = !V; } }
$('veilSkip').onclick = () => { meanwhile = true; };
return {
  LEVELS, look, draw, choose, get pick() { return pick; }, get flat() { return flat(); }, get level() { return level(); }, get view() { return V; }, get over() { return over; }, get map() { return map; }, meter, get lost() { return lost; }, get busy() { return !$('veil').hidden && !$('veil').classList.contains('off'); },
  // load ahead of time, while a menu is open
  warm(i) { if (!flat() && !(navigator.connection && navigator.connection.saveData)) return i == null ? fetchCode().catch(() => {}) : need(i); },
  word() { const w = word; word = ''; return w; }, drop,
};
})();
