// Starts the real server on this computer, with a made-up card source and a made-up Google.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
export async function start(port = 8791) {
  const dir = mkdtempSync('/tmp/binderful-'), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
  const hits = {}, state = { down: false };
  const names = ['Bulbasaur', 'Ivysaur', 'Venusaur', 'Charmander', 'Charmeleon', 'Charizard', 'Squirtle', 'Wartortle', 'Blastoise', 'Caterpie'];
  const JN = ['フシギソウ', 'フシギバナex', 'ヒトカゲ', 'リザード', 'リザードンex', 'ゼニガメ', 'カメール', 'カメックスex', 'キャタピー', 'フシギダネ'];
  const card = (i) => {
    const l = String(i).padStart(3, '0'), rare = i > 80, eur = rare ? i * 1.5 : 0.05 + (i % 9) / 10, holo = i % 5 === 0;
    const pricing = { cardmarket: { idProduct: i, trend: +eur.toFixed(2), 'trend-holo': +(eur * 2).toFixed(2) }, tcgplayer: null };
    const v = rare ? [{ type: 'holo', size: 'standard', pricing }] : [{ type: holo ? 'holo' : 'normal', size: 'standard', pricing }, { type: 'reverse', size: 'standard', pricing }];
    if (i <= 20) v.push({ type: 'reverse', foil: 'masterball', size: 'standard', pricing: { cardmarket: { idProduct: 900 + i, trend: 6, 'trend-holo': 6 } } });
    if (i % 12 === 0) v.push({ type: 'holo', foil: 'cosmos', size: 'standard' }, { type: 'normal', stamp: ['pokemon-center'], size: 'standard' });
    return { id: `sv03.5-${l}`, localId: l, name: names[i % 10], image: `https://assets.tcgdex.net/en/sv/sv03.5/${l}`, rarity: rare ? 'Special illustration rare' : 'Common', variants_detailed: v, pricing };
  };
  const all = Array.from({ length: 95 }, (_, i) => card(i + 1)), sets = [['sv03.5', '151', 95, 80], ['sv08', 'Surging Sparks', 95, 80], ['A1', 'Genetic Apex', 9, 9]];
  const dex = createServer((q, s) => {
    if (q.url === '/who') { let b = ''; q.on('data', (d) => { b += d; }).on('end', () => { const { ticket, verifier, app } = JSON.parse(b), ok = verifier === 'v' && app === 'binderful' && /^[0-9a-f]$/.test(ticket || ''); s.writeHead(ok ? 200 : 422, { 'content-type': 'application/json' }); s.end(ok ? JSON.stringify({ subject: ticket.repeat(64) }) : '{}'); }); return; }
    let p = decodeURIComponent(q.url.slice(1)); const ja = p.startsWith('ja/'); if (!ja) hits[p.slice(3)] = (hits[p.slice(3)] || 0) + 1; p = p.slice(3);
    let r = null; const m = p.match(/^cards\/(.*)-(\d+)$/);
    if (ja && p === 'sets') r = [{ id: 'SV2a', name: 'ポケモンカード151', cardCount: { total: 95, official: 80 } }, { id: 'CS1a', name: 'x', cardCount: { total: 9, official: 9 } }, { id: 'S8b', name: 'VMAXクライマックス', cardCount: { total: 95, official: 80 } }, { id: 'XY1a', name: 'コレクションX', cardCount: { total: 60, official: 60 } }];
    else if (ja && p === 'sets/XY1a') r = { id: 'XY1a', name: 'コレクションX', cardCount: { total: 60, official: 60 }, cards: [] };
    else if (ja && p === 'sets/DP2') r = null;
    else if (ja && p.startsWith('sets/')) r = { id: p.slice(5), name: 'ポケモンカード151', cardCount: { total: 95, official: 80 }, cards: all.map((c, i) => ({ id: `${p.slice(5)}-${c.localId}`, localId: c.localId, name: JN[i % 10], ...(p.endsWith('2a') && { image: `https://assets.tcgdex.net/ja/SV/SV2a/${c.localId}` }) })) };
    else if (ja && m) { const c = all[+m[2] - 1]; r = c && { ...c, id: `${m[1]}-${m[2]}`, name: JN[(+m[2] - 1) % 10], image: m[1] === 'SV2a' ? `https://assets.tcgdex.net/ja/SV/SV2a/${m[2]}` : undefined, set: { id: m[1], name: 'x' } }; }
    else if (p === 'series') r = [{ id: 'sv', name: 'Scarlet & Violet' }, { id: 'tcgp', name: 'Pocket' }];
    else if (p === 'series/sv') r = { id: 'sv', name: 'Scarlet & Violet', sets: sets.map(([id, name, total, official], i) => ({ id, name, releaseDate: `202${3 + i}-09-22`, cardCount: { total, official }, logo: `https://assets.tcgdex.net/en/sv/${id}/logo` })) };
    else if (p.startsWith('sets/')) { const x = sets.find((y) => y[0] === p.slice(5)); r = x && { id: x[0], name: x[1], releaseDate: '2023-09-22', cardCount: { total: x[2], official: x[3] }, cards: all.map((c) => ({ id: c.id.replace('sv03.5', x[0]), localId: c.localId, name: c.name, image: c.image })) }; }
    else if (m) { const c = all[+m[2] - 1]; r = c && +m[2] !== 95 ? { ...c, id: `${m[1]}-${m[2]}` } : null; }
    s.writeHead(state.down ? 500 : r ? 200 : 404, { 'content-type': 'application/json' }); s.end(JSON.stringify(r));
  });
  await new Promise((r) => dex.listen(0, '127.0.0.1', r));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { env, stdio: 'pipe' });
  const server = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--persist-to', dir, '--var', `DEX:http://127.0.0.1:${dex.address().port}`, '--var', `LOGIN_URL:http://127.0.0.1:${dex.address().port}/who`], { env, stdio: 'pipe', detached: true });
  let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
  const base = `http://localhost:${port}`, stop = () => { try { process.kill(-server.pid); } catch { /* stopped */ } dex.close(); };
  for (let i = 0; ; i++) { if (await fetch(base + '/api/health').then((r) => r.ok, () => false)) break; if (i > 80) { stop(); throw new Error('no start\n' + log); } await new Promise((r) => setTimeout(r, 500)); }
  return { base, stop, hits, state, log: () => log };
}
if (process.argv[2] === 'stay' && process.argv[1] === new URL(import.meta.url).pathname) { const s = await start(+process.argv[3] || 8791); console.log('ready', s.base); process.on('SIGTERM', () => { s.stop(); process.exit(); }); }
