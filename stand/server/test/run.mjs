// Starts Binderful and Cardstand on this computer, joined the way they are online.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
// A pretend Gumroad. licences: { key: what it says about the purchase }, or down: no answer
export const OWNER = 'TEST-OWNER-CODE-12345', gumroad = { down: false, licences: {} };
const shop = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const f = new URLSearchParams(b), p = f.get('product_id') === 'pickle' && f.get('increment_uses_count') === 'false' && gumroad.licences[f.get('license_key')]; r.writeHead(gumroad.down ? 500 : p ? 200 : 404, { 'content-type': 'application/json' }); r.end(JSON.stringify(p ? { success: true, purchase: p } : { success: false })); }); });
export async function start(port = 8795) {
  const here = new URL('..', import.meta.url).pathname, back = process.cwd(); process.chdir(here + '../../binder/server');
  const { start: binder } = await import('../../../binder/server/test/run.mjs'), B = await binder(port + 1); process.chdir(back);
  const dir = mkdtempSync('/tmp/cardstand-'), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  execFileSync('node', ['../build.mjs'], { cwd: here });
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: here, env, stdio: 'pipe' });
  const server = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--inspector-port', '0', '--persist-to', dir, '--var', 'TEST:1', '--var', 'OWNER:a581c83c1689ec973de0b944d7a151cf915cf479f43600fff109d2aed15b670d', '--var', 'GUMROAD_PRODUCT:pickle', '--var', 'GUMROAD_URL:https://example.gumroad.com/l/pickle', '--var', `GUMROAD_API:http://localhost:${port + 5}/`], { cwd: here, env, stdio: 'pipe', detached: true });
  shop.listen(port + 5); let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
  const base = `http://localhost:${port}`, stop = () => { try { process.kill(-server.pid); } catch { /* stopped */ } B.stop(); shop.close(); };
  for (let i = 0; ; i++) { if (await fetch(base + '/api/sets').then((r) => r.ok, () => false)) break; if (i > 80) { stop(); throw new Error('no start\n' + log + B.log()); } await new Promise((r) => setTimeout(r, 500)); }
  return { base, binderful: B.base, stop, log: () => log + B.log() };
}
if (process.argv[2] === 'stay') { const s = await start(+process.argv[3] || 8795); console.log('ready', s.base, s.binderful); process.on('SIGTERM', () => { s.stop(); process.exit(); }); }
