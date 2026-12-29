const test = require('node:test'), a = require('node:assert/strict'), L = require('../site/lib.js');
const cm = { idProduct: 1, low: .02, trend: .14, avg30: .1, 'low-holo': .08, 'trend-holo': .39, 'avg30-holo': .31 };
const tp = { unit: 'USD', normal: { productId: 9, marketPrice: .24 }, 'reverse-holofoil': { productId: 9, marketPrice: .41 } };
const furret = { variants_detailed: ['normal', 'reverse'].map((type) => ({ type, size: 'standard', pricing: { cardmarket: cm, tcgplayer: tp } })) };
const holo = { idProduct: 2, trend: 325, 'trend-holo': 123 }, less = { idProduct: 3, trend: 3096, 'trend-holo': 0 };
const zard = { variants_detailed: [
  { type: 'holo', subtype: 'unlimited', pricing: { cardmarket: holo, tcgplayer: { holofoil: { marketPrice: 1019 } } } },
  { type: 'holo', subtype: 'shadowless', stamp: ['1st-edition'], pricing: { cardmarket: less, tcgplayer: null } },
  { type: 'holo', subtype: 'shadowless', pricing: { cardmarket: less, tcgplayer: null } },
  { type: 'holo', subtype: '1999-2000-copyright' }] };
test('normal and reverse holo get their own price', () => {
  a.deepEqual([L.prices(furret, 'normal').cardmarket.amount, L.prices(furret, 'normal').tcgplayer.amount], [.14, .24]);
  a.deepEqual([L.prices(furret, 'reverse').cardmarket.amount, L.prices(furret, 'reverse').tcgplayer.amount], [.39, .41]);
  a.equal(L.prices(furret, 'normal').cardmarket.mixed, false);
});
test('a card that only exists as holo uses the main price', () => {
  a.deepEqual(L.versions(zard).map((v) => v.key), ['holo', 'holo.shadowless.1st-edition', 'holo.shadowless']);
  a.equal(L.prices(zard, 'holo').cardmarket.amount, 325); a.equal(L.prices(zard, 'holo').cardmarket.mixed, false);
  const f = L.prices(zard, 'holo.shadowless.1st-edition');
  a.equal(f.cardmarket.amount, 3096); a.equal(f.cardmarket.mixed, true); a.equal(f.tcgplayer, null);
});
test('missing data gives no price instead of zero', () => {
  a.equal(L.prices({ variants: { normal: true }, pricing: { cardmarket: { trend: 0, avg: null }, tcgplayer: null } }, '').cardmarket, null);
  a.equal(L.prices({}, 'x').tcgplayer, null);
});
test('search text', () => {
  a.deepEqual(L.parseQuery(' charizard  199/165 '), { words: ['charizard'], number: '199', total: '165' });
  a.deepEqual(L.parseQuery('charizard TG03'), { words: ['charizard'], number: 'TG03', total: '' });
  a.deepEqual(L.parseQuery('porygon2').words, ['porygon2']); a.equal(L.bare('006'), '6');
});
test('digital Pocket cards are left out', () => {
  for (const x of ['A1-035', 'B1a-013', 'P-A-001']) a.equal(L.isReal(x), false);
  for (const x of ['base1-4', '30th-c-001', 'swsh4.5sv-SV107', '2024sv-1']) a.equal(L.isReal(x), true);
  a.equal(L.setIdOf('30th-c-001'), '30th-c');
});
test('share link keeps everything', async () => {
  const list = { name: 'Zoë', items: [{ id: 'base1-4', version: 'holo', note: 'Engels, 100% 😀', pc: { amount: 310.5, currency: 'USD', date: '2026-12-28' } }, { id: 'swsh3-136', version: 'reverse', note: '' }] };
  a.deepEqual(await L.decodeList(await L.encodeList(list)), list);
  const big = { name: '', items: Array.from({ length: 100 }, (_, i) => ({ id: 'sv03.5-' + i, version: 'normal', note: '' })) };
  const code = await L.encodeList(big); a.ok(code.length < 1500, String(code.length));
});
test('broken or nasty links are refused or cleaned', async () => {
  await a.rejects(L.decodeList('nope')); await a.rejects(L.decodeList('<script>'));
  a.deepEqual(L.cleanList({ items: [{ id: '../../x' }, { id: 'a-1"><img>' }, null, { id: 'a-1', version: 'X Y', pc: { amount: -4 } }] }).items, [{ id: 'a-1', version: '', note: '' }]);
});
test('codes and ids', async () => {
  const k = L.newKey(); a.equal(k.length, 20); a.equal(L.readKey(L.showKey(k).toLowerCase()), k); a.equal(L.readKey('abc'), null);
  const id = await L.publicId(k); a.match(id, /^[0-9A-Z]{12}$/); a.equal(id, await L.publicId(k)); a.notEqual(id, await L.publicId(L.newKey()));
});
test('two devices change the same list', () => {
  const i = (id, note = '') => ({ id, version: '', note }), l = (name, ...items) => ({ name, items });
  const base = l('A', i('a-1'), i('a-2'), i('a-3'));
  const m = L.merge(base, l('A', i('a-1', 'mine'), i('a-3'), i('a-4')), l('B', i('a-1'), i('a-2'), i('a-5')));
  a.equal(m.name, 'B'); a.deepEqual(m.items.map((x) => x.id + x.note), ['a-1mine', 'a-5', 'a-4']);
  a.deepEqual(L.merge(base, base, base), base);
  a.deepEqual(L.merge(l(''), l('', i('a-1')), l('Z', i('a-2'))).items.map((x) => x.id), ['a-2', 'a-1']);
});

test('foil patterns are versions of their own, and old lists still find theirs', () => {
  const pr = (t, id) => ({ cardmarket: { idProduct: id, trend: 0, 'trend-holo': t } });
  const c = L.trimCard({ id: 'ja.SV2a-025', name: 'Pikachu', jp: 'ピカチュウ', localId: '025', set: {}, variants_detailed: [{ type: 'normal', size: 'standard', pricing: { cardmarket: { idProduct: 1, trend: 0.15 } } }, { type: 'reverse', foil: 'pokeball', size: 'standard', pricing: pr(0.29, 2) }, { type: 'reverse', foil: 'masterball', size: 'standard', pricing: pr(338.17, 3) }] });
  a.deepEqual(L.versions(c).map((v) => v.key), ['normal', 'reverse.foil-pokeball', 'reverse.foil-masterball']); a.equal(L.prices(c, 'reverse.foil-masterball').cardmarket.amount, 338.17); a.equal(L.prices(c, 'reverse').cardmarket.amount, 0.29); a.equal(c.jp, 'ピカチュウ');
  a.equal(L.cleanList({ items: [{ id: 'ja.SV2a-025', version: 'reverse.foil-masterball' }] }).items.length, 1);
});

test('a price that belongs to another card is not shown', () => {
  const c = (id) => ({ id, variants: { holo: true }, pricing: { cardmarket: { idProduct: 1, trend: 514.73 }, tcgplayer: null } });
  a.equal(L.prices(c('ex8-107'), 'holo').cardmarket, null); a.equal(L.prices(c('ex8-102'), 'holo').cardmarket.amount, 514.73);
});
