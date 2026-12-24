// Paper Front rules. No drawing, no network, no DOM: the same file can run in a browser or a server.
const W = 960, H = 560, LIVES = 10, TAU = Math.PI * 2;

// ---------- maps: fixed roads, like Kingdom Rush ----------
function curve(knots) { // a smooth line through the points
  const pts = [], k = i => knots[Math.max(0, Math.min(knots.length - 1, i))]; let len = 0;
  for (let i = 0; i < knots.length - 1; i++) for (let s = 0; s < 20; s++) {
    const t = s / 20, a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2), f = j => .5 * (2*b[j] + (c[j]-a[j])*t + (2*a[j]-5*b[j]+4*c[j]-d[j])*t*t + (3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);
    const x = f(0), y = f(1), p = pts[pts.length - 1]; if (p) len += Math.hypot(x - p.x, y - p.y); pts.push({ x, y, d: len });
  }
  return { pts, len };
}
const MAPS = [
  { id: 'poppy', name: 'Poppy Fields', stars: 1, note: 'One road that splits in two', gold: 280, hp: 1, grow: 1.12, hq: [890, 400], sky: [-40, 330],
    roads: (() => { const a = [[-40, 105], [100, 105], [190, 170], [165, 290], [105, 385], [170, 475], [300, 480]], z = [[770, 290], [795, 385], [868, 402]]; return [[...a, [385, 415], [395, 310], [335, 220], [385, 115], [515, 80], [640, 115], [695, 215], ...z], [...a, [430, 500], [560, 498], [650, 430], [560, 345], [585, 255], [695, 240], ...z]]; })(), pads: [] },
  { id: 'bridge', name: 'Twin Bridges', stars: 2, note: 'Two roads, one river. You can blow the bridges', blow: true, gold: 330, hp: .9, grow: 1.125, hq: [890, 425], sky: [-40, 280], river: [[500, -30], [470, 90], [505, 210], [470, 320], [500, 440], [475, 600]],
    roads: [[[-40, 80], [130, 80], [250, 120], [330, 215], [420, 165], [560, 155], [655, 85], [775, 125], [785, 235], [705, 310], [765, 405], [868, 427]], [[-40, 480], [100, 480], [165, 385], [95, 285], [190, 225], [285, 325], [330, 450], [430, 478], [565, 465], [640, 395], [705, 310], [765, 405], [868, 427]]], pads: [] },
  { id: 'ridge', name: 'Winter Ridge', stars: 3, note: 'Attacked from both sides. Every third wave, a blizzard cuts tower range', storm: true, gold: 420, hp: .73, grow: 1.125, hq: [480, 300], sky: [1000, 60], via: [[720, 190], [430, 40], [130, 230]],
    roads: [[[-40, 80], [150, 85], [300, 60], [470, 95], [640, 65], [800, 100], [870, 220], [780, 310], [860, 430], [740, 500], [600, 470], [560, 375], [505, 318]], [[-40, 500], [130, 500], [280, 510], [385, 455], [300, 375], [150, 395], [85, 290], [160, 195], [300, 190], [370, 270], [455, 312]]], pads: [] },
  { id: 'night', name: 'Night Raid', stars: 4, note: 'Roads that cross. Towers see less in the dark unless a command post lights them', dark: true, gold: 420, hp: .72, grow: 1.14, hq: [890, 205], sky: [-40, 300],
    roads: [[[-40, 120], [110, 115], [235, 190], [355, 330], [500, 425], [655, 440], [765, 365], [705, 255], [785, 175], [868, 207]], [[-40, 455], [110, 455], [235, 375], [355, 220], [475, 110], [610, 120], [705, 255], [785, 175], [868, 207]]], pads: [] },
  { id: 'salient', name: 'The Salient', stars: 5, note: 'Three roads at once and no shared ground', gold: 540, hp: .62, blitz: .86, grow: 1.165, hq: [480, 485], sky: [-40, 40],
    roads: [[[-40, 250], [95, 250], [180, 130], [295, 105], [330, 225], [240, 335], [300, 450], [452, 485]], [[1000, 250], [865, 250], [780, 130], [665, 105], [630, 225], [720, 335], [660, 450], [508, 485]], [[480, -40], [480, 60], [520, 150], [440, 240], [520, 330], [482, 440]]], pads: [] },
  // elite maps: each breaks a habit the first five teach
  { id: 'gas', name: 'Gas Valley', stars: 6, elite: 1, note: 'Every second wave rolls in with gas. Soldiers choke and only high ground fights at full strength', gas: true, gold: 520, hp: .68, grow: 1.16, hq: [78, 305], sky: [1000, 300],
    roads: [[[1000, 90], [850, 85], [750, 170], [620, 110], [480, 80], [345, 125], [320, 235], [215, 305], [100, 308]], [[1000, 470], [870, 475], [790, 370], [660, 330], [560, 420], [420, 480], [280, 470], [205, 395], [215, 305], [100, 308]]], pads: [] },
  { id: 'rail', name: 'Iron Line', stars: 7, elite: 2, note: 'Everything on wheels takes the railway straight to your door. Everyone else walks around', rail: true, gold: 600, hp: .66, grow: 1.165, hq: [890, 300], sky: [-40, 200],
    roads: [[[-40, 290], [300, 290], [600, 290], [868, 302]], [[-40, 90], [120, 90], [230, 160], [330, 90], [470, 80], [560, 165], [680, 90], [790, 115], [800, 220], [868, 302]], [[-40, 490], [130, 490], [230, 415], [350, 485], [500, 490], [600, 410], [715, 480], [800, 430], [805, 350], [868, 302]]], pads: [] },
  { id: 'noman', name: "No Man's Land", stars: 8, elite: 3, note: 'Four roads and constant shelling. Every 12 seconds, two of your towers are knocked out', shelled: true, gold: 720, hp: .6, blitz: .64, grow: 1.17, hq: [480, 310], sky: [-40, 270], via: [[250, 20], [700, 20], [640, 230]],
    roads: [[[-40, 90], [130, 80], [290, 70], [350, 160], [250, 230], [330, 300], [455, 318]], [[1000, 90], [830, 80], [670, 70], [610, 160], [710, 230], [630, 300], [505, 318]], [[-40, 440], [90, 440], [190, 385], [265, 480], [400, 490], [415, 400], [470, 330]], [[1000, 440], [870, 440], [770, 385], [695, 480], [560, 490], [545, 400], [490, 330]]], pads: [] },
];
MAPS[0].pads = [[670,340],[220,400],[110,220],[830,280],[740,410],[250,200],[320,400],[760,200],[610,180],[480,420],[70,320],[240,300],[80,470],[170,70],[830,460]];
MAPS[1].pads = [[790,330],[700,430],[210,330],[690,210],[220,170],[610,340],[50,370],[790,480],[120,160],[330,280],[250,420],[330,120],[380,400],[420,230],[550,90]];
MAPS[2].pads = [[260,450],[180,280],[450,390],[330,310],[290,120],[740,400],[400,190],[760,170],[80,430],[120,150],[860,320],[620,370],[520,460],[50,220],[420,510]];
MAPS[3].pads = [[790,280],[730,140],[660,320],[230,280],[390,270],[610,220],[310,180],[310,380],[520,160],[70,170],[70,400],[570,380],[160,210],[160,360],[750,460]];
MAPS[4].pads = [[220,200],[740,200],[550,210],[400,140],[600,360],[570,90],[380,260],[430,360],[320,360],[180,290],[780,290],[60,180],[900,180],[170,70],[220,450]];
MAPS[5].pads = [[270,360],[210,240],[150,410],[710,410],[450,150],[720,100],[910,400],[700,260],[480,400],[910,160],[290,100],[590,160],[370,420],[370,270],[580,310]];
MAPS[6].pads = [[730,360],[710,210],[860,380],[400,160],[250,490],[490,400],[140,180],[620,490],[580,60],[90,370],[870,160],[550,230],[340,370],[270,210],[610,350]];
MAPS[7].pads = [[470,420],[620,380],[340,380],[230,150],[730,150],[370,250],[590,250],[120,490],[840,490],[190,320],[770,320],[50,360],[910,360],[50,150],[910,150]];
for (const m of MAPS) { m.paths = m.roads.map(curve); m.air = curve([m.sky, ...(m.via || [[(m.sky[0] + m.hq[0]) / 2, (m.sky[1] + m.hq[1]) / 2 - 70]]), [m.hq[0], m.hq[1] - 30]]); }
// ---------- modes and difficulty ----------
const MODES = {
  endless: { name: 'Last stand', hint: 'Endless waves. Whoever gets furthest wins.' },
  speed: { name: 'Blitz', hint: 'Clear 10 rushed waves of tougher enemies, fastest. Every life lost adds 10 seconds.', goal: 10, hp: 1.4, gap: 14 },
  chest: { name: 'War chest', hint: 'All your gold up front and none after. Get furthest.' },
  iron: { name: 'One life', hint: 'One leak and it is over. Get furthest.' },
};
const DIFFS = { regular: { name: 'Regular', hp: 1 }, veteran: { name: 'Veteran', hp: 1.25 }, brutal: { name: 'Brutal', hp: 1.55 } };
// ---------- ground: some pads are better and worse at the same time ----------
const GROUND = {
  high: { name: 'High ground', hint: '20% more range, but costs 40% more to build', cost: 1.4, range: 1.2, pow: 1 },
  mud: { name: 'Mud', hint: '35% cheaper to build, but 20% weaker', cost: .65, range: 1, pow: .8 },
  front: { name: 'Exposed', hint: '30% stronger, but shelled out of action for 3s in every 14', cost: 1, range: 1, pow: 1.3 },
  flat: { name: 'Flat ground', hint: '', cost: 1, range: 1, pow: 1 },
};
for (const m of MAPS) { // pads in order of how much road they cover; the best spots come with a catch
  const pts = m.paths.flatMap(r => r.pts.filter((_, i) => i % 3 === 0).map(p => ({ p, n: 0 }))), rest = m.pads.map((_, i) => i); m.rank = [];
  while (rest.length) { let b = rest[0], bs = -1; for (const i of rest) { let s = 0; for (const q of pts) if (Math.hypot(q.p.x - m.pads[i][0], q.p.y - m.pads[i][1]) < 130) s += Math.pow(.6, q.n); if (s > bs) { bs = s; b = i; } } for (const q of pts) if (Math.hypot(q.p.x - m.pads[b][0], q.p.y - m.pads[b][1]) < 130) q.n++; rest.splice(rest.indexOf(b), 1); m.rank.push(b); }
  m.ground = m.pads.map(() => 'flat'); [[0, 'front'], [2, 'mud'], [4, 'high'], [5, 'mud'], [7, 'front'], [9, 'high'], [11, 'high'], [12, 'mud']].forEach(([k, v]) => { if (m.rank[k] != null) m.ground[m.rank[k]] = v; });
  if (m.river) { const v = curve(m.river).pts; for (const r of m.paths) { const on = r.pts.filter(q => v.some(o => Math.hypot(o.x - q.x, o.y - q.y) < 46)); r.span = [on[0].d, on[on.length - 1].d]; } }
}
function pointAt(r, d) {
  const P = r.pts; if (d <= 0) return { x: P[0].x + Math.sign(P[1].x - P[0].x) * d, y: P[0].y, a: P[1].x < P[0].x ? Math.PI : 0 };
  let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].d <= d) lo = m; else hi = m; }
  const p = P[lo], q = P[hi], t = Math.min(1, (d - p.d) / (q.d - p.d || 1)); return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, a: Math.atan2(q.y - p.y, q.x - p.x) };
}

