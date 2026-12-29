// After going online: a collection made in Binderful shows up in Cardstand, and selling asks for Premium. Leaves nothing behind.
import assert from 'node:assert/strict';
const [, , base, binderful] = process.argv;
const device = (at) => ({ jar: '', async call(method, path, body) { const r = await fetch(at + path, { method, headers: { ...(this.jar && { cookie: this.jar }), origin: at, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); const c = r.headers.get('set-cookie'); if (c) this.jar = c.split(';')[0]; return { s: r.status, b: await r.json().catch(() => null) }; } });
const b = device(binderful), s = device(base), k = 'sv03.5-001|normal';
try {
  const { b: { code } } = await b.call('POST', '/api/link', {}); await b.call('POST', '/api/sync', { id: 1, put: [['c:' + k, 3, Date.now()]] });
  assert.equal((await s.call('POST', '/api/connect', { code })).s, 200); assert.deepEqual((await s.call('GET', '/api/collection')).b.items.map((x) => x.slice(0, 2)), [[k, 3]]);
  for (const [path, body] of [['/api/ads', { items: [] }], ['/api/sold', { key: k, n: 1 }]]) assert.equal((await s.call('POST', path, body)).s, 402, path + ' is for Premium'); assert.equal((await s.call('POST', '/api/premium', { code: 'PICKLE-NOT-A-CODE' })).s, 422); assert.ok((await s.call('GET', '/api/sets')).b.length > 100);
  console.log('::notice::Cardstand and Binderful work together');
} catch (e) { console.log(`::error::${e.message}`); process.exitCode = 1; } finally { await s.call('POST', '/api/delete', {}); await b.call('POST', '/api/delete', {}); }
