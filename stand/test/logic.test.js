const test = require('node:test'), assert = require('node:assert/strict'), L = require('../site/logic.js');
const S = (x = {}) => L.settings(Object.entries(x));
const card = (x) => ({ key: 'sv03.5-006|normal', name: 'Charizard ex', no: '006/165', set: '151', setId: 'sv03.5', version: 'Holo', rarity: 'Double rare', lang: 'en', cond: 'NM', qty: 1, price: 12, photos: [], ...x });
test('how many are for sale', () => {
  assert.equal(L.forSale(3, undefined, S()), 3); assert.equal(L.forSale(3, undefined, S({ keep: 1 })), 2); assert.equal(L.forSale(1, undefined, S({ keep: 1 })), 0);
  assert.equal(L.forSale(3, { q: 9 }, S()), 3); assert.equal(L.forSale(3, { q: 0 }, S()), 0); assert.equal(L.forSale(3, { off: 1, q: 2 }, S()), 0); assert.equal(L.forSale(0, { q: 2 }, S()), 0); assert.equal(L.forSale(2, { q: 2 }, S({ keep: 1 })), 2);
});
test('prices', () => {
  assert.equal(L.price(10.02, undefined, S()), 10); assert.equal(L.price(10.03, undefined, S()), 10.05); assert.equal(L.price(0.02, undefined, S()), 0.2); assert.equal(L.price(10, undefined, S({ pct: 90 })), 9); assert.equal(L.price(10, { p: 3.33 }, S()), 3.33); assert.equal(L.price(0, undefined, S()), 0, 'no price is never a free card');
  assert.equal(L.fees(10), 1.19); assert.equal(L.fees(100), 11.77);
});
test('titles fit in 80 characters and keep what matters', () => {
  const l = L.listing(card({ name: 'Mewtwo & Mew-GX Tag Team Alternate Art', set: 'Sun & Moon Unified Minds Special Collection', version: 'Reverse holo' }), S());
  assert.ok(l.title.length <= 80, l.title); assert.match(l.title, /Mewtwo.*006\/165.*Engels NM$/); assert.equal(L.listing(card(), S({ ad: 'en' })).title, 'Pokémon Charizard ex 006/165 Holo 151 English NM'); assert.doesNotMatch(L.listing(card({ version: 'Normal' }), S()).title, /Normal/);
});
test('cheap cards go together, per set, language and condition', () => {
  const xs = [card(), card({ key: 'a', price: 0.2, qty: 3 }), card({ key: 'b', price: 1.5, name: '<b>' }), card({ key: 'c', price: 0.2, lang: 'ja' }), card({ key: 'd', price: 0 }), card({ key: 'e', price: 5, qty: 0 })], out = L.listings(xs, S());
  assert.equal(out.length, 2, 'the lonely Japanese card waits'); assert.equal(out.wait, 1); const lot = out.find((l) => l.lot); assert.equal(lot.price, 2.1); assert.equal(lot.qty, 1); assert.match(lot.title, /lot van 4 kaarten Engels NM$/); assert.match(lot.text, /3 × .*&lt;b&gt;/s); assert.equal(L.listings(xs, S({ lot: 0 })).length, 4);
  const many = L.listings(Array.from({ length: 320 }, (_, i) => card({ key: 'k' + i, price: 0.2 })), S()); assert.equal(many.length, 3); assert.equal(new Set(many.map((l) => l.sku)).size, 3);
});
test('the eBay file', () => {
  const list = L.listings([card({ photos: ['x', 'y'] })], S()), f = L.ebayFile(list, { photo: (i) => `https://s/${i}.jpg` }), rows = L.fromCsv(f.text).rows;
  assert.equal(f.draft, true); assert.match(rows[1][0], /SiteID=Belgium_Dutch\|Country=BE\|Currency=EUR/); assert.equal(rows[2][0], 'Draft'); assert.equal(rows[2][5], '12.00'); assert.equal(rows[2][7], 'https://s/x.jpg|https://s/y.jpg'); assert.equal(rows[2].length, rows[1].length);
  // a template of their own, as a European Excel saves it
  const own = '\ufeffInfo;Version=1.0.0;Template=fx_category_template_EBAY_BE\r\n*Action(SiteID=Belgium_Dutch|Country=BE|Currency=EUR|Version=1193);CustomLabel;*Category;*Title;*StartPrice;*Quantity;PicURL;*ConditionID;CD:Card Condition - (ID: 40001);*Description;*Format;*Duration;C:Set\r\nAdd;old;1\r\n';
  const g = L.ebayFile(list, { template: own }), r = L.fromCsv(g.text).rows; assert.equal(g.draft, false); assert.equal(r.length, 3); assert.deepEqual(r[2].slice(0, 5), ['Add', 'sv03.5-006|normal', '183454', list[0].title, '12.00']); assert.equal(r[2][8], '400010'); assert.equal(r[2][11], 'GTC'); assert.equal(r[2][12], '151');
  assert.equal(L.ebayFile(list, { template: 'hello,world' }), null);
});
test('only good entries come in', () => { assert.ok(L.goodEntry(['i:sv03.5-006|normal', { p: 1 }, 5])); assert.ok(L.goodEntry(['s:pct', 90, 5])); for (const k of ['c:sv03.5-006|normal', 'i:<x>|a', 's:PCT', 'o:x']) assert.ok(!L.goodEntry([k, 1, 5]), k); assert.equal(S({ pct: 'no', bad: 1 }).pct, 100); });
