// After going online: two devices link up and see each other's change, on the real address. Leaves nothing behind.
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
const base = process.argv[2], t0 = Date.now();
const device = () => ({ jar: '', async call(method, path, body) { const r = await fetch(base + path, { method, headers: { ...(this.jar && { cookie: this.jar }), origin: base, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); const c = r.headers.get('set-cookie'); if (c) this.jar = c.split(';')[0]; return { s: r.status, b: await r.json().catch(() => null) }; },
  live() { return new Promise((ok, no) => { const ws = new WebSocket(base.replace('http', 'ws') + '/api/live', { headers: { cookie: this.jar, origin: base } }), got = []; ws.on('message', (m) => { m = JSON.parse(m); got.push(m); if (m.ready) ok({ ws, got }); }); ws.on('open', () => ws.send('{"hello":true,"tag":"","since":0}')); ws.on('error', no); ws.on('unexpected-response', (_, r) => { let t = ''; r.on('data', (d) => { t += d; }).on('end', () => no(new Error(`live: ${r.statusCode} ${t.slice(0, 300)}`))); }); setTimeout(() => no(new Error('live: silence')), 20000); }); } });
try {
  const me = await device().call('GET', '/api/me'); console.log('::notice::Google sign-in ready: ' + me.b.ready);
  const bin = await fetch(base + '/cards.bin'); console.log(`::notice::card list for the scanner: ${bin.status} ${bin.headers.get('content-type')} ${(await bin.arrayBuffer()).byteLength}`);
  const pc = device(), phone = device(), { b: { code } } = await pc.call('POST', '/api/link', {}); assert.equal((await phone.call('POST', '/api/join', { code })).s, 200);
  const a = await pc.live(), b = await phone.live(), t = Date.now(); b.ws.send(JSON.stringify({ id: 1, put: [['c:sv03.5-001|normal', 1, t]] }));
  while (!a.got.some((m) => m.items?.[0][0] === 'c:sv03.5-001|normal')) { if (Date.now() - t > 10000) throw new Error('the change never came'); await new Promise((r) => setTimeout(r, 5)); }
  console.log(`::notice::A card ticked on one device shows on the other after ${Date.now() - t} ms`);
  assert.equal((await pc.call('POST', '/api/delete', {})).s, 200); process.exit(0);
} catch (e) { console.log(`::error::${e.message} (after ${Date.now() - t0} ms)`); process.exit(1); }
