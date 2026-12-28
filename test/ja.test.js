const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), JA = require('../site/ja.js');
test('both apps use the same list', () => assert.equal(fs.readFileSync(__dirname + '/../site/ja.js', 'utf8'), fs.readFileSync(__dirname + '/../binder/site/ja.js', 'utf8')));
test('photos for cards without one', () => {
  for (const f of ['photos.js', 'photos.json']) assert.equal(fs.readFileSync(__dirname + '/../site/' + f, 'utf8'), fs.readFileSync(__dirname + '/../binder/site/' + f, 'utf8'), f);
  const P = require('../site/photos.js'); assert.equal(P.of('sv01-001'), null); P.use(JSON.parse(fs.readFileSync(__dirname + '/../site/photos.json')));
  const old = JSON.parse(fs.readFileSync(__dirname + '/../site/photos.json')); delete old.more; P.use(old); assert.equal(P.options('mep-001').length, 0); P.use(JSON.parse(fs.readFileSync(__dirname + '/../site/photos.json')));
  assert.equal(P.at('sv08.5-161'), 'https://images.pokemontcg.io/sv8pt5/161.png'); assert.equal(P.at('me03-012', true), 'https://images.scrydex.com/pokemon/me3-12/large'); assert.equal(P.of('sv08.5-161').kind, 'same');
  assert.deepEqual(P.of('ja.SV2a-006'), { to: 'sv3pt5-6', kind: 'en' }); assert.deepEqual(P.of('ja.PMCG1-021'), { to: 'base1-4', kind: 'en' }); assert.equal(P.of('ja.XY1a-001'), null); assert.equal(P.at('nope-1'), '');
  assert.equal(P.of('tk-bw-z-10').kind, 'print'); assert.equal(P.cover('ja.SV2a'), 'ja.SV2a-200'); assert.deepEqual(P.options('ja.SV-P-115', '').map((o) => o.kind), ['own', 'en']); assert.equal(P.options('ja.SV-P-115', '')[0].s, 'https://images.scrydex.com/pokemon/svp_ja-115/small'); assert.equal(P.options('mep-001')[0].s, 'https://images.scrydex.com/pokemon/mep-1/small'); assert.equal(P.options('sv01-001', 'X')[0].b, 'X/high.webp'); assert.equal(P.logo('sv08.5'), 'https://images.pokemontcg.io/sv8pt5/logo.png'); assert.equal(P.name('ja.E1-002', 'x'), 'Hoppip'); assert.equal(P.name('sv01-001', 'x'), 'x');
});
test('names', () => {
  for (const [j, e] of [['ピカチュウ', 'Pikachu'], ['リザードンex', 'Charizard ex'], ['オリジンパルキアVSTAR', 'Origin Forme Palkia VSTAR'], ['かがやくリザードン', 'Radiant Charizard'], ['ヒスイ ガーディ', 'Hisuian Growlithe'], ['メガニウム', 'Meganium'], ['メガリザードンXex', 'Mega Charizard X ex'], ['ミュウツー&ミュウGX', 'Mewtwo & Mew GX'], ['ロケット団のミュウツーex', "Team Rocket's Mewtwo ex"], ['オーガポン みどりのめんex', 'Ogerpon Teal Mask ex'], ['基本超エネルギー', 'Basic Psychic Energy'], ['博士の研究', "Professor's Research"], ['ポリゴン2', 'Porygon2'], ['嵐の山脈', 'Stormy Mountains'], ['カスミ&カンナ', 'Misty & Lorelei'], ['ボスの指令（アカギ）', "Boss's Orders"], ['アリアドス-008/092', 'Ariados'], ['未知の札', '未知の札']]) assert.equal(JA.name(j), e);
});
test('asking', () => {
  assert.deepEqual(JA.ask('Charizard ex'), { jp: 'リザードン', rest: ['ex'] }); assert.deepEqual(JA.ask('mr. mime'), { jp: 'バリヤード', rest: [] }); assert.deepEqual(JA.ask('dark gengar'), { jp: 'ゲンガー', rest: ['dark'] }); assert.equal(JA.ask('zzz'), null); assert.equal(JA.ask('ミュウ').jp, 'ミュウ');
  assert.ok(JA.fits({ name: 'リザードンex' }, ['ex'])); assert.ok(!JA.fits({ name: 'リザードンV' }, ['ex']));
});
test('sets and ids', () => {
  const s = JA.sets([{ id: 'SV2a', name: 'x', cardCount: { official: 165, total: 210 } }, { id: 'CS1a', name: 'y' }, { id: 'SM1+', name: 'z' }, { id: 'M9', name: '新' }, { id: 'neo1', name: 'n' }]);
  assert.ok(s.some((x) => x.id === 'ja.DP2' && x.serie === 'Japanese: Diamond & Pearl' && x.official === 123)); assert.deepEqual(s.filter((x) => !/^ja\.(DP|Pt|XY)/.test(x.id)).map((x) => [x.id, x.name, x.serie]), [['ja.neo1', 'Gold, Silver, to a New World', 'Japanese: Neo, VS and web'], ['ja.SV2a', 'Pokémon Card 151', 'Japanese: Scarlet & Violet'], ['ja.M9', '新', 'Japanese: New']]);
  assert.equal(JA.url('ja.SV2a-025', 'cards'), 'https://api.tcgdex.net/v2/ja/cards/SV2a-025'); assert.equal(JA.url('neo1', 'sets'), 'https://api.tcgdex.net/v2/en/sets/neo1');
});
test('Japanese sets under the name the photo source gives them', () => { const { code } = require('../site/photos.js'); assert.deepEqual(['S12a', 'S-P', 'SM-P', 'SV2a', 'E1', 'PMCG5', 'BW1a', 'BW1b', 'XY8b', 'neo1', 'SVLS'].map(code), ['swsh12a', 'swshp', 'smp', 'sv2a', 'ecard1', 'gym1', 'bw1b', 'bw1w', 'xy8r', 'neo1', 'svls'].map((x) => x + '_ja')); });
