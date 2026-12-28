// The online lists. The site itself is served as static files and never passes through here.
import Lib from '../../site/lib.js';

const TCG = 'https://api.tcgdex.net/v2/en/', HALF_DAY = 432e5, MAX_BODY = 200_000;
const KEY = /^[0-9A-HJKMNP-TV-Z]{20}$/, ID = /^[0-9A-HJKMNP-TV-Z]{12}$/, CARD = /^[A-Za-z0-9.]+(-[A-Za-z0-9.!?]+)+$/;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const no = (status, error) => json({ error }, status);
const hex = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function read(request) {
  if (!(request.headers.get('content-type') || '').startsWith('application/json') || +(request.headers.get('content-length') || 0) > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try { const b = JSON.parse(text); return b && typeof b === 'object' ? b : null; } catch { return null; }
}

// ---- the owner: whoever has the code ----
async function mine(request, env, allowed) {
  const key = request.headers.get('x-key') || '';
  if (!KEY.test(key)) return no(400, 'code');
  const id = await Lib.publicId(key), owner = await hex('owner:' + key);
  const row = await env.DB.prepare('SELECT owner, data, lang, rev FROM lists WHERE id = ?').bind(id).first();
  if (row && row.owner !== owner) return no(403, 'code');
  const current = () => ({ rev: row.rev, list: JSON.parse(row.data), lang: row.lang });

  if (request.method === 'GET') return row ? json(current()) : no(404, 'none');
  if (!(await allowed('WRITE_LIMIT'))) return no(429, 'slow');
  if (request.method === 'DELETE') {
    await env.DB.batch([env.DB.prepare('DELETE FROM lists WHERE id = ?').bind(id), env.DB.prepare('DELETE FROM bought WHERE list = ?').bind(id)]);
    return json({ ok: true });
  }
  if (request.method !== 'PUT') return no(405, 'method');
  const body = await read(request);
  if (!body) return no(400, 'body');
  const data = JSON.stringify(Lib.cleanList(body.list)), lang = body.lang === 'nl' ? 'nl' : 'en', now = Date.now();
  if (!row) {
    if (!(await allowed('NEW_LIMIT'))) return no(429, 'slow');
    const made = await env.DB.prepare('INSERT OR IGNORE INTO lists (id, owner, data, lang, rev, created, updated) VALUES (?, ?, ?, ?, 1, ?, ?)').bind(id, owner, data, lang, now, now).run();
    return made.meta.changes ? json({ rev: 1 }) : no(503, 'again');
  }
  if (row.rev !== body.rev) return json(current(), 409);
  if (row.data === data && row.lang === lang) return json({ rev: row.rev });
  const done = await env.DB.prepare('UPDATE lists SET data = ?, lang = ?, rev = rev + 1, updated = ? WHERE id = ? AND rev = ?').bind(data, lang, now, id, body.rev).run();
  return done.meta.changes ? json({ rev: body.rev + 1 }) : no(503, 'again');
}

// ---- the buyers: whoever has the link ----
async function shared(request, env, id, action, allowed) {
  const row = await env.DB.prepare('SELECT data, lang, updated FROM lists WHERE id = ?').bind(id).first();
  if (!row) return no(404, 'none');
  const list = JSON.parse(row.data), keys = new Set(list.items.map((i) => i.id + '|' + i.version));
  const bought = async () => (await env.DB.prepare('SELECT item FROM bought WHERE list = ?').bind(id).all()).results.map((r) => r.item).filter((k) => keys.has(k));
  if (!action && request.method === 'GET') return json({ ...list, lang: row.lang, updated: row.updated, bought: await bought() });
  if (action !== 'bought' || request.method !== 'POST') return no(405, 'method');
  if (!(await allowed('WRITE_LIMIT'))) return no(429, 'slow');
  const body = await read(request);
  if (!body || !keys.has(body.item)) return no(400, 'item');
  await (body.on ? env.DB.prepare('INSERT OR IGNORE INTO bought (list, item, at) VALUES (?, ?, ?)').bind(id, body.item, Date.now()) : env.DB.prepare('DELETE FROM bought WHERE list = ? AND item = ?').bind(id, body.item)).run();
  return json({ bought: await bought() });
}

// ---- card data, kept half a day so thousands of visitors hardly touch TCGdex ----
async function fromTCG(path) {
  const r = await fetch(TCG + path, { headers: { 'user-agent': 'Chaselist (Mister Pickle Studios)' }, signal: AbortSignal.timeout(8000) });
  return r.ok ? r.json() : null;
}
const keep = (env, key, body, at) => env.DB.prepare('INSERT INTO cache (key, body, at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET body = excluded.body, at = excluded.at').bind(key, body, at);

async function cards(env, ctx, ids) {
  const out = {}, now = Date.now(), save = [];
  const { results } = await env.DB.prepare(`SELECT key, body, at FROM cache WHERE key IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  results.forEach((r) => { out[r.key] = { at: r.at, card: JSON.parse(r.body) }; });
  // A few at a time; the visitor's browser asks TCGdex itself for whatever is not in the answer
  await Promise.all(ids.filter((id) => !out[id] || now - out[id].at > HALF_DAY).slice(0, 20).map(async (id) => {
    try {
      const c = await fromTCG('cards/' + encodeURIComponent(id));
      if (c?.id !== id) return;
      const card = Lib.trimCard(c); out[id] = { at: now, card }; save.push(keep(env, id, JSON.stringify(card), now));
    } catch { /* the older copy, if any, stays */ }
  }));
  if (save.length) ctx.waitUntil(env.DB.batch(save).catch(() => {}));
  return json({ cards: out });
}

async function sets(env, ctx) {
  const row = await env.DB.prepare("SELECT body, at FROM cache WHERE key = 'sets'").first();
  if (row && Date.now() - row.at < HALF_DAY) return json(JSON.parse(row.body));
  const all = await fromTCG('sets').catch(() => null);
  if (!Array.isArray(all)) return row ? json(JSON.parse(row.body)) : no(502, 'source');
  const small = all.map((s) => ({ id: s.id, name: s.name, cardCount: { official: s.cardCount?.official } }));
  ctx.waitUntil(keep(env, 'sets', JSON.stringify(small), Date.now()).run().catch(() => {}));
  return json(small);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname, ip = request.headers.get('cf-connecting-ip') || 'local';
    if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });
    const allowed = async (name) => !env[name] || (await env[name].limit({ key: ip })).success;
    try {
      if (path === '/api/health') return json({ ok: true });
      if (!(await allowed('READ_LIMIT'))) return no(429, 'slow');
      if (path === '/api/mine') return await mine(request, env, allowed);
      const m = path.match(/^\/api\/list\/([^/]+)(?:\/(bought))?$/);
      if (m) return ID.test(m[1]) ? await shared(request, env, m[1], m[2], allowed) : no(404, 'none');
      if (request.method !== 'GET') return no(405, 'method');
      if (path === '/api/sets') return await sets(env, ctx);
      if (path === '/api/cards') {
        const ids = [...new Set((url.searchParams.get('ids') || '').split(','))].filter((x) => x.length < 40 && CARD.test(x)).slice(0, 60);
        return ids.length ? await cards(env, ctx, ids) : no(400, 'ids');
      }
      return no(404, 'path');
    } catch (e) {
      console.error(e);
      return no(503, 'server');
    }
  },
};
