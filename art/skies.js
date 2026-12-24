// What every battlefield looks like: the light and weather of the day, the shape and colours of the ground, what grows and stands there.
(() => {
// ---------- light and weather ----------
// sun: where it stands (x, height, z). sunC, sky, gnd: light from the sun, from above and from below. haze: colour and strength of the distance.
// air: snow, dust, embers or leaves in the wind (kind, how much). mist: thin layers lying on the ground (colour, strength). moon: the night glow map is on.
const SKIES = {
  day: { name: 'Clear day', sun: [-.56, .72, .40], sunC: [3.25, 2.8, 2.15], sky: [.42, .56, .78], gnd: [.27, .22, .16], haze: [.62, .72, .80, .7], expo: .66, glow: .045, sat: .98, warm: 1, cool: 1, night: .12, wet: 0, cloud: .34, wind: [1, .25], blur: 1, dust: 0, fall: 0 },
  dusk: { name: 'Dusk', sun: [-.86, .36, .34], sunC: [3.5, 1.85, .98], sky: [.25, .31, .46], gnd: [.17, .13, .13], haze: [.72, .42, .36, .85], expo: .88, glow: .085, sat: .9, warm: 1, cool: 2, night: .85, wet: 0, cloud: .25, wind: [.7, .1], blur: 1, dust: 0, fall: 0 },
  rain: { name: 'Rain', sun: [-.5, .8, .3], sunC: [.72, .82, .95], sky: [.47, .56, .66], gnd: [.19, .19, .19], haze: [.46, .52, .56, .95], expo: .92, glow: .07, sat: .9, warm: .35, cool: 1.5, night: .5, wet: 1, cloud: .3, wind: [2.1, .5], blur: 1, dust: 0, fall: 0 },
};
const sky = (id, from, o) => { SKIES[id] = { ...SKIES[from], ...o }; };
sky('morning', 'day', { name: 'Early morning', sun: [-.78, .48, .42], sunC: [3.3, 2.5, 1.62], sky: [.40, .50, .68], haze: [.80, .74, .66, .8], expo: .74, cloud: .22, warm: 1.3 });
sky('golden', 'day', { name: 'Late afternoon', sun: [.80, .50, .36], sunC: [3.5, 2.5, 1.45], sky: [.36, .44, .62], gnd: [.25, .19, .13], haze: [.86, .70, .52, .8], expo: .72, warm: 1.5, cloud: .26 });
sky('overcast', 'day', { name: 'Overcast', sun: [-.45, .82, .36], sunC: [1.55, 1.52, 1.46], sky: [.60, .66, .72], gnd: [.25, .23, .2], haze: [.66, .69, .70, .9], expo: .82, cloud: .42, warm: .5, cool: 1.2, sat: .93, wind: [1.5, .3] });
sky('misty', 'overcast', { name: 'Morning mist', sun: [-.7, .55, .4], sunC: [2.2, 1.9, 1.45], sky: [.52, .57, .62], haze: [.78, .77, .72, 1], expo: .78, cloud: .3, warm: .8, wind: [.5, .1] });
sky('leaden', 'overcast', { name: 'Heavy sky', sunC: [1.35, 1.24, 1.08], sky: [.50, .52, .54], gnd: [.21, .18, .15], haze: [.50, .47, .43, .95], expo: .86, sat: .88, cool: 1, warm: .7 });
sky('alpine', 'day', { name: 'Mountain sun', sun: [-.62, .62, .46], sunC: [2.45, 2.25, 1.95], sky: [.50, .60, .80], gnd: [.30, .32, .36], haze: [.70, .80, .92, .8], expo: .64, cool: 1.5, warm: .8, cloud: .28, fall: .12 });
sky('alpglow', 'alpine', { name: 'Evening on the peaks', sun: [.78, .54, .42], sunC: [2.7, 1.95, 1.45], sky: [.56, .60, .78], gnd: [.36, .36, .42], haze: [.82, .66, .66, .9], expo: .72, warm: 1.2, cool: 1.9, night: .45, fall: .1 });
sky('snowfall', 'overcast', { name: 'Snowfall', sunC: [1.35, 1.42, 1.5], sky: [.56, .64, .76], gnd: [.32, .34, .37], haze: [.74, .80, .86, 1], expo: .72, cool: 1.6, warm: .3, fall: .5, wind: [1.7, .5] });
sky('blizzard', 'snowfall', { name: 'Blizzard', sunC: [.75, .84, .95], sky: [.62, .70, .80], haze: [.80, .85, .90, 1.2], expo: .74, fall: 1, wind: [4.6, 1.1], sat: .85, cloud: .1 });
sky('thaw', 'overcast', { name: 'Thaw', sun: [-.66, .6, .42], sunC: [2.1, 1.9, 1.6], sky: [.48, .55, .66], haze: [.72, .75, .77, .95], expo: .76, wet: .28, warm: .7 });
sky('gasday', 'overcast', { name: 'Gas', sunC: [1.5, 1.5, .86], sky: [.52, .56, .36], gnd: [.24, .24, .13], haze: [.62, .64, .34, 1.1], expo: .84, warm: .8, cool: .2, wind: [1, .1] });
sky('desert', 'day', { name: 'Desert noon', sun: [-.46, .78, .42], sunC: [3.1, 2.62, 1.95], sky: [.44, .52, .64], gnd: [.36, .27, .17], haze: [.90, .80, .62, .85], expo: .62, sat: .86, warm: 1.05, cool: .6, cloud: .1, wind: [.8, .1] });
sky('desertdawn', 'desert', { name: 'Desert morning', sun: [-.80, .54, .40], sunC: [3.05, 2.3, 1.6], sky: [.44, .48, .58], haze: [.92, .72, .54, .9], expo: .72, warm: 1.4, cool: 1.3 });
sky('desertsun', 'desert', { name: 'Desert evening', sun: [.80, .52, .40], sunC: [3.15, 2.2, 1.4], sky: [.42, .43, .54], haze: [.92, .62, .42, .9], expo: .76, warm: 1.5, cool: 1.7, night: .4 });
sky('sandstorm', 'desert', { name: 'Sandstorm', sunC: [2.1, 1.6, 1.0], sky: [.56, .47, .34], haze: [.80, .62, .40, 1.15], expo: .68, dust: 1, wind: [4.2, .7], sat: .92, cool: .1 });
sky('sea', 'day', { name: 'Sea air', sun: [-.6, .66, .46], sunC: [3.1, 2.75, 2.2], sky: [.42, .58, .80], haze: [.70, .82, .88, .8], expo: .66, wind: [1.7, .5], cloud: .36 });
sky('seadawn', 'sea', { name: 'Dawn landing', sun: [.80, .44, .42], sunC: [3.0, 2.1, 1.5], sky: [.36, .43, .58], haze: [.86, .72, .66, .9], expo: .76, warm: 1.2, cool: 1.5, night: .2 });
sky('seafog', 'sea', { name: 'Sea fog', sun: [-.6, .7, .4], sunC: [1.9, 1.85, 1.7], sky: [.55, .64, .72], haze: [.76, .82, .84, 1], expo: .76, sat: .92 });
sky('night', 'day', { name: 'Moonlight', sun: [-.52, .74, .42], sunC: [.50, .68, 1.05], sky: [.13, .18, .30], gnd: [.07, .08, .11], haze: [.10, .15, .25, .85], expo: 1.34, glow: .11, sat: .9, warm: .25, cool: 2.6, night: 1, cloud: .4, wind: [.8, .2], moon: 1 });
sky('seanight', 'night', { name: 'Night at sea', sunC: [.46, .66, 1.05], haze: [.08, .15, .24, .9], wind: [1.6, .5] });
sky('embers', 'dusk', { name: 'Burning horizon', sun: [.84, .42, .34], sunC: [2.9, 1.85, 1.1], sky: [.34, .34, .42], gnd: [.21, .16, .13], haze: [.66, .42, .30, .95], expo: .92, night: .7, ember: 1, wind: [1.1, -.2] });
sky('smoke', 'leaden', { name: 'Smoke over the city', sun: [-.72, .56, .42], sunC: [2.2, 1.75, 1.2], sky: [.40, .42, .46], haze: [.56, .50, .43, 1], expo: .84, warm: 1, ember: .25 });
sky('mudrain', 'rain', { name: 'Rain on the lines', sunC: [1.25, 1.2, 1.1], sky: [.54, .58, .62], haze: [.50, .50, .48, .95], wet: .7 });
for (const k in SKIES) SKIES[k] = { ember: 0, moon: 0, ...SKIES[k] };

// ---------- the six countries ----------
// low, high, spot: colours of open ground. field: how much farmland. snow: how much lies. shape: how the land rises. rise: how far from a road it starts to.
// road is always paler and calmer than the people who walk on it.
const T = [
  { shape: 'roll', amp: 34, rise: 120, low: 0x66743c, high: 0x92904f, spot: 0x506638, field: 1, crops: [0x7d5e44, 0x94714f, 0xad955a, 0xc4ac70, 0x63753f, 0x86924f], dirt: 0x8d7753, road: [0xae966f, 0xcdb68e], rock: [0x7f7768, 0xa39a86], grass: 1, flowers: ['#bd2f1e', '#a8261a', '#d8c98a'], trees: { oak: 5, bush: 4, poplar: 1 }, woods: .34, hedge: .8, rim: 90, sky: 'day' },
  { shape: 'peaks', amp: 96, rise: 92, low: 0x8a8a78, high: 0xa19f8c, spot: 0x6f7a5c, snow: 1, dirt: 0x8f8676, road: [0xa6957c, 0xc4b296], rock: [0x6c7480, 0xa8abae], grass: 0, trees: { spruce: 6, rockpine: 1 }, woods: .62, rim: 170, sky: 'alpine' },
  { shape: 'roll', amp: 27, rise: 110, low: 0x757a48, high: 0xa09655, spot: 0x5f6d40, dirt: 0x77654b, road: [0xa59271, 0xc3b08a], rock: [0x76746a, 0x9d9a8c], grass: 1, flowers: ['#d8d3b4', '#c9b25a'], trees: { birch: 6, pine: 2, bush: 1 }, woods: .5, rim: 50, sky: 'overcast' },
  { shape: 'dunes', amp: 30, rise: 90, low: 0xb8935f, high: 0xd3b47f, spot: 0xa98452, dirt: 0xa98555, road: [0xc3a274, 0xdec197], rock: [0x8f6847, 0xc09a6c], grass: 0, trees: { scrub: 3, thorn: 1 }, woods: .1, rim: 60, sky: 'desert' },
  { shape: 'roll', amp: 24, rise: 110, crops: [0x967c55, 0xab9164, 0xb39c5e, 0xcbb678, 0x6c8449, 0x8f9f58], low: 0x6f8248, high: 0x9aa262, spot: 0x5a7044, sand: 0xcdb789, dirt: 0x8d7a58, road: [0xab946c, 0xcbb78e], rock: [0x8b877b, 0xb5b1a2], grass: 1, flowers: ['#e4dcc0', '#c98aa0'], trees: { bush: 3, pine: 2, oak: 2 }, woods: .26, rim: 60, sky: 'sea' },
  { shape: 'mud', amp: 20, rise: 90, low: 0x5d5040, high: 0x7d6d57, spot: 0x6b6446, craters: 1, dirt: 0x5a4c3d, road: [0xa08d72, 0xc2ae90], rock: [0x68625a, 0x8f877a], grass: .15, trees: { snag: 6 }, woods: .5, rim: 40, sky: 'leaden' },
];
const NIGHT = { sky: 'night', road: [0xa3977f, 0xc4b89c] };
// where a battlefield differs from its country, and what stands there: extras are placed by places.js
const L = {
  poppy: { flowers: ['#c43221', '#b3281a', '#d24a2c'], bloom: 2.6, crops: [0x8a6a4a, 0x9d7a55, 0xb79e60, 0xccb478, 0x637c42, 0x86984f], extra: ['shrine', 'hay'] },
  mill: { sky: 'morning', high: 0xa79c56, crops: [0xae9250, 0xc6ab64, 0xb99e58, 0xd2b970, 0x7a8a45, 0x9da052], flowers: ['#d9c078', '#e7dfc0'], extra: ['hay', 'hay'], hedge: .5 },
  bridge: { trees: { autumn: 5, oak: 2, poplar: 2, bush: 3 }, low: 0x6f713a, high: 0x99904d, extra: ['hay'] },
  aubin: { sky: 'golden', trees: { oak: 4, poplar: 3, bush: 3 }, low: 0x62773b, extra: ['vines', 'shrine'], hedge: .6 },
  farms: { low: 0x86833f, high: 0xb5a45c, crops: [0x9a7850, 0xab875b, 0xb99f58, 0xd3ba74, 0x6f8646, 0x93a052], extra: ['hay', 'hay', 'cart'], trees: { poplar: 3, oak: 3, bush: 3 } },
  sunken: { sky: 'thaw', crops: [0x7a5f48, 0x8d7252, 0x9d8a58, 0xb0a06a, 0x62703f, 0x7c8450], low: 0x5a673a, high: 0x7d7e48, dirt: 0x5f4e39, road: [0x8d785a, 0xaa9672], field: .45, trees: { willow: 4, oak: 2, bush: 3 }, extra: ['reeds'], bank: 1 },
  orchard: { low: 0x66803b, high: 0x92a04f, orchard: [215, 175, 745, 365], woods: .16, sky: 'morning', field: .6, flowers: ['#f0e2d8', '#e8c3c0', '#e4dcc0'], bloom: 1.6, extra: ['fence'] },
  night: { ...NIGHT, field: .7, extra: ['line', 'lamps'], line: [[-200, 60], [300, 20], [640, 40], [1200, -30]] },
  chateau: { sky: 'golden', low: 0x5e7639, high: 0x8c964d, trees: { oak: 6, poplar: 2, bush: 2 }, woods: .46, field: .45, extra: ['garden'] },
  ridge: { sky: 'alpine', extra: ['posts'] },
  hairpin: { snow: .62, sky: 'alpine', amp: 104, extra: ['cornice', 'posts'], low: 0x7f8468 },
  tunnel: { snow: 1.05, rock: [0x687080, 0xa6a8ae], sky: 'alpglow', extra: ['posts'] },
  lake: { snow: 1.1, sky: 'snowfall', amp: 74, extra: ['hut', 'icefish'] },
  cable: { snow: .9, sky: 'alpine', extra: ['posts'], woods: .36 },
  peaks: { snow: .55, low: 0x76835a, high: 0x9ba47a, spot: 0x5f7350, grass: .5, flowers: ['#dfe0ee', '#8d7fc0'], amp: 78, sky: 'alpine', trees: { spruce: 6, pine: 3 }, extra: ['hut'] },
  dam: { snow: .32, low: 0x6f7f50, high: 0x96a06c, spot: 0x5b7048, grass: .7, flowers: ['#e4e0d0', '#c9b85a'], amp: 84, sky: 'morning', trees: { pine: 5, spruce: 3 }, woods: .42, bed: 0xa9a08c },
  nest: { snow: .72, sky: 'alpglow', amp: 116, spiral: 1, extra: ['posts'] },
  white: { snow: 1.25, sky: 'snowfall', amp: 112, extra: ['cornice', 'posts', 'wirelines'] },
  birch: { sky: 'misty', extra: ['cart', 'fence'], low: 0x7c7b42, high: 0xaa9850, woods: .72, trees: { birch: 8, bush: 1 }, flowers: ['#cdbb5e'] },
  gas: { sky: 'overcast', low: 0x7f7c40, high: 0xa2985a, trees: { snag: 5, birch: 2, bush: 1 }, craters: .4, extra: ['line', 'wire', 'graves'] },
  drops: { snow: .42, patchy: 1, low: 0x757550, high: 0x9b9670, sky: 'thaw', trees: { birch: 5, spruce: 3 }, grass: .5, extra: ['sledge'] },
  marsh: { low: 0x5c6b41, high: 0x828450, spot: 0x4c5e3c, sky: 'misty', trees: { snag: 3, birch: 3, willow: 2, bush: 2 }, woods: .55, amp: 12, extra: ['reeds', 'reeds', 'boardwalk'], marsh: 1 },
  rail: { low: 0x85794a, high: 0xa29a66, spot: 0x7f7a42, trees: { autumn: 4, birch: 3, bush: 2 }, sky: 'golden', extra: ['telegraph', 'boxcars'] },
  junction: { field: .8, low: 0x8a8250, high: 0xb3a468, crops: [0x86694a, 0x9b7b55, 0xb09a5c, 0xc8b272, 0x73834a, 0x929a58], sky: 'overcast', extra: ['telegraph', 'hay'] , woods: .3 },
  fords: { field: .3, hedge: .3, crops: [0x86694a, 0x9b7b55, 0xb09a5c, 0xc8b272, 0x6d8249, 0x8f9a58], low: 0x6d7a47, high: 0x9b9c5c, sky: 'day', trees: { oak: 3, birch: 3, willow: 3, bush: 2 }, extra: ['raft', 'hay', 'cart', 'fence'], woods: .55 },
  retreat: { snow: .62, patchy: 1, low: 0x7f7c5c, high: 0xa8a184, sky: 'snowfall', trees: { birch: 4, spruce: 4, snag: 2 }, extra: ['carts', 'graves'], grass: .3, woods: .45 },
  dunes: { sky: 'desert', amp: 44, low: 0xc49f69, high: 0xdcbf8d, extra: ['bones', 'caravan'], woods: .03 },
  oasis: { shape: 'dunes', amp: 26, low: 0xb99a5c, high: 0xd6b87a, spot: 0x8a8a4a, green: 1, trees: { palm: 7, scrub: 2 }, woods: .5, sky: 'desertdawn', extra: ['tents', 'camp'] },
  fort: { shape: 'mesa', amp: 40, low: 0xc0935c, high: 0xd8b27a, sky: 'desertsun', extra: ['jars'], woods: .12 },
  wadi: { shape: 'mesa', amp: 54, low: 0xb07c4f, high: 0xcfa06c, spot: 0x9e6d45, rock: [0x84492f, 0xc07c4e], road: [0xc0a47c, 0xdcc49e], dirt: 0x9c7450, sky: 'desert', bed: 0xd2bb95, woods: .12 },
  caravan: { sky: 'desertdawn', amp: 26, extra: ['caravan', 'caravan', 'bones', 'camp'], woods: .07, low: 0xb58d62, high: 0xcfae80 },
  quick: { sky: 'desert', amp: 24, low: 0xc09d6b, high: 0xd9bd8b, extra: ['bones'], woods: .07 },
  wells: { shape: 'mesa', amp: 30, low: 0xb39159, high: 0xd0b480, road: [0xc3a272, 0xdec298], sky: 'desertsun', trees: { palm: 3, scrub: 4, thorn: 2 }, woods: .2, extra: ['camp'] },
  hejaz: { shape: 'mesa', amp: 48, low: 0xa9774a, high: 0xc99a68, rock: [0x7c452d, 0xb87650], road: [0xbf9c70, 0xdabb8f], sky: 'desert', extra: ['telegraph', 'boxcars'], woods: .1 },
  gaza: { shape: 'roll', amp: 20, field: .9, crops: [0xa07a4c, 0xb48c5a, 0xb79c58, 0xd0b775, 0x7d8a48, 0x9fa35a], low: 0xa08f52, high: 0xc6af74, spot: 0x828248, trees: { palm: 3, olive: 5, scrub: 2 }, woods: .3, sky: 'desertdawn', extra: ['oldtown'] },
  lowtide: { sky: 'sea', extra: ['boats', 'pier'], beach: 90 },
  light: { ...NIGHT, sky: 'seanight', extra: ['boats'], beach: 40, rocky: 1 },
  mole: { sky: 'seafog', quay: 1, low: 0x9c9474, high: 0xb8ae8c, spot: 0x8a8a5e, grass: .3, woods: .16, beach: 26, extra: ['harbor', 'boats'], trees: { bush: 2, pine: 1 } },
  isles: { sky: 'sea', low: 0x7d8a4c, high: 0xacab6c, beach: 80, trees: { pine: 5, bush: 3, poplar: 1 }, extra: ['boats', 'stacks'], woods: .34 },
  cliffs: { sky: 'sea', field: .8, low: 0x6f8846, high: 0xa3ad68, crops: [0x9b8458, 0xb39a68, 0xb9a260, 0xcfba7c, 0x6f8c48, 0x94a65a], chalk: 1, beach: 0, extra: ['stacks', 'fence'], hedge: .6, woods: .2 },
  pens: { sky: 'seafog', beach: 40, extra: ['harbor', 'boats'], quayAt: 1 },
  landing: { sky: 'seadawn', field: .75, beach: 110, extra: ['obstacles', 'craft', 'bunkers'], woods: .28, hedge: .8 },
  raid: { ...NIGHT, sky: 'seanight', beach: 34, extra: ['harbor', 'boats', 'lamps'], woods: .2 },
  salient: { sky: 'mudrain', low: 0x625a3c, high: 0x7f7450, extra: ['line', 'trench', 'wire', 'graves'], grass: .3, craters: 1.1 },
  siege: { low: 0x6a6046, high: 0x8c7f5e, extra: ['gun', 'line', 'trench', 'wire'], sky: 'leaden', craters: .7 },
  spring: { low: 0x6b6e42, high: 0x909066, spot: 0x586a3c, trees: { snag: 4, bush: 3, birch: 1 }, grass: .8, craters: .6, extra: ['line', 'trench', 'wire', 'tanks'], sky: 'misty', flowers: ['#d8d3b4', '#c43221'] },
  noman: { sky: 'embers', low: 0x665a49, high: 0x86755f, road: [0xab9778, 0xcab694], craters: 1.3, extra: ['line', 'wire', 'tanks', 'wire'] },
  hinden: { sky: 'mudrain', low: 0x5a5547, high: 0x7c745f, extra: ['gun', 'line', 'bunkers', 'trench', 'wire', 'teeth'], craters: 1 },
  city: { town: 1, amp: 8, low: 0x7b7262, high: 0x9a907e, spot: 0x6b6a52, dirt: 0x71675a, road: [0xb0a590, 0xcfc4ae], craters: .25, sky: 'smoke', woods: .14, trees: { snag: 2, oak: 1, bush: 2 }, extra: ['gun'], rim: 10 },
  last: { sky: 'embers', low: 0x6a5e45, high: 0x8d7a5c, spot: 0x5f6340, road: [0xab9778, 0xcab694], craters: 1.1, extra: ['gun', 'line', 'wire', 'tanks', 'trench', 'graves'] },
};
const looks = new Map();
const lookOf = m => { let l = looks.get(m.id); if (!l) looks.set(m.id, l = { flowers: [], crops: [0, 0, 0, 0, 0, 0], field: 0, snow: 0, craters: 0, hedge: 0, extra: [], beach: 0, bloom: 1, sand: 0xc9b283, ...T[m.chapter], ...L[m.id] }); return l; };
// the sky for this moment: the map's own, or what the wave brings with it
const skyOf = (m, g) => { const own = lookOf(m).sky; if (!g) return own; if (g.storm) return 'blizzard'; if (g.sand) return 'sandstorm'; if (g.gas) return 'gasday'; return own; };
ART.SKIES = SKIES; ART.lookOf = lookOf; ART.skyOf = skyOf;
})();
