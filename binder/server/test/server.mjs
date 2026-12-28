import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { start } from './run.mjs';
const S = await start(), { base } = S;
const device = () => {
  const d = { jar: '', async call(method, path, body, origin = base) {
    const r = await fetch(base + path, { method, headers: { ...(d.jar && { cookie: d.jar }), ...(origin && { origin }), 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const c = r.headers.get('set-cookie'); if (c) d.jar = c.split(';')[0];
    return { s: r.status, b: await r.json().catch(() => null) };
  }, live(hello = { tag: '', since: 0 }) {
    return new Promise((ok, no) => {
      const ws = new WebSocket(base.replace('http', 'ws') + '/api/live', { headers: { cookie: d.jar, origin: base } }), got = [];
      ws.on('message', (m) => { m = JSON.parse(m); got.push(m); if (m.ready) ok({ ws, got, send: (x) => ws.send(JSON.stringify(x)), async see(f) { for (let i = 0; i < 60; i++) { const x = got.find(f); if (x) return x; await new Promise((r) => setTimeout(r, 50)); } throw new Error('never came: ' + f + JSON.stringify(got)); } }); });
      ws.on('open', () => ws.send(JSON.stringify({ hello: true, ...hello }))); ws.on('error', no); ws.on('unexpected-response', (_, r) => no(new Error('status ' + r.statusCode)));
    });
  } };
  return d;
};
try {
  // cards
  const x = device(), sets = (await x.call('GET', '/api/sets')).b;
  assert.deepEqual(sets.map((s) => s.id), ['sv03.5', 'sv08'], 'no digital sets');
  const list = (await x.call('GET', '/api/set/sv03.5')).b; assert.equal(list.ids.length, 95);
  const p0 = (await x.call('GET', '/api/set/sv03.5/0')).b, p2 = (await x.call('GET', '/api/set/sv03.5/2')).b;
  assert.equal(p0.length, 40); assert.equal(p2.length, 15); assert.equal(p2[14].n, list.ids[94][1], 'a card without details still has a pocket'); assert.equal(p0[0].v.length, 3);
  await x.call('GET', '/api/set/sv03.5/0'); assert.equal(S.hits['cards/sv03.5-001'], 1, 'asked once');
  for (const p of ['/api/set/sv03.5/3', '/api/set/A1', '/api/set/nope', "/api/set/x'"]) assert.equal((await x.call('GET', p)).s, 404, p);
  S.state.down = true; assert.equal((await x.call('GET', '/api/set/sv08/0')).s, 502); S.state.down = false; assert.equal((await x.call('GET', '/api/set/sv08/0')).s, 200, 'a failure is not remembered');

  // Japanese
  const js = (await x.call('GET', '/api/sets?of=ja')).b; assert.deepEqual(js.filter((s) => !/^ja\.(DP|Pt|XY)/.test(s.id)).map((s) => [s.id, s.name]), [['ja.S8b', 'VMAX Climax'], ['ja.SV2a', 'Pokémon Card 151']]);
  // sets without a list of cards: numbered pockets
  for (const [id, n] of [['ja.XY1a', 60], ['ja.DP2', 123]]) { const b = (await x.call('GET', '/api/set/' + id)).b; assert.equal(b.ids.length, n); assert.deepEqual(b.ids[4].slice(0, 3), [id + '-005', '#005', '005']); const c = (await x.call('GET', `/api/set/${id}/1`)).b; assert.equal(c.length, Math.min(40, n - 40)); assert.equal(c[0].n, '#041'); }
  const jl = (await x.call('GET', '/api/set/ja.SV2a')).b; assert.deepEqual(jl.ids[4], ['ja.SV2a-005', 'Charizard ex', '005', 'https://assets.tcgdex.net/ja/SV/SV2a/005', 'リザードンex']);
  const jp = (await x.call('GET', '/api/set/ja.SV2a/0')).b; assert.equal(jp[0].id, 'ja.SV2a-001'); assert.equal(jp[4].j, 'リザードンex'); assert.ok(jp[0].v.some((v) => v.foil === 'masterball'));
  for (const p of ['/api/set/ja.CS1a', '/api/set/SV2a', '/api/set/ja.nope']) assert.equal((await x.call('GET', p)).s, 404, p);

  // two devices, live
  const pc = device(), phone = device();
  assert.deepEqual((await pc.call('GET', '/api/me')).b, { account: false, google: false, ready: true });
  await assert.rejects(pc.live(), /401/);
  assert.equal((await pc.call('POST', '/api/link', {}, 'https://evil.example')).s, 404, 'other sites cannot act for you');
  const { b: { code } } = await pc.call('POST', '/api/link', {}); assert.match(code, /^[2-9A-HJ-NP-Z]{8}$/);
  assert.equal((await phone.call('POST', '/api/join', { code: 'AAAAAAAA' })).s, 422);
  assert.equal((await phone.call('POST', '/api/join', { code: code.toLowerCase().replace(/(.{4})/, '$1 ') })).s, 200);
  assert.equal((await device().call('POST', '/api/join', { code })).s, 422, 'a code works once');
  const a = await pc.live(), b = await phone.live(); assert.ok(a.got[0].fresh); await a.see((m) => m.devices === 2);
  const now = Date.now();
  b.send({ id: 1, put: [['c:sv03.5-001|normal', 1, now], ['c:sv03.5-002|reverse', 3, now], ['<bad>', 1, now], ['c:x-1|normal', 1, -5]] });
  await b.see((m) => m.ack === 1); const seen = await a.see((m) => m.items); assert.equal(seen.items.length, 2);
  a.send({ id: 1, put: [['c:sv03.5-001|normal', null, now + 10], ['c:sv03.5-002|reverse', 9, now - 100]] });
  const ack = await a.see((m) => m.ack === 1); assert.deepEqual(ack.fix, [['c:sv03.5-002|reverse', 3, now]], 'an older change loses');
  assert.deepEqual((await b.see((m) => m.items)).items, [['c:sv03.5-001|normal', null, now + 10]]);
  a.send({ id: 2, put: [['s:cur', 'USD', now + 9e9]] }); assert.ok((await b.see((m) => m.items?.[0][0] === 's:cur')).items[0][2] < now + 9e7, 'a clock far ahead is held back');
  const held = await a.see((m) => m.ack === 2); assert.equal(held.fix[0][0], 's:cur'); assert.ok(held.fix[0][2] < now + 9e7, 'and the sender hears so');
  // back after being away: only what is new
  a.ws.close(); await b.see((m) => m.devices === 1);
  b.send({ id: 2, put: [['c:sv03.5-003|holo', 1, now]] }); await b.see((m) => m.ack === 2);
  const again = await pc.live({ tag: a.got[0].tag, since: ack.n + 1 }); assert.equal(again.got[0].fresh, false); assert.deepEqual(again.got.find((m) => m.items).items.map((i) => i[0]), ['c:sv03.5-003|holo']);

  // Google: first time keeps the collection, a second device finds it
  assert.equal((await pc.call('POST', '/api/login/google', { ticket: 'a', verifier: 'wrong' })).s, 422);
  assert.equal((await pc.call('POST', '/api/login/google', { ticket: 'a', verifier: 'v' })).s, 200); assert.equal((await phone.call('GET', '/api/me')).b.google, true);
  const tablet = device(); await tablet.call('POST', '/api/link', {}); const t = await tablet.live(); t.send({ id: 1, put: [['c:sv08-001|normal', 1, now]] }); await t.see((m) => m.ack === 1);
  const friend = device(); await friend.call('POST', '/api/join', { code: (await tablet.call('POST', '/api/link', {})).b.code });
  assert.equal((await tablet.call('POST', '/api/login/google', { ticket: 'a', verifier: 'v' })).s, 200);
  await b.see((m) => m.items?.[0][0] === 'c:sv08-001|normal');
  const f = await friend.live(); assert.equal(f.got.filter((m) => m.items).flatMap((m) => m.items).filter((i) => i[1]).length, 4 , 'a device linked before comes along');
  const other = device(); await other.call('POST', '/api/login/google', { ticket: 'b', verifier: 'v' }); assert.equal((await other.live()).got.some((m) => m.items), false, 'someone else sees nothing');
  // a phone signed in as somebody else does not drag that account along
  await other.call('POST', '/api/login/google', { ticket: 'a', verifier: 'v' }); const o2 = device(); await o2.call('POST', '/api/login/google', { ticket: 'b', verifier: 'v' }); assert.equal((await o2.call('GET', '/api/me')).b.google, true);
  assert.equal((await phone.call('POST', '/api/logout', {})).s, 200); assert.equal((await phone.call('GET', '/api/me')).b.account, false);
  assert.equal((await pc.call('POST', '/api/delete', {})).s, 200); assert.equal((await friend.call('GET', '/api/me')).b.account, false, 'deleting is for every device');
  await pc.call('POST', '/api/login/google', { ticket: 'a', verifier: 'v' }); assert.equal((await pc.live()).got.some((m) => m.items), false, 'nothing is left');
  console.log('all good');
} catch (e) { console.error(e, S.log().slice(-1500)); process.exitCode = 1; } finally { S.stop(); setTimeout(() => process.exit(), 300); }