// ---------- towers ----------
// Three levels, then one of two specialties. Each specialty has two abilities with three ranks.
const ab = (k, name, hint, v, cost, f) => ({ k, name, hint, v, cost: [.6, .8, 1.1].map(k => Math.round(cost * k / 5) * 5), f: f || (x => x) });
const pc = x => Math.round(x * 100) + '%', sec = x => x + 's';
const TOWERS = {
  mg: { name: 'Machine gun', role: 'Fast fire', cost: 70, color: '#d3402f', hint: 'Rapid bullets at ground and air. Great against infantry, but armor stops half of them.',
    lv: [ { dmg: 4.8, rate: .28, range: 135 }, { up: 75, dmg: 8, rate: .26, range: 142 }, { up: 120, dmg: 13.5, rate: .24, range: 150 } ],
    br: [ { name: 'Twin guns', hint: 'Two barrels, almost double the fire', up: 210, dmg: 17, rate: .14, range: 155, ab: [ab('burn', 'Tracer rounds', 'Bullets set enemies on fire', [12, 24, 40], 110, x => x + ' burn a second'), ab('slowhit', 'Suppressing fire', 'Hits slow the target', [.2, .32, .45], 100, pc)] },
          { name: 'Armor piercer', hint: 'Bullets ignore armor', up: 220, dmg: 24, rate: .24, range: 165, pierce: 1, ab: [ab('shred', 'Shredder', 'Every hit strips armor for good. Stripped bare, they take up to 30% more damage', [.03, .06, .1], 110, pc), ab('ric', 'Ricochet', 'Bullets bounce to more enemies', [1, 2, 3], 130, x => '+' + x)] } ] },
  gun: { name: 'Field gun', role: 'Anti-armor', cost: 115, color: '#a85f08', hint: 'Heavy shells that go straight through armor, do double damage to it, and hit groups. Ground only.',
    lv: [ { dmg: 43, rate: 2.2, range: 170, splash: 48, anti: 2 }, { up: 110, dmg: 76, rate: 2.1, range: 180, splash: 54, anti: 2 }, { up: 170, dmg: 128, rate: 2, range: 190, splash: 60, anti: 2 } ],
    br: [ { name: 'Heavy howitzer', hint: 'One enormous blast, a little stronger still against armor', up: 270, dmg: 330, rate: 2.7, range: 210, splash: 84, anti: 1.25, ab: [ab('barrage', 'Creeping barrage', 'Every 14s, extra shells land along the road', [3, 5, 8], 160, x => x + ' shells'), ab('stun', 'Shell shock', 'Blasts can stun', [1, 1.6, 2.3], 120, sec)] },
          { name: 'Fire shells', hint: 'Leaves the road burning. Double damage to armor', up: 250, dmg: 145, rate: 2, range: 195, splash: 64, anti: 2, puddle: 28, ab: [ab('hot', 'White heat', 'The fire burns hotter', [.6, 1.2, 2], 120, x => '+' + pc(x)), ab('cluster', 'Cluster shells', 'Each shell scatters bomblets', [2, 4, 6], 150, x => x + ' bomblets')] } ] },
  sniper: { name: 'Sniper tower', role: 'Long range', cost: 110, color: '#2d7d46', hint: 'Huge range and big single shots at the toughest enemy. Armor stops a little. Half damage to aircraft.',
    lv: [ { dmg: 38, rate: 1.9, range: 225, pierce: .65 }, { up: 95, dmg: 66, rate: 1.8, range: 235, pierce: .65 }, { up: 150, dmg: 105, rate: 1.7, range: 245, pierce: .65 } ],
    br: [ { name: 'Sharpshooters', hint: 'Shoots two targets at once', up: 240, dmg: 122, rate: 1.6, range: 260, pierce: .65, multi: 2, ab: [ab('head', 'Headshot', 'Chance to drop any soldier outright', [.1, .16, .24], 150, pc), ab('bounty', 'Bounty', 'Extra gold for every kill', [2, 4, 6], 110, x => '+' + x + ' gold')] },
          { name: 'Tank rifle', hint: 'Triple damage to armor', up: 250, dmg: 122, rate: 1.8, range: 260, pierce: 1, anti: 3, ab: [ab('vuln', 'Cracked hull', 'Target takes more damage from everything', [.15, .25, .4], 130, x => '+' + pc(x)), ab('crit', 'Steady aim', 'Chance to hit for triple', [.12, .2, .3], 140, pc)] } ] },
  flak: { name: 'Flak gun', role: 'Anti-air', cost: 80, color: '#2b6cb0', hint: 'Bursts that shred planes and airships. Cannot hit the ground.',
    lv: [ { dmg: 32, rate: .85, range: 205, splash: 50, air: true }, { up: 75, dmg: 58, rate: .8, range: 220, splash: 55, air: true }, { up: 120, dmg: 98, rate: .75, range: 235, splash: 60, air: true } ],
    br: [ { name: 'Flak battery', hint: 'Fires twice as fast', up: 210, dmg: 115, rate: .4, range: 250, splash: 65, air: true, ab: [ab('wide', 'Shrapnel', 'Wider bursts', [.25, .5, .8], 100, x => '+' + pc(x)), ab('more', 'Proximity fuse', 'Stronger bursts', [.3, .6, 1], 120, x => '+' + pc(x))] },
          { name: 'Dual purpose', hint: 'Can now hit the ground too', up: 230, dmg: 82, rate: .75, range: 205, splash: 54, ab: [ab('slowhit', 'Smoke bursts', 'Hits slow the target', [.2, .3, .42], 110, pc), ab('stun', 'Concussion', 'Bursts can stun', [.6, 1, 1.5], 130, sec)] } ] },
  flame: { name: 'Flamethrower', role: 'Close burn', cost: 95, color: '#c2410c', hint: 'Burns everything in a short cone, armor or not. Best on a bend.',
    lv: [ { dps: 28, range: 100, burn: 6 }, { up: 95, dps: 50, range: 107, burn: 12 }, { up: 150, dps: 80, range: 114, burn: 20 } ],
    br: [ { name: 'Ring of fire', hint: 'Burns all around it', up: 240, dps: 92, range: 120, burn: 30, wide: true, ab: [ab('sticky', 'Sticky fuel', 'Afterburn is much stronger', [.6, 1.2, 2], 110, x => '+' + pc(x)), ab('vuln', 'Scorched', 'Burning enemies take more damage', [.12, .22, .35], 130, x => '+' + pc(x))] },
          { name: 'Long hose', hint: 'Much longer reach', up: 240, dps: 96, range: 160, burn: 28, ab: [ab('push', 'Backdraft', 'Every 7s, drives walkers back', [60, 95, 140], 130, x => x + ' paces'), ab('shred', 'Melted plate', 'Fire strips armor for good. Stripped bare, they take up to 30% more damage', [.07, .13, .22], 110, x => pc(x) + ' a second')] } ] },
  dugout: { name: 'Dugout', role: 'Blocks road', cost: 75, color: '#6b4a1f', hint: 'Three soldiers who hold enemies on the road.',
    lv: [ { dmg: 8, hp: 75, range: 100 }, { up: 75, dmg: 14, hp: 140, range: 100 }, { up: 120, dmg: 24, hp: 235, range: 105 } ],
    br: [ { name: 'Veterans', hint: 'Very tough, take half damage', up: 200, dmg: 34, hp: 430, range: 110, tough: .5, ab: [ab('men', 'Extra men', 'More soldiers in the squad', [1, 2, 3], 130, x => '+' + x), ab('heal', 'First aid', 'Soldiers heal faster, even in a fight, and come back sooner', [2, 4, 7], 100, x => x + 1 + 'x')] },
          { name: 'Trench raiders', hint: 'Heavy damage that ignores armor', up: 210, dmg: 70, hp: 290, range: 115, pierce: 1, ab: [ab('nade', 'Stick grenades', 'Throws a grenade every 6s', [90, 170, 290], 130, x => x + ' damage'), ab('drill', 'Bayonet drill', 'Soldiers hit harder', [.3, .6, 1], 120, x => '+' + pc(x))] } ] },
  wire: { name: 'Wire crew', role: 'Slows', cost: 80, color: '#56616b', hint: 'Lays barbed wire on every road in range. Vehicles are slowed half as much.',
    lv: [ { slow: .34, range: 102, dps: 6 }, { up: 70, slow: .42, range: 110, dps: 12 }, { up: 110, slow: .5, range: 118, dps: 20 } ],
    br: [ { name: 'Razor wire', hint: 'Cuts anything crossing it', up: 200, slow: .52, range: 125, dps: 60, ab: [ab('mine', 'Land mines', 'A mine goes off every 8s', [180, 340, 560], 130, x => x + ' damage'), ab('shred', 'Snagged', 'Wire strips armor for good. Stripped bare, they take up to 30% more damage', [.06, .1, .16], 100, x => pc(x) + ' a second')] },
          { name: 'Tank traps', hint: 'Slows vehicles just as well', up: 200, slow: .58, range: 125, dps: 28, trap: true, ab: [ab('snare', 'Snare', 'Every 8s, stops everything in range', [1.1, 1.8, 2.6], 130, sec), ab('mud', 'Deep mud', 'Slows even more', [.06, .12, .18], 110, x => '+' + pc(x))] } ] },
  command: { name: 'Command post', role: 'Boosts', cost: 105, color: '#7a5f0a', hint: 'Every tower in range does more damage.',
    lv: [ { range: 140, buff: .18 }, { up: 85, range: 150, buff: .28 }, { up: 130, range: 160, buff: .38 } ],
    br: [ { name: 'Supply depot', hint: 'Also pays 60 gold every wave', up: 190, range: 165, buff: .42, mint: 60, ab: [ab('bonds', 'War bonds', 'Pays more every wave', [30, 65, 110], 110, x => '+' + x + ' gold'), ab('haste', 'Fast loaders', 'Nearby towers fire faster', [.12, .2, .32], 140, x => '+' + pc(x))] },
          { name: 'Spotter plane', hint: 'A much bigger boost', up: 220, range: 175, buff: .6, ab: [ab('strike', 'Air strike', 'Every 18s, bombs the leading enemies', [180, 330, 560], 160, x => x + ' damage'), ab('maps', 'Trench maps', 'Nearby towers see further', [.1, .17, .25], 120, x => '+' + pc(x))] } ] },
};
const KINDS = Object.keys(TOWERS);
const statOf = t => t.lv < 4 ? TOWERS[t.kind].lv[t.lv - 1] : TOWERS[t.kind].br[t.br];
const abil = (t, k) => { const r = t.ab[k]; if (!r) return 0; return TOWERS[t.kind].br[t.br].ab.find(a => a.k === k).v[r - 1]; };
const rangeOf = t => statOf(t).range * (t.rm || 1);

