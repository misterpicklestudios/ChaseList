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
test('vaults: every copy lies in one place', () => {
  const kv = { 'c:a-1|normal': 3, 'p:bbbbbb:a-1|normal': 2, 'p:cccccc:a-1|normal': 5 }, get = (k) => kv[k], ids = ['bbbbbb', 'cccccc'];
  assert.deepEqual(C.spreadOf(get, ids, 'a-1|normal'), { bbbbbb: 2, cccccc: 1, main: 0 }, 'never more than you own');
  assert.deepEqual(C.spreadOf(get, ['bbbbbb'], 'a-1|normal'), { bbbbbb: 2, main: 1 }, 'a deleted vault gives its cards back');
  assert.deepEqual(C.lay(ids, 'k', { main: 1, cccccc: 2 }), { 'p:bbbbbb:k': null, 'p:cccccc:k': 2, 'c:k': 3 }); assert.deepEqual(C.lay(ids, 'k', {}), { 'p:bbbbbb:k': null, 'p:cccccc:k': null, 'c:k': null });
  assert.deepEqual(C.move({ main: 1, x: 2, y: 0 }, '', 'y', 2), { main: 0, x: 1, y: 2 }); assert.deepEqual(C.move({ main: 1, x: 2 }, 'x', 'main', 9), { main: 3, x: 0 }); assert.deepEqual(C.move({ main: 1, x: 2 }, '', 'x', 3), { main: 0, x: 3 });
  for (let n = 0; n < 300; n++) { const r = () => Math.floor(Math.random() * 5), now = { main: r(), x: r(), y: r() }, then = C.move(now, ['', 'main', 'x'][n % 3], ['y', 'x', 'main'][r() % 3], r()); assert.equal(then.main + then.x + then.y, now.main + now.x + now.y); assert.ok(Math.min(...Object.values(then)) >= 0); }
  assert.deepEqual(C.selling([], undefined), ['main']); assert.deepEqual(C.selling([['w', ['Work', 1]], ['p', ['Private', 0]]], undefined), ['w']); assert.deepEqual(C.selling([['w', ['Work', 1]]], ['', 1]), ['main', 'w']); assert.deepEqual(C.selling([['w', ['Work', 0]]], ['', 0]), []);
  for (const k of ['v:abc123', 'p:abc123:sv03.5-001|reverse.f_pokeball', 'q:abc123:sv03.5']) assert.ok(C.goodEntry([k, 1, 5]), k); for (const k of ['v:x', 'p:abc123:zz', 'q:ABC123:sv1']) assert.ok(!C.goodEntry([k, 1, 5]), k);
});
