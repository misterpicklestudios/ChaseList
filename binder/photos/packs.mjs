// node packs.mjs out.json [older.json]
// Which photo shows the booster pack and which one the booster box of every Japanese set: { at, packs: { code: { name, p, b } }, seen }.
// From TCGCSV, the open daily copy of the TCGplayer catalogue. Their rules: one full read a day at most, say who you are, pause between requests.
import fs from 'node:fs';
const [out, older] = process.argv.slice(2), base = 'https://tcgcsv.com/tcgplayer', UA = 'Binderful/1.0 (+https://binderful.misterpicklesstudios.workers.dev)';
const old = older && fs.existsSync(older) ? JSON.parse(fs.readFileSync(older, 'utf8')) : null;
if (old?.v === 1 && old.how === 2 && Date.now() - Date.parse(old.at) < 24 * 3600e3) { fs.copyFileSync(older, out); console.log('read less than a day ago, kept'); process.exit(); }
const get = async (url) => { await new Promise((ok) => setTimeout(ok, 150)); const r = await fetch(url, { headers: { 'user-agent': UA } }); if (!r.ok) throw Error(`${r.status} ${url}`); return (await r.json()).results; };
const cat = (await get(`${base}/categories`)).find((c) => /pok[eé]mon japan/i.test(c.name)), groups = await get(`${base}/${cat.categoryId}/groups`), packs = {}, seen = [];
for (const g of groups) {
  let list; try { list = await get(`${base}/${cat.categoryId}/${g.groupId}/products`); } catch (e) { console.error(e.message); continue; }
  const sealed = list.filter((p) => !(p.extendedData || []).some((x) => x.name === 'Number') && /booster|\bpack\b|\bbox\b/i.test(p.name) && (p.imageCount ?? 1) > 0).map((p) => [p.productId, p.name]);
  const best = (re) => sealed.filter(([, n]) => re.test(n) && !/case|bundle|set of|lot|deck|half/i.test(n)).sort((a, b) => /booster/i.test(b[1]) - /booster/i.test(a[1]) || a[1].length - b[1].length)[0]?.[0];
  const code = (/^([A-Za-z0-9+.-]{1,8}):\s/.exec(g.name) || [])[1] || g.abbreviation || '', p = best(/booster pack|\bpack$/i), b = best(/booster box|\bbox$/i);
  seen.push([g.groupId, g.name, g.abbreviation || '', g.publishedOn?.slice(0, 10), ...sealed.slice(0, 8).map((x) => x.join(' '))]);
  if (p || b) packs[code && !packs[code] ? code : `${code}#${g.groupId}`] = { name: g.name, p, b };
}
if (Object.keys(packs).length < 40) throw Error('too few');
fs.writeFileSync(out, JSON.stringify({ v: 1, how: 2, at: new Date().toISOString(), packs, seen })); console.log(groups.length, 'sets,', Object.keys(packs).length, 'with a pack or box');
