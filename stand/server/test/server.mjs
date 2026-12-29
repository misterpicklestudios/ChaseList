import assert from 'node:assert/strict';
import { start, gumroad, OWNER } from './run.mjs';
const S = await start();
const device = (base) => ({ jar: '', async call(method, path, body, origin = base) { const raw = body instanceof Uint8Array; const r = await fetch(base + path, { method, headers: { ...(this.jar && { cookie: this.jar }), origin, 'content-type': raw ? 'image/jpeg' : 'application/json' }, body: raw ? body : body && JSON.stringify(body) }); const c = r.headers.get('set-cookie'); if (c) this.jar = c.split(';')[0]; return { s: r.status, b: r.headers.get('content-type')?.includes('json') ? await r.json() : new Uint8Array(await r.arrayBuffer()) }; } });
const put = (d, items) => d.call('POST', '/api/sync', { id: 1, put: items.map(([k, v]) => [k, v, Date.now()]) });
try {
  const bind = device(S.binderful), pc = device(S.base), phone = device(S.base);
  assert.equal((await pc.call('GET', '/api/sets')).b.length, 2); assert.equal((await pc.call('GET', '/api/set/sv03.5/0')).b.length, 40); assert.equal((await pc.call('GET', '/api/set/nope')).s, 404);
  assert.equal((await pc.call('GET', '/api/collection')).s, 401); assert.equal((await pc.call('POST', '/api/connect', { code: 'AAAAAAAA' })).s, 422);
  // one tap in Binderful joins the two, and a code works once
  const { b: { code } } = await bind.call('POST', '/api/link', {}); await put(bind, [['c:sv03.5-001|normal', 3], ['c:sv03.5-006|reverse', 1], ['b:sv03.5', 'set']]);
  assert.equal((await pc.call('POST', '/api/connect', { code }, 'https://evil.example')).s, 404); assert.equal((await pc.call('POST', '/api/connect', { code })).s, 200); assert.equal((await phone.call('POST', '/api/connect', { code })).s, 422);
  const col = async (d = pc) => Object.fromEntries((await d.call('GET', '/api/collection')).b.items.map((x) => [x[0], x[1]])); assert.deepEqual(await col(), { 'sv03.5-001|normal': 3, 'sv03.5-006|reverse': 1 });
  await phone.call('POST', '/api/connect', { code: (await bind.call('POST', '/api/link', {})).b.code }); const me = (await pc.call('GET', '/api/me')).b; assert.equal((await phone.call('GET', '/api/me')).b.slug, me.slug, 'the same stand on both');
  // without Premium you can look, and nothing more
  const card = { key: 'sv03.5-001|normal', name: 'Bulbasaur', no: '001/165', set: '151', setId: 'sv03.5', version: '', lang: 'en', cond: 'NM', qty: 3, price: 0.25, photos: [] }, ads = (d = pc) => d.call('POST', '/api/ads', { items: [card, { ...card, key: 'b', name: 'Ivysaur', price: 4 }, { bad: 1 }, null], settings: {}, site: 'be', take: 0 }), code1 = (d, c) => d.call('POST', '/api/premium', { code: c });
  assert.equal(me.premium.on, false); assert.equal((await ads()).s, 402); assert.equal((await pc.call('POST', '/api/photo', new Uint8Array(50))).s, 402); assert.equal((await pc.call('POST', '/api/sold', { key: 'sv03.5-001|normal', n: 1 })).s, 402); await put(pc, [['s:shop', 1]]); assert.equal((await pc.call('GET', '/api/shop/' + me.slug)).s, 404); await put(pc, [['s:shop', 0]]); assert.equal((await ads(device(S.base))).s, 401);
  assert.equal((await code1(pc, 'PICKLE-NOPE-NOPE')).s, 422); assert.equal((await code1(pc, '')).s, 422); assert.equal((await pc.call('POST', '/api/premium/gift', { days: 0 })).s, 403);
  // a licence from Gumroad, on every device of this collection
  const paid = { refunded: false, chargebacked: false, disputed: false, subscription_ended_at: null, subscription_cancelled_at: null, subscription_failed_at: null }, L1 = 'AAAA1111-BBBB2222-CCCC3333-DDDD4444'; gumroad.licences[L1] = { ...paid };
  assert.deepEqual((await code1(pc, L1)).b.premium, { on: true, kind: 'gumroad', until: null }); const a = (await ads(phone)).b; assert.equal(a.count, 2); assert.equal(a.raised, 1); assert.deepEqual(a.on, [[['b', 1 * 3]], [['sv03.5-001|normal', 3]]]); assert.match(a.file.text, /Draft/); assert.equal(a.ads[1].price, 1);
  const on = async () => (await pc.call('GET', '/api/me')).b.premium.on; gumroad.down = true; assert.equal(await on(), true, 'Gumroad being away is not your fault'); assert.equal((await code1(pc, 'EEEE1111-BBBB2222')).s, 502); gumroad.down = false;
  gumroad.licences[L1].subscription_cancelled_at = new Date(Date.now() + 864e5).toISOString(); assert.equal(await on(), true, 'the paid time that is left'); gumroad.licences[L1].subscription_cancelled_at = new Date(Date.now() - 1000).toISOString(); assert.equal(await on(), false); assert.equal((await ads()).s, 402); assert.equal((await code1(pc, L1)).s, 422);
  gumroad.licences[L1] = { ...paid }; assert.equal((await code1(pc, L1)).s, 200); assert.equal(await on(), true, 'started again'); gumroad.licences[L1].refunded = true; assert.equal(await on(), false); gumroad.licences[L1] = { ...paid };
  // one licence is for one collection: used elsewhere, it moves there
  const bind2 = device(S.binderful), other = device(S.base); await other.call('POST', '/api/connect', { code: (await bind2.call('POST', '/api/link', {})).b.code }); assert.equal((await code1(other, L1)).s, 200); assert.equal(await on(), false); assert.equal((await ads(other)).s, 200);
  // the owner has it always, and gives codes away
  assert.equal((await code1(pc, OWNER.toLowerCase().replace(/-/g, ' '))).b.premium.kind, 'owner'); const free = (await pc.call('POST', '/api/premium/gift', { days: 30 })).b.code; assert.match(free, /^PICKLE(-[A-Z0-9]{5}){4}$/); assert.equal((await pc.call('POST', '/api/premium/gift', { days: 5 })).s, 400);
  gumroad.licences[L1].chargebacked = true; assert.equal((await ads(other)).s, 402); const g = (await code1(other, free)).b.premium; assert.equal(g.kind, 'gift'); assert.ok(g.until > Date.now() + 29 * 864e5); const again = (await code1(other, free)).b.premium; assert.equal(again.until, g.until, 'using it twice adds nothing'); assert.equal((await other.call('POST', '/api/premium/gift', { days: 30 })).s, 403);
  // sold here is gone there, and can be put back
  assert.equal((await pc.call('POST', '/api/sold', { key: 'sv03.5-001|normal', n: 2 })).b.left, 1); assert.equal((await col())['sv03.5-001|normal'], 1);
  assert.equal((await pc.call('POST', '/api/sold', { key: 'sv03.5-001|normal', n: -2 })).b.left, 3); assert.equal((await pc.call('POST', '/api/sold', { key: 'x', n: 1 })).s, 400);
  // vaults: only the chosen ones are for sale, and a sold card leaves the vault it lay in
  await put(bind, [['v:aaaaaa', ['Private', 0]], ['v:bbbbbb', ['Work', 1]], ['p:bbbbbb:sv03.5-001|normal', 2], ['p:aaaaaa:sv03.5-006|reverse', 1]]);
  assert.deepEqual(await col(), { 'sv03.5-001|normal': 2 }, 'only Work'); const vs = async () => Object.fromEntries((await pc.call('GET', '/api/collection')).b.vaults.map((v) => [v.id, [v.name, v.cards, v.sell]])); assert.deepEqual(await vs(), { main: ['', 1, false], aaaaaa: ['Private', 1, false], bbbbbb: ['Work', 2, true] });
  assert.equal((await pc.call('POST', '/api/sold', { key: 'sv03.5-001|normal', n: 5 })).b.left, 0); assert.deepEqual((await vs()).main, ['', 1, false], 'your own copy is safe'); assert.equal((await pc.call('POST', '/api/sold', { key: 'sv03.5-001|normal', n: -2 })).b.left, 2); assert.equal((await vs()).bbbbbb[1], 2, 'back where it came from');
  assert.equal((await pc.call('POST', '/api/vault', { id: 'main', sell: true })).s, 200); assert.equal((await col())['sv03.5-001|normal'], 3); assert.equal((await pc.call('POST', '/api/vault', { id: 'bbbbbb', sell: false })).s, 200); assert.equal((await col())['sv03.5-001|normal'], 1); assert.equal((await pc.call('POST', '/api/vault', { id: 'zzzzzz', sell: true })).s, 404); assert.equal((await device(S.base).call('POST', '/api/vault', { id: 'main', sell: true })).s, 401);
  await put(bind, [['v:aaaaaa', null], ['v:bbbbbb', null]]); assert.deepEqual(await col(), { 'sv03.5-001|normal': 3, 'sv03.5-006|reverse': 1 }, 'vaults gone, cards back');
  // the shop shows only what is for sale
  assert.equal((await phone.call('GET', '/api/shop/' + me.slug)).s, 404, 'closed until opened'); const buyer = device(S.base);
  const r = await put(pc, [['s:shop', 1], ['s:name', 'Test'], ['i:sv03.5-006|reverse', { off: 1 }], ['i:sv03.5-001|normal', { q: 2, c: 'EX', p: 4.5 }], ['c:sv03.5-001|normal', 9]]); assert.ok(Array.isArray(r.b));
  const shop = (await buyer.call('GET', '/api/shop/' + me.slug)).b; assert.equal(shop.name, 'Test'); assert.deepEqual(shop.items.map((x) => [x[0], x[1], x[2].c, x[2].p]), [['sv03.5-001|normal', 2, 'EX', 4.5]]);
  assert.equal((await buyer.call('GET', `/s/${me.slug}`)).s, 200);
  // two of the three are French: the shop shows them apart
  await put(pc, [['i:sv03.5-001|normal', { c: 'EX', p: 4.5, x: [{ i: 'fr1', h: 2, l: 'fr', p: 6 }] }]]); assert.deepEqual((await buyer.call('GET', '/api/shop/' + me.slug)).b.items.map((x) => [x[0], x[1], x[2].l, x[2].p]), [['sv03.5-001|normal', 1, 'en', 4.5], ['sv03.5-001|normal#fr1', 2, 'fr', 6]]); await put(pc, [['i:sv03.5-001|normal', { q: 2, c: 'EX', p: 4.5 }]]);
  // photos
  const jpg = new Uint8Array(5000); jpg.set([0xff, 0xd8, 0xff, 0xe0]); assert.equal((await pc.call('POST', '/api/photo', new Uint8Array(50))).s, 415); assert.equal((await buyer.call('POST', '/api/photo', jpg)).s, 401); assert.equal((await pc.call('POST', '/api/photo', new Uint8Array(1e6).fill(255))).s, 413);
  const { b: { id } } = await pc.call('POST', '/api/photo', jpg), at = `/p/${me.slug}/${id}.jpg`; assert.equal((await buyer.call('GET', at)).b.length, 5000); await phone.call('POST', '/api/photo/delete', { id }); assert.equal((await buyer.call('GET', at)).s, 404);
  // signing in with Google moves the collection into another account: the stand follows
  const old = device(S.binderful); await old.call('POST', '/api/login/google', { ticket: 'c', verifier: 'v' }); await bind.call('POST', '/api/login/google', { ticket: 'c', verifier: 'v' });
  assert.equal((await col())['sv03.5-001|normal'], 3); assert.equal((await pc.call('GET', '/api/me')).b.slug, me.slug); assert.equal((await buyer.call('GET', '/api/shop/' + me.slug)).b.items.length, 1);
  // two stands that turn out to be one collection
  const tab = device(S.binderful), t2 = device(S.base); await t2.call('POST', '/api/connect', { code: (await tab.call('POST', '/api/link', {})).b.code }); await put(t2, [['i:sv08-001|normal', { p: 7 }]]); await code1(t2, OWNER); const p2 = (await t2.call('POST', '/api/photo', jpg)).b.id;
  await tab.call('POST', '/api/login/google', { ticket: 'c', verifier: 'v' }); assert.equal((await t2.call('GET', '/api/me')).b.slug, me.slug); assert.equal((await t2.call('GET', '/api/me')).b.premium.kind, 'owner', 'Premium comes along'); assert.ok(JSON.stringify((await pc.call('POST', '/api/sync', { hello: true, since: 0, tag: '' })).b).includes('sv08-001|normal')); assert.equal((await buyer.call('GET', `/p/${me.slug}/${p2}.jpg`)).s, 200, 'photos come along');
  // deleting the collection closes the shop
  await bind.call('POST', '/api/delete', {}); assert.equal((await buyer.call('GET', '/api/shop/' + me.slug)).s, 404); assert.equal((await pc.call('GET', '/api/me')).b.account, false);
  console.log('all good');
} catch (e) { console.error(e, S.log().slice(-2500)); process.exitCode = 1; } finally { S.stop(); setTimeout(() => process.exit(), 300); }
