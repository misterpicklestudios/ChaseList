// node old.mjs out.json [older.json]
// The packs and boxes from before 2017, which the TCGplayer catalogue does not have: the address of their photo at The Art of Pokemon (artofpkm.com), an archive.
// Each page is read once and never again: one page per 12 seconds, and it stops at the first no.
import fs from 'node:fs';
const [out, older] = process.argv.slice(2), { sets, more } = JSON.parse(fs.readFileSync(new URL('./old.json', import.meta.url), 'utf8')), have = older && fs.existsSync(older) ? JSON.parse(fs.readFileSync(older, 'utf8')) : {};
const UA = 'Binderful/1.0 (+https://binderful.misterpicklesstudios.workers.dev)';
for (const id of [...new Set([...Object.values(sets).flat(), ...more])]) {
  if (have[id]) continue;
  const r = await fetch(`https://www.artofpkm.com/products/${id}`, { headers: { 'user-agent': UA } });
  if (r.status === 404) have[id] = { t: '' }; else if (!r.ok) { console.log('stopped at', id, r.status); break; } else {
    const html = await r.text(), main = html.slice(Math.max(0, html.indexOf('<main')));
    have[id] = { t: (/<title>([^<]*)/.exec(html) || [])[1]?.replace(/ \| The Art.*/s, '').trim(), og: (/property="og:image"[^>]*content="([^"]+)/.exec(html) || [])[1], img: [...main.matchAll(/<img\b[^>]*>/g)].slice(0, 6).map((m) => m[0].replace(/\s+/g, ' ').slice(0, 420)) };
  }
  fs.writeFileSync(out, JSON.stringify(have)); await new Promise((ok) => setTimeout(ok, 12000));
}
fs.writeFileSync(out, JSON.stringify(have)); console.log(Object.keys(have).length, 'photos known');
