// Starts Binderful and Cardstand on this computer, joined the way they are online.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
export async function start(port = 8795) {
  const here = new URL('..', import.meta.url).pathname, back = process.cwd(); process.chdir(here + '../../binder/server');
  const { start: binder } = await import('../../../binder/server/test/run.mjs'), B = await binder(port + 1); process.chdir(back);
  const dir = mkdtempSync('/tmp/cardstand-'), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  execFileSync('node', ['../build.mjs'], { cwd: here });
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: here, env, stdio: 'pipe' });
  const server = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--inspector-port', '0', '--persist-to', dir, '--var', 'TEST:1'], { cwd: here, env, stdio: 'pipe', detached: true });
  let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
  const base = `http://localhost:${port}`, stop = () => { try { process.kill(-server.pid); } catch { /* stopped */ } B.stop(); };
  for (let i = 0; ; i++) { if (await fetch(base + '/api/sets').then((r) => r.ok, () => false)) break; if (i > 80) { stop(); throw new Error('no start\n' + log + B.log()); } await new Promise((r) => setTimeout(r, 500)); }
  return { base, binderful: B.base, stop, log: () => log + B.log() };
}
if (process.argv[2] === 'stay') { const s = await start(+process.argv[3] || 8795); console.log('ready', s.base, s.binderful); process.on('SIGTERM', () => { s.stop(); process.exit(); }); }