// ---------- enemies ----------
const FOES = {
  infantry: { name: 'Infantry', hp: 42, sp: 48, gold: 6, atk: 6, armor: 0, r: 11, note: 'Plain foot soldiers.' },
  runner:   { name: 'Stormtrooper', hp: 32, sp: 86, gold: 6, atk: 6, armor: 0, r: 10, note: 'Fast and fragile.' },
  plate:    { name: 'Armored trooper', hp: 100, sp: 38, gold: 11, atk: 13, armor: .5, r: 13, cost: 2, note: 'Steel plate stops half of every bullet.' },
  cavalry:  { name: 'Cavalry', hp: 85, sp: 78, gold: 11, atk: 0, armor: 0, r: 16, leap: true, cost: 2, note: 'Jumps straight past your soldiers.' },
  plane:    { name: 'Biplane', hp: 58, sp: 82, gold: 10, atk: 0, armor: 0, r: 17, fly: true, note: 'Flies over everything, and only some towers can hit it.' },
  medic:    { name: 'Medic', hp: 90, sp: 44, gold: 13, atk: 4, armor: 0, r: 11, heal: 9, note: 'Heals the soldiers around it.' },
  biker:    { name: 'Dispatch rider', hp: 62, sp: 125, gold: 10, atk: 5, armor: 0, r: 14, note: 'The fastest thing on the road.' },
  truck:    { name: 'Troop truck', hp: 210, sp: 46, gold: 12, atk: 16, armor: .25, r: 19, wheels: true, cargo: 4, cost: 3, note: 'Four infantry jump out when it breaks.' },
  grenadier:{ name: 'Grenadier', hp: 120, sp: 42, gold: 13, atk: 9, armor: .15, r: 12, lob: true, cost: 2, note: 'Throws grenades at your soldiers from range.' },
  car:      { name: 'Armored car', hp: 180, sp: 64, gold: 17, atk: 24, armor: .5, r: 17, wheels: true, cost: 3, note: 'Quick, and its armor stops bullets, so use field guns.' },
  officer:  { name: 'Officer', hp: 150, sp: 46, gold: 18, atk: 10, armor: 0, r: 12, rally: .35, cost: 3, note: 'Everyone near them moves faster.' },
  sapper:   { name: 'Sapper', hp: 130, sp: 50, gold: 15, atk: 12, armor: .1, r: 12, dig: true, cost: 2, note: 'Tunnels under the middle of the road.' },
  tank:     { name: 'Tank', hp: 560, sp: 27, gold: 34, atk: 40, armor: .6, r: 23, wheels: true, cost: 4, note: 'Slow and heavily armored.' },
  bomber:   { name: 'Bomber', hp: 260, sp: 50, gold: 26, atk: 0, armor: .1, r: 24, fly: true, bomb: 5, cost: 3, note: 'Bombs knock towers out for 3 seconds.' },
  dog:      { name: 'War dog', hp: 24, sp: 112, gold: 5, atk: 5, armor: 0, r: 10, trick: 'bite', note: 'Comes in packs, and each one takes down the first soldier it meets.' },
  wagon:    { name: 'Supply wagon', hp: 230, sp: 40, gold: 10, atk: 6, armor: 0, r: 19, prize: 60, note: 'Loaded with gold, and the sooner it breaks the more of it you get.' },
  shield:   { name: 'Shield bearer', hp: 170, sp: 48, gold: 14, atk: 10, armor: .55, r: 13, trick: 'shield', cost: 2, note: 'Bullets barely reach the soldiers behind him, but shells and fire do.' },
  sidecar:  { name: 'Sidecar', hp: 140, sp: 58, gold: 13, atk: 8, armor: 0, r: 17, trick: 'rev', cost: 2, note: 'Keeps getting faster until something slows or blocks it.' },
  decoy:    { name: 'Canvas tank', hp: 250, sp: 34, gold: 8, atk: 4, armor: 0, r: 21, wheels: true, lure: true, note: 'A fake that every tower in range shoots first.' },
  saboteur: { name: 'Saboteur', hp: 115, sp: 62, gold: 14, atk: 10, armor: 0, r: 11, trick: 'cut', cost: 2, note: 'Walks through wire unharmed and shuts wire crews down for 8 seconds.' },
  marksman: { name: 'Enemy sniper', hp: 75, sp: 40, gold: 16, atk: 6, armor: 0, r: 11, trick: 'snipe', cost: 2, note: 'Pins down one tower until you kill him.' },
  flamer:   { name: 'Flame trooper', hp: 170, sp: 44, gold: 15, atk: 10, armor: .1, r: 12, trick: 'flame', cost: 2, note: 'Burns your soldiers from a distance, and explodes among his own when he dies.' },
  smoker:   { name: 'Smoke layer', hp: 150, sp: 48, gold: 15, atk: 6, armor: 0, r: 12, trick: 'smoke', cost: 2, note: 'Hides everyone around him from all but the closest towers.' },
  balloon:  { name: 'Spotter balloon', hp: 230, sp: 46, gold: 18, atk: 0, armor: 0, r: 20, fly: true, tether: true, trick: 'spot', cost: 2, note: 'Everyone on the road below it takes a third less damage.' },
  drummer:  { name: 'Drummer', hp: 140, sp: 46, gold: 15, atk: 5, armor: 0, r: 11, trick: 'drum', cost: 2, note: 'Soldiers marching with him cannot be slowed or stunned.' },
  drop:     { name: 'Transport plane', hp: 330, sp: 58, gold: 20, atk: 0, armor: .1, r: 24, fly: true, trick: 'drop', cost: 2, note: 'Drops five paratroopers halfway unless you shoot it down first.' },
  para:     { name: 'Paratrooper', hp: 60, sp: 58, gold: 5, atk: 8, armor: 0, r: 11, note: 'Lands in the middle of your defenses.' },
  gasser:   { name: 'Gas carrier', hp: 190, sp: 40, gold: 16, atk: 8, armor: .1, r: 13, choke: 4, cost: 2, note: 'His gas shuts down towers near the spot where he falls, so kill him from far away.' },
  engineer: { name: 'Field engineer', hp: 130, sp: 50, gold: 16, atk: 7, armor: 0, r: 12, trick: 'fix', cost: 2, note: 'Repairs the vehicles around him and patches their armor.' },
  whippet:  { name: 'Light tank', hp: 290, sp: 54, gold: 24, atk: 0, armor: .5, r: 20, wheels: true, leap: true, trick: 'crush', cost: 3, note: 'Drives straight over soldiers who try to block it.' },
  mortar:   { name: 'Mortar team', hp: 160, sp: 40, gold: 18, atk: 6, armor: 0, r: 13, trick: 'siege', siege: { range: 175, shells: 3, gap: 1.9, stun: 2.4, r: 10, every: 230 }, cost: 2, note: 'Stops to shell your towers out of action, and is easy to hit while it stands.' },
  ace:      { name: 'Ace pilot', hp: 150, sp: 98, gold: 24, atk: 0, armor: 0, r: 17, fly: true, dodge: .6, cost: 3, note: 'Dodges most flak bursts, but not machine guns or snipers.' },
  assault:  { name: 'Assault gun', hp: 420, sp: 32, gold: 32, atk: 36, armor: .7, r: 22, wheels: true, front: true, cost: 4, note: 'Almost nothing gets through the front, but shots from behind do full damage.' },
  landship: { name: 'Landship', hp: 2000, sp: 22, gold: 180, atk: 0, armor: .45, r: 34, wheels: true, bomb: 6, cost: 6, boss: true, note: 'Boss. Its guns knock out towers.' },
  airship:  { name: 'Airship', hp: 1650, sp: 26, gold: 220, atk: 0, armor: 0, r: 38, fly: true, bomb: 5, cost: 6, boss: true, note: 'Boss. Bring flak.' },
  train:    { name: 'Armored train', hp: 2600, sp: 34, gold: 260, atk: 0, armor: .55, r: 36, wheels: true, bomb: 5, cost: 6, boss: true, note: 'Boss. Faster than it looks.' },
  marshal:  { name: 'Field marshal', hp: 1500, sp: 25, gold: 240, atk: 0, armor: .1, r: 26, trick: 'march', cost: 7, boss: true, note: 'Boss. Soldiers beside him take the hits meant for him, so clear them away first.' },
  behemoth: { name: 'Behemoth', hp: 2300, sp: 18, gold: 200, atk: 0, armor: .6, r: 38, wheels: true, bomb: 7, cargo: 2, load: 'tank', cost: 8, boss: true, note: 'Boss. Breaks open into two tanks.' },
  carrier:  { name: 'Sky carrier', hp: 1700, sp: 23, gold: 240, atk: 0, armor: .1, r: 40, fly: true, trick: 'launch', cost: 7, boss: true, note: 'Boss. Keeps launching biplanes until it is shot down.' },
  bertha:   { name: 'Siege gun', hp: 2300, sp: 27, gold: 240, atk: 0, armor: .5, r: 36, wheels: true, trick: 'siege', siege: { range: 270, shells: 3, gap: 2, stun: 3.5, r: 72, every: 190 }, cost: 7, boss: true, note: 'Boss. Its shells silence whole groups of towers, but it is wide open while it stands to fire.' },
};
const BOSS = ['landship', 'airship', 'train', 'marshal', 'carrier', 'behemoth', 'bertha'];
function rngOf(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Wave n is the same for every player, so a race is fair without sending waves over the network.
// type, how many, seconds between them, first wave, and who marches with each one
const UNITS = [['runner', 6, .5, 2], ['plate', 3, 1.2, 3], ['dog', 6, .35, 4], ['cavalry', 4, .9, 4], ['plane', 3, 1.1, 5], ['wagon', 1, 3, 5], ['medic', 2, 1.5, 6], ['biker', 4, .7, 6], ['shield', 1, 1.4, 7, ['infantry', 3]], ['truck', 1, 3, 7], ['grenadier', 3, 1.1, 8], ['car', 2, 1.6, 8], ['sidecar', 2, 1.3, 9], ['officer', 1, 2, 9], ['saboteur', 2, 1.2, 10], ['decoy', 1, 2.4, 10], ['marksman', 1, 1.8, 11], ['sapper', 3, 1, 11], ['tank', 1, 3.2, 12], ['flamer', 2, 1.2, 12], ['bomber', 1, 3, 13], ['smoker', 1, 1.6, 13, ['grenadier', 2]], ['balloon', 1, 2, 14, ['infantry', 4]], ['drummer', 1, 1.6, 15, ['plate', 2]], ['drop', 1, 3, 15], ['gasser', 2, 1.6, 16], ['engineer', 1, 1.4, 16, ['car', 1]], ['whippet', 2, 1.8, 17], ['mortar', 1, 2.2, 18], ['ace', 2, 1.6, 19], ['assault', 1, 3, 20]];
function makeWave(n, stars = 1, salt = 0) { // harder maps bring the nastier enemies in sooner. salt: other numbers give other line-ups
  const early = Math.floor((stars - 1) * .75);
  const r = rngOf(n * 7919 + 11 + salt * 104729), list = []; let t = 0, side = 0; const m = 1 + n * .085;
  const group = (type, count, gap, pals) => { const s = side++; for (let i = 0; i < count; i++) { const p = count > 5 || pals ? s + i : s; list.push({ t, type, p }); for (let j = 0; pals && j < pals[1]; j++) list.push({ t: t += .45, type: pals[0], p }); t += gap; } t += 1.4; };
  if (n === 1) group('infantry', 8, 1.1);
  else {
    group('infantry', Math.round((4 + r() * 2) * m), .75);
    const pool = UNITS.map((u, i) => [u[0], u[1], u[2], Math.max(2 + Math.floor(i * .42), u[3] - early), u[4]]).filter(u => n >= u[3]), fresh = pool.filter(u => u[3] === n), rest = pool.filter(u => u[3] < n);
    for (const u of fresh) group(u[0], Math.max(1, Math.round(u[1] * m * .8)), u[2], u[4]);
    const kinds = n < 24 ? Math.min(5, 1 + Math.floor(n / 3.5)) : n < 36 ? 6 : 7; // late waves mix more types, in smaller groups
    for (let i = fresh.length; i < kinds && rest.length; i++) { const u = rest.splice(Math.floor(r() * rest.length), 1)[0]; group(u[0], Math.max(1, Math.round(u[1] * m * (.7 + r() * .6) * Math.min(1, 5 / kinds))), u[2], u[4]); }
  }
  if (n % 10 === 0) for (let i = 0; i < Math.ceil(n / 30); i++) { const type = BOSS[(n / 10 - 1 + i + salt) % BOSS.length]; list.push({ t, type, p: i }); if (type === 'marshal') for (let j = 0; j < 10; j++) list.push({ t: t += .4, type: j % 3 ? 'infantry' : 'plate', p: i }); t += 7; }
  return list;
}
const hpScale = (g, n) => Math.pow(MAPS[g.map].grow, n - 1); // harder maps start gentler per enemy and climb faster

// ---------- game ----------
// Ids and dice live in the game itself, so the same moves give the same result on every device.
const dice = g => { let t = g.seed = g.seed + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function newGame(map = 0, mode = 'endless', diff = 'regular') { const max = mode === 'iron' ? 1 : LIVES; return { map, mode, diff, max, uid: 1, seed: map * 97 + 5, won: false, storm: false, gas: false, barT: 12, blown: 0, wave: 0, gold: mode === 'chest' ? 2800 + MAPS[map].gold : MAPS[map].gold, lives: max, kills: 0, time: 0, over: false, towers: [], foes: [], shots: [], units: [], puddles: [], fx: [], queue: [], next: null, cd: { rain: 0, help: 0, blow: 0 }, rain: [], ev: [], log: [] }; }
const M = g => MAPS[g.map];
// Which road an enemy takes. On a railway map, wheels ride the rails and everyone else walks.
const lane = (m, type, p) => m.rail ? FOES[type].wheels ? 0 : 1 + p % (m.paths.length - 1) : p % m.paths.length;
const towerAt = (g, pad) => g.towers.find(t => t.pad === pad);
const inTunnel = (r, d) => (r.dark || []).some(z => d > z[0] && d < z[1]); // stretches of road nobody can fight on
// Where a dugout's soldiers stand: the nearest bit of road, until somebody sends them elsewhere.
function postFor(g, t) { if (t.post) return t.post; let b = null, bd = 1e9; for (const r of M(g).paths) for (const p of r.pts) { const d = Math.hypot(p.x - t.x, p.y - t.y); if (d < bd && p.x > 20 && !inTunnel(r, p.d)) { bd = d; b = p; } } return b && { x: b.x, y: b.y }; }
const rallyReach = t => Math.round(TOWERS.dugout.lv[0].range * 1.6 * (t.wide || 1)); // the same at every level, so an upgrade never moves anybody
function rallySpot(g, t, x, y) { // the bit of road nearest to the tap, if this dugout can reach it
  if (!t || t.kind !== 'dugout') return null; const R = rallyReach(t), m = M(g), w = m.w || W, h = m.h || H; let b = null, bd = 60;
  for (const r of m.paths) for (const p of r.pts) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd && p.x > 20 && p.x < w - 20 && p.y > 20 && p.y < h - 20 && Math.hypot(p.x - t.x, p.y - t.y) <= R && !inTunnel(r, p.d)) { bd = d; b = p; } } return b && { x: Math.round(b.x), y: Math.round(b.y) };
}
function rally(g, t, x, y) {
  if (ended(g) || !g.towers.includes(t)) return false; const p = rallySpot(g, t, x, y); if (!p) return false; t.post = p; retune(g);
  for (const u of g.units) if (u.tower === t && u.foe) { if (u.foe.held === u) u.foe.held = null; u.foe = null; } g.ev.push('rally'); return true;
}
const groundOf = (g, pad) => GROUND[M(g).ground[pad]];
const costOf = (g, pad, kind) => Math.round(TOWERS[kind].cost * groundOf(g, pad).cost / 5) * 5;
const ended = g => g.over || g.won;
const earn = (g, n) => g.mode === 'chest' ? 0 : (g.gold += n, n);
function build(g, pad, kind) { if (ended(g) || !TOWERS[kind] || !M(g).pads[pad] || towerAt(g, pad)) return null; const c = costOf(g, pad, kind); if (g.gold < c) return null; g.gold -= c; g.ev.push('build'); return addTower(g, pad, kind, 1, 0, c, {}); }
function addTower(g, pad, kind, lv, br, spent, abs) {
  const [x, y] = M(g).pads[pad], t = { id: g.uid++, pad, kind, lv, br, spent, ab: { ...abs }, x, y, cool: 0, aux: 6, shots: 0, aim: Math.PI, kick: 0, born: g.time, buff: 0, stun: 0, out: false, shellT: 8 };
  if (kind === 'dugout') { t.wide = groundOf(g, pad).range; t.post = postFor(g, t); } g.towers.push(t); retune(g); g.units.forEach(u => { if (u.tower === t) u.hp = u.max; }); return t;
}
const upgradeCost = (t, br = 0) => t.lv >= 4 ? null : t.lv < 3 ? TOWERS[t.kind].lv[t.lv].up : TOWERS[t.kind].br[br]?.up;
function pay(g, t, c) { if (ended(g) || c == null || !g.towers.includes(t) || g.gold < c) return false; g.gold -= c; t.spent += c; t.born = g.time; g.ev.push('up'); return true; }
function upgrade(g, t, br = 0) { if (!pay(g, t, upgradeCost(t, br))) return false; t.lv++; t.br = br; retune(g); g.units.forEach(u => { if (u.tower === t) u.hp = u.max; }); return true; }
const abilityCost = (t, i) => { const a = t.lv === 4 && statOf(t).ab[i]; return a ? a.cost[t.ab[a.k] || 0] : null; };
function buyAbility(g, t, i) { if (!pay(g, t, abilityCost(t, i) ?? null)) return false; const k = statOf(t).ab[i].k; t.ab[k] = (t.ab[k] || 0) + 1; retune(g); return true; }
const refund = t => Math.floor(t.spent * .7);
function sell(g, t) { if (ended(g) || !g.towers.includes(t)) return; g.gold += refund(t); g.towers = g.towers.filter(o => o !== t); g.units = g.units.filter(u => u.tower !== t); g.foes.forEach(f => f.held = null); retune(g); g.ev.push('sell'); }
function retune(g) {
  const reach = s => statOf(s).range * groundOf(g, s.pad).range * (g.storm ? .8 : 1);
  for (const t of g.towers) { t.buff = t.haste = t.maps = 0; t.lit = t.kind === 'command'; t.pow = groundOf(g, t.pad).pow * (g.gas && M(g).ground[t.pad] !== 'high' ? .7 : 1); if (t.kind !== 'command') for (const s of g.towers) if (s.kind === 'command' && !(s.stun > 0) && Math.hypot(s.x - t.x, s.y - t.y) <= reach(s)) { t.lit = true; t.buff = Math.max(t.buff, statOf(s).buff * groundOf(g, s.pad).pow); t.haste = Math.max(t.haste, abil(s, 'haste')); t.maps = Math.max(t.maps, abil(s, 'maps')); } }
  for (const t of g.towers) t.rm = (1 + t.maps) * groundOf(g, t.pad).range * (M(g).dark && !t.lit ? .82 : 1) * (g.storm ? .8 : 1);
  for (const t of g.towers) if (t.kind === 'dugout') { const n = 3 + abil(t, 'men'); let have = g.units.filter(u => u.tower === t).length; while (have < n) g.units.push({ id: g.uid++, tower: t, slot: have++, x: t.x, y: t.y, hp: 1e9, foe: null, dead: 0, hit: 0, face: -1 }); }
  for (const u of g.units) if (u.tower) { const s = statOf(u.tower), p = postFor(g, u.tower), o = [[0, -14], [-16, 8], [16, 10], [-24, -10], [24, -8], [0, 20]][u.slot]; u.hx = p.x + o[0]; u.hy = p.y + o[1]; u.max = s.hp * u.tower.pow; u.hp = Math.min(u.hp, u.max); u.dmg = s.dmg * u.tower.pow * (1 + u.tower.buff) * (1 + abil(u.tower, 'drill')); u.tough = s.tough || 1; u.pierce = s.pierce || 0; u.regen = 1 + abil(u.tower, 'heal'); u.reach = 72 * u.tower.rm * s.range / 100; }
}
const bonusOf = g => g.next == null || g.mode === 'chest' ? 0 : Math.round(g.next * 1.6);
function callWave(g) {
  const goal = MODES[g.mode].goal; if (ended(g) || g.queue.length || (goal && g.wave >= goal)) return 0; const bonus = bonusOf(g); g.gold += bonus; g.wave++; g.storm = !!M(g).storm && g.wave % 3 === 0; g.gas = !!M(g).gas && g.wave % 2 === 0; retune(g); g.next = null;
  g.queue = makeWave(g.wave, M(g).stars).map(q => ({ type: q.type, p: lane(M(g), q.type, q.p), t: g.time + .4 + q.t }));
  for (const t of g.towers) { const m = (statOf(t).mint || 0) + abil(t, 'bonds'); if (m && earn(g, m)) { g.fx.push({ k: 'text', x: t.x, y: t.y - 50, s: '+' + m, t: 1.2 }); } }
  if (g.wave === 1) g.t0 = g.time; g.ev.push('wave'); return bonus;
}
function spawn(g, type, p, d = -10, w = Math.max(1, g.wave), free = false) { const F = FOES[type], hp = F.hp * M(g).hp * DIFFS[g.diff].hp * (MODES[g.mode].hp ? MODES[g.mode].hp * (M(g).blitz || 1) : 1) * (g.team || 1) * hpScale(g, w); const road = F.fly && !F.tether ? M(g).air : M(g).paths[p]; g.foes.push({ id: g.uid++, type, road, p, d, off: F.boss || F.r > 15 ? (F.fly ? (g.uid * 37 % 90) - 45 : 0) : (g.uid * 37 % 21) - 10, hp, max: hp, armor: F.armor, slow: 0, slowT: 0, slowV: 0, stun: 0, burn: 0, burnT: 0, vuln: 0, vulnT: 0, calm: 0, pushed: 0, w, free, held: null, x: -60, y: -60, a: 0, atkT: 0, healT: 1, bombT: 3, flash: 0 }); }
// A raid another player paid to send here.
function raid(g) { if (ended(g) || !g.wave) return false; for (let i = 0; i < 6; i++) g.queue.push({ type: i === 5 && g.wave > 4 ? 'plate' : 'runner', p: lane(M(g), 'runner', i), t: g.time + .5 + i * .45, free: true }); g.queue.sort((a, b) => a.t - b.t); return true; }
function cast(g, spell, x, y) {
  if (ended(g) || !(spell in g.cd) || g.cd[spell] > 0) return false;
  if (spell === 'blow') { if (!M(g).blow || g.gold < BLOW) return false; g.gold -= BLOW; g.cd.blow = 60; g.blown = 6; for (const f of g.foes) { const z = f.road.span; if (z && !FOES[f.type].fly && f.hp > 0 && f.d > z[0] - 10 && f.d < z[1] + 10) hurt(g, f, FOES[f.type].boss ? f.max * .25 : f.max * 9, 1); } for (const p of M(g).paths) { const q = pointAt(p, (p.span[0] + p.span[1]) / 2); for (const o of [-24, 0, 24]) g.fx.push({ k: 'blast', x: q.x + o, y: q.y, r: 52, t: .8 }); } g.ev.push('boom'); return true; }
  if (spell === 'rain') { g.cd.rain = 45; for (let i = 0; i < 9; i++) shell(g, x + Math.cos(i * 2.4) * i * 7, y + Math.sin(i * 2.4) * i * 6, .5 + i * .14, 26 * Math.pow(1.11, g.wave), 48); }
  else { g.cd.help = 22; const b = 1 + g.wave * .22; for (const s of [-1, 1]) g.units.push({ id: g.uid++, tower: null, temp: 16, hx: x + s * 13, hy: y + s * 5, x: x + s * 13, y: y + s * 5, hp: 50 * b, max: 50 * b, dmg: 7 * b, tough: 1, pierce: 0, regen: 1, foe: null, dead: 0, hit: 0, face: -1 }); }
  g.ev.push(spell); return true;
}
const BLOW = 90;
const shell = (g, x, y, delay, dmg, r) => g.rain.push({ x, y, t: g.time + delay, dmg, r });
// pierce: 0 feels all the armor, 1 ignores it. Shredded armor can go below zero, and then every hit does more.
const BARE = -.3;
// Returns how the hit went against armor: -1 mostly stopped, 1 straight through, 0 nothing to tell.
const plated = f => FOES[f.type].armor >= .25;
const behind = (f, by) => Math.cos(f.a) * (by.x - f.x) + Math.sin(f.a) * (by.y - f.y) < 0;
function hurt(g, f, dmg, pierce, by) {
  if (f.hp <= 0) return 0; const F = FOES[f.type]; let A = f.armor; if (F.front && by && A > 0) { if (behind(f, by)) A = 0; else pierce *= .4; }
  const k = (1 - A * (A > 0 ? 1 - pierce : 1)) * (f.cover ? 1 - .6 * (1 - pierce) : 1), how = k <= .7 ? -1 : F.armor >= .25 && k >= .85 ? 1 : 0;
  f.hp -= dmg * k * (1 + (f.vulnT > 0 ? f.vuln : 0)) * (f.spot ? .67 : 1) * (f.lit ? 1.5 : 1) * (f.ward ? .25 : 1) * (F.boss && f.setT > 0 ? 1.5 : 1); if (how >= 0) f.flash = .08;
  if (f.hp <= 0) {
    const pay = f.free ? 0 : earn(g, F.gold + (by ? abil(by, 'bounty') : 0) + (F.prize ? Math.round(F.prize * Math.max(0, 1 - f.d / f.road.len / .75)) : 0)); g.kills++;
    g.fx.push({ k: 'pop', x: f.x, y: f.y, t: .65, type: f.type, seed: f.id }, ...(pay ? [{ k: 'text', x: f.x, y: f.y - 16, s: '+' + pay, t: .8 }] : [])); g.ev.push(F.wheels || F.fly ? 'boom' : 'pop');
    if (F.cargo) for (let i = 0; i < F.cargo; i++) spawn(g, F.load || 'infantry', f.p, Math.max(0, f.d - i * (F.load ? 60 : 12)), f.w, f.free);
    if (F.trick === 'flame') { g.fx.push({ k: 'blast', x: f.x, y: f.y, r: 46, t: .5 }); for (const o of near(g, f.x, f.y, 46, 'ground')) hurt(g, o, f.max * .5, 1); }
    if (F.choke) { g.fx.push({ k: 'gas', x: f.x, y: f.y, r: 100, t: 1.6 }); for (const t of g.towers) if (Math.hypot(t.x - f.x, t.y - f.y) < 100) t.stun = Math.max(t.stun, F.choke); }
  }
  return how;
}
const canHit = (f, who) => f.hp > 0 && f.d > 0 && !f.under && !(who === 'ground' && FOES[f.type].fly) && !(who === 'air' && !FOES[f.type].fly);
const near = (g, x, y, r, who) => g.foes.filter(f => canHit(f, who) && Math.hypot(f.x - x, f.y - y) <= r);
const left = f => f.road.len - f.d, lead = list => list.reduce((a, b) => !a || left(b) < left(a) ? b : a, null);
const daze = (f, s) => { if (FOES[f.type].boss || f.calm > 0) return; f.stun = s; f.calm = s * 2; }; // on their feet at least half the time, however many towers stun
function onHit(f, t) { const s = abil(t, 'slowhit'), a = abil(t, 'shred'), v = abil(t, 'vuln'); if (s && !FOES[f.type].boss) { f.slowV = Math.max(f.slowT > 0 ? f.slowV : 0, s); f.slowT = 1.2; } if (a) f.armor = Math.max(BARE, f.armor - a); if (v) { f.vuln = Math.max(f.vulnT > 0 ? f.vuln : 0, v); f.vulnT = 4; } const b = abil(t, 'burn'); if (b) { f.burn = Math.max(f.burnT > 0 ? f.burn : 0, b * (1 + t.buff) * t.pow); f.burnT = 2.5; } }

