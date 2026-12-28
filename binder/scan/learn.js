// Learns which 64 numbers tell cards apart best while a photo's noise hardly changes them, and makes fake photos to learn from and to test with.
const See = require('../site/see.js');
const { DIM, K } = See;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A card on a table, seen by a phone: tilted, a bit turned, with a lamp, glare, a colour cast, blur and noise.
function photo(card, r, opt = {}) {
  const hard = opt.hard ?? 1, width = opt.width || 150, height = Math.round(width * 1.45), out = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  const g = () => (r() + r() + r() - 1.5) / 1.5, w = width * (0.8 + 0.06 * hard * g()), h = w * 1.375, cx = width / 2 + 0.05 * width * hard * g(), cy = height / 2 + 0.05 * width * hard * g(), rot = 0.05 * hard * g();
  const px = 0.1 * hard * g(), py = 0.1 * hard * g(), c = Math.cos(rot), s = Math.sin(rot);
  const table = [r() * 255, r() * 255, r() * 255], stripe = r() * 40, cast = [1 + 0.16 * hard * g(), 1 + 0.06 * hard * g(), 1 + 0.2 * hard * g()], gain = 1 + 0.35 * hard * g(), lift = 25 * hard * r(), lx = 0.35 * hard * g(), ly = 0.35 * hard * g();
  const gx = r(), gy = r(), gs = 0.05 + 0.1 * r(), ga = r() < 0.6 ? 170 * r() * hard : 0, noise = 9 * hard * r(), foil = opt.foil ? 40 * r() : 0, fh = r() * 6, fd = r() * 3;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const X = x - cx, Y = y - cy; let u = (X * c + Y * s) / w, v = (-X * s + Y * c) / h; const z = 1 + px * u + py * v; u = u / z + 0.5; v = v / z + 0.5;
    const o = (y * width + x) * 4, inside = u >= 0 && u < 1 && v >= 0 && v < 1;
    let light = gain * (1 + lx * (x / width - 0.5) + ly * (y / height - 0.5)), gl = ga * Math.exp(-((x / width - gx) ** 2 + (y / height - gy) ** 2) / (2 * gs * gs)), ph = (u * Math.cos(fd) + v * Math.sin(fd)) * 9 + fh;
    let k = 0, fx = 0, fy = 0; if (inside) { const a = Math.min(u * card.width, card.width - 1.01), b = Math.min(v * card.height, card.height - 1.01); fx = a - (a | 0); fy = b - (b | 0); k = ((b | 0) * card.width + (a | 0)) * 4; }
    for (let ch = 0; ch < 3; ch++) {
      const d = card.data, q = card.width * 4, base = inside ? (d[k + ch] * (1 - fx) + d[k + 4 + ch] * fx) * (1 - fy) + (d[k + q + ch] * (1 - fx) + d[k + q + 4 + ch] * fx) * fy + foil * Math.sin(ph + ch * 2.1) : table[ch] + stripe * Math.sin(y / 5);
      out.data[o + ch] = base * light * cast[ch] + lift + gl + noise * g();
    }
    out.data[o + 3] = 255;
  }
  return { img: out, frame: { cx: width / 2, cy: height / 2, w: width * 0.8 }, truth: { cx, cy, w, rot } };
}

function learn(cards, seed = 1) {
  const r = rng(seed), St = new Float64Array(DIM * DIM), Sw = new Float64Array(DIM * DIM), mean = new Float64Array(DIM), clean = [];
  const add = (S, v, f) => { for (let i = 0; i < DIM; i++) { const a = v[i] * f; if (!a) continue; const o = i * DIM; for (let j = 0; j <= i; j++) S[o + j] += a * v[j]; } };
  for (const c of cards) { const v = new Float32Array(DIM), { img, f } = See.fit(c, c.width); See.look(img, c.width / 2 / f, c.height / 2 / f, c.width / f, 0, v); clean.push(v); for (let i = 0; i < DIM; i++) mean[i] += v[i] / cards.length; }
  let m = 0;
  cards.forEach((c, n) => {
    add(St, clean[n].map((x, i) => x - mean[i]), 1 / cards.length);
    for (let t = 0; t < 2; t++) {
      const p = photo(c, r, { foil: r() < 0.4 }), { img, f } = See.fit(p.img, p.truth.w), v = new Float32Array(DIM), e = () => (r() - 0.5) * 0.024;
      See.look(img, (p.truth.cx + e() * p.truth.w) / f, (p.truth.cy + e() * p.truth.w) / f, (p.truth.w * (1 + e())) / f, p.truth.rot + e(), v);
      for (let i = 0; i < DIM; i++) v[i] -= clean[n][i]; add(Sw, v, 1); m++;
    }
  });
  let tr = 0; for (let i = 0; i < DIM; i++) tr += Sw[i * DIM + i] / m; const ridge = (tr / DIM) * 0.15;
  const L = new Float64Array(DIM * DIM); // Sw = L Lᵀ
  for (let i = 0; i < DIM; i++) for (let j = 0; j <= i; j++) {
    let s = Sw[i * DIM + j] / m + (i === j ? ridge : 0); const a = i * DIM, b = j * DIM; for (let k = 0; k < j; k++) s -= L[a + k] * L[b + k];
    L[a + j] = i === j ? Math.sqrt(s) : s / L[b + j];
  }
  const lower = (v) => { for (let i = 0; i < DIM; i++) { let s = v[i]; const o = i * DIM; for (let k = 0; k < i; k++) s -= L[o + k] * v[k]; v[i] = s / L[o + i]; } };
  const upper = (v) => { for (let i = DIM - 1; i >= 0; i--) { v[i] /= L[i * DIM + i]; const a = v[i], o = i * DIM; for (let k = 0; k < i; k++) v[k] -= L[o + k] * a; } };
  for (let i = 0; i < DIM; i++) for (let j = 0; j < i; j++) St[j * DIM + i] = St[i * DIM + j];
  let Q = Array.from({ length: K + 8 }, () => Float64Array.from({ length: DIM }, () => r() - 0.5));
  const ortho = () => { for (let i = 0; i < Q.length; i++) { for (let t = 0; t < 2; t++) for (let j = 0; j < i; j++) { let d = 0; for (let k = 0; k < DIM; k++) d += Q[i][k] * Q[j][k]; for (let k = 0; k < DIM; k++) Q[i][k] -= d * Q[j][k]; } let l = 0; for (const x of Q[i]) l += x * x; l = Math.sqrt(l); for (let k = 0; k < DIM; k++) Q[i][k] /= l; } };
  ortho();
  for (let it = 0; it < 30; it++) { Q = Q.map((q) => { const v = Float64Array.from(q); upper(v); const y = new Float64Array(DIM); for (let i = 0; i < DIM; i++) { let s = 0; const o = i * DIM; for (let k = 0; k < DIM; k++) s += St[o + k] * v[k]; y[i] = s; } lower(y); return y; }); ortho(); }
  const proj = new Float32Array(K * DIM); // a print = Qᵀ L⁻¹ v
  for (let k = 0; k < K; k++) { const v = Float64Array.from(Q[k]); upper(v); proj.set(v, k * DIM); }
  return proj;
}
const printOf = (c, proj) => { const v = new Float32Array(DIM), { img, f } = See.fit(c, c.width); See.look(img, c.width / 2 / f, c.height / 2 / f, c.width / f, 0, v); return See.print(v, proj, new Float32Array(K)); };
module.exports = { rng, photo, learn, printOf };
