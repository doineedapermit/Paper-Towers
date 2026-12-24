// The sculpting tools: every model in the game is built here from code. Hard things (guns, planks, steel) are bevelled solids with worn, lighter edges;
// soft things (coats, horses, faces) are carved from smooth volumes so nothing looks like shapes stuck together. Cavities are darkened once, when a model is made.
const ART = {};
(() => {
const T = THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos, hyp = Math.hypot;
T.ColorManagement.enabled = false;
// ---------- small matrices: three columns and a place, 12 numbers ----------
const I = () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const mul = (a, b) => { const o = new Array(12); for (let c = 0; c < 4; c++) { const x = b[c * 3], y = b[c * 3 + 1], z = b[c * 3 + 2]; for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * x + a[3 + r] * y + a[6 + r] * z + (c === 3 ? a[9 + r] : 0); } return o; };
const at = (x, y, z, ry = 0, rz = 0, rx = 0, s = 1) => { // turn (y), then pitch (z), then roll (x)
  const a = cos(ry), b = sin(ry), c = cos(rz), d = sin(rz), e = cos(rx), f = sin(rx);
  // Ry turns +x towards +z, like the angles of the game
  return [a * c * s, d * s, b * c * s, (-a * d * e + b * f * -1) * s, c * e * s, (-b * d * e + a * f) * s, (a * d * f - b * e) * s, -c * f * s, (b * d * f + a * e) * s, x, y, z];
};
const ap = (m, x, y, z) => [m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]];
const dir = (m, x, y, z) => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
const norm = v => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = seed => { let a = seed * 7919 + 13 | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const h2 = (i, j, s = 0) => { let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j, s), h2(i + 1, j, s), a), lerp(h2(i, j + 1, s), h2(i + 1, j + 1, s), a), b); };
const fbm = (x, y, s = 0, n = 4) => { let v = 0, a = .5, t = 0; for (let i = 0; i < n; i++) { v += noise(x, y, s + i * 17) * a; t += a; a *= .5; x *= 2.03; y *= 2.03; } return v / t; };
// ---------- colour ----------
const hex = h => { if (typeof h !== 'string') return h; const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mix = (a, b, k) => { a = hex(a); b = hex(b); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
const lite = (c, k) => mix(c, [255, 240, 214], k), dark = (c, k) => mix(c, [22, 18, 30], k);
// detail layers, painted in shade.js
const LAY = { plain: 0, wood: 1, cloth: 2, metal: 3, stone: 4, burlap: 5, slate: 6, brick: 7, leaf: 8, grass: 9, fur: 10, dirt: 11 };
const MAT = { // what a surface is made of: detail layer, gloss, metal
  wood: [1, .18, 0], cloth: [2, .06, 0], steel: [3, .55, .75], iron: [3, .38, .45], paint: [3, .42, .12], brass: [3, .7, .9], stone: [4, .12, 0], plaster: [4, .08, 0], burlap: [5, .05, 0], slate: [6, .34, 0], brick: [7, .1, 0], skin: [0, .25, 0], leather: [0, .42, 0], fur: [10, .2, 0], dirt: [11, .05, 0], glass: [0, .95, .2], glow: [0, 0, 0, 1], canvas: [2, .1, 0], straw: [5, .1, 0], leaf: [8, .1, 0],
};
class Kit {
  constructor(seed = 1, lo = 0) { this.lo = lo; // lo: 0 close up, 1 at normal zoom, 2 far away and for shadows
    this.p = []; this.n = []; this.c = []; this.m = []; this.b = []; this.u = []; this.i = []; this.M = I(); this.bn = [0, 0, 1, 0]; this.mt = MAT.wood; this.r = rnd(seed); this.jit = .06; }
  // run fn with everything moved, turned or bound to a bone
  on(x, y, z, ry, rz, rx, s, fn) { if (typeof ry === 'function') { fn = ry; ry = rz = rx = 0; s = 1; } else if (typeof rz === 'function') { fn = rz; rz = rx = 0; s = 1; } else if (typeof rx === 'function') { fn = rx; rx = 0; s = 1; } else if (typeof s === 'function') { fn = s; s = 1; } const o = this.M; this.M = mul(o, at(x, y, z, ry, rz, rx, s)); fn(this); this.M = o; return this; }
  bone(i, fn) { const o = this.bn; this.bn = [i, i, 1, 0]; fn(this); this.bn = o; return this; }
  flex(k, fn) { const o = this.bn; this.bn = [o[0], o[1], o[2], k]; fn(this); this.bn = o; return this; }
  mat(m) { this.mt = typeof m === 'string' ? MAT[m] : m; return this; }
  tone(c) { c = hex(c); const k = 1 + (this.r() - .5) * 2 * this.jit, w = (this.r() - .5) * this.jit * 40; return [c[0] * k + w * .5, c[1] * k, c[2] * k - w * .5]; }
  v(x, y, z, nx, ny, nz, c, u = 0, w = 0, bn = this.bn) { const M = this.M, k = hyp(M[0], M[1], M[2]) || 1; this.p.push(M[0] * x + M[3] * y + M[6] * z + M[9], M[1] * x + M[4] * y + M[7] * z + M[10], M[2] * x + M[5] * y + M[8] * z + M[11]); this.n.push((M[0] * nx + M[3] * ny + M[6] * nz) / k, (M[1] * nx + M[4] * ny + M[7] * nz) / k, (M[2] * nx + M[5] * ny + M[8] * nz) / k); this.c.push(c[0], c[1], c[2], 255); this.m.push(this.mt[0], this.mt[1] * 255, this.mt[2] * 255, (this.mt[3] || 0) * 255); this.b.push(bn[0], bn[1], bn[2] * 255, bn[3] * 255); this.u.push(u, w); return this.p.length / 3 - 1; }
  t(a, b, c) { this.i.push(a, b, c); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // a bevelled block, centred. Edges are a touch lighter, as if rubbed.
  box(w, h, d, col, bev = Math.min(w, h, d) * .16, edge = .2) { if (this.lo && (this.lo > 1 || Math.max(w, h, d) * hyp(this.M[0], this.M[1], this.M[2]) < 9)) bev = 0;
    const c = this.tone(col), e = lite(c, edge), X = w / 2, Y = h / 2, Z = d / 2, b = Math.min(bev, X * .98, Y * .98, Z * .98), S = [-1, 1], long = w >= d ? (w >= h ? 0 : 1) : d >= h ? 2 : 1, uo = this.r() * 90;
    const uv = (x, y, z, ax) => { const a = [x, y, z], o = [0, 1, 2].filter(k => k !== ax), L = o.includes(long) ? long : o[0], O = o.find(k => k !== L); return [a[L] + uo, a[O] + uo * .7]; };
    const P = (sx, sy, sz, ax, cc) => { const p = [sx * (ax === 0 ? X : X - b), sy * (ax === 1 ? Y : Y - b), sz * (ax === 2 ? Z : Z - b)], n = [0, 0, 0]; n[ax] = [sx, sy, sz][ax]; const [u, w2] = uv(...p, ax); return this.v(...p, ...n, cc, u, w2); };
    const face = (v, out) => { const A = v.map(i => [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]]), n = cross(sub(A[1], A[0]), sub(A[2], A[0])), o = dir(this.M, ...out); if (dot(n, o) < 0) v.reverse(); if (v.length === 4) this.q(...v); else this.t(...v); };
    for (const ax of [0, 1, 2]) for (const s of S) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const k = [0, 0, 0]; k[ax] = s; k[(ax + 1) % 3] = i; k[(ax + 2) % 3] = j; return P(...k, ax, c); }), o = [0, 0, 0]; o[ax] = s; face(q, o); }
    if (!(b > 0)) return this;
    for (const ax of [0, 1, 2]) for (const s of S) for (const t of S) { const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, k = e2 => { const o = [0, 0, 0]; o[ax] = e2; o[a1] = s; o[a2] = t; return o; }, o = [0, 0, 0]; o[a1] = s; o[a2] = t; face([P(...k(-1), a1, e), P(...k(1), a1, e), P(...k(1), a2, e), P(...k(-1), a2, e)], o); }
    for (const x of S) for (const y of S) for (const z of S) face([P(x, y, z, 0, e), P(x, y, z, 1, e), P(x, y, z, 2, e)], [x, y, z]);
    return this;
  }
  // a turned shape round the y axis: profile [[radius, height], ...] from bottom to top. Sharp corners stay sharp.
  lathe(pr, seg, col, o = {}) { seg = this.few(seg, o.a1 == null ? 5 : 2); if (this.lo > 1 && pr.length > 7) pr = pr.filter((q, i) => !i || i === pr.length - 1 || i % 2 === 0 || q[2]);
    const c0 = this.tone(col), a0 = o.a0 || 0, a1 = o.a1 == null ? PI * 2 : o.a1, nrm = pr.slice(1).map((q, i) => { const dr = q[0] - pr[i][0], dy = q[1] - pr[i][1], l = hyp(dr, dy) || 1; return [dy / l, -dr / l]; }), uo = this.r() * 50; let L = 0;
    for (let i = 0; i < nrm.length; i++) {
      const A = pr[i], B = pr[i + 1], n = nrm[i], sm = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > (o.sharp || .72) ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null, na = sm(nrm[i - 1], n) || n, nb = sm(n, nrm[i + 1]) || n, l = hyp(B[0] - A[0], B[1] - A[1]), ca = A[2] ? hex(A[2]) : c0, cb = A[2] ? hex(A[2]) : c0, ed = l < (o.edge || 0) ? .22 : 0, base = this.p.length / 3;
      for (let j = 0; j <= seg; j++) { const a = a0 + (a1 - a0) * j / seg, x = cos(a), z = sin(a), R = Math.max(A[0], B[0]), sq = o.sq ? 1 / Math.pow(Math.pow(Math.abs(x), o.sq) + Math.pow(Math.abs(z), o.sq), 1 / o.sq) : 1; this.v(x * A[0] * sq, A[1], z * A[0] * sq, x * na[0], na[1], z * na[0], lite(ca, ed), a * R + uo, L); this.v(x * B[0] * sq, B[1], z * B[0] * sq, x * nb[0], nb[1], z * nb[0], lite(cb, ed), a * R + uo, L + l); }
      for (let j = 0; j < seg; j++) { const k = base + j * 2; this.q(k, k + 1, k + 3, k + 2); } L += l;
    }
    return this;
  }
  cyl(r0, r1, h, seg, col, b = Math.min(r0, r1) * .14) { return this.lathe([[0, 0], [r0 - b, 0], [r0, b], [r1, h - b], [r1 - b, h], [0, h]], seg, col, { edge: b * 1.7, sharp: .8 }); }
  few(n, least = 4) { return this.lo ? Math.min(n, Math.max(least, Math.ceil(n * (this.lo > 1 ? .42 : .62)))) : n; }
  ball(r, seg, col, sy = 1) { if (this.lo && r * hyp(this.M[0], this.M[1], this.M[2]) < (this.lo > 1 ? .95 : .45)) { this.tone(col); return this; } seg = this.few(seg, 5); const p = []; for (let i = 0; i <= seg / 2; i++) { const a = -PI / 2 + PI * i / (seg / 2); p.push([Math.max(0, cos(a) * r), sin(a) * r * sy]); } return this.lathe(p, seg, col, { sharp: -1 }); }
  // a flat outline in x and y given some thickness in z, with bevelled rims
  slab(poly, d, col, bev = .6, edge = .2) { if (this.lo > 1) bev = 0;
    const c = this.tone(col), e = lite(c, edge), n = poly.length; let ar = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; ar += a[0] * b[1] - a[1] * b[0]; } const P0 = ar < 0 ? poly.slice().reverse() : poly;
    const nr = P0.map((p, i) => { const q = P0[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = hyp(x, y) || 1; return [y / l, -x / l]; }), ins = P0.map((p, i) => { const a = nr[(i + n - 1) % n], b = nr[i], k = bev / Math.max(.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] - (a[0] + b[0]) * k, p[1] - (a[1] + b[1]) * k]; });
    const tri = T.ShapeUtils.triangulateShape(ins.map(p => new T.Vector2(p[0], p[1])), []), Z = d / 2;
    for (const s of [1, -1]) { const base = ins.map(p => this.v(p[0], p[1], Z * s, 0, 0, s, c, p[0], p[1])); for (const [a, b, q] of tri) s > 0 ? this.t(base[a], base[b], base[q]) : this.t(base[a], base[q], base[b]);
      if (bev > 0) for (let i = 0; i < n; i++) { const j = (i + 1) % n, N = nr[i], a = this.v(ins[i][0], ins[i][1], Z * s, 0, 0, s, e, ins[i][0], ins[i][1]), b = this.v(ins[j][0], ins[j][1], Z * s, 0, 0, s, e, ins[j][0], ins[j][1]), k = this.v(P0[j][0], P0[j][1], (Z - bev) * s, N[0], N[1], 0, e, P0[j][0], P0[j][1]), l = this.v(P0[i][0], P0[i][1], (Z - bev) * s, N[0], N[1], 0, e, P0[i][0], P0[i][1]); s > 0 ? this.q(a, l, k, b) : this.q(a, b, k, l); } }
    let L = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, N = nr[i], l = hyp(P0[j][0] - P0[i][0], P0[j][1] - P0[i][1]), z = Z - bev, f = [[P0[i], -z, L], [P0[j], -z, L + l], [P0[j], z, L + l], [P0[i], z, L]].map(([p, zz, u]) => this.v(p[0], p[1], zz, N[0], N[1], 0, c, u, zz)); this.q(f[0], f[1], f[2], f[3]); L += l; }
    return this;
  }
  tube(pts, r, col, seg = 5, caps = true) { // a pipe, rope or branch through points; r may be a function of 0..1
    if (this.lo) { seg = Math.min(seg, this.lo > 1 ? 3 : 4); const st = this.lo > 1 ? 3 : 2; if (pts.length > 8) pts = pts.filter((q, i) => i % st === 0 || i === pts.length - 1); }
    const c = this.tone(col), n = pts.length, R = typeof r === 'function' ? r : () => r; let up = [0, 1, 0], L = 0; const base = this.p.length / 3;
    for (let i = 0; i < n; i++) { const d = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])); let s = cross(d, up); if (hyp(...s) < .1) s = cross(d, [1, 0, 0]); s = norm(s); up = norm(cross(s, d)); if (i) L += hyp(...sub(pts[i], pts[i - 1])); const q = R(i / (n - 1)); for (let j = 0; j <= seg; j++) { const a = j / seg * PI * 2, x = cos(a), y = sin(a), N = [s[0] * x + up[0] * y, s[1] * x + up[1] * y, s[2] * x + up[2] * y]; this.v(pts[i][0] + N[0] * q, pts[i][1] + N[1] * q, pts[i][2] + N[2] * q, ...N, c, L, a * q); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j; this.q(a, a + seg + 1, a + seg + 2, a + 1); }
    if (caps) for (const e of [0, n - 1]) { const d = norm(sub(pts[e], pts[e ? n - 2 : 1])), m = this.v(...pts[e], ...d, c), k = []; for (let j = 0; j < seg; j++) { const o = (base + e * (seg + 1) + j) * 3; const id = this.p.length / 3; this.p.push(this.p[o], this.p[o + 1], this.p[o + 2]); const w = dir(this.M, ...d); this.n.push(...norm(w)); this.c.push(c[0], c[1], c[2], 255); this.m.push(...this.m.slice(-4)); this.b.push(...this.b.slice(-4)); this.u.push(0, 0); k.push(id); } for (let j = 0; j < seg; j++) e ? this.t(m, k[(j + 1) % seg], k[j]) : this.t(m, k[j], k[(j + 1) % seg]); }
    return this;
  }
  rod(a, b, r, col, seg = 5) { return this.tube([a, b], r, col, seg); }
  // a beam of square timber from a to b
  beam(a, b, w, col, h = w) { const d = sub(b, a), l = hyp(...d); return this.on((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(d[2], d[0]), Math.asin(d[1] / l), 0, k => k.box(l, h, w, col, Math.min(w, h) * .18, .25)); }
  // a filled sandbag, lying along x
  sack(l, h, d, col, sg = 8) { if (this.lo) sg = this.lo > 1 ? 4 : 6;
    const c = this.tone(col), base = this.p.length / 3, m = this.mt; this.mt = MAT.burlap; const sag = this.r() * .12, tw = (this.r() - .5) * .2, rg = sg - 2;
    for (let i = 0; i <= rg; i++) for (let j = 0; j <= sg; j++) { const u = i / rg * 2 - 1, a = j / sg * PI * 2, f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 3.4)), .42), y = Math.sign(sin(a)) * Math.pow(Math.abs(sin(a)), .72), z = Math.sign(cos(a)) * Math.pow(Math.abs(cos(a)), .62), pin = .12 + .88 * f, X = u * l / 2, Y = y * h / 2 * pin * (1 - sag * (1 - u * u)), Z = z * d / 2 * (.32 + .68 * f) + tw * X; const N = norm([Math.sign(u) * Math.pow(Math.abs(u), 5) * 1.4, sin(a) * d / h, cos(a)]); this.v(X, Y, Z, ...N, Math.abs(u) > .97 ? dark(c, .3) : y > .4 ? lite(c, .12) : c, X, a * d * .4); }
    for (let i = 0; i < rg; i++) for (let j = 0; j < sg; j++) { const a = base + i * (sg + 1) + j; this.q(a, a + sg + 1, a + sg + 2, a + 1); } this.mt = m; return this;
  }
  // any curved sheet: f(u, v) gives a point; both sides are drawn
  sheet(f, nu, nv, col, o = {}) { if (this.lo) { const k = this.lo > 1 ? .45 : .65; nu = Math.ceil(nu * k); nv = Math.ceil(nv * k); }
    const c = this.tone(col), c2 = o.back ? hex(o.back) : dark(c, .18), e = .01, cf = o.col, fx = o.flex;
    for (const s of o.one ? [1] : [1, -1]) { const base = this.p.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = f(u, v), a = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), b = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e))), n = norm(cross(b, a)), bn = o.bn ? o.bn(u, v) : fx ? [this.bn[0], this.bn[1], this.bn[2], fx(u, v)] : this.bn, q = o.thick ? o.thick / 2 * s : 0; this.v(p[0] + n[0] * q, p[1] + n[1] * q, p[2] + n[2] * q, n[0] * s, n[1] * s, n[2] * s, cf ? cf(u, v, s) || (s > 0 ? c : c2) : s > 0 ? c : c2, u * (o.su || 10), v * (o.sv || 10), bn); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j; s > 0 ? this.q(a, a + 1, a + nv + 2, a + nv + 1) : this.q(a, a + nv + 1, a + nv + 2, a + 1); } }
    return this;
  }
  // carve a smooth body from soft volumes. Each: { d(x,y,z), c colour, b bone or (x,y,z)=>[b0,b1,w], k how softly it joins, m material }
  carve(prims, lo, hi, vox) { if (this.lo > 1 && prims.every(q => q.cut || q.d.lo)) return this.blocks(prims);
    const nx = Math.ceil((hi[0] - lo[0]) / vox) + 1, ny = Math.ceil((hi[1] - lo[1]) / vox) + 1, nz = Math.ceil((hi[2] - lo[2]) / vox) + 1, F = new Float32Array(nx * ny * nz), np = prims.length;
    const ds = prims.map(q => q.d), ks = prims.map(q => q.cut ? -1 : q.k == null ? 1 : q.k);
    // only the volumes near a block of cells are asked about it; blocks wholly inside or outside are skipped
    const B = 4, R = vox * B * .87 + vox, bx = Math.ceil(nx / B), by = Math.ceil(ny / B), bz = Math.ceil(nz / B), near = new Array(bx * by * bz), every = ds.map((q, i) => i); let use = every;
    const dist = (x, y, z) => { let d = 1e6; for (let j = 0; j < use.length; j++) { const i = use[j], e = ds[i](x, y, z), k = ks[i]; if (k < 0) { if (-e > d) d = -e; continue; } const g = d - e, h = k - (g < 0 ? -g : g); if (e < d) d = e; if (h > 0) d -= h * h / (4 * k); } return d; };
    const E = new Float64Array(np); for (let c = 0, q = 0; c < bz; c++) for (let b = 0; b < by; b++) for (let a = 0; a < bx; a++, q++) { const x = lo[0] + (a * B + B / 2 - .5) * vox, y = lo[1] + (b * B + B / 2 - .5) * vox, z = lo[2] + (c * B + B / 2 - .5) * vox; let m = 1e9; for (let i = 0; i < np; i++) { E[i] = ds[i](x, y, z); if (ks[i] >= 0 && E[i] < m) m = E[i]; }
      const far = m > R + 2.5, skip = far; if (!skip) { use = near[q] = every.filter(i => ks[i] < 0 || E[i] < m + 2 * R + 2.5); } const x1 = Math.min(nx, a * B + B), y1 = Math.min(ny, b * B + B), z1 = Math.min(nz, c * B + B); for (let k = c * B; k < z1; k++) for (let j = b * B; j < y1; j++) for (let l = a * B; l < x1; l++) F[l + j * nx + k * nx * ny] = skip ? m : dist(lo[0] + l * vox, lo[1] + j * vox, lo[2] + k * vox); }
    const id = new Int32Array(nx * ny * nz).fill(-1), sx = 1, sy = nx, sz = nx * ny, mt = this.mt;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
      const o = l + j * sy + k * sz; let n = 0, X = 0, Y = 0, Z = 0; const f = [F[o], F[o + 1], F[o + sy], F[o + sy + 1], F[o + sz], F[o + sz + 1], F[o + sz + sy], F[o + sz + sy + 1]]; let neg = 0; for (const q of f) if (q < 0) neg++; if (!neg || neg === 8) continue;
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) { const b = a | bit, p = f[a], q = f[b]; if (p < 0 !== q < 0) { const t = p / (p - q); X += (a & 1) + (bit === 1 ? t : 0); Y += (a >> 1 & 1) + (bit === 2 ? t : 0); Z += (a >> 2 & 1) + (bit === 4 ? t : 0); n++; } }
      use = near[(l / B | 0) + (j / B | 0) * bx + (k / B | 0) * bx * by] || every; const x = lo[0] + (l + X / n) * vox, y = lo[1] + (j + Y / n) * vox, z = lo[2] + (k + Z / n) * vox, e = vox * .5, N = norm([dist(x + e, y, z) - dist(x - e, y, z), dist(x, y + e, z) - dist(x, y - e, z), dist(x, y, z + e) - dist(x, y, z - e)]);
      let b = prims[0], bd = 1e9; for (const u of use) { const q = prims[u]; if (q.cut) continue; const d = q.d(x, y, z) - (q.pri || 0); if (d < bd) { bd = d; b = q; } } let c = typeof b.c === 'function' ? b.c(x, y, z) : hex(b.c); const g = 1 + (noise(x * .9 + 31, y * .9 + z * .7) - .5) * .16; c = [c[0] * g, c[1] * g, c[2] * g]; this.mt = b.m ? MAT[b.m] : mt; const bb = typeof b.b === 'function' ? b.b(x, y, z) : [b.b || 0, b.b || 0, 1]; const ax = Math.abs(N[0]) > Math.abs(N[2]) ? z : x;
      id[o] = this.v(x, y, z, ...N, c, ax, y, [bb[0], bb[1], bb[2], b.fx ? b.fx(x, y, z) : 0]);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) { const o = l + j * sy + k * sz, a = F[o] < 0; for (const [d, u, v] of [[sx, sy, sz], [sy, sz, sx], [sz, sx, sy]]) { if (a === F[o + d] < 0) continue; const q = [id[o], id[o - u], id[o - u - v], id[o - v]]; if (q.some(i => i < 0)) continue; a ? this.q(q[0], q[1], q[2], q[3]) : this.q(q[3], q[2], q[1], q[0]); } }
    this.mt = mt; return this;
  }
  // the same body from a handful of plain volumes, for figures a few dozen pixels high
  blocks(prims) {
    const mt = this.mt; for (const b of prims) { if (b.cut) continue; const [kind, ...a] = b.d.lo; if (kind === 'egg' && Math.max(...a[1]) < 1.02 || kind === 'cap' && a[2] < .8) continue; this.mt = b.m ? MAT[b.m] : mt; const col = (x, y, z) => { const c = typeof b.c === 'function' ? b.c(x, y, z) : hex(b.c); return c; };
      const V = (p, n) => { const bb = typeof b.b === 'function' ? b.b(...p) : [b.b || 0, b.b || 0, 1]; return this.v(...p, ...norm(n), col(...p), p[0], p[1], [bb[0], bb[1], bb[2], b.fx ? b.fx(...p) : 0]); };
      const face = (a, b, c) => { const P = i => this.p.slice(i * 3, i * 3 + 3), n = cross(sub(P(b), P(a)), sub(P(c), P(a))), m = add(add(this.n.slice(a * 3, a * 3 + 3), this.n.slice(b * 3, b * 3 + 3)), this.n.slice(c * 3, c * 3 + 3)); dot(n, m) < 0 ? this.t(a, c, b) : this.t(a, b, c); }, rings = (L, seg) => { const id = L.map(r => Array.from({ length: seg }, (_, j) => { const t = j / seg * PI * 2 + .3; return r.w === 0 ? null : V(...r.f(cos(t), sin(t))); })), end = L.map(r => r.w === 0 ? V(...r.f(0, 0)) : -1); for (let i = 1; i < L.length; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (!id[i - 1][j] && id[i - 1][j] !== 0) face(end[i - 1], id[i][k], id[i][j]); else if (!id[i][j] && id[i][j] !== 0) face(id[i - 1][j], id[i - 1][k], end[i]); else { face(id[i - 1][j], id[i - 1][k], id[i][k]); face(id[i - 1][j], id[i][k], id[i][j]); } } };
      if (kind === 'cap') { const [A, B, r0, r1] = a, d = norm(sub(B, A)); let s = cross(d, Math.abs(d[1]) > .8 ? [1, 0, 0] : [0, 1, 0]); s = norm(s); const u = cross(d, s), mid = [0, 1, 2].map(i => (A[i] + B[i]) / 2), ring = (o, r, tilt) => ({ f: (c, q) => { const n = [0, 1, 2].map(i => u[i] * c + s[i] * q); return [[0, 1, 2].map(i => o[i] + n[i] * r), n.map((v, i) => v + d[i] * tilt)]; } }); rings([{ w: 0, f: () => [add(A, d, -r0 * .8), d.map(v => -v)] }, ring(A, r0 * 1.04, -.35), ...(r0 < 2 ? [] : [ring(mid, (r0 + r1) / 2 * 1.06, 0)]), ring(B, r1 * 1.04, .35), { w: 0, f: () => [add(B, d, r1 * .8), d] }], 5); }
      else if (kind === 'egg') { const [c, r] = a, L = []; const big = Math.max(...r) > 4 ? 7 : 5, n = Math.max(...r) > 4 ? 4 : 3; for (let i = 0; i <= n; i++) { const t = -PI / 2 + PI * i / n, y = sin(t), q = cos(t); L.push(i === 0 || i === n ? { w: 0, f: () => [[c[0], c[1] + r[1] * y, c[2]], [0, y, 0]] } : { f: (u, v) => [[c[0] + r[0] * q * u * 1.06, c[1] + r[1] * y, c[2] + r[2] * q * v * 1.06], [q * u / r[0], y / r[1], q * v / r[2]]] }); } rings(L, big); }
      else if (kind === 'cone') { const [y0, y1, r0, r1, sx, sz, cx, cz] = a, ring = (y, r) => ({ f: (u, v) => [[cx + u * r * sx * 1.03, y, cz + v * r * sz * 1.03], [u / sx, .15, v / sz]] }); rings([{ w: 0, f: () => [[cx, y0, cz], [0, -1, 0]] }, ring(y0, r0), ring(y1, r1), { w: 0, f: () => [[cx, y1, cz], [0, 1, 0]] }], 7); }
      else { const [c, h] = a, o = this.bn; const f = (ax, s) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = c[ax] + s * h[ax]; p[(ax + 1) % 3] = c[(ax + 1) % 3] + i * h[(ax + 1) % 3]; p[(ax + 2) % 3] = c[(ax + 2) % 3] + j * h[(ax + 2) % 3]; n[ax] = s; return V(p, n); }); s > 0 ? this.q(...q) : this.q(q[3], q[2], q[1], q[0]); }; for (const ax of [0, 1, 2]) for (const s of [-1, 1]) f(ax, s); this.bn = o; } }
    this.mt = mt; return this;
  }
  // darken the cavities, keep it on the vertices
  bake(o = {}) {
    const n = this.p.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], this.p[i * 3 + a]); hi[a] = Math.max(hi[a], this.p[i * 3 + a]); }
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), v = Math.max(size / (o.res || 44), .7), D = [0, 1, 2].map(a => Math.ceil((hi[a] - lo[a]) / v) + 3), G = new Uint8Array(D[0] * D[1] * D[2]), at3 = (x, y, z) => { const i = (x - lo[0]) / v + 1 | 0, j = (y - lo[1]) / v + 1 | 0, k = (z - lo[2]) / v + 1 | 0; return i < 0 || j < 0 || k < 0 || i >= D[0] || j >= D[1] || k >= D[2] ? -1 : i + j * D[0] + k * D[0] * D[1]; };
    for (let t = 0; t < this.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => { const q = this.i[t + k] * 3; return [this.p[q], this.p[q + 1], this.p[q + 2]]; }), L = Math.max(hyp(...sub(b, a)), hyp(...sub(c, a)), hyp(...sub(c, b))), s = Math.min(40, Math.ceil(L / v * 1.3)); for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s || 0, w = j / s || 0, q = at3(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * w, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * w, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * w); if (q >= 0) G[q] = 1; } }
    const dirs = []; for (let i = 0; i < 26; i++) { const y = 1 - (i + .5) / 13, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([cos(a) * r, y, sin(a) * r]); }
    const floor = o.floor == null ? -1e9 : o.floor, far = o.far || 7;
    for (let i = 0; i < n; i++) { const p = this.p.slice(i * 3, i * 3 + 3), N = this.n.slice(i * 3, i * 3 + 3); let hit = 0, tot = 0; for (const d of dirs) { const w = dot(d, N); if (w < .12) continue; tot += w; for (let s = 1; s <= far; s++) { const k = v * (.7 + s * 1.05), y = p[1] + N[1] * v * 1.1 + d[1] * k; if (y < floor) { hit += w * .75; break; } const q = at3(p[0] + N[0] * v * 1.1 + d[0] * k, y, p[2] + N[2] * v * 1.1 + d[2] * k); if (q < 0) break; if (G[q]) { hit += w * (1 - (s - 1) / far * .8); break; } } } this.c[i * 4 + 3] = 255 * Math.pow(clamp(1 - hit / (tot || 1) * (o.k || .95)), 1.15); }
    return this;
  }
  // put coarser versions of the same model behind this one: every version has its own stretch of the index
  with(...ks) { this.parts = this.parts || [[0, this.i.length]]; for (const k of ks) { const n = this.p.length / 3, s = this.i.length, push = (a, b) => { for (let i = 0; i < b.length; i++) a.push(b[i]); }; push(this.p, k.p); push(this.n, k.n); push(this.c, k.c); push(this.m, k.m); push(this.b, k.b); push(this.u, k.u); for (let i = 0; i < k.i.length; i++) this.i.push(k.i[i] + n); this.parts.push([s, k.i.length]); } return this; }
  geo(inst = 0) {
    const g = inst ? new T.InstancedBufferGeometry() : new T.BufferGeometry(), n = this.p.length / 3, c = new Uint8Array(this.c.length); for (let i = 0; i < c.length; i++) c[i] = clamp(this.c[i], 0, 255); const N = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) N[i * 4 + a] = clamp(this.n[i * 3 + a] * 127, -127, 127);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('aN', new T.BufferAttribute(N, 4, true)); g.setAttribute('aC', new T.BufferAttribute(c, 4, true)); g.setAttribute('aM', new T.BufferAttribute(new Uint8Array(this.m), 4)); g.setAttribute('aB', new T.BufferAttribute(new Uint8Array(this.b), 4)); g.setAttribute('aU', new T.BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.userData = { parts: this.parts || [[0, this.i.length]] }; return g;
  }
}
// soft volumes for carve()
const root = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
const tag = (f, ...lo) => { f.lo = lo; return f; };
const cap = (a, b, r0, r1 = r0) => { const d = sub(b, a), L = dot(d, d); return tag((x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * d[0] + py * d[1] + pz * d[2]) / L); return root(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - lerp(r0, r1, t); }, 'cap', a, b, r0, r1); };
const egg = (c, r) => { const m = Math.min(...r); return tag((x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]; const l = root(a, b, d), l2 = root(a / r[0], b / r[1], d / r[2]); return l < .001 ? -m : l * (l - 1) / l2; }, 'egg', c, r); };
const cone = (y0, y1, r0, r1, sx = 1, sz = 1, cx = 0, cz = 0) => tag((x, y, z) => { const t = clamp((y - y0) / (y1 - y0)), r = lerp(r0, r1, t), d = (root((x - cx) / sx, (z - cz) / sz) - r) * Math.min(sx, sz), v = Math.max(y0 - y, y - y1); return v > 0 ? root(Math.max(0, d), v) : Math.max(d, v); }, 'cone', y0, y1, r0, r1, sx, sz, cx, cz);
const rbox = (c, h, r) => tag((x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return root(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(0, Math.max(a, b, d)) - r; }, 'rbox', c, h, r);
// a frame that looks along d, with "up" near p
const look = (o, d, p) => { d = norm(d); let s = norm(cross(d, p)); const u = cross(s, d); return [d[0], d[1], d[2], u[0], u[1], u[2], s[0], s[1], s[2], o[0], o[1], o[2]]; };
const inv = m => { const o = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], 0, 0, 0]; for (let i = 0; i < 3; i++) o[9 + i] = -(o[i] * m[9] + o[3 + i] * m[10] + o[6 + i] * m[11]); return o; }; // turns only, no scale
Object.assign(ART, { Kit, MAT, LAY, I, mul, at, ap, dir, norm, cross, sub, add, dot, lerp, clamp, ease, rnd, h2, noise, fbm, hex, mix, lite, dark, cap, egg, cone, rbox, look, inv, PI, TAU2: PI * 2 });
})();
