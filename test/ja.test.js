const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), JA = require('../site/ja.js');
test('both apps use the same list', () => assert.equal(fs.readFileSync(__dirname + '/../site/ja.js', 'utf8'), fs.readFileSync(__dirname + '/../binder/site/ja.js', 'utf8')));
test('names', () => {
  for (const [j, e] of [['ピカチュウ', 'Pikachu'], ['リザードンex', 'Charizard ex'], ['オリジンパルキアVSTAR', 'Origin Forme Palkia VSTAR'], ['かがやくリザードン', 'Radiant Charizard'], ['ヒスイ ガーディ', 'Hisuian Growlithe'], ['メガニウム', 'Meganium'], ['メガリザードンXex', 'Mega Charizard X ex'], ['ミュウツー&ミュウGX', 'Mewtwo & Mew GX'], ['ロケット団のミュウツーex', "Team Rocket's Mewtwo ex"], ['オーガポン みどりのめんex', 'Ogerpon Teal Mask ex'], ['基本超エネルギー', 'Basic Psychic Energy'], ['博士の研究', "Professor's Research"], ['ポリゴン2', 'Porygon2'], ['嵐の山脈', '嵐の山脈']]) assert.equal(JA.name(j), e);
});
test('asking', () => {
  assert.deepEqual(JA.ask('Charizard ex'), { jp: 'リザードン', rest: ['ex'] }); assert.deepEqual(JA.ask('mr. mime'), { jp: 'バリヤード', rest: [] }); assert.deepEqual(JA.ask('dark gengar'), { jp: 'ゲンガー', rest: ['dark'] }); assert.equal(JA.ask('zzz'), null); assert.equal(JA.ask('ミュウ').jp, 'ミュウ');
  assert.ok(JA.fits({ name: 'リザードンex' }, ['ex'])); assert.ok(!JA.fits({ name: 'リザードンV' }, ['ex']));
});
test('sets and ids', () => {
  const s = JA.sets([{ id: 'SV2a', name: 'x', cardCount: { official: 165, total: 210 } }, { id: 'CS1a', name: 'y' }, { id: 'SM1+', name: 'z' }, { id: 'M9', name: '新' }, { id: 'neo1', name: 'n' }]);
  assert.deepEqual(s.map((x) => [x.id, x.name, x.serie]), [['ja.neo1', 'Gold, Silver, to a New World', 'Japanese: Neo, VS and web'], ['ja.SV2a', 'Pokémon Card 151', 'Japanese: Scarlet & Violet'], ['ja.M9', '新', 'Japanese: New']]);
  assert.equal(JA.url('ja.SV2a-025', 'cards'), 'https://api.tcgdex.net/v2/ja/cards/SV2a-025'); assert.equal(JA.url('neo1', 'sets'), 'https://api.tcgdex.net/v2/en/sets/neo1');
});