// ---------- what the clever enemies do, once a step ----------
const pals = (g, f, r, foot) => g.foes.filter(o => o !== f && o.hp > 0 && o.d > 0 && !FOES[o.type].fly && !(foot && FOES[o.type].wheels) && !FOES[o.type].boss && Math.hypot(o.x - f.x, o.y - f.y) < r);
const TACTICS = {
  shield(g, f) { for (const o of pals(g, f, 74, true)) if (o.road === f.road && o.d < f.d) o.cover = true; },
  smoke(g, f) { for (const o of pals(g, f, 72)) o.smoke = true; },
  spot(g, f) { for (const o of pals(g, f, 92)) o.spot = true; },
  drum(g, f) { for (const o of [f, ...pals(g, f, 84, true)]) { o.drum = true; o.slow = 0; o.slowT = 0; o.stun = 0; } },
  march(g, f, F) { for (const o of pals(g, f, 92, true)) { f.ward = true; o.parade = true; o.slow = Math.max(o.slow, 1 - F.sp * (1 - f.slow) / FOES[o.type].sp); } },
  fix(g, f, F, dt) { for (const o of pals(g, f, 78)) { const O = FOES[o.type]; if (!O.wheels) continue; o.hp = Math.min(o.max, o.hp + 16 * hpScale(g, f.w) * (g.team || 1) * dt); o.armor = Math.min(O.armor, o.armor + .08 * dt); o.fix = true; } },
  cut(g, f) { f.slow = 0; f.slowT = 0; for (const t of g.towers) if (t.kind === 'wire' && !(f.did || (f.did = [])).includes(t.id) && Math.hypot(t.x - f.x, t.y - f.y) < rangeOf(t)) { f.did.push(t.id); t.stun = Math.max(t.stun, 8); g.fx.push({ k: 'ring', x: f.x, y: f.y, r: 26, t: .4, c: '#e9ddc0' }); } },
  snipe(g, f) { // one tower each, and never two snipers on the same one
    let t = f.mark; const far = t => Math.hypot(t.x - f.x, t.y - f.y); if (t && (!g.towers.includes(t) || far(t) > 185)) t = null;
    if (!t) for (const o of g.towers) if (far(o) < 165 && (!t || far(o) < far(t)) && !g.foes.some(e => e !== f && e.hp > 0 && e.mark === o)) t = o; f.mark = t; if (t) t.stun = Math.max(t.stun, .12);
  },
  flame(g, f, F, dt) { let b = null; for (const u of g.units) if (!(u.dead > 0) && Math.hypot(u.x - f.x, u.y - f.y) < 62) { b = b || u; const h = u.hit; wound(g, u, 20 * (1 + g.wave * .11) * dt); u.hit = h; } f.aimX = b ? Math.round(b.x) : 0; f.aimY = b ? Math.round(b.y) : 0; },
  bite(g, f) { const u = f.held; if (u && !f.bit) { f.bit = true; wound(g, u, u.max * 1.01); } },
  crush(g, f, F, dt) { for (const u of g.units) if (!(u.dead > 0) && Math.hypot(u.x - f.x, u.y - f.y) < 20) wound(g, u, u.max * 2.5 * dt); },
  rev(g, f, F, dt) { f.rev = f.held || f.slow > 0 || f.slowT > 0 || f.stun > 0 ? 0 : Math.min(1.5, (f.rev || 0) + .16 * dt); },
  siege(g, f, F, dt) {
    const z = F.siege, best = () => { let b = null, bs = 0; for (const t of g.towers) if (Math.hypot(t.x - f.x, t.y - f.y) < z.range) { let s = 0; for (const o of g.towers) if (Math.hypot(o.x - t.x, o.y - t.y) < z.r) s += o.stun > 0 ? .4 : 1; if (s > bs) { bs = s; b = t; } } return b; };
    if (!(f.setT > 0)) { if (f.d > 60 && f.d > (f.nextSet || 0) && best()) { f.setT = z.shells * z.gap + .5; f.loadT = z.gap * .6; f.nextSet = f.d + z.every; } return; }
    f.setT -= dt; if ((f.loadT -= dt) > 0) return; f.loadT = z.gap; const t = best(); if (!t) return; f.boom = .3; for (const o of g.towers) if (Math.hypot(o.x - t.x, o.y - t.y) < z.r) o.stun = Math.max(o.stun, z.stun); g.fx.push({ k: 'lob', x: f.x, y: f.y - 14, tx: t.x, ty: t.y - 8, t: .35 }, { k: 'blast', x: t.x, y: t.y - 8, r: Math.max(30, z.r * .8), t: .55 }); g.ev.push('boom');
  },
  drop(g, f) { // the road nearest to the plane, somewhere in its middle
    if (f.used || f.d < f.road.len * .42) return; f.used = true; let b = null, bp = 0, bd = 1e9; M(g).paths.forEach((r, i) => { if (M(g).rail && !i) return; for (const q of r.pts) { const d = Math.hypot(q.x - f.x, q.y - f.y); if (d < bd && q.d > r.len * .25 && q.d < r.len * .7 && !inTunnel(r, q.d)) { bd = d; b = q; bp = i; } } });
    if (b) for (let i = 0; i < 5; i++) { spawn(g, 'para', bp, b.d - 40 + i * 20, f.w, f.free); const o = g.foes[g.foes.length - 1], q = pointAt(o.road, o.d); o.x = q.x; o.y = q.y; o.a = q.a; o.fall = 1.3 + i * .22; o.under = true; }
  },
  launch(g, f, F, dt) { if (f.d > 40 && f.d < f.road.len * .8 && (f.healT -= dt) <= 0) { f.healT = 7; for (const o of [0, 26]) spawn(g, 'plane', 0, f.d + 10 - o, f.w, true); } },
};
function tactics(g, dt) {
  for (const f of g.foes) for (const k of ['cover', 'smoke', 'spot', 'ward', 'drum', 'fix', 'parade']) if (f[k]) f[k] = false;
  for (const f of g.foes) { const F = FOES[f.type]; if (f.boom > 0) f.boom -= dt; if (f.roll > 0) f.roll -= dt; if (F.trick && f.hp > 0 && f.d > 0 && !f.under) TACTICS[F.trick](g, f, F, dt); }
}

