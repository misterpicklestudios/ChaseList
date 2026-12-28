// Makes cards.bin: for every card with a picture 64 small numbers to recognise it by. No picture is stored in it.
// node build.mjs <folder for downloaded pictures> <cards.bin> [ja]   ja: the Japanese cards
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
const require = createRequire(import.meta.url), See = require('../site/see.js'), Core = require('../site/core.js'), JA = require('../site/ja.js'), { rng, photo, learn, printOf } = require('./learn.js');
const [dir, out, lang = 'en'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const get = async (url) => { for (let i = 0; ; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (r.ok) return r; throw new Error(r.status); } catch (e) { if (i > 4) throw e; await new Promise((f) => setTimeout(f, 1500 * 2 ** i)); } } };
const list = (await (await get(`https://api.tcgdex.net/v2/${lang}/cards`)).json()).filter((c) => c.image && (lang === 'ja' ? !JA.skip(Core.setIdOf(c.id)) : Core.isReal(Core.setIdOf(c.id)))).map((c) => (lang === 'ja' ? JA.card(c) : c));
console.log(list.length, 'cards with a picture');
const file = (c) => `${dir}/${encodeURIComponent(c.id)}.webp`;
let todo = list.filter((c) => !existsSync(file(c))), fresh = 0, gone = 0; console.log(todo.length, 'to download');
await Promise.all(Array.from({ length: 8 }, async () => { for (let c; (c = todo.pop());) { try { const r = await get(c.image + '/low.webp'); if (r) { writeFileSync(file(c), Buffer.from(await r.arrayBuffer())); fresh++; } else gone++; } catch (e) { gone++; } } }));
console.log(fresh, 'downloaded,', gone, 'without');
if (gone > 300) throw new Error('too many pictures missing');
const read = async (c) => { try { const { data, info } = await sharp(file(c)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }; } catch { return null; } };
const have = list.filter((c) => existsSync(file(c))), r = rng(11), pick = (n) => { const s = new Set(); while (s.size < Math.min(n, have.length)) s.add(have[Math.floor(r() * have.length)]); return [...s]; };
const sample = (await Promise.all(pick(4000).map(read))).filter(Boolean); console.log('learning from', sample.length);
const proj = learn(sample);
const good = [], rows = [];
for (let i = 0; i < have.length; i += 32) (await Promise.all(have.slice(i, i + 32).map(read))).forEach((img, j) => { if (img && img.height > img.width) { good.push(have[i + j]); rows.push(printOf(img, proj)); } });
// The file groups cards by set, so put them in that order first
const sets = [...new Set(good.map((c) => Core.setIdOf(c.id)))], order = good.map((_, i) => i).sort((a, b) => sets.indexOf(Core.setIdOf(good[a].id)) - sets.indexOf(Core.setIdOf(good[b].id)) || a - b);
const prints = new Float32Array(good.length * See.K); order.forEach((o, i) => prints.set(rows[o], i * See.K));
const ids = order.map((o) => good[o].id), names = Object.fromEntries(good.map((c) => [c.id, c.name])), packOf = (meta) => See.pack(ids, proj, prints, meta), index = See.unpack(packOf({}));
if (index.ids.some((x, i) => x !== ids[i])) throw new Error('order');

// Test with photos it has never seen
const test = pick(1200), own = [], strange = []; let top = 0, name = 0, five = 0, inSet = 0, ms = 0;
for (const c of test) {
  const img = await read(c); if (!img || img.height <= img.width) continue;
  const p = photo(img, r, { width: 320, foil: r() < 0.5 }), t = Date.now(), got = See.find(index, p.img, p.frame); ms += Date.now() - t;
  const at = got.list.findIndex((x) => x.id === c.id); if (at === 0) top++; if (at >= 0 && at < 5) five++; if (got.list[0] && names[got.list[0].id] === c.name) name++;
  const s = Core.setIdOf(c.id), only = new Set(ids.map((x, i) => (Core.setIdOf(x) === s ? i : -1)).filter((x) => x >= 0)), g2 = See.find(index, p.img, p.frame, only); if (g2.list[0]?.id === c.id) inSet++;
  if (at >= 0) own.push(got.list[at].d);
  const others = got.list.find((x) => names[x.id] !== c.name); if (others) strange.push(others.d);
}
own.sort((a, b) => a - b); strange.sort((a, b) => a - b); const n = test.length, q = (a, x) => a[Math.floor(a.length * x)]?.toFixed(2);
console.log(`right card ${(top / n * 100).toFixed(1)}%, in the first five ${(five / n * 100).toFixed(1)}%, right name ${(name / n * 100).toFixed(1)}%, right with the set chosen ${(inSet / n * 100).toFixed(1)}%, ${(ms / n).toFixed(0)} ms`);
console.log('distance of the right card: half', q(own, 0.5), '90%', q(own, 0.9), '98%', q(own, 0.98), '| of the nearest wrong one: 1%', q(strange, 0.01), '5%', q(strange, 0.05), 'half', q(strange, 0.5));
if (top / n < 0.8) throw new Error('too weak');
const bytes = packOf({ limit: +q(own, 0.97), made: new Date().toISOString().slice(0, 10) }); writeFileSync(out, bytes); console.log(`::notice::${lang} ${(bytes.length / 1e6).toFixed(2)} MB, ${ids.length} cards, right ${(top / n * 100).toFixed(1)}%, name ${(name / n * 100).toFixed(1)}%, in set ${(inSet / n * 100).toFixed(1)}%, limit ${q(own, 0.97)}`);
