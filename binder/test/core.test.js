const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../site/core.js');
const cm = (id, t, h) => ({ idProduct: id, trend: t, 'trend-holo': h }), tp = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { marketPrice: v }]));
const pr = { cardmarket: cm(1, 0.1, 0.4), tcgplayer: tp({ normal: 0.2, 'reverse-holofoil': 0.5 }) };
const common = C.trim({ id: 's-001', name: 'Bulbasaur', localId: '001', pricing: pr, variants_detailed: [
  { type: 'normal', size: 'standard', pricing: pr }, { type: 'reverse', size: 'standard', pricing: pr }, { type: 'reverse', foil: 'pokeball', pricing: { cardmarket: cm(2, 3, 3) } },
  { type: 'holo', foil: 'cosmos' }, { type: 'normal', stamp: ['pokemon-center'], pricing: { tcgplayer: tp({ normal: 9 }) } }, { type: 'holo', size: 'jumbo' }] });
const secret = C.trim({ id: 's-200', name: 'Mew', localId: '200', pricing: { cardmarket: cm(3, 80, 0) }, variants: { holo: true } });
const old = C.trim({ id: 'b-4', name: 'Charizard', localId: '4', variants_detailed: [{ type: 'holo', subtype: 'unlimited', pricing: { cardmarket: cm(5, 300) } }, { type: 'holo', subtype: 'shadowless' }, { type: 'holo', subtype: 'shadowless', stamp: ['1st-edition'] }] });
const cards = [common, secret];
test('the three levels', () => {
  assert.deepEqual(C.pockets(cards, 'set').map((p) => p.id), ['s-001', 's-200']);
  assert.deepEqual(C.pockets(cards, 'master').map((p) => p.id), ['s-001|normal', 's-001|reverse', 's-001|reverse.f_pokeball', 's-200|holo']);
  assert.equal(C.pockets(cards, 'grand').length, 6);
  assert.deepEqual(C.versions(old).map((v) => [v.key, v.grand]), [['holo', false], ['holo.shadowless', true], ['holo.shadowless.s_1st-edition', true]]);
});
test('reverse holos at the back', () => assert.deepEqual(C.pockets(cards, 'grand', 'apart').map((p) => p.id.split('|')[1]), ['normal', 'holo', 'reverse', 'reverse.f_pokeball', 'normal.s_pokemon-center', 'holo.f_cosmos']));
test('prices', () => {
  const v = Object.fromEntries(C.versions(common).map((x) => [x.key, x]));
  assert.equal(C.price(v.normal, 'EUR').amount, 0.1); assert.equal(C.price(v.reverse, 'EUR').amount, 0.4); assert.equal(C.price(v.reverse, 'USD').amount, 0.5);
  assert.equal(C.price(v['holo.f_cosmos'], 'EUR', 1.1), null);
  assert.deepEqual(C.price(v['normal.s_pokemon-center'], 'EUR', 1.125), { amount: 8, src: 'tcgplayer', about: true });
  assert.equal(C.price(C.versions(secret)[0], 'EUR').amount, 80);
});
test('progress', () => {
  const own = { 's-001|reverse': 2 }, have = (k) => own[k];
  const s = C.progress(cards, 'set', have, 'EUR'), m = C.progress(cards, 'master', have, 'EUR');
  assert.deepEqual([s.got, s.total, s.value, s.need], [1, 2, 0.8, 80]); assert.deepEqual([m.got, m.total, m.value], [1, 4, 0.8]); assert.ok(Math.abs(m.need - 83.1) < 1e-9);
  assert.equal(C.percent({ got: 199, total: 200 }), 99); assert.equal(C.percent({ got: 2, total: 2 }), 100);
});
test('order and sync', () => {
  assert.deepEqual([{ l: 'TG02' }, { l: '10' }, { l: '9' }, { l: 'TG01' }].sort(C.byNumber).map((x) => x.l), ['9', '10', 'TG01', 'TG02']);
  assert.ok(C.goodEntry(['c:sv03.5-001|reverse.f_pokeball', 2, 5])); assert.ok(C.goodEntry(['c:exu-!|holo', null, 5])); assert.ok(!C.goodEntry(['c:x|<b>', 1, 5])); assert.ok(!C.goodEntry(['s:cur', 'x'.repeat(300), 5]));
  assert.ok(C.newer(1, 5, [2, 4])); assert.ok(!C.newer(1, 5, [2, 5])); assert.ok(C.newer(3, 5, [2, 5]));
  assert.equal(C.toCsv([['=1+1', 'a,b', -2]]), "'=1+1,\"a,b\",-2");
  assert.equal(C.bare('TG012'), 'TG12'); assert.equal(C.bare('004'), '4');
});
