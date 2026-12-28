// Photos for cards that TCGdex has none of. photos.json (made by binder/photos/make.py) says which card shows the same drawing.
// kind: 'same' (this very card), 'print' (another print of it) or 'en' (the English print of a Japanese card).
(function (root) {
  'use strict';
  const JA = root.JA || require('./ja.js'); let d = null, own, scry; const sets = new Map();
  const use = (x) => { d = x; own = new Set(x.own); scry = new Set(x.scry); sets.clear(); };
  const load = (path) => (Photos.ready = fetch(path || 'photos.json').then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) use(x); }).catch(() => 0));
  const split = (id) => { const i = id.lastIndexOf('-'); return [id.slice(0, i), id.slice(i + 1)]; };
  const plain = (l) => (/^\d+$/.test(l) ? l.replace(/^0+(?=\d)/, '') : l);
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
  // Logo of an English set that has none; the finest card of a Japanese set for its cover
  const logo = (id) => { if (!d || JA.is(id)) return ''; const s = d.en[id] || (own.has(id) ? id : ''); return !s ? '' : scry.has(s) ? `https://images.scrydex.com/pokemon/${s}-logo/logo` : `https://images.pokemontcg.io/${s}/logo.png`; };
  const cover = (id) => { const s = JA.bare(id), l = d && JA.is(id) && d.cover[s]; return l ? at(`${id}-${l}`) : ''; };
  // Some old Japanese lists have garbled names; the English print knows better
  const name = (id, now) => (d && JA.is(id) && d.names[JA.bare(id)]) || now;
  const Photos = { ready: Promise.resolve(), load, use, of, at, logo, cover, name };
  if (typeof module !== 'undefined') module.exports = Photos; else root.Photos = Photos;
})(globalThis);