function step(g, dt) {
  if (ended(g)) return tickFx(g, dt);
  g.time += dt; g.blown = Math.max(0, g.blown - dt); for (const k in g.cd) g.cd[k] = Math.max(0, g.cd[k] - dt);
  while (g.queue.length && g.queue[0].t <= g.time) { const q = g.queue.shift(); spawn(g, q.type, q.p, -10, undefined, !!q.free); }
  if (g.wave && !g.queue.length) { if (g.next == null) g.next = MODES[g.mode].gap || 24; g.next -= dt; if (!g.foes.length && g.next > 8) g.next = 8; if (g.next <= 0) { g.next = null; callWave(g); } const goal = MODES[g.mode].goal; if (goal && g.wave >= goal && !g.queue.length) { g.next = 0; if (!g.foes.length) { g.won = true; g.ev.push('won'); return; } } }
  if (M(g).shelled && g.foes.length && (g.barT -= dt) <= 0) { g.barT = 12; const up = g.towers.filter(t => !(t.stun > 0)); for (let i = 0; i < 2 && up.length; i++) { const t = up.splice(Math.floor(dice(g) * up.length), 1)[0]; t.stun = 3.5; g.fx.push({ k: 'blast', x: t.x, y: t.y - 8, r: 38, t: .6 }); g.ev.push('boom'); } }
  if (g.gas && g.foes.length) for (const u of g.units) if (!(u.dead > 0)) { const h = u.hit; wound(g, u, u.max * .05 * dt / (u.tough || 1)); u.hit = h; }
  tactics(g, dt);
  const officers = g.foes.filter(f => FOES[f.type].rally);
  for (const f of g.foes) {
    const F = FOES[f.type]; f.flash = Math.max(0, f.flash - dt); f.vulnT -= dt; f.slowT -= dt; f.stun -= dt; f.calm -= dt;
    if (f.burnT > 0) { f.burnT -= dt; hurt(g, f, f.burn * dt, 1); f.flash = 0; } if (f.hp <= 0) continue;
    if (f.fall > 0) { f.fall -= dt; f.under = f.fall > 0; continue; } const from = f.d;
    if (F.heal && (f.healT -= dt) <= 0) { f.healT = 1; for (const o of near(g, f.x, f.y, 66, 'ground')) if (o !== f && !FOES[o.type].wheels) o.hp = Math.min(o.max, o.hp + F.heal * hpScale(g, f.w)); g.fx.push({ k: 'ring', x: f.x, y: f.y, r: 66, t: .5, c: '#8fe08a' }); }
    if (F.lob && (f.healT -= dt) <= 0) { const u = g.units.find(u => !(u.dead > 0) && Math.hypot(u.x - f.x, u.y - f.y) < 105); f.healT = u ? 2.6 : .4; if (u) { g.fx.push({ k: 'blast', x: u.x, y: u.y, r: 26, t: .4 }); for (const o of g.units) if (!(o.dead > 0) && Math.hypot(o.x - u.x, o.y - u.y) < 30) wound(g, o, 16 * (1 + g.wave * .11)); } }
    if (F.bomb && f.d > 30 && (f.bombT -= dt) <= 0) { const t = g.towers.filter(t => t.stun <= 0 && Math.hypot(t.x - f.x, t.y - f.y) < 125).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0]; f.bombT = t ? F.bomb : .5; if (t) { t.stun = 3; g.fx.push({ k: 'blast', x: t.x, y: t.y - 8, r: 34, t: .5 }); g.ev.push('boom'); } }
    if (f.held && (f.held.dead > 0 || f.held.hp <= 0 || f.held.foe !== f)) f.held = null;
    if (f.stun > 0) {} else if (f.held) { if ((f.atkT -= dt) <= 0) { f.atkT = 1; wound(g, f.held, F.atk * (1 + g.wave * .11)); } }
    else { let sp = F.sp; if (officers.length && !F.rally && !F.fly && officers.some(o => Math.hypot(o.x - f.x, o.y - f.y) < 90)) { sp *= 1.35; f.fast = true; } else f.fast = false; const go = sp * (1 - Math.min(.76, Math.max(f.slow, f.slowT > 0 ? f.slowV : 0))) * dt, z = f.road.span; if (!(g.blown > 0 && z && f.d < z[0] && f.d + go >= z[0] - 6)) f.d += go; }
    if (f.setT > 0) f.d = from; else if (f.rev > 0) f.d += (f.d - from) * f.rev;
    f.slowed = f.slow > 0 || f.slowT > 0; f.slow = 0; if (F.dig) { const k = f.d / f.road.len; f.under = k > .28 && k < .5 && f.d < f.road.len * .28 + 420; }
    const p = pointAt(f.road, f.d); f.x = p.x - Math.sin(p.a) * f.off; f.y = p.y + Math.cos(p.a) * f.off; f.a = p.a;
    if (f.d >= f.road.len) { f.hp = 0; const c = Math.min(g.lives, F.cost || 1); g.lives -= c; g.ev.push('leak'); g.log.push([c, f.type]); g.fx.push({ k: 'leak', x: 0, y: 0, t: .5 }); }
  }
  for (const p of g.puddles) { p.t -= dt; for (const f of near(g, p.x, p.y, p.r, 'ground')) { hurt(g, f, p.dmg * dt, 1); f.flash = 0; } } g.puddles = g.puddles.filter(p => p.t > 0);
  for (const t of g.towers) stepTower(g, t, dt);
  let turn = false; for (const t of g.towers) if (t.kind === 'command' && t.out !== t.stun > 0) { t.out = t.stun > 0; turn = true; } if (turn) retune(g);
  for (const o of g.shots) {
    o.t += dt / .7; o.x = o.sx + (o.tx - o.sx) * o.t; o.y = o.sy + (o.ty - o.sy) * o.t - Math.sin(Math.min(1, o.t) * Math.PI) * 80;
    if (o.t >= 1) { o.done = true; const w = o.from; for (const f of near(g, o.tx, o.ty, o.r, 'ground')) { const q = hurt(g, f, o.dmg * antiOf(o, f), 1, w); if (q) g.fx.push({ k: 'bite', q, x: f.x, y: f.y - 8, a: Math.atan2(o.ty - o.sy, o.tx - o.sx), t: .3 }); const z = abil(w, 'stun'); if (z && (f.id + w.shots) % 2 === 0) daze(f, z); } g.fx.push({ k: 'blast', x: o.tx, y: o.ty, r: o.r, t: .5 });
      if (o.puddle) g.puddles.push({ x: o.tx, y: o.ty, r: 44, t: 4, dmg: o.puddle }); const n = abil(w, 'cluster'); for (let i = 0; i < n; i++) shell(g, o.tx + Math.cos(i * TAU / n) * 42, o.ty + Math.sin(i * TAU / n) * 34, .12 + i * .05, o.dmg * .35, 34); g.ev.push('boom'); }
  }
  g.shots = g.shots.filter(o => !o.done);
  const land = g.rain.filter(r => r.t <= g.time); g.rain = g.rain.filter(r => r.t > g.time);
  for (const r of land) { for (const f of near(g, r.x, r.y, r.r, 'ground')) hurt(g, f, r.dmg, 1); g.fx.push({ k: 'blast', x: r.x, y: r.y, t: .5, r: r.r }); g.ev.push('boom'); }
  for (const u of g.units) stepUnit(g, u, dt);
  g.units = g.units.filter(u => !u.gone); g.foes = g.foes.filter(f => f.hp > 0); tickFx(g, dt);
  if (g.lives <= 0) { g.over = true; g.ev.push('over'); }
}
function wound(g, u, dmg) { u.hp -= dmg * u.tough; u.hit = .12; if (u.hp <= 0 && !(u.dead > 0)) { u.dead = 9; if (u.foe) u.foe.held = null; u.foe = null; g.fx.push({ k: 'pop', x: u.x, y: u.y, t: .5, type: 'unit', seed: u.id }); } }
const SMOKE = 120; // how close a tower must be to see through smoke
const antiOf = (s, f) => s.anti && plated(f) ? s.anti : 1;
function stepTower(g, t, dt) {
  t.kick = Math.max(0, t.kick - dt * 6); t.on = false; if (groundOf(g, t.pad).pow > 1 && g.foes.length && (t.shellT -= dt) <= 0) { t.shellT = 14; t.stun = Math.max(t.stun, 3); g.fx.push({ k: 'blast', x: t.x, y: t.y - 8, r: 32, t: .5 }); g.ev.push('boom'); } if (t.stun > 0) { t.stun -= dt; return; }
  const s = statOf(t), mul = (1 + t.buff) * t.pow, R = rangeOf(t); t.cool -= dt * (1 + t.haste); t.aux -= dt; const x = k => abil(t, k);
  // abilities on a timer
  if (t.aux <= 0 && t.lv === 4) {
    const list = near(g, t.x, t.y, t.kind === 'command' ? 9999 : R, 'ground'), f = lead(list);
    if (f) {
      if (x('barrage')) { t.aux = 14; for (let i = 0; i < x('barrage'); i++) { const q = pointAt(f.road, f.d + 10 - i * 26); shell(g, q.x, q.y, .5 + i * .16, s.dmg * mul * .5, 52); } }
      else if (x('strike')) { t.aux = 18; for (let i = 0; i < 4; i++) { const q = pointAt(f.road, f.d + 20 - i * 34); shell(g, q.x, q.y, .7 + i * .12, x('strike') * t.pow, 56); } g.fx.push({ k: 'flyby', x: f.x, y: f.y, t: 1.4 }); }
      else if (x('mine')) { t.aux = 8; for (const o of near(g, f.x, f.y, 50, 'ground')) hurt(g, o, x('mine') * mul, 1, t); g.fx.push({ k: 'blast', x: f.x, y: f.y, r: 50, t: .5 }); g.ev.push('boom'); }
      else if (x('snare')) { t.aux = 8; list.forEach(o => daze(o, x('snare'))); g.fx.push({ k: 'ring', x: t.x, y: t.y, r: R, t: .5, c: '#ffffff' }); }
      else if (x('push')) { t.aux = 7; for (const o of list) if (!FOES[o.type].wheels) { o.d = Math.max(0, o.d - x('push') / ++o.pushed); o.held = null; } g.fx.push({ k: 'ring', x: t.x, y: t.y, r: R, t: .4, c: '#ffb02e' }); }
      else if (x('nade')) { const p = postFor(g, t), e = lead(near(g, p.x, p.y, 110, 'ground')); if (e) { t.aux = 6; shell(g, e.x, e.y, .3, x('nade') * mul, 46); } }
    }
  }
  if (t.kind === 'wire') { for (const f of near(g, t.x, t.y, R, 'ground')) { const k = FOES[f.type].boss ? .4 : FOES[f.type].wheels && !s.trap ? .5 : 1; f.slow = Math.max(f.slow, (s.slow * t.pow + x('mud')) * k); const sh = x('shred'); if (sh) f.armor = Math.max(BARE, f.armor - sh * dt); hurt(g, f, s.dps * mul * dt, .5, t); f.flash = 0; } return; }
  if (t.kind === 'flame') {
    const list = near(g, t.x, t.y, R, 'ground'), f = lead(list); t.on = !!f; if (!f) return; t.aim = Math.atan2(f.y - t.y, f.x - t.x);
    for (const o of list) { const da = Math.abs(((Math.atan2(o.y - t.y, o.x - t.x) - t.aim) % TAU + TAU * 1.5) % TAU - Math.PI); if (s.wide || da < .5) { hurt(g, o, s.dps * mul * (1 + t.haste) * dt, 1, t); o.flash = 0; o.burn = Math.max(o.burnT > 0 ? o.burn : 0, s.burn * mul * (1 + x('sticky'))); o.burnT = 2.5; const sh = x('shred'); if (sh) o.armor = Math.max(BARE, o.armor - sh * dt); if (x('vuln')) { o.vuln = Math.max(o.vulnT > 0 ? o.vuln : 0, x('vuln')); o.vulnT = 2; } } } g.ev.push('flame'); return;
  }
  if (!s.rate || t.cool > 0) return;
  const list = near(g, t.x, t.y, R, t.kind === 'gun' ? 'ground' : s.air ? 'air' : null).filter(f => !f.smoke || Math.hypot(f.x - t.x, f.y - t.y) < SMOKE); if (!list.length) return;
  list.sort(t.kind === 'sniper' ? (a, b) => b.hp - a.hp : (a, b) => left(a) - left(b)); const fake = list.findIndex(f => FOES[f.type].lure); if (fake > 0) list.unshift(...list.splice(fake, 1)); t.cool = s.rate; t.kick = 1; t.shots++;
  const y0 = t.y - (t.kind === 'sniper' ? 46 : 18); t.aim = Math.atan2(list[0].y - y0, list[0].x - t.x); const bx = t.x + Math.cos(t.aim) * 24, by = y0 + Math.sin(t.aim) * 24;
  const hitOne = (f, k, fx, fy) => { let d = s.dmg * mul * k * antiOf(s, f) * (t.kind === 'sniper' && FOES[f.type].fly ? .5 : 1); const r = dice(g); if (r < x('crit')) d *= 3; if (r < x('head') && !FOES[f.type].wheels && !FOES[f.type].fly) d = f.hp * 3; const q = hurt(g, f, d, s.pierce || 0, t); onHit(f, t); g.fx.push({ k: 'trace', q, x: fx, y: fy, tx: f.x, ty: f.y - 6, t: t.kind === 'mg' ? .07 : .22, big: t.kind === 'sniper' }); };
  if (t.kind === 'gun') { const f = list[0], q = pointAt(f.road, f.d + (f.held || f.stun > 0 ? 0 : FOES[f.type].sp * .55)); g.shots.push({ from: t, sx: bx, sy: by, x: bx, y: by, tx: q.x, ty: q.y, t: 0, dmg: s.dmg * mul, anti: s.anti || 1, r: s.splash, puddle: s.puddle ? s.puddle * mul * (1 + x('hot')) : 0 }); }
  else if (t.kind === 'flak') { const f = list[0], r = s.splash * (1 + x('wide')); for (const o of near(g, f.x, f.y, r, s.air ? 'air' : null)) { if (FOES[o.type].dodge && dice(g) < FOES[o.type].dodge) { o.roll = .5; continue; } hurt(g, o, s.dmg * mul * (1 + x('more')), .7, t); onHit(o, t); if (x('stun') && (o.id + t.shots) % 4 === 0) daze(o, x('stun')); } g.fx.push({ k: 'flak', x: f.x, y: f.y, r, t: .45 }); }
  else { for (const f of list.slice(0, s.multi || 1)) hitOne(f, 1, bx, by); const n = x('ric'); if (n) { const f = list[0]; near(g, f.x, f.y, 80).filter(o => o !== f).slice(0, n).forEach(o => hitOne(o, .6, f.x, f.y - 6)); } }
  g.ev.push(t.kind);
}
function stepUnit(g, u, dt) {
  u.hit = Math.max(0, u.hit - dt);
  if (u.temp != null && ((u.temp -= dt) <= 0 || u.dead > 0)) { u.gone = true; if (u.foe) u.foe.held = null; return; }
  if (u.dead > 0) { if ((u.dead -= dt * (3 + u.regen) / 4) <= 0) { u.dead = 0; u.hp = u.max; u.x = u.tower.x; u.y = u.tower.y; } return; }
  if (u.foe && (u.foe.hp <= 0 || u.foe.under || Math.hypot(u.foe.x - u.hx, u.foe.y - u.hy) > (u.reach || 72) + 23)) { if (u.foe.held === u) u.foe.held = null; u.foe = null; }
  if (!(u.tower && u.tower.stun > 0) && (!u.foe || (u.foe.held && u.foe.held !== u))) { let b = null, bs = 1e9; for (const f of g.foes) { const F = FOES[f.type]; if (f.hp > 0 && f.d > 0 && !F.fly && !F.boss && !F.leap && !f.under) { const d = Math.hypot(f.x - u.hx, f.y - u.hy); if (d < (u.reach || 72)) { const sc = d + (f.held && f.held !== u ? 500 : 0); if (sc < bs) { bs = sc; b = f; } } } } u.foe = b; }
  if (u.tower && u.tower.stun > 0 && u.foe) { if (u.foe.held === u) u.foe.held = null; u.foe = null; } // shelled: everyone back in the hole
  const tx = u.foe ? u.foe.x + (u.x < u.foe.x ? -1 : 1) * (FOES[u.foe.type].r + 5) : u.hx, ty = u.foe ? u.foe.y + 2 : u.hy, d = Math.hypot(tx - u.x, ty - u.y);
  if (d > 2) { const v = Math.min(d, 95 * dt); u.x += (tx - u.x) / d * v; u.y += (ty - u.y) / d * v; u.walk = true; } else u.walk = false;
  if (u.foe) { u.face = u.foe.x > u.x ? 1 : -1; if (d < 14) { if (!u.foe.held) u.foe.held = u; u.sw = (u.sw || 0) - dt; if (u.sw <= 0) { u.sw = .8; const f = u.foe, q = hurt(g, f, u.dmg, u.pierce, u.tower); if (q) g.fx.push({ k: 'bite', q, x: f.x - u.face * FOES[f.type].r * .6, y: f.y - 8, a: u.face > 0 ? 0 : Math.PI, t: .22 }); } } if (u.regen > 1) u.hp = Math.min(u.max, u.hp + u.max * .01 * (u.regen - 1) * dt); } else u.hp = Math.min(u.max, u.hp + u.max * .06 * (u.regen || 1) * dt);
}
function tickFx(g, dt) { for (const f of g.fx) { if (f.life == null) f.life = f.t; f.t -= dt; } g.fx = g.fx.filter(f => f.t > 0); }

