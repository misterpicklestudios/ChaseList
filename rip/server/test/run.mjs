// Starts the server of Rip Room on this computer, with a pretend Google login
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
export async function start(port = 8805) {
  const here = new URL('..', import.meta.url).pathname, dir = mkdtempSync('/tmp/riproom-'), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  const who = createServer((q, s) => { let b = ''; q.on('data', (d) => { b += d; }).on('end', () => { const { ticket, verifier, app } = JSON.parse(b), ok = verifier === 'v' && app === 'riproom' && /^[0-9a-f]$/.test(ticket || ''); s.writeHead(ok ? 200 : 422, { 'content-type': 'application/json' }); s.end(ok ? JSON.stringify({ subject: ticket.repeat(64) }) : '{}'); }); }); await new Promise((r) => who.listen(0, '127.0.0.1', r));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: here, env, stdio: 'pipe' });
  const server = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--inspector-port', '0', '--persist-to', dir, '--var', 'TEST:1', '--var', `LOGIN_URL:http://127.0.0.1:${who.address().port}/who`], { cwd: here, env, stdio: 'pipe', detached: true });
  let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
  const base = `http://localhost:${port}`, stop = () => { try { process.kill(-server.pid); } catch { /* stopped */ } who.close(); };
  for (let i = 0; ; i++) { if (await fetch(base + '/api/health').then((r) => r.ok, () => false)) break; if (i > 80) { stop(); throw new Error('no start\n' + log); } await new Promise((r) => setTimeout(r, 500)); }
  return { base, stop, log: () => log };
}
if (process.argv[2] === 'stay') { const s = await start(+process.argv[3] || 8805); console.log('ready', s.base); process.on('SIGTERM', () => { s.stop(); process.exit(); }); }
