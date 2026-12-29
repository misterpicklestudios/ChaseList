// The rules of Cardstand without any page code: what is for sale, for how much, and the files for eBay. Used by the app, the shop page, the server and the tests.
(function (root) {
  'use strict';
  const CONDS = ['MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'], LANGS = ['en', 'nl', 'fr', 'de', 'es', 'it', 'pt', 'ja', 'ko', 'zh'];
  const DEFAULTS = { keep: 0, pct: 100, min: 0.25, step: 5, cond: 'NM', lang: 'en', lot: 2, bulk: 'lot', ad: 'en', shop: 0, order: 0, name: '', contact: '', note: '' };
  const settings = (all) => { const s = { ...DEFAULTS }; for (const [k, v] of all) if (k in DEFAULTS && typeof v === typeof DEFAULTS[k]) s[k] = v; return s; };
  const isJa = (key) => key.startsWith('ja.');
  const langOf = (key, o, s) => o?.l || (isJa(key) ? 'ja' : s?.lang || 'en'), condOf = (o, s) => o?.c || s.cond;

  // Copies of one card can differ: two English ones and a French one. o.x holds the piles put apart, each { i: its name, h: how many, and the same choices as o }.
  // Gives [key, how many, choices, how many to keep] per pile; the key of a pile put apart is <card>|<version>#<name>
  function piles(key, own, o, s) {
    let left = own, keep = s.keep; const apart = []; for (const b of o?.x || []) { const h = Math.min(left, b.h); if (h > 0) apart.push([`${key}#${b.i}`, h, b]); left -= Math.max(0, h); }
    return (left > 0 ? [[key, left, o]] : []).concat(apart).map(([k, h, b]) => { const mine = Math.min(h, keep); keep -= mine; return [k, h, b, mine]; });
  }
  const baseOf = (key) => key.split('#')[0];
  // The choices for a card with one pile of it changed. null when nothing is left to remember
  function edit(o, key, change) {
    const clean = (y) => { for (const k of Object.keys(y)) if (y[k] === null || y[k] === undefined || y[k] === '' || (Array.isArray(y[k]) && !y[k].length)) delete y[k]; return y; }, id = key.split('#')[1];
    const n = clean(id ? { ...o, x: (o?.x || []).map((b) => (b.i === id ? clean({ ...b, ...change }) : b)).filter((b) => b.h > 0) } : { ...o, ...change }); return Object.keys(n).length ? n : null;
  }
  // own = how many are in the pile, o = what was chosen for it, s = the settings
  function forSale(own, o, s, keep = s.keep) { if (!(own > 0) || o?.off) return 0; return o?.q >= 0 ? Math.min(own, o.q) : Math.max(0, own - keep); }
  const cents = (n) => Math.round(n * 100) / 100;
  function price(market, o, s) {
    if (o?.p > 0) return o.p; if (!(market > 0)) return 0;
    const step = Math.max(1, s.step); return cents(Math.max(s.min, (Math.round((market * s.pct + 1e-6) / step) * step) / 100));
  }

  // What ebay.be takes from a private seller (December 2026): 11% up to 1990 euro and 2% above, 0.05 or 0.35 per order, and 0.42%
  const fees = (total) => cents(Math.min(total, 1990) * 0.11 + Math.max(0, total - 1990) * 0.02 + (total > 10 ? 0.35 : 0.05) + total * 0.0042);

  // ---- syncing: i:<card>|<version> = the choices for a card, s:<name> = a setting, o:<id> = a sale ----
  const KEY = /^(i:[A-Za-z0-9.!?-]{1,40}\|[a-z0-9._-]{1,120}|s:[a-z]{1,12}|o:[a-z0-9]{6,24})$/;
  const goodEntry = (e) => Array.isArray(e) && typeof e[0] === 'string' && KEY.test(e[0]) && Number.isSafeInteger(e[2]) && e[2] > 0 && (e[1] === null || JSON.stringify(e[1])?.length <= 4000);
  const goodPhoto = (id) => typeof id === 'string' && /^[a-z2-9]{20}$/.test(id);

  // ---- the names of versions: finish, pattern, print and stamp, the way collectors write them ----
  const WORDS = { 'set-logo': 'Set Logo', gamestop: 'GameStop', 'eb-games': 'EB Games', 'pokemon-center': 'Pokémon Center', 'pokemon-center-ny': 'Pokémon Center NY', 'pre-release': 'Prerelease', '25th-celebration': '25th Anniversary', '30th-pokeday': '30th Pokémon Day', 'pokemon-day': 'Pokémon Day', mcdonalds: "McDonald's", 'player-rewards-program': 'Player Rewards', wotc: 'WotC', 'w-promo': 'W', 'toys-r-us': 'Toys R Us', 'build-a-bear': 'Build-A-Bear', 'comic-con': 'Comic-Con', 'gen-con': 'Gen Con', 'trick-or-trade': 'Trick or Trade', pokeball: 'Poké Ball', masterball: 'Master Ball', greatball: 'Great Ball', duskball: 'Dusk Ball', loveball: 'Love Ball', quickball: 'Quick Ball', friendball: 'Friend Ball', 'poke-ball-league': 'Poké Ball League', 'pokemon-4-ever': 'Pokémon 4Ever', 'pokemon-together': 'Pokémon Together', 'pokemon-rocks-america': 'Pokémon Rocks America', 'pop-tournament': 'POP Tournament', '1st-movie-inverted': '1st Movie (inverted)', 'no-e-reader': 'No e-Reader', 'player-reward': 'Player Rewards', '1999-2000-copyright': '1999-2000 print', '1999-copyright': '1999 print', 'missing-hp': 'Missing HP' };
  // These names are players: their cards come from World Championships decks, with another back
  const PLAYERS = new Set('jason-klaczynski david-cohen michael-pramawat tsubasa-nakamura dylan-lefavour chris-fulop yuta-komatsuda takashi-yoneda jimmy-ballard stephen-silvestro michael-gonzalez jun-hasebe jeremy-scharff-kim reed-weichler miska-saari mychael-bryan jason-martinez kevin-nguyen tom-roos tsuguyoshi-yamato hiroki-yano yuka-furusawa akira-miyazaki ross-cawthon paul-atanassov jeremy-maron tristan-robinson gustavo-wada curran-hill christopher-kan igor-costa zachary-bokhari shuto-itagaki chase-moloney liao-fu-guan gabriel-fernandez shao-tong-yen sakuya-ota jesse-parker jose-cruz-galindo-resendiz'.split(' '));
  const nice = (w) => WORDS[w] || String(w).split(/[-_ ]/).map((x) => (/^(or|of|and|the)$/.test(x) ? x : x && x[0].toUpperCase() + x.slice(1))).join(' ');
  const stampName = (w) => (w === '1st-edition' ? '1st Edition' : /error/.test(w) ? nice(w) : PLAYERS.has(w) ? `World Championships deck (${nice(w)})` : `${nice(w)} stamp`);
  const FIN = { nl: { normal: 'Gewoon' } };
  function verName(v, l) {
    const type = v.type === 'reverse' ? 'Reverse Holo' : v.type === 'holo' ? 'Holo' : FIN[l]?.[v.type] || nice(v.type || 'normal'), fin = v.foil ? `${nice(v.foil)} ${v.type === 'reverse' ? 'Reverse Holo' : 'Holo'}` : type;
    return [fin, v.subtype && nice(v.subtype), ...(v.stamp || []).map(stampName)].filter(Boolean).filter((x, i, a) => !(i === 0 && a.length > 1 && v.type === 'normal' && !v.foil)).join(' · ');
  }
  // Worth more or less than the plain card: this has to be in the title of an ad
  const vital = (v) => !!(v.foil || v.subtype || v.stamp?.length || v.type === 'reverse');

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
  const C = { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' };
  const lng = (s) => Object.fromEntries(s.split(' ').map((w, i) => [LANGS[i], w]));
  const AD = {
    en: { name: 'English', langs: lng('English Dutch French German Spanish Italian Portuguese Japanese Korean Chinese'), conds: C, set: 'Set', no: 'Number', ver: 'Version', lang: 'Language', cond: 'Condition', lot: (n) => `lot of ${n} cards`, inLot: 'In this lot:', pick: 'choose your card', pickP: 'Pick your card in the list. Buy more and they travel together.' },
    nl: { name: 'Nederlands', langs: lng('Engels Nederlands Frans Duits Spaans Italiaans Portugees Japans Koreaans Chinees'), conds: C, set: 'Set', no: 'Nummer', ver: 'Versie', lang: 'Taal', cond: 'Conditie', lot: (n) => `lot van ${n} kaarten`, inLot: 'In dit lot:', pick: 'kies je kaart', pickP: 'Kies je kaart in de lijst. Koop je er meer, dan reizen ze samen.' },
    fr: { name: 'Français', langs: lng('Anglais Néerlandais Français Allemand Espagnol Italien Portugais Japonais Coréen Chinois'), conds: C, set: 'Série', no: 'Numéro', ver: 'Version', lang: 'Langue', cond: 'État', lot: (n) => `lot de ${n} cartes`, inLot: 'Dans ce lot :', pick: 'carte au choix', pickP: 'Choisissez votre carte dans la liste. Envoi groupé pour plusieurs cartes.' },
    de: { name: 'Deutsch', langs: lng('Englisch Niederländisch Französisch Deutsch Spanisch Italienisch Portugiesisch Japanisch Koreanisch Chinesisch'), conds: C, set: 'Set', no: 'Nummer', ver: 'Version', lang: 'Sprache', cond: 'Zustand', lot: (n) => `${n} Karten Konvolut`, inLot: 'In diesem Konvolut:', pick: 'Karte zur Auswahl', pickP: 'Wähle deine Karte aus der Liste. Mehrere Karten werden zusammen verschickt.' },
  };
  // x = { key, name, local, no, set, setId, version, vital, rarity, lang, cond, qty, price, photos }. A French card has its French name too
  function listing(x, s) {
    const t = AD[s.ad] || AD.en, end = `${t.langs[x.lang]} ${x.cond}`, other = x.local && x.local !== x.name ? x.local : '', fits = { 0: 'Pokémon', 1: x.name, 3: x.no, 6: end };
    const len = () => Object.values(fits).join(' ').length, add = (at, w) => { if (w && len() + w.length + 1 <= 80) { fits[at] = w; return true; } return false; };
    // Name, number, language and condition are always there. A stamp comes next, then the name on the card and the set
    const v = x.version.replace(/ · /g, ' '); if (x.vital && !add(4, v)) { delete fits[0]; if (!add(4, v)) add(4, v.replace(/World Championships deck/, 'WC deck')); }
    add(2, other && `(${other})`); add(5, x.set); if (!x.vital && !/^(normal|gewoon)/i.test(v)) add(4, v);
    return { sku: x.key, title: short(Object.keys(fits).sort().map((k) => fits[k]).join(' '), 80), price: Math.max(EBAY_MIN, x.price), qty: x.qty, cond: x.cond, photos: x.photos || [], x, total: cents(Math.max(EBAY_MIN, x.price) * x.qty),
      text: `<p><b>${html(x.name)}${other ? ` (${html(other)})` : ''}</b></p><ul>` + [[t.set, x.set], [t.no, x.no], [t.ver, x.version], [t.lang, t.langs[x.lang]], [t.cond, `${t.conds[x.cond]} (${x.cond})`]].map(([a, b]) => `<li>${a}: ${html(b)}</li>`).join('') + `</ul>${x.note ? `<p>${html(x.note)}</p>` : ''}${s.note ? `<p>${html(s.note)}</p>` : ''}` };
  }
  // eBay takes nothing under 1 euro. Cards under the limit (s.lot) are bulk, handled per set, language and condition:
  // 'lot' = sold together for the sum of your prices, 'pick' = one ad in which the buyer picks cards, 'no' = not on eBay
  const EBAY_MIN = 1;
  function listings(cards, s) {
    const out = [], groups = new Map(), wait = [], t = AD[s.ad] || AD.en, limit = Math.max(EBAY_MIN, s.lot), count = (xs) => xs.reduce((a, x) => a + x.qty, 0); let left = 0;
    for (const x of cards) { if (!x.qty || !(x.price > 0)) continue; if (x.price >= limit) { out.push(listing(x, s)); continue; } if (s.bulk === 'no') { left += x.qty; continue; } const k = `${x.setId}~${x.lang}~${x.cond}`; groups.get(k)?.push(x) || groups.set(k, [x]); }
    const pick = s.bulk === 'pick', size = pick ? 250 : 150, label = (y) => `${y.name} ${y.no}${/^(normal|gewoon)/i.test(y.version) ? '' : ` (${y.version})`}`, note = s.note ? `<p>${html(s.note)}</p>` : '';
    for (const [k, all] of groups) for (let i = 0; i < all.length; i += size) {
      const xs = all.slice(i, i + size), n = count(xs), x = xs[0], sum = cents(xs.reduce((a, y) => a + (pick ? Math.max(EBAY_MIN, y.price) : y.price) * y.qty, 0)), base = { sku: `${pick ? 'pick' : 'lot'}~${k}~${i / size + 1}`, cond: x.cond, photos: pick ? xs.flatMap((y) => y.photos || []).slice(0, 12) : [], x, of: xs, n };
      // Not worth an ad yet: these wait until more cards join them
      if (pick ? xs.length < 2 : sum < limit) { wait.push(...xs); continue; }
      const end = `${pick ? t.pick : t.lot(n)} ${t.langs[x.lang]} ${x.cond}`, title = `${short(`Pokémon ${x.set}`, 79 - end.length)} ${end}`, rows = xs.map((y) => `<li>${pick ? '' : y.qty + ' × '}${html(label(y))}</li>`).join('');
      if (pick) { const seen = new Set(); out.push({ ...base, pick: xs.map((y) => { let w = short(`${y.no} ${y.name}${/^(normal|gewoon)/i.test(y.version) ? '' : ' ' + y.version}`.replace(/[;=|]/g, ' '), 60); while (seen.has(w)) w += '+'; seen.add(w); return { name: w, price: Math.max(EBAY_MIN, y.price), qty: y.qty, sku: y.key }; }), title, price: Math.min(...xs.map((y) => Math.max(EBAY_MIN, y.price))), qty: n, total: sum, text: `<p>${t.pickP}</p>${note}` }); }
      else out.push({ ...base, lot: xs, title, price: sum, qty: 1, total: sum, text: `<p>${t.inLot}</p><ul>${rows}</ul>${note}` });
    }
    out.wait = count(wait); out.left = left; return out;
  }
  const norm = (c) => c.replace(/^\*/, '').replace(/\s*\(id:.*$/i, '').replace(/[\s_]+/g, '').toLowerCase();
  // The file for Seller Hub > Reports > Upload. With a template of your own its columns are used, otherwise those of the drafts template
  function ebayFile(list, { site = 'be', template = null, photo = (id) => id } = {}) {
    const [id, country, money] = SITES[site] || SITES.be; let rows, sep = ',';
    if (template) { ({ rows, sep } = fromCsv(template)); const at = rows.findIndex((r) => r.some((c) => /^\*?action\(/i.test(c.trim()))); if (at < 0) return null; rows = rows.slice(0, at + 1); }
    else rows = [['#INFO', 'Version=0.0.2', 'Template= eBay-draft-listings-template_' + (site === 'com' ? 'US' : site.toUpperCase())], [`Action(SiteID=${id}|Country=${country}|Currency=${money}|Version=1193|CC=UTF-8)`, 'Custom label (SKU)', 'Category ID', 'Title', 'UPC', 'Price', 'Quantity', 'Item photo URL', 'Condition ID', 'Description', 'Format']];
    const head = rows[rows.length - 1].map(norm), draft = !head.includes('duration') && !head.includes('startprice');
    // An ad with a choice of cards needs the Relationship columns, which only a category template has
    const pics = (l) => l.photos.map(photo).join('|'), put = (v, act) => rows.push(head.map((c) => (/^action\(/.test(c) ? act : v[c] ?? ''))); let skipped = 0;
    for (const l of list) {
      if (l.pick && !head.includes('relationshipdetails')) { skipped++; continue; }
      const x = l.x, v = { customlabel: l.sku, 'customlabel(sku)': l.sku, categoryid: 183454, category: 183454, title: l.title, ...(l.pick ? { relationshipdetails: 'Card#=' + l.pick.map((y) => y.name).join(';') } : { price: l.price.toFixed(2), startprice: l.price.toFixed(2), quantity: l.qty }), itemphotourl: pics(l), picurl: pics(l), conditionid: 4000, description: l.text, format: 'FixedPrice', duration: 'GTC', 'cd:cardcondition-': EBAY_COND[l.cond], 'cd:cardcondition': EBAY_COND[l.cond], 'c:game': 'Pokémon TCG', 'c:set': x.set, 'c:language': AD.en.langs[x.lang], ...(!l.of && { 'c:cardname': x.name, 'c:cardnumber': x.no, 'c:rarity': x.rarity, 'c:finish': x.version }) };
      put(v, draft ? 'Draft' : 'Add');
      for (const y of l.pick || []) put({ relationship: 'Variation', relationshipdetails: 'Card#=' + y.name, startprice: y.price.toFixed(2), price: y.price.toFixed(2), quantity: y.qty, customlabel: y.sku, 'customlabel(sku)': y.sku }, '');
    }
    return { text: toCsv(rows, sep), draft, skipped };
  }
  const Logic = { piles, baseOf, edit, verName, vital, EBAY_MIN, CONDS, LANGS, DEFAULTS, SITES, AD, settings, langOf, condOf, forSale, price, fees, KEY, goodEntry, goodPhoto, toCsv, fromCsv, listing, listings, ebayFile };
  if (typeof module !== 'undefined') module.exports = Logic; else root.Logic = Logic;
})(globalThis);
