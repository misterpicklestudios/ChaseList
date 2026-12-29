// Pure logic without any page code, so the tests can run it in Node.
(function (root) {
  'use strict';

  const POCKET = /^([A-Z]\d+[a-z]?|P-[A-Z])-/; // TCG Pocket: digital cards you cannot buy
  const CARD_ID = /^[A-Za-z0-9.]+(-[A-Za-z0-9.!?]+)+$/;
  const VERSION = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/;

  const setIdOf = (id) => id.slice(0, id.lastIndexOf('-'));
  const isReal = (id) => !POCKET.test(id);
  const bare = (n) => String(n).toUpperCase().replace(/^0+(?=.)/, '');

  // "charizard 199/165" -> words and a card number
  function parseQuery(text) {
    const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
    let number = '', total = '';
    const at = words.findIndex((w) => /^#?([A-Za-z]{0,4}\d+[a-z]?)(\/[A-Za-z]{0,4}\d+)?$/.test(w) && (/^[#\d]/.test(w) || w.includes('/') || /^(TG|GG|SV|RC|SWSH|SM|XY|BW|DP|HGSS|CC)\d+/i.test(w)));
    if (at >= 0) {
      const [n, t] = words[at].replace('#', '').split('/');
      number = n; total = t || '';
      words.splice(at, 1);
    }
    return { words, number, total };
  }

  const versionKey = (d) =>
    [d.type, d.subtype, d.size, d.foil && 'foil-' + d.foil, ...[].concat(d.stamp || [])]
      .filter((x) => x && x !== 'unlimited' && x !== 'standard')
      .map((x) => String(x).toLowerCase().replace(/[^a-z0-9-]+/g, '-'))
      .join('.') || 'normal';

  // The versions of one card that exist: normal, reverse holo, 1st edition...
  function versions(card) {
    const list = [];
    const add = (key, pricing) => { if (!list.some((v) => v.key === key)) list.push({ key, pricing }); };
    const hasPrice = (d) => d.pricing && (d.pricing.cardmarket || d.pricing.tcgplayer);
    const detailed = card.variants_detailed || [];
    const priced = detailed.filter(hasPrice);
    // Of an English card only the versions with a price are shown; a Japanese one has fewer, and they all count
    const plain = (d) => !d.foil && !d.subtype && ![].concat(d.stamp || []).length;
    (priced.length && !card.id?.startsWith('ja.') ? priced : detailed).forEach((d) => add(versionKey(d), hasPrice(d) ? d.pricing : priced.length && !plain(d) ? null : card.pricing));
    if (!list.length) {
      const v = card.variants || {};
      ['normal', 'holo', 'reverse'].forEach((k) => v[k] && add(k, card.pricing));
    }
    if (!list.length) add('normal', card.pricing);
    return list;
  }

  const positive = (...xs) => xs.find((x) => typeof x === 'number' && x > 0) ?? null;

  // The source gives these cards the Cardmarket price of another card of their set (Rayquaza ☆ that of the plain Rayquaza), so it is left out
  const STRANGER = new Set(['ex8-98', 'ex8-99', 'ex8-107', 'ex13-103', 'ex13-104', 'ecard1-56', 'pl4-4', 'pl4-67', 'sv03.5-023', 'sv03.5-137']);
  function prices(card, key) {
    const all = versions(card);
    const bareKey = (k) => k.split('.').filter((p) => !p.startsWith('foil-')).join('.');
    // Lists from before the foil patterns had a name: take the version that is the same without it
    const ver = all.find((v) => v.key === key) || (key && all.find((v) => bareKey(v.key) === bareKey(key))) || all[0];
    const parts = ver.key.split('.');
    const type = parts[0], first = parts.includes('1st-edition');
    const cm = STRANGER.has(card.id) ? null : ver.pricing?.cardmarket, tp = ver.pricing?.tcgplayer;
    const out = { key: ver.key, cardmarket: null, tcgplayer: null };

    if (cm) {
      const same = all.filter((v) => v !== ver && v.pricing?.cardmarket?.idProduct === cm.idProduct);
      const foil = type === 'reverse' || (type === 'holo' && same.some((v) => v.key.split('.')[0] === 'normal'));
      const f = (n) => cm[foil ? n + '-holo' : n];
      const amount = positive(f('trend'), f('avg30'), f('avg'));
      if (amount) {
        out.cardmarket = {
          amount, currency: 'EUR', low: positive(f('low')), avg30: positive(f('avg30')), updated: cm.updated, id: cm.idProduct,
          // Cardmarket sells these versions on one page, so the price is a mix
          mixed: same.some((v) => v.key.split('.')[0] === type),
        };
      }
    }
    if (tp) {
      const want = first
        ? (type === 'normal' ? ['1st-edition', '1st-edition-normal'] : ['1st-edition-holofoil'])
        : { normal: ['normal', 'unlimited'], holo: ['holofoil', 'unlimited-holofoil'], reverse: ['reverse-holofoil'] }[type] || [];
      const keys = Object.keys(tp).filter((k) => tp[k] && typeof tp[k] === 'object');
      let k = want.find((x) => keys.includes(x));
      if (!k && keys.length === 1 && all.length === 1) k = keys[0];
      const p = k && tp[k], amount = p && positive(p.marketPrice, p.midPrice, p.lowPrice);
      if (amount) out.tcgplayer = { amount, currency: 'USD', low: positive(p.lowPrice), updated: tp.updated, id: p.productId };
    }
    return out;
  }

  // ---- share links: the whole list travels inside the link ----
  const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max);

  function cleanItem(x) {
    if (!x || typeof x.id !== 'string' || x.id.length > 40 || !CARD_ID.test(x.id)) return null;
    const item = { id: x.id, version: typeof x.version === 'string' && x.version.length < 80 && VERSION.test(x.version) ? x.version : '', note: clean(x.note, 140) };
    const a = Number(x.pc?.amount);
    if (a > 0 && a < 1e7) item.pc = { amount: Math.round(a * 100) / 100, currency: x.pc.currency === 'EUR' ? 'EUR' : 'USD', date: /^\d{4}-\d\d-\d\d$/.test(x.pc.date) ? x.pc.date : '' };
    return item;
  }

  function cleanList(l) {
    const seen = new Set(), items = [];
    for (const raw of Array.isArray(l?.items) ? l.items.slice(0, 500) : []) {
      const i = cleanItem(raw);
      if (i && !seen.has(i.id + i.version)) { seen.add(i.id + i.version); items.push(i); }
    }
    return { name: clean(l?.name, 40), items };
  }

  async function pipe(bytes, stream, max) {
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const parts = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { reader.cancel(); throw new Error('too big'); }
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }

  async function encodeList(list) {
    const l = cleanList(list);
    const rows = l.items.map((i) => {
      const r = [i.id, i.version, i.note, ...(i.pc ? [i.pc.amount, i.pc.currency, i.pc.date] : [])];
      while (r.length > 1 && r[r.length - 1] === '') r.pop();
      return r;
    });
    const z = await pipe(new TextEncoder().encode(JSON.stringify([1, l.name, rows])), new CompressionStream('deflate-raw'), 1e6);
    let s = ''; z.forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function decodeList(code) {
    if (!/^[\w-]{4,60000}$/.test(code)) throw new Error('bad link');
    const raw = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const [v, name, rows] = JSON.parse(new TextDecoder().decode(await pipe(raw, new DecompressionStream('deflate-raw'), 3e5)));
    if (v !== 1 || !Array.isArray(rows)) throw new Error('bad link');
    return cleanList({ name, items: rows.map((r) => Array.isArray(r) && { id: r[0], version: r[1], note: r[2], pc: r[3] ? { amount: r[3], currency: r[4], date: r[5] } : null }) });
  }

  // ---- lists online ----
  // The code opens and changes a list. The id in the share link is made from it, but does not lead back to it.
  const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => ABC[b & 31]).join('');
  const readKey = (text) => { const k = String(text).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return k.length === 20 && [...k].every((c) => ABC.includes(c)) ? k : null; };
  const showKey = (k) => k.match(/.{5}/g).join('-');
  async function publicId(key) {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('chaselist:' + key)));
    return Array.from(d.slice(0, 12), (b) => ABC[b & 31]).join('');
  }
  const itemKey = (i) => i.id + '|' + i.version;
  const same = (a, b) => JSON.stringify(cleanItem(a)) === JSON.stringify(cleanItem(b));
  const sameList = (a, b) => JSON.stringify(cleanList(a)) === JSON.stringify(cleanList(b));
  // Two devices changed the same list: keep what each of them added, changed and removed since `base`
  function merge(base, local, remote) {
    const map = (l) => new Map(l.items.map((i) => [itemKey(i), i]));
    const b = map(base), l = map(local), r = map(remote), items = [];
    for (const [k, i] of r) {
      if (!l.has(k)) { if (!b.has(k) || !same(b.get(k), i)) items.push(i); }
      else items.push(b.has(k) && same(l.get(k), b.get(k)) ? i : l.get(k));
    }
    for (const [k, i] of l) if (!r.has(k) && (!b.has(k) || !same(i, b.get(k)))) items.push(i);
    return cleanList({ name: local.name && local.name !== base.name ? local.name : remote.name, items });
  }
  // Only what the site needs from a card
  const trimCard = (c) => ({ id: c.id, name: c.name, ...(c.jp && { jp: c.jp }), localId: c.localId, image: c.image, rarity: c.rarity, set: { name: c.set?.name, total: c.set?.cardCount?.official }, variants: c.variants, pricing: c.pricing,
    variants_detailed: (c.variants_detailed || []).map(({ type, subtype, size, foil, stamp, pricing }) => ({ type, subtype, size, foil, stamp, pricing })) });

  const Lib = { setIdOf, isReal, bare, parseQuery, versions, prices, cleanList, encodeList, decodeList, newKey, readKey, showKey, publicId, itemKey, sameList, merge, trimCard };
  if (typeof module !== 'undefined') module.exports = Lib; else root.Lib = Lib;
})(globalThis);
