// Three players whose results follow them to any device. There are no passwords: whoever has the link can pick a name.
// Results are always kept on the device first, then merged with the online copy (accounts.sql). Merging only ever keeps the better result.
const Accounts = (() => {
  // On GitHub Pages (where Flash shows the game) everybody is a guest: strangers must not see or change the three players' results.
  const OPEN = location.hostname.endsWith('.github.io');
  const NAMES = OPEN ? [] : ['Ivan', 'Alex', 'Nikolai'], TEST = 'Max', /* everything open, for trying things out. His results stay on the device */ FIELDS = { wave: 9999, medals: 3, time: 999999 };
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const keyOf = n => n ? 'pf-best.' + n : 'pf-best'; // a guest keeps the results that were on the device before accounts came
  function merge(a, b) {
    const out = {}; for (const src of [a, b]) for (const [k, v] of Object.entries(src || {})) { if (!v || typeof v !== 'object') continue; const o = out[k] = out[k] || {}; for (const f in FIELDS) { const n = v[f]; if (typeof n !== 'number' || !(n >= 0 && n <= FIELDS[f])) continue; if (o[f] == null || (f === 'time' ? n < o[f] : n > o[f])) o[f] = n; } }
    return out;
  }
  const same = (a, b) => { const s = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k].wave, o[k].medals, o[k].time])); return s(a) === s(b); };
  const online = !OPEN && typeof ONLINE !== 'undefined' && !!(ONLINE.url && ONLINE.key);
  async function ask(path, body) {
    const r = await fetch(ONLINE.url + '/rest/v1/' + path, { method: body ? 'POST' : 'GET', headers: { apikey: ONLINE.key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined });
    if (!r.ok) throw new Error('results: ' + r.status); return r.json();
  }
  let who = get('pf-who'), state = 'wait', busy = null, again = false, tell = () => {}; if (who !== '' && who !== TEST && !NAMES.includes(who)) who = null; if (OPEN) who = '';
  const bests = n => merge(get(keyOf(n ?? who)), {});
  // state: 'wait' not tried yet, 'saved' online copy is up to date, 'local' only on this device for now
  function sync() {
    if (!who || who === TEST || !online) { state = 'local'; return Promise.resolve(); } if (busy) { again = true; return busy; }
    const me = who; return busy = ask('rpc/pt_save', { who: me, runs: bests(me) }).then(d => { const was = bests(me), now = merge(was, d); set(keyOf(me), now); if (who === me) { state = 'saved'; tell(!same(was, now)); } }, () => { if (who === me) { state = 'local'; tell(false); } }).then(() => { busy = null; if (again) { again = false; return sync(); } });
  }
  addEventListener('online', sync); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  return {
    OPEN, NAMES, TEST, merge, online, get who() { return who; }, get state() { return state; }, bests: () => bests(), of: n => bests(n), watch(f) { tell = f; }, sync,
    save(all) { set(keyOf(who), merge(bests(), all)); if (who) state = 'wait'; sync(); },
    // the first account picked on a device takes over what was already won there
    choose(n) { who = n === TEST || NAMES.includes(n) ? n : ''; set('pf-who', who); if (who && who !== TEST) { const old = get('pf-best'); if (old && Object.keys(old).length) { set(keyOf(who), merge(bests(), old)); try { localStorage.removeItem('pf-best'); } catch {} } } state = 'wait'; return sync(); },
    async peek() { if (!online) return false; try { for (const r of await ask('pt_players?select=name,bests')) if (NAMES.includes(r.name)) set(keyOf(r.name), merge(bests(r.name), r.bests)); return true; } catch { return false; } },
  };
})();
