// Starts the real server on this computer with an empty database and checks the rules.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const Lib = createRequire(import.meta.url)('../../site/lib.js');
const dir = mkdtempSync('/tmp/chaselist-'), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { env, stdio: 'pipe' });
const login = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }).on('end', () => { const { ticket, verifier, app } = JSON.parse(b), ok = verifier === 'v' && app === 'chaselist' && /^[0-9a-f]$/.test(ticket || ''); r.writeHead(ok ? 200 : 422); r.end(ok ? JSON.stringify({ subject: ticket.repeat(64) }) : '{}'); }); });
await new Promise((r) => login.listen(0, '127.0.0.1', r));
const server = spawn('npx', ['wrangler', 'dev', '--port', '8788', '--persist-to', dir, '--var', `LOGIN_URL:http://127.0.0.1:${login.address().port}/`], { env, stdio: 'pipe', detached: true });
const base = 'http://127.0.0.1:8788', stop = () => { login.close(); try { process.kill(-server.pid); } catch {} };
try {
  for (let i = 0; ; i++) { if (await fetch(base + '/api/health').then((r) => r.ok, () => false)) break; if (i > 80) throw new Error('no start'); await new Promise((r) => setTimeout(r, 500)); }
  const call = async (method, path, { key, body, raw } = {}) => { const r = await fetch(base + path, { method, headers: { ...(key && { 'x-key': key }), ...((body || raw) && { 'content-type': 'application/json' }) }, body: raw ?? (body && JSON.stringify(body)) }); return { s: r.status, b: await r.json().catch(() => null) }; };
  const key = Lib.newKey(), id = await Lib.publicId(key), list = { name: 'Zoë', items: [{ id: 'base1-4', version: 'holo', note: 'x' }, { id: 'sv03.5-199', version: '', note: '' }] };
  assert.equal((await call('GET', '/api/mine', { key })).s, 404);
  assert.equal((await call('PUT', '/api/mine', { key: 'short', body: { rev: 0, list } })).s, 400);
  assert.deepEqual(await call('PUT', '/api/mine', { key, body: { rev: 0, lang: 'nl', list } }), { s: 200, b: { rev: 1 } });
  assert.deepEqual((await call('GET', '/api/mine', { key })).b, { rev: 1, list, lang: 'nl' });
  assert.deepEqual((await call('PUT', '/api/mine', { key, body: { rev: 1, lang: 'nl', list } })).b, { rev: 1 }, 'the same list writes nothing');
  assert.equal((await call('PUT', '/api/mine', { key, body: { rev: 1, lang: 'nl', list: { ...list, name: 'B' } } })).b.rev, 2);
  const old = await call('PUT', '/api/mine', { key, body: { rev: 1, lang: 'nl', list } });
  assert.equal(old.s, 409); assert.equal(old.b.list.name, 'B');
  // the link shows the list, never the code, and cannot change it
  const pub = await call('GET', '/api/list/' + id);
  assert.equal(pub.b.items.length, 2); assert.deepEqual(pub.b.bought, []); assert.ok(!JSON.stringify(pub.b).includes(key)); assert.ok(!('owner' in pub.b));
  assert.equal((await call('PUT', '/api/list/' + id, { body: { rev: 2, list } })).s, 405);
  assert.equal((await call('GET', '/api/list/000000000000')).s, 404); assert.equal((await call('GET', "/api/list/x'--")).s, 404);
  // ticks are shared, only for cards on the list, and leave with the card
  assert.deepEqual((await call('POST', `/api/list/${id}/bought`, { body: { item: 'base1-4|holo', on: true } })).b.bought, ['base1-4|holo']);
  assert.equal((await call('POST', `/api/list/${id}/bought`, { body: { item: 'other', on: true } })).s, 400);
  assert.ok(!('bought' in (await call('GET', '/api/mine', { key })).b), 'the owner is not told');
  assert.deepEqual((await call('POST', `/api/list/${id}/bought`, { body: { item: 'base1-4|holo', on: false } })).b.bought, []);
  await call('POST', `/api/list/${id}/bought`, { body: { item: 'base1-4|holo', on: true } });
  await call('PUT', '/api/mine', { key, body: { rev: 2, lang: 'nl', list: { name: 'B', items: [list.items[1]] } } });
  assert.deepEqual((await call('GET', '/api/list/' + id)).b.bought, []);
  // nonsense
  assert.equal((await call('PUT', '/api/mine', { key, raw: '{' })).s, 400);
  assert.equal((await call('PUT', '/api/mine', { key, raw: JSON.stringify({ rev: 3, list: { name: 'x'.repeat(300000) } }) })).s, 400);
  assert.equal((await call('GET', '/api/cards?ids=../x')).s, 400); assert.equal((await call('GET', '/api/nope')).s, 404);
  // Google: the first device brings its code, the next one gets it back
  const sign = (ticket, k, verifier = 'v', origin = base) => fetch(base + '/api/google', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ ticket, verifier, key: k }) }).then(async (r) => ({ s: r.status, b: await r.json() }));
  assert.deepEqual((await call('GET', '/api/google')).b, { ready: true });
  assert.deepEqual((await sign('a', key)).b, { known: false, key }); assert.deepEqual((await sign('a', Lib.newKey())).b, { known: true, key }, 'a new phone finds the list');
  assert.equal((await sign('a', key, 'x')).s, 422); assert.equal((await sign('a', key, 'v', 'https://evil.example')).s, 403);
  const other = Lib.newKey(); assert.equal((await sign('b', other)).b.key, other, 'somebody else gets their own');
  // delete
  assert.equal((await call('DELETE', '/api/mine', { key })).s, 200); assert.equal((await call('GET', '/api/list/' + id)).s, 404);
  const fresh = Lib.newKey(); assert.deepEqual((await sign('a', fresh)).b, { known: false, key: fresh }, 'deleting forgets the login too');
  // the site itself, with its safety headers
  const page = await fetch(base + '/'); assert.ok((await page.text()).includes('Chaselist')); assert.match(page.headers.get('content-security-policy') || '', /default-src 'self'/);
  // brake
  let slow = 0; for (let i = 0; i < 15; i++) if ((await call('PUT', '/api/mine', { key: Lib.newKey(), body: { rev: 0, list } })).s === 429) slow++;
  assert.ok(slow >= 3, 'new lists are slowed down: ' + slow);
  console.log('server ok');
} catch (e) { console.error(e); process.exitCode = 1; } finally { stop(); }
