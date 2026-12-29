const test = require('node:test'), assert = require('node:assert/strict'), L = require('../site/logic.js'), A = require('../ads.js');
const S = (x = {}) => L.settings(Object.entries(x));
const card = (x) => ({ key: 'sv03.5-006|normal', name: 'Charizard ex', local: 'Charizard ex', vital: false, no: '006/165', set: '151', setId: 'sv03.5', version: 'Holo', rarity: 'Double rare', lang: 'en', cond: 'NM', qty: 1, price: 12, photos: [], ...x });
test('how many are for sale', () => {
  assert.equal(L.forSale(3, undefined, S()), 3); assert.equal(L.forSale(3, undefined, S({ keep: 1 })), 2); assert.equal(L.forSale(1, undefined, S({ keep: 1 })), 0);
  assert.equal(L.forSale(3, { q: 9 }, S()), 3); assert.equal(L.forSale(3, { q: 0 }, S()), 0); assert.equal(L.forSale(3, { off: 1, q: 2 }, S()), 0); assert.equal(L.forSale(0, { q: 2 }, S()), 0); assert.equal(L.forSale(2, { q: 2 }, S({ keep: 1 })), 2);
});
test('prices', () => {
  assert.equal(L.price(10.02, undefined, S()), 10); assert.equal(L.price(10.03, undefined, S()), 10.05); assert.equal(L.price(0.02, undefined, S()), 0.25); assert.equal(L.price(0.02, undefined, S({ min: 0.5 })), 0.5); assert.equal(L.price(10, undefined, S({ pct: 90 })), 9); assert.equal(L.price(10, { p: 3.33 }, S()), 3.33); assert.equal(L.price(0, undefined, S()), 0, 'no price is never a free card');
  assert.equal(L.fees(10), 1.19); assert.equal(L.fees(100), 11.77);
});
test('titles fit in 80 characters and keep what matters', () => {
  const long = A.listing(card({ name: 'Mewtwo & Mew-GX Tag Team', set: 'Sun & Moon Unified Minds Special Collection', version: 'Holo · Prerelease stamp · Staff stamp', vital: true }), S()).title;
  assert.ok(long.length <= 80, long); assert.match(long, /Mewtwo.*006\/165.*Prerelease stamp Staff stamp.*English NM$/);
  assert.equal(A.listing(card(), S()).title, 'Pokémon Charizard ex 006/165 Holo 151 English NM'); assert.doesNotMatch(A.listing(card({ version: 'Normal' }), S()).title, /Normal/);
  assert.equal(A.listing(card({ lang: 'fr', local: 'Dracaufeu-ex' }), S()).title, 'Pokémon Charizard ex (Dracaufeu-ex) 006/165 Holo 151 French NM'); assert.match(A.listing(card({ lang: 'fr' }), S({ ad: 'de' })).title, /Französisch NM$/);
  assert.match(A.listing(card({ note: '<b>dot' }), S()).text, /&lt;b&gt;dot/); for (const l of Object.keys(L.AD)) assert.equal(Object.keys(L.AD[l].langs).length, L.LANGS.length, l);
});
test('every version has a name that says what it is', () => {
  const v = (type, o) => L.verName({ type, foil: '', stamp: [], subtype: '', ...o });
  assert.equal(v('normal'), 'Normal'); assert.equal(v('normal', { stamp: ['gamestop'] }), 'GameStop stamp'); assert.equal(v('reverse', { foil: 'pokeball' }), 'Poké Ball Reverse Holo'); assert.equal(v('holo', { stamp: ['set-logo'] }), 'Holo · Set Logo stamp'); assert.equal(v('holo', { stamp: ['1st-edition'], subtype: 'shadowless' }), 'Holo · Shadowless · 1st Edition'); assert.equal(v('normal', { stamp: ['jason-klaczynski'] }), 'World Championships deck (Jason Klaczynski)'); assert.equal(v('normal', { stamp: ['worlds-2010'] }), 'Worlds 2010 stamp');
});
test('copies of one card in more than one language', () => {
  const o = { p: 3, x: [{ i: 'fr1', h: 2, l: 'fr' }, { i: 'de1', h: 1, l: 'de', p: 9 }] }, k = 'sv03.5-006|normal';
  assert.deepEqual(L.piles(k, 5, o, S()).map((x) => [x[0], x[1], x[3]]), [[k, 2, 0], [k + '#fr1', 2, 0], [k + '#de1', 1, 0]]); assert.deepEqual(L.piles(k, 5, o, S({ keep: 3 })).map((x) => x[3]), [2, 1, 0]);
  assert.deepEqual(L.piles(k, 2, o, S()).map((x) => [x[0], x[1]]), [[k + '#fr1', 2]], 'never more than there are'); assert.deepEqual(L.piles(k, 3, undefined, S()).map((x) => x[1]), [3]);
  const e = L.edit(o, k + '#fr1', { p: 7, c: 'EX' }); assert.equal(e.x[0].p, 7); assert.equal(e.p, 3); assert.equal(L.edit(e, k + '#fr1', { h: 0 }).x.length, 1); assert.equal(L.edit({ p: 1 }, k, { p: null }), null); assert.equal(L.edit(o, k, { p: null }).x.length, 2);
  assert.equal(L.langOf(k, undefined, S({ lang: 'nl' })), 'nl'); assert.equal(L.langOf('ja.SV1-001|normal', undefined, S()), 'ja');
});
const bulk = () => [card(), card({ key: 'a', price: 0.25, qty: 3 }), card({ key: 'b', price: 1.5, name: '<b>' }), card({ key: 'c', price: 0.25, lang: 'fr' }), card({ key: 'd', price: 0 }), card({ key: 'e', price: 5, qty: 0 })];
test('every card its own ad', () => {
  const out = A.listings(bulk(), S()); assert.equal(S().bulk, 'each'); assert.equal(out.length, 4, 'all that is for sale and has a price'); assert.ok(out.every((l) => !l.of && !l.lot && !l.pick)); assert.equal(out.wait, 0); assert.equal(out.left, 0);
  assert.ok(out.every((l) => l.price >= 1)); assert.equal(out.find((l) => l.x.key === 'a').qty, 3, 'the same card three times is one ad'); assert.equal(new Set(out.map((l) => l.sku)).size, 4);
  const rows = L.fromCsv(A.ebayFile(out, {}).text).rows; assert.equal(rows.filter((r) => r[0] === 'Draft').length, 4);
});
test('the ad maker is not in the app', () => { for (const k of ['listing', 'listings', 'ebayFile']) assert.equal(L[k], undefined); });
test('bulk in lots, per set, language and condition', () => {
  const out = A.listings(bulk(), S({ bulk: 'lot' })); assert.equal(out.length, 2, 'the lonely French card waits'); assert.equal(out.wait, 1); const lot = out.find((l) => l.lot); assert.equal(lot.total, 2.25); assert.equal(lot.qty, 1); assert.match(lot.title, /lot of 4 cards English NM$/); assert.match(lot.text, /3 × .*&lt;b&gt;/s);
  const many = A.listings(Array.from({ length: 320 }, (_, i) => card({ key: 'k' + i, price: 0.25 })), S({ bulk: 'lot' })); assert.equal(many.length, 3); assert.equal(new Set(many.map((l) => l.sku)).size, 3); assert.equal(A.listings(bulk(), S({ bulk: 'no' })).length, 1); assert.equal(A.listings(bulk(), S({ bulk: 'no' })).left, 5);
  assert.ok(A.listings(bulk(), S({ bulk: 'lot', lot: 0 })).every((l) => l.price >= 1), 'eBay takes nothing under 1 euro');
});
test('bulk per card: one ad in which the buyer picks', () => {
  const out = A.listings(bulk().concat(card({ key: 'f', price: 0.5 }), card({ key: 'g', price: 0.5 })), S({ bulk: 'pick' })), p = out.find((l) => l.pick); assert.equal(p.pick.length, 4); assert.equal(p.price, 1); assert.equal(p.total, 3 + 1.5 + 2); assert.equal(new Set(p.pick.map((x) => x.name)).size, 4, 'names are unique'); assert.ok(p.pick.every((x) => x.name.length <= 65 && !/[;=]/.test(x.name)));
  const own = 'Info,Version=1.0\r\n*Action(SiteID=Belgium_Dutch|Country=BE|Currency=EUR|Version=1193),Custom label (SKU),Category ID,Title,Relationship,Relationship details,Start price,Quantity,Duration\r\n', f = A.ebayFile(out, { template: own }), rows = L.fromCsv(f.text).rows; assert.equal(f.skipped, 0);
  const at = rows.findIndex((r) => (r[5] || '').startsWith('Card#=') && r[0] === 'Add'); assert.equal(rows[at][5].split(';').length, 4); assert.equal(rows[at][6], ''); assert.deepEqual([rows[at + 1][0], rows[at + 1][4], rows[at + 1][6], rows[at + 1][7]], ['', 'Variation', '1.00', '3']); assert.equal(rows[at + 1][5], rows[at][5].split(';')[0]);
  assert.equal(A.ebayFile(out, {}).skipped, 1, 'drafts cannot hold a choice');
});
test('the eBay file', () => {
  const list = A.listings([card({ photos: ['x', 'y'] })], S()), f = A.ebayFile(list, { photo: (i) => `https://s/${i}.jpg` }), rows = L.fromCsv(f.text).rows;
  assert.equal(f.draft, true); assert.match(rows[1][0], /SiteID=Belgium_Dutch\|Country=BE\|Currency=EUR/); assert.equal(rows[2][0], 'Draft'); assert.equal(rows[2][5], '12.00'); assert.equal(rows[2][7], 'https://s/x.jpg|https://s/y.jpg'); assert.equal(rows[2].length, rows[1].length);
  // a template of their own, as a European Excel saves it
  const own = '\ufeffInfo;Version=1.0.0;Template=fx_category_template_EBAY_BE\r\n*Action(SiteID=Belgium_Dutch|Country=BE|Currency=EUR|Version=1193);CustomLabel;*Category;*Title;*StartPrice;*Quantity;PicURL;*ConditionID;CD:Card Condition - (ID: 40001);*Description;*Format;*Duration;C:Set\r\nAdd;old;1\r\n';
  const g = A.ebayFile(list, { template: own }), r = L.fromCsv(g.text).rows; assert.equal(g.draft, false); assert.equal(r.length, 3); assert.deepEqual(r[2].slice(0, 5), ['Add', 'sv03.5-006|normal', '183454', list[0].title, '12.00']); assert.equal(r[2][8], '400010'); assert.equal(r[2][11], 'GTC'); assert.equal(r[2][12], '151');
  assert.equal(A.ebayFile(list, { template: 'hello,world' }), null);
});
test('only good entries come in', () => { assert.ok(L.goodEntry(['i:sv03.5-006|normal', { p: 1 }, 5])); assert.ok(L.goodEntry(['s:pct', 90, 5])); for (const k of ['c:sv03.5-006|normal', 'i:<x>|a', 's:PCT', 'o:x']) assert.ok(!L.goodEntry([k, 1, 5]), k); assert.equal(S({ pct: 'no', bad: 1 }).pct, 100); });
