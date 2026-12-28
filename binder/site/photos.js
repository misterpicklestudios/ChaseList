// Photos for cards that TCGdex has none of. photos.json (made by binder/photos/make.py) says which card shows the same drawing.
// kind: 'own' or 'same' (this very card), 'print' (another print of it) or 'en' (the English print of a Japanese card).
// A picture that Scrydex does not have comes back as the back of a card; that one has a size of its own.
(function (root) {
  'use strict';
  const JA = root.JA || require('./ja.js'); let d = null, own, scry; const sets = new Map();
  const use = (x) => { d = x; own = new Set(x.own); scry = new Set(x.scry); sets.clear(); };
  const load = (path) => (Photos.ready = fetch(path || 'photos.json').then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) use(x); }).catch(() => 0));
  const split = (id) => { const i = id.lastIndexOf('-'); return [id.slice(0, i), id.slice(i + 1)]; };
  const plain = (l) => (/^\d+$/.test(l) ? l.replace(/^0+(?=\d)/, '') : l);
  // What Scrydex calls a Japanese set. Cards keep the same number there
  const CODE = Object.fromEntries('pmcg1 base1,pmcg2 base2,pmcg3 base3,pmcg4 base4,pmcg5 gym1,pmcg6 gym2,dp1a dp1,dp1b dp1,dp4a dp4m,dp4b dp4d,dp5a dp5c,dp5b dp5t,l1a l1hg,l1b l1ss,ll ll1,bw1a bw1b,bw1b bw1w,bw3a bw3p,bw3b bw3h,bw5a bw5s,bw5b bw5d,bw6a bw6f,bw6b bw6c,bw8a bw8s,bw8b bw8t,ds ds1,sc sc1,ebb ebb1,xy1a xy1x,xy1b xy1y,xy5a xy5g,xy5b xy5t,xy8a xy8b,xy8b xy8r,xy11a xy11f,xy11b xy11c'.split(',').map((x) => x.split(' ')));
  const code = (set) => { const s = set.toLowerCase().replace(/-/g, ''); return `${CODE[s] || s.replace(/^s(?=\d|p$)/, 'swsh').replace(/^e(?=\d)/, 'ecard')}_ja`; };
  function japanese(set) {
    if (!sets.has(set)) { const m = new Map(); for (const [en, list] of Object.entries(d.ja[set] || {})) for (const x of list.split(' ')) { const i = x.indexOf('.'); m.set(i < 0 ? x : x.slice(0, i), `${en}-${i < 0 ? plain(x) : x.slice(i + 1)}`); } sets.set(set, m); }
    return sets.get(set);
  }
  function of(id) {
    if (!d) return null; const [set, l] = split(JA.bare(id));
    if (JA.is(id)) { const to = japanese(set).get(l); return to ? { to, kind: 'en' } : null; }
    if (id in d.x) return d.x[id] ? { to: d.x[id], kind: 'print' } : null;
    const to = d.same[id] || (d.en[set] || own.has(set) ? `${d.en[set] || set}-${plain(l)}` : ''); return to ? { to, kind: 'same' } : null;
  }
  const url = (to, big) => { const [set, n] = split(to); return scry.has(set) ? `https://images.scrydex.com/pokemon/${to}/${big ? 'large' : 'small'}` : `https://images.pokemontcg.io/${set}/${n}${big ? '_hires' : ''}.png`; };
  const at = (id, big) => { const p = of(id); return p ? url(p.to, big) : ''; };
  // Which sets have no Japanese pictures: learned while looking, and asked again after a week
  const seen = new Map(), known = new Map(), WEEK = 6048e5; let none = {}; try { none = JSON.parse(localStorage.getItem('photos.none')) || {}; } catch { /* no storage */ }
  const dead = (set) => set && Date.now() - (none[set] || 0) < WEEK;
  function tell(set, ok) { if (!set) return; const n = seen.get(set) || { ok: 0, no: 0 }; seen.set(set, n); ok ? n.ok++ : n.no++; if (n.ok ? none[set] : n.no > 2) { n.ok ? delete none[set] : (none[set] = Date.now()); try { localStorage.setItem('photos.none', JSON.stringify(none)); } catch { /* full */ } } }
  const scr = (to) => ({ s: `https://images.scrydex.com/pokemon/${to}/small`, b: `https://images.scrydex.com/pokemon/${to}/large` });
  // Everything that can show this card, the best first. img: the address that TCGdex gives
  function options(id, img) {
    const out = [], [set, l] = split(JA.bare(id)), p = of(id); if (img) out.push({ s: `${img}/low.webp`, b: `${img}/high.webp`, kind: 'own' });
    if (JA.is(id)) { const to = code(set); out.push({ ...scr(`${to}-${plain(l)}`), kind: 'own', miss: '244x342', set: to }); }
    else if (d?.more?.includes(set)) out.push({ ...scr(`${set}-${plain(l)}`), kind: 'own', miss: '245x341' });
    if (p) out.push({ s: url(p.to), b: url(p.to, true), kind: p.kind, miss: scry.has(split(p.to)[0]) ? '245x341' : '640x892' }); return out;
  }
  // Puts the first one that works in an <img>. done(option), or done(null) when there is none
  function show(el, list, big, done) {
    // Seen before: there at once, so a page that is drawn again does not blink
    const key = list[0]?.s, was = known.get(key); if (was && !big) { el.src = was.s; el.onerror = () => { known.delete(key); show(el, list, big, done); }; Promise.resolve().then(() => done?.(was)); return el; }
    let o = null, i = 0; const next = () => { do o = list[i++]; while (o && dead(o.set)); if (o) el.src = o.s; else { el.onload = el.onerror = null; done?.(null); } };
    el.onerror = () => { tell(o?.set, false); next(); };
    el.onload = () => { if (o.miss === `${el.naturalWidth}x${el.naturalHeight}`) { tell(o.set, false); return next(); } tell(o.set, true); el.onload = el.onerror = null; known.set(key, o); done?.(o); if (big) { const h = new Image(); h.onload = () => { el.src = h.src; }; h.src = o.b; } };
    next(); return el;
  }
  // The booster pack and the booster box of a Japanese set, or else its logo. Told apart by shape: a pack is narrow, a box is about square, the back of a card means nothing there
  const packs = new Map(), size = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok({ src, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok(null); i.src = src; });
  // A number is a photo in the TCGplayer catalogue, a text one at Scrydex or a full address
  const shot = (x) => (!x ? '' : typeof x === 'number' ? `https://tcgplayer-cdn.tcgplayer.com/product/${x}_400w.jpg` : x.startsWith('http') ? x : `https://images.scrydex.com/pokemon/${x}/large`);
  async function sealed(id) {
    if (packs.has(id)) return packs.get(id); await Photos.ready; const mine = d?.packs?.[JA.bare(id).toLowerCase()]; if (mine) { const got = { pack: shot(mine[0]), box: shot(mine[1]) }; packs.set(id, got); return got; }
    const to = code(JA.bare(id)), at = (x, s) => `https://images.scrydex.com/pokemon/${to}-${x}/${s}`, real = (i) => i && `${i.w}x${i.h}` !== '244x342' && `${i.w}x${i.h}` !== '245x341' && `${i.w}x${i.h}` !== '273x140';
    let got = null; if (!dead(to + '-s')) { const two = (await Promise.all([size(at('s1', 'small')), size(at('s2', 'small'))])).filter(real), slim = two.sort((a, b) => a.w / a.h - b.w / b.h)[0], pack = two[1] || slim && slim.w / slim.h < 0.58 ? slim : null, box = two[1] || (pack ? null : slim); if (pack || box) got = { pack: pack?.src, box: box?.src }; else for (let i = 0; i < 3; i++) tell(to + '-s', false); }
    if (!got && !dead(to + '-l')) { const l = await size(at('logo', 'logo')); if (real(l) && l.w / l.h > 1) got = { logo: l.src }; else for (let i = 0; i < 3; i++) tell(to + '-l', false); }
    packs.set(id, got); return got;
  }
  // Logo of an English set that has none; the finest card of a Japanese set for its cover
  const logo = (id) => { if (!d || JA.is(id)) return ''; const s = d.en[id] || (own.has(id) ? id : ''); return !s ? '' : scry.has(s) ? `https://images.scrydex.com/pokemon/${s}-logo/logo` : `https://images.pokemontcg.io/${s}/logo.png`; };
  const cover = (id) => { const s = JA.bare(id), l = d && JA.is(id) && (d.cover[s] || '001'); return l ? `${id}-${l}` : ''; };
  // Some old Japanese lists have garbled names; the English print knows better
  const name = (id, now) => (d && JA.is(id) && d.names[JA.bare(id)]) || now;
  const Photos = { ready: Promise.resolve(), code, load, use, of, at, options, show, sealed, packs, logo, cover, name };
  if (typeof module !== 'undefined') module.exports = Photos; else root.Photos = Photos;
})(globalThis);