// Seconds on the clock in Blitz, with 10 added for each life lost.
const clockOf = g => g.time - (g.t0 || 0) + (g.max - g.lives) * 10;

// ---------- a simple computer player, used for the practice bots and for balance tests ----------
function autoPlay(g, plan) {
  if (ended(g)) return; if (g.mode === 'speed' && g.wave && g.lives > 6 && g.foes.length < 4) callWave(g); const m = M(g);
  if (g.towers.length < Math.min(m.pads.length, 3 + g.wave * plan.grow)) { const k = plan.kinds[g.towers.length % plan.kinds.length], pad = m.rank.find(i => !towerAt(g, i)); if (g.gold >= costOf(g, pad, k)) build(g, pad, k); }
  else { const t = g.towers.filter(t => t.lv < 4).sort((a, b) => a.lv - b.lv || a.id - b.id)[0]; if (t) upgrade(g, t, t.pad % 2); else for (const o of g.towers) for (const i of [0, 1]) if (abilityCost(o, i) && buyAbility(g, o, i)) return; }
  if (plan.spells && g.cd.rain === 0 && g.foes.length > 6) { const f = lead(g.foes.filter(f => canHit(f, 'ground') && f.d > 250)); if (f) cast(g, 'rain', f.x, f.y); }
}
const PLANS = [{ kinds: ['mg', 'gun', 'mg', 'flame', 'flak', 'sniper', 'command', 'gun', 'wire', 'mg', 'dugout', 'sniper'], grow: .7, spells: true }, { kinds: ['sniper', 'mg', 'flame', 'gun', 'sniper', 'flak', 'command', 'mg', 'wire', 'gun'], grow: .6, spells: true }, { kinds: ['dugout', 'mg', 'mg', 'gun', 'flak', 'dugout', 'flame', 'mg'], grow: 1, spells: false }];
