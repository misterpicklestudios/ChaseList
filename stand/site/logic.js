// The rules of Cardstand without any page code: what is for sale, for how much, and the files for eBay. Used by the app, the shop page, the server and the tests.
(function (root) {
  'use strict';
  const CONDS = ['MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'], LANGS = ['en', 'nl', 'fr', 'de', 'es', 'it', 'pt', 'ja', 'ko', 'zh'];
  const DEFAULTS = { keep: 0, pct: 100, min: 0.2, step: 5, cond: 'NM', lot: 2, ad: 'nl', shop: 0, name: '', contact: '', note: '' };
  const settings = (all) => { const s = { ...DEFAULTS }; for (const [k, v] of all) if (k in DEFAULTS && typeof v === typeof DEFAULTS[k]) s[k] = v; return s; };
  const isJa = (key) => key.startsWith('ja.');
  const langOf = (key, o) => o?.l || (isJa(key) ? 'ja' : 'en'), condOf = (o, s) => o?.c || s.cond;

  // own = how many are in Binderful, o = what was chosen for this card, s = the settings
  function forSale(own, o, s) { if (!(own > 0) || o?.off) return 0; return o?.q >= 0 ? Math.min(own, o.q) : Math.max(0, own - s.keep); }
  const cents = (n) => Math.round(n * 100) / 100;
  function price(market, o, s) {
    if (o?.p > 0) return o.p; if (!(market > 0)) return 0;
    const step = Math.max(1, s.step); return cents(Math.max(s.min, (Math.round((market * s.pct + 1e-6) / step) * step) / 100));
  }

  // What ebay.be takes from a private seller (December 2026): 11% up to 1990 euro and 2% above, 0.05 or 0.35 per order, and 0.42%
  const fees = (total) => cents(Math.min(total, 1990) * 0.11 + Math.max(0, total - 1990) * 0.02 + (total > 10 ? 0.35 : 0.05) + total * 0.0042);

  // ---- syncing: i:<card>|<version> = the choices for a card, s:<name> = a setting, o:<id> = a sale ----
  const KEY = /^(i:[A-Za-z0-9.!?-]{1,40}\|[a-z0-9._-]{1,120}|s:[a-z]{1,12}|o:[a-z0-9]{6,24})$/;
  const goodEntry = (e) => Array.isArray(e) && typeof e[0] === 'string' && KEY.test(e[0]) && Number.isSafeInteger(e[2]) && e[2] > 0 && (e[1] === null || JSON.stringify(e[1])?.length <= 1500);
  const goodPhoto = (id) => typeof id === 'string' && /^[a-z2-9]{20}$/.test(id);

  // ---- csv ----
  const cell = (x, sep) => { let s = String(x ?? ''); return s.includes(sep) || /["\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCsv = (rows, sep = ',') => rows.map((r) => r.map((x) => cell(x, sep)).join(sep)).join('\r\n') + '\r\n';
  function fromCsv(text) {
    text = text.replace(/^\ufeff/, ''); const line = text.split(/\r?\n/).find((l) => /action\(/i.test(l)) || text.split(/\r?\n/)[0], sep = [',', ';', '\t'].sort((a, b) => line.split(b).length - line.split(a).length)[0];
    const rows = [[]]; let s = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { s += '"'; i++; } else q = false; } else s += c; }
      else if (c === '"' && !s) q = true; else if (c === sep) { rows[rows.length - 1].push(s); s = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(s.replace(/\r$/, '')); s = ''; rows.push([]); } else s += c;
    }
    rows[rows.length - 1].push(s.replace(/\r$/, '')); return { rows: rows.filter((r) => r.some((x) => x.trim())), sep };
  }

  // ---- eBay ----
  const SITES = { be: ['Belgium_Dutch', 'BE', 'EUR'], nl: ['Netherlands', 'NL', 'EUR'], de: ['Germany', 'DE', 'EUR'], com: ['US', 'US', 'USD'] };
  const EBAY_COND = { MT: 400010, NM: 400010, EX: 400015, GD: 400016, LP: 400016, PL: 400017, PO: 400017 };
  const short = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const cut = s.slice(0, n + 1); return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 14)).slice(0, n).trim(); };
  const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const AD = {
    nl: { langs: { en: 'Engels', nl: 'Nederlands', fr: 'Frans', de: 'Duits', es: 'Spaans', it: 'Italiaans', pt: 'Portugees', ja: 'Japans', ko: 'Koreaans', zh: 'Chinees' }, conds: { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' }, set: 'Set', no: 'Nummer', ver: 'Versie', lang: 'Taal', cond: 'Conditie', lot: (n) => `lot van ${n} kaarten`, inLot: 'In dit lot:' },
    en: { langs: { en: 'English', nl: 'Dutch', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese', ja: 'Japanese', ko: 'Korean', zh: 'Chinese' }, conds: { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' }, set: 'Set', no: 'Number', ver: 'Version', lang: 'Language', cond: 'Condition', lot: (n) => `lot of ${n} cards`, inLot: 'In this lot:' },
  };
  // x = { key, name, no, set, setId, version, rarity, lang, cond, qty, price, photos }
  function listing(x, s) {
    const t = AD[s.ad] || AD.en, end = `${t.langs[x.lang]} ${x.cond}`, special = x.version && !/^normal|^gewoon/i.test(x.version) ? x.version : '';
    // Name, number, language and condition always fit; the set and the version get what is left
    const base = `Pokémon ${x.name} ${x.no}`, room = 80 - end.length - base.length - 2, mid = [special, x.set].filter(Boolean).reduce((a, w) => (a.length + w.length + 1 <= room ? `${a} ${w}`.trim() : a), '');
    return { sku: x.key, title: short(`${base} ${mid} ${end}`, 80), price: x.price, qty: x.qty, cond: x.cond, photos: x.photos || [], x,
      text: `<p><b>${html(x.name)}</b></p><ul>` + [[t.set, x.set], [t.no, x.no], special && [t.ver, x.version], [t.lang, t.langs[x.lang]], [t.cond, `${t.conds[x.cond]} (${x.cond})`]].filter(Boolean).map(([a, b]) => `<li>${a}: ${html(b)}</li>`).join('') + `</ul>${s.note ? `<p>${html(s.note)}</p>` : ''}` };
  }
  // Cards under the limit go together, per set, language and condition: apart they cost more in fees and stamps than they bring in
  function listings(cards, s) {
    const out = [], lots = new Map(), wait = [], t = AD[s.ad] || AD.en;
    for (const x of cards) { if (!x.qty || !(x.price > 0)) continue; if (x.price >= s.lot) { out.push(listing(x, s)); continue; } const k = `${x.setId}~${x.lang}~${x.cond}`; lots.get(k)?.push(x) || lots.set(k, [x]); }
    for (const [k, all] of lots) for (let i = 0; i < all.length; i += 150) {
      const xs = all.slice(i, i + 150), n = xs.reduce((a, x) => a + x.qty, 0), x = xs[0], sum = cents(xs.reduce((a, y) => a + y.price * y.qty, 0));
      // Not worth an ad yet: these wait until more cards join them
      if (sum < s.lot) { wait.push(...xs); continue; }
      const end = `${t.lot(n)} ${t.langs[x.lang]} ${x.cond}`;
      out.push({ lot: xs, sku: `lot~${k}~${i / 150 + 1}`, title: `${short(`Pokémon ${x.set}`, 79 - end.length)} ${end}`, price: sum, qty: 1, cond: x.cond, photos: [], x,
        text: `<p>${t.inLot}</p><ul>` + xs.map((y) => `<li>${y.qty} × ${html(y.name)} ${html(y.no)}${/^normal|^gewoon/i.test(y.version) ? '' : ` (${html(y.version)})`}</li>`).join('') + `</ul>${s.note ? `<p>${html(s.note)}</p>` : ''}` });
    }
    out.wait = wait.reduce((a, x) => a + x.qty, 0); return out;
  }
  const norm = (c) => c.replace(/^\*/, '').replace(/\s*\(id:.*$/i, '').replace(/[\s_]+/g, '').toLowerCase();
  // The file for Seller Hub > Reports > Upload. With a template of your own its columns are used, otherwise those of the drafts template
  function ebayFile(list, { site = 'be', template = null, photo = (id) => id } = {}) {
    const [id, country, money] = SITES[site] || SITES.be; let rows, sep = ',';
    if (template) { ({ rows, sep } = fromCsv(template)); const at = rows.findIndex((r) => r.some((c) => /^\*?action\(/i.test(c.trim()))); if (at < 0) return null; rows = rows.slice(0, at + 1); }
    else rows = [['#INFO', 'Version=0.0.2', 'Template= eBay-draft-listings-template_' + (site === 'com' ? 'US' : site.toUpperCase())], [`Action(SiteID=${id}|Country=${country}|Currency=${money}|Version=1193|CC=UTF-8)`, 'Custom label (SKU)', 'Category ID', 'Title', 'UPC', 'Price', 'Quantity', 'Item photo URL', 'Condition ID', 'Description', 'Format']];
    const head = rows[rows.length - 1].map(norm), draft = !head.includes('duration') && !head.includes('startprice');
    for (const l of list) {
      const x = l.x, v = { customlabel: l.sku, 'customlabel(sku)': l.sku, categoryid: 183454, category: 183454, title: l.title, price: l.price.toFixed(2), startprice: l.price.toFixed(2), quantity: l.qty, itemphotourl: l.photos.map(photo).join('|'), picurl: l.photos.map(photo).join('|'), conditionid: 4000, description: l.text, format: 'FixedPrice', duration: 'GTC', 'cd:cardcondition-': EBAY_COND[l.cond], 'cd:cardcondition': EBAY_COND[l.cond], 'c:game': 'Pokémon TCG', 'c:set': x.set, 'c:language': AD.en.langs[x.lang], ...(!l.lot && { 'c:cardname': x.name, 'c:character': '', 'c:cardnumber': x.no, 'c:rarity': x.rarity, 'c:finish': x.version }) };
      rows.push(head.map((c) => (/^action\(/.test(c) ? (draft ? 'Draft' : 'Add') : v[c] ?? '')));
    }
    return { text: toCsv(rows, sep), draft };
  }
  const Logic = { CONDS, LANGS, DEFAULTS, SITES, AD, settings, langOf, condOf, forSale, price, fees, KEY, goodEntry, goodPhoto, toCsv, fromCsv, listing, listings, ebayFile };
  if (typeof module !== 'undefined') module.exports = Logic; else root.Logic = Logic;
})(globalThis);
