// The logic of Binderful without any page code, so the tests can run it in Node.
(function (root) {
  'use strict';
  const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const setIdOf = (id) => id.slice(0, id.lastIndexOf('-'));
  const bare = (n) => String(n).toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
  const isReal = (setId) => !/^([A-Z]\d+[a-z]?|P-[A-Z])$/.test(setId); // TCG Pocket cards are digital

  // Foils that come from promos, boxes and blisters. Every other foil pattern (Poké Ball, Master Ball...) is in the boosters.
  const PROMO_FOIL = /cosmos|cracked|ice|galaxy|confetti|snow|sheen|starlight|tinsel|glitter|gold-stamp/;
  const TYPES = ['normal', 'reverse', 'holo'];

  const keyOf = (d) => [d.type || 'normal', d.subtype, d.foil && 'f_' + slug(d.foil), ...[].concat(d.stamp || []).map((s) => 's_' + slug(s))]
    .filter((x) => x && x !== 'unlimited').map(part).join('.');
  function part(x) { return String(x).toLowerCase().replace(/[^a-z0-9_-]+/g, '-'); }

  // Every version of a card that you can hold, each with its place: 'master' (from boosters) or 'grand' (stamps, promo foils, first prints)
  function versions(card) {
    const list = [];
    for (const d of card.v || []) {
      if (d.size && d.size !== 'standard') continue; // giant cards do not fit in a binder
      const key = keyOf(d);
      if (list.some((x) => x.key === key)) continue;
      const special = [].concat(d.stamp || []).length > 0 || (d.subtype && d.subtype !== 'unlimited') || (d.foil && PROMO_FOIL.test(slug(d.foil)));
      list.push({ key, type: d.type || 'normal', foil: d.foil || '', stamp: [].concat(d.stamp || []), subtype: d.subtype && d.subtype !== 'unlimited' ? d.subtype : '', grand: !!special, p: d.p });
    }
    if (!list.length) list.push({ key: 'normal', type: 'normal', foil: '', stamp: [], subtype: '', grand: false, p: card.p });
    if (list.every((x) => x.grand)) list[0].grand = false; // a card always has one place in the master set
    return list.sort((a, b) => a.grand - b.grand || !!a.foil - !!b.foil || TYPES.indexOf(a.type) - TYPES.indexOf(b.type));
  }

  // The pockets of a binder. level: 'set' | 'master' | 'grand'
  function pockets(cards, level, order) {
    const out = [];
    for (const card of cards) {
      const all = versions(card);
      if (level === 'set') out.push({ card, ver: null, all, id: card.id });
      else for (const ver of all) if (level === 'grand' || !ver.grand) out.push({ card, ver, all, id: card.id + '|' + ver.key });
    }
    if (order === 'apart' && level !== 'set') {
      const rank = (p) => (p.ver === p.all[0] ? 0 : p.ver.grand ? 2 : 1);
      return out.map((p, i) => [rank(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    }
    return out;
  }
  const count = (have, card, ver) => have(card.id + '|' + ver.key) || 0;
  const countAny = (have, card, all) => all.reduce((n, v) => n + count(have, card, v), 0);
  const inPocket = (have, p) => (p.ver ? count(have, p.card, p.ver) : countAny(have, p.card, p.all));
  // Which version a pocket shows: the one asked for, or in a normal set the nicest one you own
  function shown(have, p, cur, rate) {
    if (p.ver) return p.ver;
    const own = p.all.filter((v) => count(have, p.card, v));
    return own.sort((a, b) => (price(b, cur, rate)?.amount || 0) - (price(a, cur, rate)?.amount || 0))[0] || p.all[0];
  }

  // p = [eur, usd], already picked per version. cur 'EUR' or 'USD'; the other shop fills in when one has no price.
  function price(ver, cur, rate) {
    const [eur, usd] = ver.p || [];
    if (cur === 'USD') return usd ? { amount: usd, src: 'tcgplayer' } : eur && rate ? { amount: eur * rate, src: 'cardmarket', about: true } : null;
    return eur ? { amount: eur, src: 'cardmarket' } : usd && rate ? { amount: usd / rate, src: 'tcgplayer', about: true } : null;
  }

  function progress(cards, level, have, cur, rate) {
    const all = pockets(cards, level), r = { total: all.length, got: 0, value: 0, need: 0, unknown: 0 };
    for (const p of all) {
      const n = inPocket(have, p);
      if (n) r.got++;
      if (p.ver) { const x = price(p.ver, cur, rate)?.amount; if (n) r.value += (x || 0) * n; else if (x) r.need += x; else r.unknown++; }
      else {
        if (n) p.all.forEach((v) => { r.value += (price(v, cur, rate)?.amount || 0) * count(have, p.card, v); });
        else { const c = p.all.map((v) => price(v, cur, rate)?.amount).filter(Boolean); if (c.length) r.need += Math.min(...c); else r.unknown++; }
      }
    }
    return r;
  }
  const percent = (r) => (!r.total ? 0 : r.got === r.total ? 100 : Math.min(99, Math.floor((r.got / r.total) * 100)));

  // ---- a card from TCGdex, cut down to what the app needs ----
  const pos = (...xs) => { const x = xs.find((n) => typeof n === 'number' && n > 0); return x === undefined ? 0 : Math.round(x * 100) / 100; };
  function eurOf(cm, type, mixed) {
    if (!cm) return 0;
    const f = (n) => cm[n + (type === 'reverse' || (type === 'holo' && mixed) ? '-holo' : '')];
    return pos(f('trend'), f('avg30'), f('avg'));
  }
  function usdOf(tp, d) {
    if (!tp) return 0;
    const first = [].concat(d.stamp || []).includes('1st-edition') || d.subtype === '1st-edition';
    const want = first ? (d.type === 'normal' ? ['1st-edition', '1st-edition-normal'] : ['1st-edition-holofoil'])
      : { normal: ['normal', 'unlimited'], holo: ['holofoil', 'unlimited-holofoil'], reverse: ['reverse-holofoil'] }[d.type] || [];
    const keys = Object.keys(tp).filter((k) => tp[k] && typeof tp[k] === 'object');
    const k = want.find((x) => keys.includes(x)) || (keys.length === 1 && !first ? keys[0] : null);
    return k ? pos(tp[k].marketPrice, tp[k].midPrice, tp[k].lowPrice) : 0;
  }
  // The source gives these cards the Cardmarket price of another card of their set (Rayquaza ☆ that of the plain Rayquaza), so it is left out
  const STRANGER = new Set(['ex8-98', 'ex8-99', 'ex8-107', 'ex13-103', 'ex13-104', 'ecard1-56', 'pl4-4', 'pl4-67', 'sv03.5-023', 'sv03.5-137']);
  function trim(c) {
    let list = (c.variants_detailed || []).map((d) => ({ ...d }));
    if (!list.length) list = TYPES.filter((t) => (c.variants || {})[t]).map((type) => ({ type }));
    if (!list.length) list = [{ type: 'normal' }];
    const own = (d) => d.pricing && (d.pricing.cardmarket || d.pricing.tcgplayer) ? d.pricing : null;
    const plain = (d) => ![].concat(d.stamp || []).length && !d.foil && (!d.subtype || d.subtype === 'unlimited') && (!d.size || d.size === 'standard');
    const v = list.map((d) => {
      // The price of the whole card only counts for its plain versions: a stamped promo without a price stays unknown
      const pr = own(d) || (plain(d) ? c.pricing : null);
      const cm = STRANGER.has(c.id) ? null : pr && pr.cardmarket, mixed = cm && list.some((o) => o !== d && o.type === 'normal' && plain(o) && ((own(o) || c.pricing || {}).cardmarket || {}).idProduct === cm.idProduct);
      const o = { type: d.type };
      if (d.subtype) o.subtype = d.subtype;
      if (d.size && d.size !== 'standard') o.size = d.size;
      if ([].concat(d.stamp || []).length) o.stamp = [].concat(d.stamp);
      if (d.foil) o.foil = d.foil;
      const p = [eurOf(cm, d.type, mixed), usdOf(pr && pr.tcgplayer, d)];
      if (p[0] || p[1]) o.p = p;
      if (cm && cm.idProduct) o.cm = cm.idProduct;
      return o;
    });
    return { id: c.id, n: c.name, ...(c.jp && { j: c.jp }), l: c.localId, img: c.image || '', r: c.rarity || '', v };
  }
  // "4", "004", "TG12", "SWSH101": numbers first, then the lettered subsets
  function byNumber(a, b) {
    const f = (l) => { const m = String(l).match(/^([A-Za-z]*)(\d*)(.*)$/); return [m[1], +m[2] || 0, m[3]]; };
    const [x, y] = [f(a.l), f(b.l)];
    return x[0].localeCompare(y[0]) || x[1] - y[1] || x[2].localeCompare(y[2]);
  }

  // ---- syncing ----
  // Everything is one list of key -> [value, time]. c:<card>|<version> = how many, b:<set> = a binder on the shelf, s:<name> = a setting, w:<day> = value that day
  const KEY = /^(c:[A-Za-z0-9.!?-]{1,40}\|[a-z0-9._-]{1,120}|b:[A-Za-z0-9.-]{1,24}|s:[a-z]{1,20}|w:\d{4}-\d\d-\d\d|x:[A-Za-z0-9.-]{1,24}\|[A-Za-z0-9.!?-]{1,40})$/;
  const goodEntry = (e) => Array.isArray(e) && typeof e[0] === 'string' && KEY.test(e[0]) && Number.isSafeInteger(e[2]) && e[2] > 0 && (e[1] === null || JSON.stringify(e[1])?.length <= 200);
  // Last change wins; for the same moment the bigger value, so that all devices choose the same
  const newer = (value, time, old) => !old || time > old[1] || (time === old[1] && JSON.stringify(value) > JSON.stringify(old[0]));

  const toCsv = (rows) => rows.map((r) => r.map((x) => { let s = String(x ?? ''); if (/^[=+@-]/.test(s) && isNaN(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');

  const VERSION = 'dev';
  const Core = { VERSION, setIdOf, bare, isReal, versions, pockets, count, countAny, inPocket, shown, price, progress, percent, trim, byNumber, goodEntry, newer, toCsv, KEY };
  if (typeof module !== 'undefined') module.exports = Core; else root.Core = Core;
})(globalThis);
