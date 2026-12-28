// Made-up cards with a shared frame and their own picture, photographed badly
const test = require('node:test'), assert = require('node:assert/strict');
const See = require('../site/see.js'), { rng, photo, learn, printOf } = require('../scan/learn.js');
function card(n) {
  const r = rng(n + 77), width = 122, height = 168, data = new Uint8ClampedArray(width * height * 4), base = [r() * 200, r() * 200, r() * 200], blobs = Array.from({ length: 14 }, () => [r(), 0.1 + r() * 0.45, 0.03 + r() * 0.14, r() * 255, r() * 255, r() * 255]);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width, v = y / height, o = (y * width + x) * 4; let c = u < 0.05 || u > 0.95 || v < 0.04 || v > 0.96 ? [240, 215, 60] : v > 0.58 ? [225, 225, 215] : base;
    if (u > 0.07 && u < 0.93 && v > 0.1 && v < 0.55) for (const b of blobs) if ((u - b[0]) ** 2 + (v - b[1]) ** 2 < b[2] ** 2) c = b.slice(3);
    if (v > 0.62 && v < 0.9 && Math.floor(v * 40) % 2 && r() < 0.5) c = [40, 40, 40];
    data.set([...c, 255], o);
  }
  return { width, height, data };
}
test('bad photos are recognised', () => {
  const cards = Array.from({ length: 700 }, (_, i) => card(i)), proj = learn(cards.slice(0, 400)), prints = new Float32Array(cards.length * See.K);
  cards.forEach((c, i) => prints.set(printOf(c, proj), i * See.K));
  const index = See.unpack(See.pack(cards.map((_, i) => `t${i % 3}-${String(i).padStart(3, '0')}`).sort(), proj, sorted(cards.length, prints), {}));
  const r = rng(5); let good = 0, t0 = Date.now(); const own = [], wrong = [];
  for (let i = 400; i < 500; i++) { const p = photo(cards[i], r, { width: 300, foil: i % 2 }), got = See.find(index, p.img, p.frame); if (got.list[0]?.id === `t${i % 3}-${i}`) { good++; own.push(got.d); } else wrong.push(got.d); }
  own.sort((a, b) => a - b); console.log('right', good, 'of 100;', (Date.now() - t0) / 100, 'ms each; distance', own[50].toFixed(2), own[Math.floor(own.length * 0.95)].toFixed(2), 'wrong', wrong.map((x) => x.toFixed(1)).join());
  assert.ok(good >= 92);
  function sorted(n, p) { const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => (`t${a % 3}-${String(a).padStart(3, '0')}` < `t${b % 3}-${String(b).padStart(3, '0')}` ? -1 : 1)), o = new Float32Array(p.length); order.forEach((x, i) => o.set(p.subarray(x * See.K, (x + 1) * See.K), i * See.K)); return o; }
});
