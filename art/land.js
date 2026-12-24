// The country: hills, cliffs, dunes, fields, roads, rivers, lakes and the sea. Reads only the map and its look (skies.js).
// Roads, building places and headquarters lie exactly where maps.js puts them, on level ground, and nothing in front of them ever stands in the way of the camera.
// Past the painted ground the land goes on as its own mirror image, so there is never an empty edge.
(() => {
const T = THREE, { Kit, U, HEAD, LIGHT, LIN, VNOISE, fbm, noise, h2, rnd, lerp, clamp, ease, mix, solid, PI, LAY, lookOf } = ART, { sin, cos, hypot: hyp, abs, max, min, floor, sqrt } = Math;
const WATER = -5.5, FAR = 240, SIGHT = .68; // SIGHT: how fast ground may rise towards the camera without hiding what is behind it
const hf = T.DataUtils.toHalfFloat, c3 = h => new T.Vector3((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255);
// a closed outline with soft corners, as in the painted maps
const round = p => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], s = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], e = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], n = max(4, Math.ceil(hyp(e[0] - s[0], e[1] - s[1]) / 14)); for (let j = 0; j < n; j++) { const t = j / n, u = 1 - t; o.push({ x: u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], y: u * u * s[1] + 2 * u * t * b[1] + t * t * e[1] }); } } return o; };
const FOLD = `uniform vec4 box,fw;vec2 fold(vec2 u){vec2 a=-u,b=u-1.;vec2 s=mix(fw.yw,fw.xz,step(u,vec2(0)));vec2 t=mod(max(a,b),2.*s);t=min(t,2.*s-t);return mix(mix(1.-t,t,step(u,vec2(0))),u,step(0.,u)*step(u,vec2(1)));}vec2 turned(vec2 u){vec2 a=-u,b=u-1.;vec2 s=mix(fw.yw,fw.xz,step(u,vec2(0)));vec2 m=max(a,b),t=mod(m,2.*s);return 1.-2.*step(0.,m)*step(t,s);}`;
class Land {
  constructor(m, q) { this.m = m; this.q = q; this.look = lookOf(m); this.group = new T.Scene(); this.made = []; const mx = 300;
    this.s = 4; this.x0 = -mx; this.z0 = -360; this.nx = Math.ceil((m.w + mx * 2) / 4) + 1; this.nz = Math.ceil((m.h + 690) / 4) + 1; this.x1 = this.x0 + (this.nx - 1) * 4; this.z1 = this.z0 + (this.nz - 1) * 4; // what is painted
    const ex = max(640, m.w * .68); this.X0 = -ex; this.X1 = m.w + ex; this.Z0 = -m.h * 1.62 - 60; this.Z1 = m.h * 2.22 + 60; // what is there: upright phones see that far
    this.level = this.look.chalk ? -40 : this.look.quay ? -11 : WATER; this.high = m.tide ? 4.3 : 0; this.tide = 0; this.sites = []; this.measure(); }
  // places outside the painted ground are looked up in its margin, to and fro, as in two facing mirrors
  fold(v, a, b, p, q) { let t; if (v < a) { t = (a - v) % (2 * p); return t > p ? 2 * p - t : t; } if (v > b) { t = (v - b) % (2 * q); return b - a - (t > q ? 2 * q - t : t); } return v - a; }
  fx(x) { return this.fold(x, this.x0, this.x1, 240, 240); }
  fz(z) { return this.fold(z, this.z0, this.z1, 290, 260); }
  bil(D, x, z) { const u = min(this.fx(x) / this.s, this.nx - 1.001), v = min(this.fz(z) / this.s, this.nz - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * this.nx + i; return (D[o] * (1 - a) + D[o + 1] * a) * (1 - b) + (D[o + this.nx] * (1 - a) + D[o + this.nx + 1] * a) * b; }
  // the distance to the nearest of some lines, up to R
  span(lines, R, D = new Float32Array(this.nx * this.nz).fill(R)) { const { nx, nz, s, x0, z0 } = this; for (const P of lines) for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.y - a.y, L = dx * dx + dz * dz || 1, i0 = max(0, floor((min(a.x, b.x) - R - x0) / s)), i1 = min(nx - 1, Math.ceil((max(a.x, b.x) + R - x0) / s)), j0 = max(0, floor((min(a.y, b.y) - R - z0) / s)), j1 = min(nz - 1, Math.ceil((max(a.y, b.y) + R - z0) / s)); for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const x = x0 + k * s - a.x, z = z0 + j * s - a.y, t = clamp((x * dx + z * dz) / L), ex = x - dx * t, ez = z - dz * t, d = ex * ex + ez * ez, o = j * nx + k; if (d < D[o] * D[o]) D[o] = sqrt(d); } } return D; }
  // how far inside an outline: positive inside, negative outside
  within(P) { const { nx, nz, s, x0, z0 } = this, D = this.span([[...P, P[0]]], FAR); for (let j = 0; j < nz; j++) { const z = z0 + j * s, X = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a.y > z !== b.y > z) X.push(a.x + (z - a.y) / (b.y - a.y) * (b.x - a.x)); } X.sort((a, b) => a - b); let k = 0; for (let i = 0; i < nx; i++) { const x = x0 + i * s; while (k < X.length && X[k] < x) k++; if (!(k & 1)) D[j * nx + i] *= -1; } } return D; }
  measure() { const { nx, nz, s, x0, z0, m, look: L } = this, n = nx * nz;
    const ext = (P, bend) => { const a = P[0], b = P[1], l = hyp(b.x - a.x, b.y - a.y), u = [(a.x - b.x) / l, (a.y - b.y) / l]; return [{ x: a.x + u[0] * 1500, y: a.y + u[1] * 1500 + bend }, { x: a.x + u[0] * 260, y: a.y + u[1] * 260 }, ...P]; };
    this.roads = []; this.tunnels = []; m.paths.forEach((r, i) => { const P = m.wade ? r.pts : ext(r.pts, m.rail && i === 0 ? 0 : 40); let run = []; for (const p of P) { const under = (r.dark || []).some(z => p.d > z[0] && p.d < z[1]); if (under) { if (run.length) { this.roads.push(run); run = []; } } else run.push(p); } if (run.length) this.roads.push(run); for (const z of r.dark || []) this.tunnels.push(r.pts.filter(p => p.d >= z[0] && p.d <= z[1])); });
    this.road = this.span(this.roads, 170); this.dark = this.tunnels.length ? this.span(this.tunnels, 170) : null; this.rail = null; if (m.rail) { const P = this.roads[0].slice().sort((a, b) => a.x - b.x), y = q => { let i = 1; while (i < P.length - 1 && P[i].x < q) i++; const a = P[i - 1], b = P[i]; return lerp(a.y, b.y, clamp((q - a.x) / (b.x - a.x || 1))); }; this.rail = P.filter(p => p.x > x0 && p.x < this.x1); for (let x = x0; x > this.X0 - 40; x -= 14) this.rail.unshift({ x, y: y(this.fx(x) + x0) }); }
    const pd = this.pd = new Float32Array(n).fill(130); for (const p of m.pads) this.span([[{ x: p[0], y: p[1] }, { x: p[0], y: p[1] }]], 130, pd);
    // water
    const wet = this.wet = new Float32Array(n).fill(FAR); this.river = null; if (m.river) { const N = m.river, a = N[0], b = N[N.length - 1], tall = abs(b[1] - a[1]) > abs(b[0] - a[0]), K = tall ? [[a[0] + 130, a[1] - 540], [a[0] + 95, a[1] - 330], [a[0] + 20, a[1] - 150], ...N, [b[0] - 30, b[1] + 130], [b[0] + 40, b[1] + 330]] : [[a[0] - 520, a[1] - 60], [a[0] - 300, a[1] - 40], [a[0] - 130, a[1] - 12], ...N, [b[0] + 140, b[1] + 16], [b[0] + 320, b[1] + 60], [b[0] + 560, b[1] + 50]]; this.river = curve(K).pts; this.span([this.river], FAR, wet); }
    const pond = (m.deco || []).filter(d => d[0] === 'pond').map(d => Array.from({ length: 12 }, (_, i) => [d[1] + cos(i * PI / 6) * 78, d[2] + sin(i * PI / 6) * 46])), out = P => P.map(([x, y]) => [x <= -150 ? x - 2600 : x >= m.w + 150 ? x + 2600 : x, y <= -150 ? y - 2600 : y >= m.h + 150 ? y + 2600 : y]), seas = [...(m.sea || []), ...(m.lake ? [m.lake] : []), ...pond].map(out).map(round), isles = (m.isle || []).map(out).map(round); this.shores = [...seas, ...isles]; this.sea = null; // outlines that leave the map run on
    if (seas.length || isles.length) { const S = this.sea = new Float32Array(n).fill(isles.length ? FAR : -FAR); for (const P of isles) { const D = this.within(P); for (let i = 0; i < n; i++) S[i] = min(S[i], -D[i]); } for (const P of seas) { const D = this.within(P); for (let i = 0; i < n; i++) S[i] = max(S[i], D[i]); } for (const q of m.islet || []) for (let i = 0; i < n; i++) S[i] = min(S[i], hyp(x0 + i % nx * s - q[0], z0 + (i / nx | 0) * s - q[1]) - q[2]);
      const keep = m.ice || m.wade ? 0 : 1; for (let i = 0; i < n; i++) { const x = x0 + i % nx * s, z = z0 + (i / nx | 0) * s; if (!L.quay) S[i] += (noise(x * .035, z * .035, 12) - .5) * 13 + (noise(x * .11, z * .11, 13) - .5) * 4; if (keep) S[i] = min(S[i], this.road[i] - 42, this.pd[i] - 47); wet[i] = min(wet[i], 37 - S[i]); } }
    // where a road crosses the river
    this.bridges = []; if (this.river) m.paths.forEach(r => { for (let i = 1; i < r.pts.length; i++) for (let j = 1; j < this.river.length; j++) { const a = r.pts[i - 1], b = r.pts[i], c = this.river[j - 1], d = this.river[j], D = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x); if (!D) continue; const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / D, u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / D; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const k = lerp(a.d, b.d, t), o = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), at: k }; if (this.bridges.some(q => hyp(q.x - o.x, q.y - o.y) < 60)) continue; const p = pointAt(r, k - 34), q = pointAt(r, k + 34); o.a = Math.atan2(q.y - p.y, q.x - p.x); this.bridges.push(o); } }); }
  okay(x, z, a, b, c) { return this.bil(this.road, x, z) > a && this.bil(this.wet, x, z) > b && this.bil(this.pd, x, z) > c && hyp(this.m.hq[0] - x, this.m.hq[1] - z) > 95; }
  // ---------- the lie of the land ----------
  *shape() { const { nx, nz, s, x0, z0, m, look: L, road, wet, pd, dark, sea } = this, H = this.H = new Float32Array(nx * nz), sd = m.no * 31, r = rnd(sd + 5), mk = this.mk = new Uint16Array(nx * nz * 4), [hx, hz] = m.hq, peaks = (m.deco || []).filter(d => d[0] === 'peak' || d[0] === 'mill'), amp = L.amp, half = v => hf(clamp(v));
    const natural = (x, z) => { if (L.shape === 'peaks') { const a = 1 - abs(fbm(x * .0040 + 3, z * .0048, sd, 3) * 2 - 1), b = 1 - abs(fbm(x * .013, z * .015, sd + 4, 2) * 2 - 1); return (a * a * a * 1.2 + .05 + b * a * .28) * amp + fbm(x * .035, z * .035, sd + 9, 2) * 3; } if (L.shape === 'mesa') { const q = fbm(x * .0046, z * .0056, sd, 4); return ease(.47, .505, q) * amp * .5 + ease(.57, .6, q) * amp * .5 + q * 9; } if (L.shape === 'dunes') { const q = fbm(x * .0042, z * .0042, sd, 3), u = (x * .36 + z + q * 250 + noise(x * .018, z * .018, sd) * 34) / 138, f = u - floor(u), k = f < .7 ? f / .7 : (1 - f) / .3; return amp * k * k * (3 - 2 * k) * (.12 + 1.25 * ease(.3, .62, fbm(x * .0036, z * .005, sd + 8, 2))) + fbm(x * .03, z * .03, sd, 2) * 2; } return (fbm(x * .006, z * .006, sd, 3) - .43) * amp + (fbm(x * .03, z * .03, 9, 2) - .5) * (L.shape === 'mud' ? 7 : 3); };
    const cragged = L.shape === 'peaks' || L.shape === 'mesa';
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s, o = j * nx + i, rd = road[o], q = pd[o]; const rise = L.rise * (cragged ? .42 + noise(x * .011, z * .011, 4) * .9 : 1), hq = hyp(hx - x, (hz - z) * 1.1); let h = natural(x, z) * ease(27, rise, rd) * ease(44, 44 + rise * .62, q) * ease(72, 150, hq);
        const side = max(0, -x - 30, x - m.w - 40), up = max(0, -z - 30), low = max(0, z - m.h - 30); h += L.rim * (ease(0, 380, side) * .7 + ease(0, 340, up) + ease(0, 300, low) * .25) * (.35 + fbm(x * .0065, z * .0065, 21, 3)) * ease(30, 110, rd);
        for (const p of peaks) { const d = hyp(p[1] - x, (p[2] - z) * 1.15), big = p[0] === 'peak'; if (d < 175) { const a = 1 - abs(fbm(x * .016, z * .016, sd + 3, 3) * 2 - 1); h = max(h, h * .4 + (big ? ease(165, 6, d) * (96 + a * 52) : ease(170, 30, d) * 15) * ease(26, 78, rd)); } }
        if (dark) h = max(h, h * .5 + ease(105, 26, dark[o]) * ease(24, 62, rd) * (44 + fbm(x * .03, z * .03, 7, 2) * 22));
        if (sea && !L.chalk) h *= ease(37, 37 + max(70, L.beach * 1.5), wet[o]); H[o] = h; } if (j % 90 === 89) yield; }
    // the camera looks north and down: ground south of a road or a building place may only rise slowly
    const cap = this.cap = new Float32Array(nx * nz); this.padH = m.pads.map((p, i) => { const k = m.ground[i], b = cragged ? clamp((this.bil(H, p[0] - 55, p[1] - 45) + this.bil(H, p[0] + 55, p[1] - 45)) * .22, 0, dark && this.bil(dark, ...p) < 90 ? 26 : 12) : 0; return k === 'high' ? 13 + b : k === 'mud' ? -1.6 : k === 'low' ? -2.6 : .8 + b; });
    const base = new Float32Array(nx * nz).fill(-99); for (let o = 0; o < nx * nz; o++) if (road[o] < 24) base[o] = 0; m.pads.forEach((p, k) => { for (let j = floor((p[1] - 36 - z0) / s); j <= (p[1] + 36 - z0) / s; j++) for (let i = floor((p[0] - 36 - x0) / s); i <= (p[0] + 36 - x0) / s; i++) if (hyp(x0 + i * s - p[0], z0 + j * s - p[1]) < 36) base[j * nx + i] = this.padH[k]; }); for (let o = 0; o < nx * nz; o++) if (hyp(x0 + o % nx * s - hx, z0 + (o / nx | 0) * s - hz) < 66) base[o] = 1;
    for (let i = 0; i < nx; i++) { let c = 400; for (let j = 0; j < nz; j++) { const o = j * nx + i; c = min(400, c + s * SIGHT); if (base[o] > -90) c = min(c, base[o]); cap[o] = c; } }
    for (let t = 0; t < 2; t++) for (let j = 0; j < nz; j++) for (let i = nx - 2, k = 1; i >= 1 && i < nx - 1; i--) { const o = j * nx + i; cap[o] = min(cap[o], cap[o + 1] + 5, cap[o - 1] + 5); k++; }
    for (let j = 0; j < nz; j++) for (let i = 1; i < nx; i++) { const o = j * nx + i; cap[o] = min(cap[o], cap[o - 1] + 5); }
    { const R = 5, a = new Float32Array(nx), b = new Float32Array(nx); for (let j = 0; j < nz; j++) { const O = j * nx; for (let i = 0; i < nx; i++) { let v = 1e9; for (let k = max(0, i - R); k <= min(nx - 1, i + R); k++) v = min(v, cap[O + k]); a[i] = v; } for (let q = 0; q < 2; q++) { for (let i = 0; i < nx; i++) { let v = 0; for (let k = -3; k <= 3; k++) v += a[clamp(i + k, 0, nx - 1)]; b[i] = v / 7; } a.set(b); } for (let i = 0; i < nx; i++) cap[O + i] = min(cap[O + i], a[i]); } } // no furrows on the slopes
    for (let o = 0; o < nx * nz; o++) { const c = cap[o] + 1; if (H[o] > c - 14) { const k = clamp((H[o] - c + 14) / 28); H[o] = c - 14 + 14 * (1 - (1 - k) * (1 - k)) ; } } yield;
    // building places, headquarters, the road, the shore
    let flats = null; if (m.tide) { const Q = this.shores.flat(), near = m.low.map(i => { const [x, z] = m.pads[i]; let b = null, d = 1e9; for (const q of Q) { const e = hyp(q.x - x, q.y - z); if (e < d) { d = e; b = q; } } return [{ x, y: z }, { x: b.x, y: b.y }]; }); flats = this.span(near, 90); } // creeks that let the tide in to the low places
    const beach = L.beach || (sea ? (L.marsh ? 14 : 30) : 0), lv = this.level, clay = !sea || m.ice;
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s, o = j * nx + i, rd = road[o], w = wet[o], sh = w - 37; let h = H[o], hq = hyp(hx - x, (hz - z) * 1.1);
        if (pd[o] < 66) m.pads.forEach((p, k) => { const d = hyp(p[0] - x, p[1] - z); if (d < 66) { const t = this.padH[k], up = m.ground[k] === 'high'; h = lerp(h, t, up ? ease(55, 41, d + (noise(x * .09, z * .09, 6) - .5) * 5) : ease(60, 37, d)); } }); if (hq < 130) h = lerp(h, 1, ease(120, 74, hq));
        if (flats) { if (h < .4 && sh > beach) h = .4; h = lerp(h, min(h, -2.7), ease(64, 38, flats[o] + (noise(x * .05, z * .05, 7) - .5) * 16)); }
        const lip = sin(clamp((rd - 18) / 9) * PI) * 1.2 - (1 - ease(10, 20, rd)) * .7, rk = ease(34, 21, rd); h = lerp(h, 0, rk) + lip * (sea && sh < 12 ? .3 : 1);
        if (this.river) { h += (h + 1 > 0 ? -(h - .3) : 0) * ease(74, 46, w) * .85; h = lerp(h, -15 + noise(x * .05, z * .05, 3) * 3, ease(44, 27, w)); }
        else if (sea) { if (m.ice) { h = lerp(h, -2.2, ease(26, 2, sh)); } else if (L.chalk) { h = sh > 0 ? lerp(-22, h + 2.5 * ease(22, 5, sh), ease(0, 9, sh)) : lerp(-22, lv - 9, ease(0, -14, sh)); } else if (L.quay) { h = sh > 5 ? h : lerp(max(h, .6), lv - 12, ease(5, -2, sh)); }
          else { if (sh > 0) { const p = lv + sh * (6.4 / beach); h = lerp(min(p, h), h, max(ease(beach * .75, beach * 1.35, sh), m.wade ? 0 : ease(36, 24, rd))); } else h = lv - min(5, -sh * .2) - ease(0, 110, -sh) * 13; if (m.wade && rd < 46 && sh < 40) h = max(h, lerp(-60, sh > 0 ? h : lv - 1.2 + sh * .085, ease(50, 10, rd))); } }
        H[o] = h; } if (j % 90 === 89) yield; }
    // shell holes
    this.craters = []; const want = L.craters ? L.craters * (m.w + 400) * (m.h + 300) / 15000 : m.chapter === 0 && L.sky !== 'morning' ? 7 * m.w / 960 : 0; m.pads.forEach((p, i) => { if (m.ground[i] === 'front') for (let k = 0; k < 5; k++) { const a = r() * 6.28, d = 47 + r() * 14, x = p[0] + cos(a) * d, z = p[1] + sin(a) * d; if (this.bil(road, x, z) > 27 && this.bil(wet, x, z) > 60) this.craters.push([x, z, 7 + r() * 5]); } });
    for (let i = 0, k = 0; i < want * 8 && k < want; i++) { const x = lerp(this.x0, this.x1, r()), z = lerp(this.z0, this.z1, r()), c = 7 + r() * r() * (L.craters ? 24 : 9); if (this.bil(road, x, z) > 24 + c * 1.35 && this.bil(pd, x, z) > 40 + c && this.bil(wet, x, z) > 62 && hyp(hx - x, hz - z) > 100 + c) { this.craters.push([x, z, c]); k++; } }
    const K = new Float32Array(nx * nz); for (const [x, z, c] of this.craters) { const R = c * 1.95, i0 = max(0, floor((x - R - x0) / s)), i1 = min(nx - 1, Math.ceil((x + R - x0) / s)); for (let j = max(0, floor((z - R - z0) / s)); j <= min(nz - 1, (z + R - z0) / s); j++) for (let i = i0; i <= i1; i++) { const d = hyp(x0 + i * s - x, z0 + j * s - z) / c, o = j * nx + i; if (d > 1.95) continue; K[o] = max(K[o], 1 - d / 1.95); H[o] += d < 1 ? c * (-.36 * (1 - d * d) + .1) : c * .1 * max(0, 1 - (d - 1) / .8); } } this.K = K;
    // what covers the ground: holes, bogs, trodden yards, gravel beds
    const yards = [...(m.deco || []).filter(d => !['peak', 'pond', 'mill', 'wall', 'sub', 'dam', 'cable'].includes(d[0])).map(d => [d[1], d[2] + 6, 70]), ...(m.village ? m.village.at.map(v => [v[0], v[1] + 4, m.village.well ? 52 : 80]) : []), ...(m.relic ? [[m.relic[0], m.relic[1], 62]] : [])], beds = L.bed ? m.paths.flatMap(p => p.spans.map(z => { const a = []; for (let d = z[0]; d <= z[1]; d += 12) a.push(pointAt(p, d)); return a; })) : [], B = beds.length ? this.span(beds, 60) : null; this.yards = yards; if (B) this.bed = B;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s, o = j * nx + i; let g = 0, y = 0; for (const q of m.mire || []) { const d = hyp(q[0] - x, q[1] - z) + (fbm(x * .013, z * .013, 31, 2) - .5) * 60; g = max(g, ease(q[2] + 6, q[2] - 30, d)); } for (const q of yards) y = max(y, ease(q[2], q[2] * .5, hyp(q[0] - x, (q[1] - z) * 1.25))); if (g > 0 && road[o] > 20) H[o] -= g * 2.4 * ease(20, 34, road[o]); mk[o * 4] = half(K[o]); mk[o * 4 + 1] = half(g); mk[o * 4 + 2] = half(y); mk[o * 4 + 3] = B ? half(ease(46, 26, B[o])) : 0; } yield; }
  h(x, z) { return this.bil(this.H, x, z); }
  signs(g, dt, view) { if (this.sign) this.sign.follow(view, g, dt); }
  cast(view, g) { if (this.sign) this.sign.cast(view, g); }
  heightAt(x, z) { return this.foot(x, z); }
  // where feet and wheels are: on a bridge it is the deck, on the ice its surface, in the surf they wade
  foot(x, z) { let h = this.bil(this.H, x, z); for (const b of this.bridges) { const c = cos(b.a), s = sin(b.a), dx = x - b.x, dz = z - b.y, u = dx * c + dz * s, v = -dx * s + dz * c; if (abs(u) < 62 && abs(v) < 26) h = max(h, 2.2 + 3.4 * (1 - (u / 62) ** 2)); } if (this.rail && this.bil(this.road, x, z) < 14) h += .9; return h; }
  normal(x, z) { const e = 5; return ART.norm([this.h(x - e, z) - this.h(x + e, z), 2 * e, this.h(x, z - e) - this.h(x, z + e)]); }
  // ---------- fields: a crooked patchwork, one seed to a cell ----------
  patch() { const r = rnd(this.m.no * 5 + 77), cx = 168, cz = 128, a = Math.ceil((this.x1 - this.x0) / cx) + 4, b = Math.ceil((this.z1 - this.z0) / cz) + 4, D = this.seeds = new Float32Array(a * b * 4); for (let j = 0, o = 0; j < b; j++) for (let i = 0; i < a; i++) { D[o++] = this.x0 + (i - 2 + .18 + r() * .64) * cx; D[o++] = this.z0 + (j - 2 + .18 + r() * .64) * cz; D[o++] = r() < this.look.field ? floor(r() * 2.999) : 3 + floor(r() * 1.999); D[o++] = (r() - .5) * 1.1 + (r() < .5 ? PI / 2 : 0); } this.cells = [a, b, cx, cz]; const t = this.seedT = new T.DataTexture(D, a, b, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; }
  field(x, z) { x = this.fx(x) + this.x0; z = this.fz(z) + this.z0; const [A, B, cx, cz] = this.cells, S = this.seeds, wx = x + (noise(x * .02, z * .02, 5) - .5) * 26, wz = z + (noise(x * .02, z * .02, 6) - .5) * 26, ci = floor((wx - this.x0) / cx) + 2, cj = floor((wz - this.z0) / cz) + 2; let a = 1e9, b = 1e9, k = 0; for (let j = max(0, cj - 1); j <= min(B - 1, cj + 1); j++) for (let i = max(0, ci - 1); i <= min(A - 1, ci + 1); i++) { const o = (j * A + i) * 4, dx = (S[o] - wx) * .8, dz = S[o + 1] - wz, d = dx * dx + dz * dz; if (d < a) { b = a; a = d; k = o; } else if (d < b) b = d; } return { k: k / 4, type: S[k + 2], a: S[k + 3], edge: sqrt(b) - sqrt(a) }; }
  // ---------- making everything, a piece at a time ----------
  *steps(gl) { const L = this.look; for (const _ of this.shape()) yield ['Shaping the land', .15]; this.patch(); const { nx, nz } = this, f = new Uint16Array(nx * nz * 4); for (let i = 0; i < nx * nz; i++) { f[i * 4] = hf(this.H[i]); f[i * 4 + 1] = hf(this.road[i]); f[i * 4 + 2] = hf(this.wet[i]); f[i * 4 + 3] = hf(this.pd[i]); } const tex = d => { const t = new T.DataTexture(d, nx, nz, T.RGBAFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = 1002; t.needsUpdate = true; return t; }; this.map = tex(f); this.cover = tex(this.mk); yield ['Shaping the land', .28];
    for (const k of this.paint(gl)) yield ['Painting the ground', .3 + k * .3]; this.ground(); yield ['Filling the rivers', .64]; if (this.river) this.stream(); if (this.sea) this.open(); yield ['Planting the woods', .7]; for (const _ of ART.dress(this)) yield ['Planting the woods', .82]; this.grassland(); yield ['Planting the woods', .92]; if (ART.Signs) { this.sign = new ART.Signs(this); yield ['Putting up the signs', 1]; } delete this.mk; }
  build(gl) { for (const _ of this.steps(gl)); }
  // give everything back when the map is left
  free() { for (const o of this.made) o.dispose(); for (const o of this.group.children.slice()) this.group.remove(o); for (const t of [this.map, this.cover, this.seedT]) if (t) t.dispose(); if (this.rt) this.rt.dispose(); this.made = []; if (this.sign) this.sign.free(); }
  uni(o) { const v = value => ({ value }); return { ...U, tC: v(this.rt && this.rt.textures[0]), tN: v(this.rt && this.rt.textures[1]), map: v(this.map), box: v(new T.Vector4(this.x0, this.z0, this.x1 - this.x0, this.z1 - this.z0)), fw: v(new T.Vector4(240 / (this.x1 - this.x0), 240 / (this.x1 - this.x0), 290 / (this.z1 - this.z0), 260 / (this.z1 - this.z0))), uSea: this.seaU || (this.seaU = v(this.level)), ...o }; }
  // ---------- painting: once per map, the colour of the ground and its fine shape, a strip at a time ----------
  *paint(gl) { const L = this.look, m = this.m, ratio = (this.z1 - this.z0) / (this.x1 - this.x0), w = Math.round(this.q.ground * min(1.12, .92 + m.w / 9600)), h = Math.round(w * ratio), rt = this.rt = new T.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4, wrapS: 1002, wrapT: 1002 });
    const pads = m.pads.map((p, i) => new T.Vector4(p[0], p[1], { flat: 0, mud: 1, front: 2, high: 3, low: 4 }[m.ground[i]], 0)), v = value => ({ value }), P = [L.low, L.high, L.spot, L.dirt, ...L.road, ...L.rock, L.sand, ...L.crops].map(c3), def = { FIELD: L.field > 0, SNOW: L.snow > 0, PATCHY: L.patchy, PEAKS: L.shape === 'peaks', MESA: L.shape === 'mesa', DUNES: L.shape === 'dunes', DESERT: m.chapter === 3, MUD: L.craters > 0, TOWN: L.town, SEA: this.sea && !m.ice && !L.marsh && (m.sea || m.isle), LAKE: L.marsh || (m.lake || m.deco && m.deco.some(d => d[0] === 'pond')) && !m.ice, ICE: m.ice, RIVER: this.river, CHALK: L.chalk, QUAY: L.quay, RAIL: m.rail, GREEN: L.green };
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, depthTest: false, uniforms: { m: v(this.map), k2: v(this.cover), sd: v(this.seedT), K: v(P), P: v(pads), box: v(new T.Vector4(this.x0, this.z0, this.x1 - this.x0, this.z1 - this.z0)), hq: v(new T.Vector2(...m.hq)), g: v(new T.Vector2(1 / this.nx, 1 / this.nz)), uS: v(L.snow), uB: v(L.beach), uF: v(new T.Vector4(...this.cells)), uL: v(this.level), uBed: v(c3(L.bed || 0)) }, vertexShader: 'precision highp float;in vec3 position;out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0,1);}', fragmentShader: `${Object.keys(def).filter(k => def[k]).map(k => `#define ${k} 1\n`).join('')}precision highp float;precision highp sampler2D;in vec2 vU;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;uniform sampler2D m,k2,sd;uniform vec3 K[15],uBed;uniform vec4 P[${pads.length}],box,uF;uniform vec2 hq,g;uniform float uS,uB,uL;${VNOISE}
const vec3 SNOW1=vec3(.80,.845,.885),SNOW2=vec3(.875,.90,.92);float H;
vec3 col(vec2 p,vec2 uv,vec2 gr0,out float wet,out float grass){vec4 t=texture(m,uv),k=texture(k2,uv);float n1=fb(p*.021),n2=fb(p*.09+9.),n3=vn(p*.55),n4=vn(p*1.7),big=fb(p*.0072+31.),slope=length(gr0);float rd=t.g+(n2-.5)*7.+(n3-.5)*2.,w=t.b+(n2-.5)*7.,away=smoothstep(30.,74.,rd);wet=0.;grass=1.;H=n3*.5+n4*.3;
vec3 c=mix(K[0],K[1],smoothstep(.32,.68,n1*.55+big*.45));c=mix(c,K[2],smoothstep(.5,.76,n2)*.5);vec3 open=c;
#ifdef FIELD
{vec2 q=p+(vec2(vn(p*.02),vn(p*.02+40.))-.5)*26.;ivec2 ci=ivec2(floor((q-box.xy)/uF.zw))+2;float a=1e9,b=1e9;vec4 s=vec4(0);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec4 e=texelFetch(sd,clamp(ci+ivec2(i,j),ivec2(0),ivec2(uF.xy)-1),0);vec2 d=(e.xy-q)*vec2(.8,1);float z=dot(d,d);if(z<a){b=a;a=z;s=e;}else if(z<b)b=z;}
float edge=sqrt(b)-sqrt(a),cs=cos(s.w),sn=sin(s.w),fu=p.x*cs+p.y*sn+(n1-.5)*9.,fv=-p.x*sn+p.y*cs,fur=sin(fu*.98)*.5+.5,soft=vn(vec2(fu*.24,fv*.03));int z=int(s.z);if(z<3){vec3 A=K[9+z*2],B=K[10+z*2];c=mix(A,B,clamp(fur*.26+soft*.56+.09,0.,1.));c*=.93+n3*.12;H+=fur*(z==1?.3:.55)*away;grass=z==0?.05:z==1?.5:.75;}else if(z==4)c=mix(open,K[1]*1.05,.4);
c=mix(open*.80,c,smoothstep(1.5,8.,edge+n2*4.-2.));c=mix(open,c,smoothstep(46.,100.,rd)*smoothstep(54.,84.,t.a)*smoothstep(50.,76.,w));grass=mix(1.,grass,away);}
#endif
c*=.88+n1*.24;c=mix(c,c*vec3(1.1,1.02,.86),smoothstep(.45,.8,vn(p*.008+3.)));
#ifdef DESERT
grass=0.;{float rip=sin((p.x*.34+p.y+n1*52.)*.62)*.5+.5;H=n3*.25+rip*.5*smoothstep(26.,40.,rd);c*=.97+rip*.05;c=mix(c,mix(K[6],K[7],n3),smoothstep(.70,.80,n2)*.35);}
#ifdef GREEN
{float q=smoothstep(150.,34.,w)*smoothstep(.2,.6,n2+.25);c=mix(c,mix(vec3(.34,.42,.18),vec3(.52,.56,.27),n1),q*.85);grass=q;}
#endif
#endif
#ifdef MUD
{float q=fb(p*.034+7.);c=mix(c,K[3]*(1.+.35*n3),smoothstep(.42,.66,q)*.7);wet=max(wet,smoothstep(.70,.78,q)*.75*away);H+=n3*.5;grass*=smoothstep(.55,.4,q);}
#endif
// bare rock where it is steep, snow where it can lie
float st=slope+(n2-.5)*.42+(n3-.5)*.16;
#ifdef PEAKS
{float r=smoothstep(.50,.86,st);float cz=1.-abs(fb(p*vec2(.052,.03)+t.r*.02)*2.-1.);vec3 ro=mix(K[6],K[7],clamp(cz*.75+n3*.3-.1,0.,1.));ro=mix(ro,ro*vec3(1.05,1.,.93),n1*.6);c=mix(c,ro,r);grass*=1.-r;H=mix(H,n3*1.1+n4*.6+cz,r);}
#endif
#ifdef MESA
{float r=smoothstep(.34,.70,st);float bd=vn(vec2(t.r*.55,p.x*.012+p.y*.01));vec3 ro=mix(K[6],K[7],clamp(bd*.8+n3*.3,0.,1.));c=mix(c,ro,r);H=mix(H,n3*.8,r);}
#endif
#ifdef SNOW
{float lie=uS*1.15-.62+(n1-.5)*1.5+(n2-.5)*.5;
#ifdef PATCHY
lie=uS*1.5-1.05+(big-.5)*3.+(n2-.5)*.8;
#else
lie+=clamp(t.r*.014,0.,1.);
#endif
float s=smoothstep(-.06,.14,lie)*smoothstep(1.02,.70,st);
#ifndef PATCHY
float ledge=vn(vec2(t.r*.13+n1*2.2+n2*.8,dot(p,vec2(.011,.006))));s=max(s,smoothstep(.56,.70,ledge+(n3-.5)*.16)*smoothstep(1.9,1.3,st)*smoothstep(-.3,.2,lie));
#endif
s*=mix(.85,1.,away);vec3 sn=mix(SNOW1,SNOW2,smoothstep(.3,.7,n1));sn=mix(sn,sn*vec3(.90,.95,1.03),smoothstep(.5,.75,n2)*.5);c=mix(c,sn,s);grass*=1.-s;H=mix(H,n3*.22+n1*1.2,s);}
#endif
#ifdef CHALK
{float r=smoothstep(64.,46.,t.b+(n2-.5)*10.);c=mix(c,vec3(.86,.85,.80)*(.88+n3*.16),r);grass*=1.-r;}
#endif
#if defined(SEA)&&!defined(CHALK)&&!defined(QUAY)
{float b=smoothstep(uB*1.25+37.,uB*.72+37.,t.b+(n1-.5)*uB*.9);b=max(b,smoothstep(-.7,-1.7,t.r));vec3 sa=mix(K[8],K[8]*1.09,n1)*(.95+n3*.09);c=mix(c,sa,b);grass*=1.-b;H=mix(H,n3*.25+sin(t.b*.55+n1*9.)*.25,b);}
#endif
#ifdef QUAY
{float b=smoothstep(84.,64.,t.b);vec2 q=p/vec2(15.,11.);q.x+=mod(floor(q.y),2.)*.5;vec2 f=abs(fract(q)-.5);float j=smoothstep(.5,.44,max(f.x,f.y));vec3 pv=mix(vec3(.42,.40,.36),vec3(.60,.57,.51),hh(floor(q))*.6+n3*.3);c=mix(c,mix(pv*.62,pv,j),b*.9);grass*=1.-b;H=mix(H,j*.8+n3*.2,b);}
#endif
#ifdef LAKE
{float b=smoothstep(66.,45.,w);c=mix(c,mix(K[3],K[8],.6)*(.86+n3*.22),b*.9);grass*=1.-smoothstep(54.,46.,w);}
#endif
#ifdef TOWN
{vec2 b=vec2(176.,122.),q=mod(p+vec2(40.,60.),b);float st=min(min(q.x,b.x-q.x),min(q.y,b.y-q.y));float e=smoothstep(14.5,12.,st+(n2-.5)*3.);vec2 g=p/vec2(7.,7.);vec2 f=abs(fract(g)-.5);vec3 pv=mix(K[4],K[3],.45)*(.78+.16*hh(floor(g))+n3*.16)*mix(.86,1.,smoothstep(.5,.4,max(f.x,f.y)));c=mix(c,mix(K[3],K[1],n2)*(.9+n3*.25),.6);c=mix(c,pv,e*smoothstep(.72,.5,n1));grass*=.3*(1.-e);}
#endif
#ifdef RIVER
{float bank=smoothstep(56.,40.,w);c=mix(c,mix(mix(K[3],K[8],.5),K[3]*.62,smoothstep(47.,34.,w))*(.78+n3*.45),bank);grass*=1.-smoothstep(50.,43.,w);}
#endif
c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.9);
// holes, yards, beds and bogs
if(k.r>.01){float d=(1.-k.r)*1.95+(n3-.5)*.3;vec3 z=mix(K[3]*.52,K[3]*1.08,smoothstep(.3,1.1,d))*(.82+n3*.35);
#ifdef SNOW
z=mix(z,SNOW1*.8,.35);
#endif
c=mix(c,z,smoothstep(1.8,1.05,d));grass*=smoothstep(1.2,1.8,d);wet=max(wet,smoothstep(.46,.32,d));}
c=mix(c,mix(K[3],K[5],.45+n2*.3)*(.88+n3*.2),k.b*.8);grass*=1.-k.b;
if(k.a>.01){vec3 pb=uBed*(.78+.34*vn(p*.8)+.12*n4);c=mix(c,pb,k.a*.9);H=mix(H,n4*1.2+n3,k.a);grass*=1.-k.a;}
if(k.g>.01){
#ifdef DESERT
float sw=vn(vec2(length(p-hq)*.05,n1*4.));vec3 z=mix(vec3(.43,.29,.16),vec3(.58,.41,.24),smoothstep(.3,.7,n1+.25*sin(n1*40.)*.4));wet=max(wet,k.g*.32);H=mix(H,sin(n1*46.)*.5,k.g);
#else
vec3 z=mix(vec3(.30,.235,.165),vec3(.47,.375,.265),n2*.6+n3*.4);wet=max(wet,k.g*smoothstep(.60,.70,n2+n1*.12));
#endif
c=mix(c,z,k.g*.9);grass*=1.-k.g;}
// building places by kind
if(t.a<64.)for(int i=0;i<${pads.length};i++){float d=length(P[i].xy-p)+(n2-.5)*13.+(n3-.5)*3.;if(d>62.)continue;int z=int(P[i].z);float e=smoothstep(45.,32.,d);vec3 f=mix(K[3],K[5],.62)*(.86+n3*.22);
if(z==1){float q=smoothstep(58.,34.,d);q=smoothstep(56.,40.,d);f=mix(vec3(.27,.205,.14),vec3(.43,.335,.235),n3*.6+n2*.5);
#ifdef DESERT
f=mix(vec3(.42,.28,.15),vec3(.55,.39,.22),n3);
#endif
e=q;wet=max(wet,q*smoothstep(.60,.70,n2+.04));}
if(z==2){float q=smoothstep(60.,36.,d);f=mix(vec3(.26,.175,.14),vec3(.50,.345,.265),smoothstep(.3,.7,n2)+n3*.2);e=q*.88;}
if(z==3){f=mix(K[6],K[7],.55+n3*.4);e=smoothstep(52.,40.,d);}
if(z==4){f=K[8]*(.60+n3*.12);e=smoothstep(60.,42.,d);wet=max(wet,e*(.32+.5*smoothstep(.5,.6,n2)));}
c=mix(c,f,e);grass*=1.-e;H=mix(H,n4*.6+n3*.4,e);}
{float d=length((hq-p)*vec2(.95,1.2)-vec2(0,-8))+(n2-.5)*12.;float e=smoothstep(98.,62.,d)*.85;c=mix(c,mix(K[3],K[5],.8)*(.9+n4*.16),e);grass*=1.-e;H=mix(H,n4*.7,e);}
// the road: pale, calm, with a clear edge
{float v=smoothstep(33.,21.,rd);
#ifdef TOWN
v=smoothstep(36.,31.,t.g);float cu=smoothstep(26.4,25.2,t.g);vec2 q=p/vec2(11.,11.);vec2 f=abs(fract(q)-.5);vec3 sl=mix(K[7],K[5],.5)*(.72+.2*hh(floor(q)))*mix(.8,1.,smoothstep(.5,.44,max(f.x,f.y)));c=mix(c,sl,v);grass*=1.-v;float road=smoothstep(25.,23.6,t.g);vec2 cb=p/vec2(5.2,3.6);cb.x+=mod(floor(cb.y),2.)*.5;vec2 cf=abs(fract(cb)-.5);vec3 r=mix(K[4],K[5],.35+.35*n1+.18*hh(floor(cb)));r*=mix(.90,1.,smoothstep(.5,.36,max(cf.x,cf.y)));r=mix(r,K[3]*1.35,smoothstep(.58,.74,n2)*.45);c=mix(c,K[3]*.75,cu*(1.-road)*.7);c=mix(c,r,road);H=mix(H,n4*.25,road);
#else
vec3 verge=mix(K[3],c,.25)*(.72+n3*.22);
#ifdef SEA
if(t.b<37.+uB)verge=mix(verge,K[8]*.8,.6);
#endif
#ifdef RAIL
if(texture(m,uv).g<0.)verge=c;
#endif
c=mix(c,verge,v*.82);grass*=1.-smoothstep(27.,20.,rd);float road=smoothstep(21.,17.,rd);vec3 r=mix(K[4],K[5],smoothstep(.2,.8,n1*.5+n2*.5));r*=.95+n3*.07+n4*.03;float rut=smoothstep(2.8,.4,abs(t.g-7.6+(vn(p*.05)-.5)*3.))*(.4+.6*smoothstep(.35,.6,vn(p*.028+3.)));r=mix(r,K[4]*.80,rut*.38);
#ifdef SNOW
r=mix(r,SNOW1*.92,smoothstep(.60,.72,n2+n1*.1)*.4*smoothstep(8.,14.,abs(t.g)));
#endif
if(k.g>.01){
#ifdef DESERT
r=mix(r,vec3(.50,.35,.205)*(.9+n3*.2),k.g*.85);
#else
r=mix(r,mix(vec3(.33,.26,.185),vec3(.47,.38,.28),n3),k.g*.88);wet=mix(wet,max(wet,smoothstep(.52,.6,n2)*.8),k.g);
#endif
}
if(k.a>.01)r=mix(r,uBed*(.88+.16*vn(p*.7)),k.a*.8);c=mix(c,r,road);H=mix(H,n3*.3+n4*.25-rut*.9,road);wet=mix(wet,wet*.5+smoothstep(.66,.74,fb(p*.045+20.))*smoothstep(.5,1.,rut)*.5,road*(1.-k.g));
#endif
}
#ifdef ICE
{float q=37.-t.b;if(q>-6.){float cr=abs(fb(p*.017+3.)-.5),c2=abs(fb(p*.04+60.)-.5);vec3 ic=mix(vec3(.50,.66,.74),vec3(.70,.81,.86),smoothstep(.3,.7,n1));ic=mix(ic,vec3(.86,.92,.94),smoothstep(.55,.72,n2)*.5);ic=mix(ic,vec3(.30,.48,.58),smoothstep(.012,.0,cr)*.75+smoothstep(.006,.0,c2)*.4);ic=mix(ic,SNOW2,smoothstep(.56,.70,fb(p*vec2(.012,.03)+8.))*.75);float tr=smoothstep(22.,17.,rd);ic=mix(ic,mix(SNOW1,K[5],.35)*.93,tr*.72);float e=smoothstep(-6.,5.,q+(n2-.5)*8.);c=mix(c,ic,e);wet=mix(wet,(.42+.4*(1.-smoothstep(.5,.65,n2)))*(1.-tr*.8),e);H=mix(H,cr<.012?-.5:.1*n1,e);grass*=1.-e;}}
#endif
return c;}
void main(){vec2 p=box.xy+vU*box.zw;float wet,gr,wt,g2;vec2 k=g;float a=texture(m,vU-vec2(k.x,0)).r-texture(m,vU+vec2(k.x,0)).r,b=texture(m,vU-vec2(0,k.y)).r-texture(m,vU+vec2(0,k.y)).r;vec2 sl=vec2(a,b)/8.;vec3 c=col(p,vU,sl,wet,gr);float h0=H,e=.55;col(p+vec2(e,0),vU+vec2(e/box.z,0),sl,wt,g2);float hx=H;col(p+vec2(0,e),vU+vec2(0,e/box.w),sl,wt,g2);float hz=H;
vec2 n=sl+vec2(h0-hx,h0-hz)*(1.-wet)*.5;vec3 N=normalize(vec3(n.x,1,n.y));float ao=clamp(.80+(h0-.5)*.3,0.,1.);
// hollows between steep walls get less sky
float ring=0.;for(int i=0;i<8;i++){float an=float(i)*.785;vec2 d=vec2(cos(an),sin(an));ring+=max(0.,texture(m,vU+d*26./box.zw).r-texture(m,vU).r-3.)*.6+max(0.,texture(m,vU+d*11./box.zw).r-texture(m,vU).r-1.5);}ao*=mix(1.,.55,clamp(ring/70.,0.,1.));
o0=vec4(c*mix(1.,.8,wet),wet);o1=vec4(N.xz*.5+.5,gr,ao);}` });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const mesh = new T.Mesh(geo, mat), sc = new T.Scene(), cam = new T.PerspectiveCamera(), n = 8, was = gl.autoClear; mesh.frustumCulled = false; sc.add(mesh); rt.scissorTest = true; gl.autoClear = false; const mips = rt.textures.map(t => t.generateMipmaps);
    for (let i = 0; i < n; i++) { const a = floor(h * i / n), b = floor(h * (i + 1) / n); rt.textures.forEach((t, k) => t.generateMipmaps = i === n - 1 && mips[k]); rt.scissor.set(0, a, w, b - a); const t = gl.getRenderTarget(); gl.setRenderTarget(rt); gl.render(sc, cam); gl.setRenderTarget(t); yield (i + 1) / n; } gl.autoClear = was; mat.dispose(); geo.dispose(); }
  // ---------- the ground, in pieces ----------
  bins(size) { const a = max(1, Math.round((this.X1 - this.X0) / size)), b = max(1, Math.round((this.Z1 - this.Z0) / size)), w = (this.X1 - this.X0) / a, d = (this.Z1 - this.Z0) / b; return { a, b, w, d, of: (x, z) => clamp(floor((x - this.X0) / w), 0, a - 1) + clamp(floor((z - this.Z0) / d), 0, b - 1) * a }; }
  add(geo, mat, o = {}) { const me = new T.Mesh(geo, mat); me.frustumCulled = false; me.userData = { main: mat, noCast: true, ...o }; me.matrixAutoUpdate = false; if (o.order) me.renderOrder = o.order; this.made.push(geo); this.group.add(me); return me; }
  ground() { const st = this.q.mesh, { X0, X1, Z0, Z1 } = this, B = this.bins(this.q.lod ? 760 : 620), N = this.gBox = []; // fine where the battle is, coarse beyond it
    const vs = sh => `${HEAD}in vec3 position;out vec3 vP;void main(){vP=position;gl_Position=${sh ? 'uSVP' : 'uVP'}*vec4(position,1);}`, L = this.look, steep = L.shape === 'peaks' || L.shape === 'mesa' || L.chalk;
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.uni(), vertexShader: vs(0), fragmentShader: `${HEAD}${LIGHT}${LIN}uniform sampler2D tC,tN,map;uniform sampler2DArray uDet;uniform float uSea;in vec3 vP;out vec4 o;${FOLD}void main(){vec2 u0=(vP.xz-box.xy)/box.zw,u=fold(u0);vec4 c=texture(tC,u),n=texture(tN,u),mp=texture(map,u);vec3 a=lin(c.rgb);vec4 d=texture(uDet,vec3(vP.xz*.034,11)),d2=texture(uDet,vec3(vP.zx*.0071+.3,11));float calm=smoothstep(26.,17.,mp.g);
vec2 f=(n.xy*2.-1.)*turned(u0);vec3 N=normalize(vec3(f.x,sqrt(max(.05,1.-dot(f,f))),f.y));float k=(.45+d.r*1.1)*(.62+d2.r*.76);
${steep ? `float st=smoothstep(.86,.66,N.y);if(st>0.){vec4 r=texture(uDet,vec3((vP.x+vP.z*.6)*.022,vP.y*.034,4)),r2=texture(uDet,vec3((vP.x-vP.z*.5)*.07,vP.y*.11,4));k=mix(k,(.30+r.r*.9)*(.45+r2.r*1.15)${L.shape === 'mesa' ? '*(.86+.22*sin(vP.y*1.5+r.r*5.))' : ''},st);N=normalize(N+vec3(r.g-r2.g,(r.g-.5)*.5,0.)*st*.5);}` : ''}
a*=mix(k,.93+(d.r-.42)*.34,calm);float under=smoothstep(uSea+2.2,uSea-.2,vP.y)*step(mp.b,${this.sea ? '150.' : '-999.'});a*=1.-.42*under;float pud=smoothstep(.45,.62,c.a+uWet*(.34*(1.-n.b)*(1.-calm*.6)+(d2.r-.5)*.5-.1));float damp=max(max(pud,uWet*.75),under*.8);a*=1.-.28*damp;
vec3 M=N;if(pud>0.){vec2 q=vP.xz*.35;vec2 rp=vec2(0);if(uWet>.3){vec2 gq=vP.xz*.16;vec2 id=floor(gq),fr=fract(gq)-.5;float t=fract(uTime*1.3+hh(id)*7.);float r=length(fr);rp=fr/max(r,.01)*sin((r-t*.5)*50.)*smoothstep(.12,0.,abs(r-t*.5))*(1.-t)*.35;}M=normalize(mix(N,vec3((vn(q+uTime*.6)-.5)*.05+rp.x,1,(vn(q-uTime*.5)-.5)*.05+rp.y),pud));}
float sh=shadowAt(vP,N);vec3 s=surface(vP,M,mix(a,${this.m.ice ? 'a*.8' : 'a*.55+uSky*.045'},pud*.75),mix(n.a,1.,pud),mix(.04+damp*.45,.93,pud),0.,.12,sh);o=vec4(haze(s,vP),1);}` });
    const shadow = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U }, vertexShader: vs(1), fragmentShader: 'precision highp float;out vec4 o;void main(){o=vec4(1);}', side: T.DoubleSide }); this.made.push(mat, shadow); this.tiles = [];
    const line = (a, b, lo, hi) => { const o = [a]; let x = a; while (x < b - .01) { const inn = x >= lo - .01 && x < hi, k = inn ? st : x < lo - 500 || x > hi + 500 ? 46 : max(st, 26), e = x < lo ? min(lo, b) : x < hi ? min(hi, b) : b, n = max(1, Math.round((e - x) / k)); for (let i = 1; i <= n; i++) o.push(x + (e - x) * i / n); x = e; } return o; };
    for (let bj = 0; bj < B.b; bj++) for (let bi = 0; bi < B.a; bi++) { const xs = line(X0 + bi * B.w, X0 + (bi + 1) * B.w, -190, this.m.w + 190), zs = line(Z0 + bj * B.d, Z0 + (bj + 1) * B.d, -250, this.m.h + 130), nx = xs.length, nz = zs.length, p = new Float32Array(nx * nz * 3), ix = nx * nz > 65535 ? new Uint32Array((nx - 1) * (nz - 1) * 6) : new Uint16Array((nx - 1) * (nz - 1) * 6); let lo = 1e9, hi = -1e9; for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const h = this.h(xs[i], zs[j]) - ((i === 0 || j === 0 || i === nx - 1 || j === nz - 1) && (xs[i] < -190 || xs[i] > this.m.w + 190 || zs[j] < -250 || zs[j] > this.m.h + 130) ? 0 : 0); p[o++] = xs[i]; p[o++] = h; p[o++] = zs[j]; lo = min(lo, h); hi = max(hi, h); }
      for (let j = 0, o = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (abs(p[a * 3 + 1] - p[d * 3 + 1]) < abs(p[b * 3 + 1] - p[c * 3 + 1])) { ix[o++] = a; ix[o++] = c; ix[o++] = d; ix[o++] = a; ix[o++] = d; ix[o++] = b; } else { ix[o++] = a; ix[o++] = c; ix[o++] = b; ix[o++] = b; ix[o++] = c; ix[o++] = d; } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); const casts = hi > 9; const me = this.add(g, mat, { shadow, noCast: !casts, box: [xs[0], lo, zs[0], xs[nx - 1], hi, zs[nz - 1]] }); this.tiles.push(me); } }
  // ---------- water that runs: the river ----------
  stream() { let R = this.river; { const tall = abs(R[R.length - 1].y - R[0].y) > abs(R[R.length - 1].x - R[0].x), k = tall ? 'y' : 'x', a = tall ? this.z0 : this.x0, b = tall ? this.z1 : this.x1, A = tall ? this.Z0 : this.X0, B = tall ? this.Z1 : this.X1, up = R[R.length - 1][k] > R[0][k]; if (!up) R = R.slice().reverse(); const cut = (p, q, v) => { const t = (v - p[k]) / (q[k] - p[k]); return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) }; }, I = []; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[i - 1]; if (q && q[k] < a && p[k] >= a) I.push(cut(q, p, a)); if (p[k] > a && p[k] < b) I.push(p); if (q && q[k] <= b && p[k] > b) I.push(cut(q, p, b)); } R = I.slice(); const on = v => { const q = (tall ? this.fz(v) + this.z0 : this.fx(v) + this.x0); let i = 1; while (i < I.length - 1 && I[i][k] < q) i++; return cut(I[i - 1], I[i], q); }, O = tall ? 'x' : 'y'; for (let v = b + 13; v < B; v += 13) R.push({ [k]: v, [O]: on(v)[O] }); for (let v = a - 13; v > A; v -= 13) R.unshift({ [k]: v, [O]: on(v)[O] }); if (!up) R.reverse(); } // past the painted ground it runs on in the mirror
    const p = [], u = [], ix = [], n = 10, W = 58, y = this.level; let L = 0; R.forEach((q, i) => { const a = R[max(0, i - 1)], b = R[min(R.length - 1, i + 1)], l = hyp(b.x - a.x, b.y - a.y) || 1, sx = -(b.y - a.y) / l, sz = (b.x - a.x) / l; if (i) L += hyp(q.x - R[i - 1].x, q.y - R[i - 1].y); for (let j = 0; j <= n; j++) { const v = (j / n * 2 - 1) * W; p.push(q.x + sx * v, y, q.y + sz * v); u.push(L, v, (b.x - a.x) / l, (b.y - a.y) / l); } if (i) for (let j = 0; j < n; j++) { const k = (i - 1) * (n + 1) + j; ix.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aF', new T.BufferAttribute(new Float32Array(u), 4)); g.setIndex(ix); const br = this.bridges.slice(0, 4).map(b => new T.Vector4(b.x, b.y, cos(b.a), sin(b.a))); while (br.length < 4) br.push(new T.Vector4(-9e3, 0, 1, 0));
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: this.uni({ br: { value: br } }), vertexShader: `${HEAD}in vec3 position;in vec4 aF;out vec3 vP;out vec4 vF;void main(){vP=position;vF=aF;gl_Position=uVP*vec4(position,1);}`, fragmentShader: `${HEAD}${LIGHT}uniform sampler2D map;uniform vec4 br[4];in vec3 vP;in vec4 vF;out vec4 o;${FOLD}
float wav(vec2 p){float t=uTime;return vn(p*vec2(.045,.11)-vec2(t*.95,0))*.55+vn(p*vec2(.1,.2)-vec2(t*1.5,t*.12))*.3+vn(p*vec2(.24,.4)-vec2(t*2.3,-t*.2))*.15;}
void main(){vec2 f=vF.xy;float w=length(vF.zw);vec2 d=vF.zw/w,s=vec2(-d.y,d.x);float e=.8,h=wav(f),hx=wav(f+vec2(e,0)),hy=wav(f+vec2(0,e));vec2 g=(vec2(h-hx,h-hy)/e)*4.6;g+=(vec2(vn(vP.xz*.55-uTime*vec2(.9,.5)),vn(vP.xz*.55+vec2(9.,uTime*1.1)))-.5)*.34;if(uWet>.3){vec2 gq=vP.xz*.13;vec2 id=floor(gq),fr=fract(gq)-.5;float t=fract(uTime*1.2+hh(id)*7.),r=length(fr);g+=fr/max(r,.01)*sin((r-t*.5)*46.)*smoothstep(.12,0.,abs(r-t*.5))*(1.-t)*.5;}
vec3 N=normalize(vec3(d.x*g.x+s.x*g.y,1.,d.y*g.x+s.y*g.y));float bed=texture(map,fold((vP.xz-box.xy)/box.zw)).r,dep=clamp((${y.toFixed(1)}-bed)/8.,0.,1.);
vec3 deep=vec3(.020,.062,.062),sha=vec3(.125,.165,.105);vec3 a=mix(sha,deep,smoothstep(0.,.8,dep));float sh=shadowAt(vP,vec3(0,1,0));vec3 V=normalize(uCam-vP);float cl=clouds(vP);
vec3 c=a*(uSunC*max(uSun.y,0.)*sh*cl*.8+uSky*1.1);float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);c=mix(c,mix(uSky*.7,uSky*2.1,smoothstep(0.,.8,R.y)),min(1.,fr*1.9+.10));
vec3 H=normalize(uSun+V);c+=uSunC*sh*cl*(pow(max(dot(N,H),0.),260.)*5.+pow(max(dot(N,H),0.),24.)*.10);
float sho=1.-smoothstep(0.,.42,dep+(vn(vP.xz*.16+uTime*.25)-.5)*.32);float fo=sho*smoothstep(.42,.7,vn(vec2(f.x*.12-uTime*1.1,f.y*.35))+sho*.22);
for(int i=0;i<4;i++){vec2 q=vP.xz-br[i].xy;vec2 l=vec2(q.x*br[i].z+q.y*br[i].w,-q.x*br[i].w+q.y*br[i].z);for(int k=-1;k<=1;k++){vec2 z=l-vec2(float(k)*21.,0);float ww=smoothstep(10.,3.,abs(z.x)+abs(z.y)*.12)*smoothstep(-20.,-14.,z.y)*smoothstep(40.,14.,z.y)*.62;fo=max(fo,ww*smoothstep(.42,.72,vn(vec2(z.x*.6,z.y*.16-uTime*1.8))));}}
fo=max(fo,smoothstep(.79,.86,h)*.35);c=mix(c,vec3(.8,.84,.8)*(uSunC*sh*cl*.32+uSky*.75),clamp(fo,0.,1.)*.75);c+=lamps(vP,N,.4)*.12;o=vec4(haze(c,vP),1);}` }); this.made.push(mat); this.add(g, mat, { order: 1 }); }
  // ---------- open water: lakes, ponds, marsh and the sea. One sheet over every place that can be under water; the depth decides what shows ----------
  open() { if (this.m.ice) return; const st = 44, { X0, X1, Z0, Z1 } = this, top = this.level + this.high + 1.5, p = [], ix = [], L = this.look, m = this.m, still = m.lake || !m.sea && !m.isle || L.marsh; for (let z = Z0; z < Z1; z += st) for (let x = X0; x < X1; x += st) { let on = false; for (let j = 0; j <= 4 && !on; j++) for (let i = 0; i <= 4 && !on; i++) if (this.h(x + i * st / 4, z + j * st / 4) < top) on = this.bil(this.wet, x + i * st / 4, z + j * st / 4) < (m.tide ? 230 : 60); if (!on) continue; const k = p.length / 3; p.push(x, 0, z, x + st, 0, z, x + st, 0, z + st, x, 0, z + st); ix.push(k, k + 2, k + 1, k, k + 3, k + 2); }
    if (!p.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); const rough = L.chalk ? 1.2 : still ? .32 : 1, col = m.chapter === 3 ? ['vec3(.20,.42,.34)', 'vec3(.020,.17,.17)'] : L.marsh ? ['vec3(.10,.12,.065)', 'vec3(.022,.05,.045)'] : m.chapter === 1 ? ['vec3(.16,.36,.36)', 'vec3(.018,.11,.15)'] : m.chapter === 0 ? ['vec3(.12,.17,.10)', 'vec3(.022,.07,.065)'] : ['vec3(.19,.37,.33)', 'vec3(.012,.085,.125)'];
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, transparent: true, depthWrite: false, uniforms: this.uni(), vertexShader: `${HEAD}uniform float uSea;in vec3 position;out vec3 vP;void main(){vP=vec3(position.x,uSea,position.z);gl_Position=uVP*vec4(vP,1);}`, fragmentShader: `${HEAD}${LIGHT}uniform sampler2D map;uniform float uSea;in vec3 vP;out vec4 o;${FOLD}
float wav(vec2 p){float t=uTime;vec2 w=vec2(.8,.6);return vn(p*.022-w*t*.22)*.5+vn(p*vec2(.05,.07)+vec2(t*.3,-t*.34))*.3+vn(p*vec2(.15,.19)-vec2(t*.7,t*.4))*.14+vn(p*.4+vec2(-t,t*.8))*.06;}
void main(){vec4 mp=texture(map,fold((vP.xz-box.xy)/box.zw));float d=uSea-mp.r;if(d<-.4)discard;float e=1.6,h=wav(vP.xz);vec2 g=vec2(h-wav(vP.xz+vec2(e,0)),h-wav(vP.xz+vec2(0,e)))/e*${(8.5 * rough).toFixed(2)};if(uWet>.3){vec2 gq=vP.xz*.13;vec2 id=floor(gq),fr=fract(gq)-.5;float t=fract(uTime*1.2+hh(id)*7.),r=length(fr);g+=fr/max(r,.01)*sin((r-t*.5)*46.)*smoothstep(.12,0.,abs(r-t*.5))*(1.-t)*.5;}
vec3 N=normalize(vec3(g.x,1.,g.y));float sho=37.-mp.b;float dep=smoothstep(.2,${still ? '9.' : '15.'},d+(h-.5)*2.);vec3 a=mix(${col[0]},${col[1]},dep);a*=.8+.5*vn(vP.xz*.006+4.);float sh=shadowAt(vP,vec3(0,1,0)),cl=clouds(vP);vec3 V=normalize(uCam-vP);vec3 c=a*(uSunC*max(uSun.y,0.)*sh*cl*.8+uSky*1.1);
float fr=.025+.97*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);c=mix(c,mix(uSky*.75,uSky*2.,smoothstep(0.,.85,R.y)),min(1.,fr*1.7+.07));vec3 H=normalize(uSun+V);c+=uSunC*sh*cl*(pow(max(dot(N,H),0.),320.)*4.+pow(max(dot(N,H),0.),30.)*.08);
float n=vn(vP.xz*.11+uTime*.12),n2=vn(vP.xz*.36-uTime*.2),fo=smoothstep(${still ? '1.0' : '2.0'},.0,d+(n-.5)*1.6)*smoothstep(.25,.6,n2+.2)*${still ? '.45' : '.95'};
${still ? '' : `float se=${m.tide ? 'd*7.' : 'max(sho,0.)'},ph=se*.115+uTime*.55+vn(vP.xz*.014)*5.,cr=fract(ph/6.283);float band=smoothstep(.72,.93,cr)*smoothstep(1.,.955,cr);fo=max(fo,band*smoothstep(78.,10.,se)*smoothstep(.26,.62,n*.55+n2*.5));fo=max(fo,smoothstep(.71,.80,h)*.35*smoothstep(30.,90.,se)*smoothstep(.4,.7,n2));`}
c=mix(c,vec3(.86,.89,.87)*(uSunC*sh*cl*.32+uSky*.78),clamp(fo,0.,1.)*.86);c+=lamps(vP,N,.4)*.16;float al=smoothstep(-.4,${still ? '3.' : '4.4'},d)*.55+.42;al=max(al*smoothstep(-.4,.3,d),fo*.9);o=vec4(haze(c,vP),al);}` }); this.made.push(mat); this.water = this.add(g, mat, { order: 1 }); }
  // ---------- trees and other living things: one mesh of each kind, filled every time the view changes with those that can be seen ----------
  herd(geo, lite, list, mats, o = {}) { if (!list.length) return null; const B = this.hb || (this.hb = this.bins(330)), L = list.map(q => [B.of(q[0], q[2]), q]).sort((a, b) => a[0] - b[0]), n = L.length, A = new Float32Array(n * 4), C = new Float32Array(n * 4), runs = []; L.forEach(([b, q], i) => { A.set([q[0], q[1], q[2], q[3]], i * 4); C.set([q[4], q[5] || 1, q[6] || 0, q[7] || 0], i * 4); const e = runs[runs.length - 1]; if (e && e[0] === b) e[2]++; else runs.push([b, i, 1]); });
    const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), c = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (const g of [geo, lite]) if (g) { g.setAttribute('iP', a); g.setAttribute('iQ', c); g.instanceCount = 0; } const me = this.add(geo, mats.m, { herd: { A, C, a, c, runs, geo, lite, n } }); if (lite) this.made.push(lite);
    if (!o.flat) { const g = new T.InstancedBufferGeometry(), f = lite || geo; for (const k in f.attributes) if (k !== 'iP' && k !== 'iQ') g.setAttribute(k, f.attributes[k]); g.setIndex(f.index); const N = L.filter(q => { const [x, , z] = q[1]; return x > -360 && x < this.m.w + 360 && z > -400 && z < this.m.h + 260; }), P = new Float32Array(N.length * 4), Q = new Float32Array(N.length * 4); N.forEach(([, q], i) => { P.set([q[0], q[1], q[2], q[3]], i * 4); Q.set([q[4], q[5] || 1, q[6] || 0, q[7] || 0], i * 4); }); g.setAttribute('iP', new T.InstancedBufferAttribute(P, 4)); g.setAttribute('iQ', new T.InstancedBufferAttribute(Q, 4)); g.instanceCount = N.length; this.add(g, mats.m, { shadow: mats.s, noCast: false }).layers.mask = 0; } (this.herds || (this.herds = [])).push(me); return me; }
  // what the camera can see: called once per frame after the camera has moved. Things out of sight are hidden from the camera only: the sun keeps its own picture of them
  cull(view) { const c = view.cam, w = 150, cs = [[0, 0], [view.cw, 0], [view.cw, view.ch], [0, view.ch]].map(([x, y]) => view.toGround(x, y)), y1 = max(...cs.map(p => p[1])) + w, y0 = min(...cs.map(p => p[1])) - w * .4, key = cs.map(p => (p[0] / 24 | 0) + ',' + (p[1] / 24 | 0)).join(); const near = view.rig.d < (view.q.lod ? 560 : 1050); if (key === this.key && near === this.near) return; this.key = key; this.near = near;
    // the seen ground is a trapezoid, wide at the back
    const [a, b, d, e] = cs, L = z => lerp(a[0], e[0], clamp((z - a[1]) / (e[1] - a[1] || 1), -.3, 1.3)) - w, R = z => lerp(b[0], d[0], clamp((z - b[1]) / (d[1] - b[1] || 1), -.3, 1.3)) + w, seen = (x0, z0, x1, z1) => z1 > y0 && z0 < y1 && x1 > min(L(max(z0, y0)), L(min(z1, y1))) && x0 < max(R(max(z0, y0)), R(min(z1, y1)));
    for (const t of this.tiles) { const q = t.userData.box; t.layers.mask = seen(q[0], q[2], q[3], q[5]) ? 1 : 0; } for (const t of this.fixed || []) { const q = t.userData.box; t.layers.mask = seen(q[0], q[2], q[3], q[5]) ? 1 : 0; }
    const B = this.hb; if (B) { const on = new Uint8Array(B.a * B.b); for (let j = 0; j < B.b; j++) for (let i = 0; i < B.a; i++) on[j * B.a + i] = seen(this.X0 + i * B.w, this.Z0 + j * B.d, this.X0 + (i + 1) * B.w, this.Z0 + (j + 1) * B.d) ? 1 : 0; for (const me of this.herds || []) { const h = me.userData.herd; let n = 0; const most = me.userData.most == null ? 1 : me.userData.most; for (const [b, i, k] of h.runs) if (on[b]) { const q = Math.ceil(k * most); h.a.array.set(h.A.subarray(i * 4, (i + q) * 4), n * 4); h.c.array.set(h.C.subarray(i * 4, (i + q) * 4), n * 4); n += q; } h.a.needsUpdate = h.c.needsUpdate = true; me.geometry = h.lite && !near ? h.lite : h.geo; me.geometry.instanceCount = n; me.visible = n > 0; } } }
  // ---------- grass and flowers, only where grass grows, and none close to the road ----------
  grassland() { const m = this.m, L = this.look, r = rnd(m.no * 13 + 1); if (!L.grass && !L.green) return; const tuft = new Kit(5); tuft.mat([LAY.grass, .05, 0]); for (let i = 0; i < 3; i++) { const a = i * PI / 3 + .2, c = cos(a) * 3.6, s = sin(a) * 3.6, base = tuft.p.length / 3; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { tuft.v(c * u, v * 5.8 - .3, s * u, 0, 1, 0, v ? [255, 250, 226] : [170, 168, 140], u * .5 + .5, v, [0, 0, 1, v * .5]); tuft.c[tuft.c.length - 1] = v ? 255 : 110; } tuft.q(base, base + 1, base + 2, base + 3); }
    const gl = [], fl = [], area = (m.w + 300) * (m.h + 260) / 1032000, want = this.q.grass * min(2.1, area) * (L.grass || .5); for (let i = 0; i < want * 3 && gl.length < want; i++) { const x = lerp(-150, m.w + 150, r()), z = lerp(-170, m.h + 90, r()), rd = this.bil(this.road, x, z), w = this.bil(this.wet, x, z); if (rd < 27 || w < 48 || this.bil(this.pd, x, z) < 46 || hyp((m.hq[0] - x) * .95, (m.hq[1] - z) * 1.2) < 84 || this.bil(this.K, x, z) > .3 || L.green && w > 150 || L.beach && w < 45 + L.beach) continue; const f = L.field ? this.field(x, z) : null; if (f && rd > 30 && f.type === 0 && f.edge > 5 || rd < 60 && r() < .5) continue; if (noise(x * .03, z * .03, 90) < (rd < 40 ? .25 : .42)) continue; if (L.snow && fbm(x * .021, z * .021, 3, 2) > .5) continue; gl.push([x, this.h(x, z), z, .6 + r() * .75, r() * 6.28, .7 + r() * .6, r(), 0]); if (L.flowers.length && rd > 46 && noise(x * .012, z * .012, 61) > .64 - .1 * (L.bloom - 1) && r() < .34 * L.bloom) for (let k = 0; k < (L.bloom > 2 ? 2 : 1); k++) fl.push([x + (r() - .5) * 9, this.h(x, z), z + (r() - .5) * 9, .7 + r() * .6, r() * 6.28, 1, r(), 2]); }
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: this.uni(), vertexShader: `${HEAD}${LIN}in vec3 position;in vec4 aN,aC,aM,aB;in vec2 aU;in vec4 iP,iQ;uniform sampler2D tC;uniform vec4 box;out vec3 vP,vC;out vec2 vU;out float vA;void main(){float c=cos(iQ.x),s=sin(iQ.x);vec3 q=position*vec3(iP.w,iP.w*iQ.y,iP.w),p=vec3(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+iP.xyz;float fl=aB.w/255.,g=sin(uTime*1.3+p.x*.021+p.z*.017)*.6+.4,t=uTime*3.6+p.x*.05+p.z*.043;p.xz+=uWind*fl*(1.6+g*3.4)*(1.+.7*sin(t));vP=p;vU=aU;vA=aC.a;vec3 b=lin(textureLod(tC,(iP.xz-box.xy)/box.zw,2.).rgb);vC=mix(b*.95,b*vec3(1.4,1.36,1.)+vec3(.02,.022,.0),aU.y)*(.8+iQ.z*.4);gl_Position=uVP*vec4(p,1);}`, fragmentShader: `${HEAD}${LIGHT}uniform sampler2DArray uDet;in vec3 vP,vC;in vec2 vU;in float vA;out vec4 o;void main(){float a=texture(uDet,vec3(vU,9)).a;a=clamp((a-.4)/max(fwidth(a),.001)+.5,0.,1.);if(a<.08)discard;float sh=shadowAt(vP,vec3(0,1,0));vec3 c=surface(vP,vec3(0,1,0),vC,vA,.06,0.,.3,sh);o=vec4(haze(c,vP),a);}` }); mat.alphaToCoverage = true; this.made.push(mat); this.grassMesh = this.herd(tuft.geo(1), null, gl, { m: mat }, { flat: 1 }); this.tufts = gl.length;
    const pop = new Kit(6); pop.mat('leaf'); pop.mt = [0, .15, 0]; pop.flex(.4, k => { for (let i = 0; i < 4; i++) { const a = i * 1.9, x = cos(a) * (1 + i), z = sin(a) * (1 + i), y = 3.4 + i % 2; k.lathe([[1.05, y + .5], [0, y + .1]], 5, L.flowers[i % (L.flowers.length || 1)] || '#d8d3b4', { sharp: -1 }); } }); this.herd(pop.geo(1), null, fl, solid('INST'), { flat: 1 }); this.flowers = fl.length; }
}
ART.Land = Land; ART.WATER = WATER;
})();
