// Makes the ads and the file for eBay. Runs on the server only: this is what Pickle Premium pays for, so it is not in the app.
const { AD, toCsv, template, norm, cents } = require('./site/logic.js');
const SITES = { be: ['Belgium_Dutch', 'BE', 'EUR'], nl: ['Netherlands', 'NL', 'EUR'], de: ['Germany', 'DE', 'EUR'], com: ['US', 'US', 'USD'] };
const EBAY_COND = { MT: 400010, NM: 400010, EX: 400015, GD: 400016, LP: 400016, PL: 400017, PO: 400017 };
const short = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const cut = s.slice(0, n + 1); return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 14)).slice(0, n).trim(); };
const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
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
// 'each' = every card its own ad, for at least that 1 euro. eBay wants one ad for copies that are the same, with their number in it
// 'lot' = sold together for the sum of your prices, 'pick' = one ad in which the buyer picks cards, 'no' = not on eBay
const EBAY_MIN = 1;
function listings(cards, s) {
  const out = [], groups = new Map(), wait = [], t = AD[s.ad] || AD.en, limit = s.bulk === 'each' ? 0 : Math.max(EBAY_MIN, s.lot), count = (xs) => xs.reduce((a, x) => a + x.qty, 0); let left = 0;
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
// The file for Seller Hub > Reports > Upload. With a template of your own its columns are used, otherwise those of the drafts template
function ebayFile(list, { site = 'be', template: own = null, photo = (id) => id } = {}) {
  const [id, country, money] = SITES[site] || SITES.be; let rows, sep = ',';
  if (own) { const t = template(own); if (!t) return null; ({ rows, sep } = t); }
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
module.exports = { EBAY_MIN, SITES, listing, listings, ebayFile };
