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
    [d.type, d.subtype, d.size, ...[].concat(d.stamp || [])]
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
    (priced.length ? priced : detailed).forEach((d) => add(versionKey(d), hasPrice(d) ? d.pricing : priced.length ? null : card.pricing));
    if (!list.length) {
      const v = card.variants || {};
      ['normal', 'holo', 'reverse'].forEach((k) => v[k] && add(k, card.pricing));
    }
    if (!list.length) add('normal', card.pricing);
    return list;
  }

  const positive = (...xs) => xs.find((x) => typeof x === 'number' && x > 0) ?? null;

  function prices(card, key) {
    const all = versions(card);
    const ver = all.find((v) => v.key === key) || all[0];
    const parts = ver.key.split('.');
    const type = parts[0], first = parts.includes('1st-edition');
    const cm = ver.pricing?.cardmarket, tp = ver.pricing?.tcgplayer;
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

  const Lib = { setIdOf, isReal, bare, parseQuery, versions, prices, cleanList, encodeList, decodeList };
  if (typeof module !== 'undefined') module.exports = Lib; else root.Lib = Lib;
})(globalThis);
