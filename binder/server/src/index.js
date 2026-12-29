import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import Core from '../../site/core.js';
import JA from '../../site/ja.js';

const DAY = 864e5, FRESH = 20 * 36e5, PART = 40, MAX_ENTRIES = 60000;
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
class Refused extends Error { constructor(status, why) { super(why); this.status = status; } }
const reply = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (n, abc = ABC) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % 32]).join('');
const cookie = (value, age) => `__Host-binderful=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;

// ---- card data: TCGdex, kept for most of a day so a whole set opens fast ----
async function cached(env, key, make) {
  const row = await env.DB.prepare('SELECT v, t FROM cache WHERE k = ?').bind(key).first();
  if (row && Date.now() - row.t < FRESH) return row.v;
  try {
    const v = JSON.stringify(await make());
    await env.DB.prepare('INSERT INTO cache (k, v, t) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET v = ?2, t = ?3').bind(key, v, Date.now()).run();
    return v;
  } catch (e) {
    if (row) return row.v; // the source is down: yesterday's cards are better than none
    throw e instanceof Refused ? e : new Refused(502, 'cards-unreachable');
  }
}
async function dex(env, path, lang = 'en') {
  const r = await fetch(`${env.DEX || 'https://api.tcgdex.net/v2'}/${lang}/${path}`, { signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`tcgdex ${r.status}`);
  return r.json();
}
const lang = (id) => (JA.is(id) ? 'ja' : 'en'), own = (id) => encodeURIComponent(JA.bare(id));
// The Japanese sets come from one list; names and dates are ours
const japanese = (env) => cached(env, 'sets:ja', async () => { const s = JA.sets(await dex(env, 'sets', 'ja')); if (!s.length) throw new Error('no sets'); return s; });
const allSets = (env) => cached(env, 'sets', async () => {
  const series = (await dex(env, 'series')).filter((s) => s.id !== 'tcgp');
  const full = await Promise.all(series.map((s) => dex(env, `series/${encodeURIComponent(s.id)}`)));
  const out = full.flatMap((s) => (s?.sets || []).filter((x) => Core.isReal(x.id)).map((x) => ({ id: x.id, name: x.name, serie: s.name, logo: x.logo || '', symbol: x.symbol || '', date: x.releaseDate || s.releaseDate || '', official: x.cardCount?.official || 0, total: x.cardCount?.total || 0 })));
  if (!out.length) throw new Error('no sets');
  return out;
});
const setCards = (env, id) => cached(env, `list2:${id}`, async () => {
  const ja = JA.is(id), s = (await dex(env, `sets/${own(id)}`, lang(id))) || (ja && JA.bareSet(id));
  if (!s) throw new Refused(404, 'no-set');
  // No list of cards yet: numbered pockets, with the numbers the cards will have
  if (ja && !s.cards.length) s.cards = JA.numbered(JA.bare(id), s.cardCount?.official || 0);
  return { id, name: ja ? JA.setName(id, s.name) : s.name, date: s.releaseDate || '', logo: s.logo || '', symbol: s.symbol || '', official: s.cardCount?.official || 0, ids: s.cards.map((x) => (ja ? JA.card(x) : x)).map((c) => [c.id, c.name, c.localId, c.image || '', ...(c.jp ? [c.jp] : [])]) };
});
const part = (env, id, n) => cached(env, `part3:${id}:${n}`, async () => {
  const { ids } = JSON.parse(await setCards(env, id)), mine = ids.slice(n * PART, (n + 1) * PART);
  if (!mine.length) throw new Refused(404, 'no-part');
  const cards = await Promise.all(mine.map(async ([cid, name]) => { if (/^#\d+$/.test(name)) return null; const c = await dex(env, `cards/${own(cid)}`, lang(cid)); return c && JA.is(cid) ? JA.card(c) : c; }));
  // A card the source lists but cannot show in full still gets its pocket
  return cards.map((c, i) => Core.trim(c || { id: mine[i][0], name: mine[i][1], localId: mine[i][2], image: mine[i][3], jp: mine[i][4] }));
});

// ---- who is this ----
async function session(request, env) {
  const token = (request.headers.get('cookie') || '').match(/(?:^|; )__Host-binderful=([\w-]{40})/)?.[1];
  if (!token) return null;
  const h = await hash(token), row = await env.DB.prepare('SELECT account FROM sessions WHERE hash = ?').bind(h).first();
  return row && { account: row.account, hash: h };
}
async function open(env, account) {
  const token = random(40);
  await env.DB.prepare('INSERT INTO sessions (hash, account, created) VALUES (?, ?, ?)').bind(await hash(token), account, Date.now()).run();
  return { 'set-cookie': cookie(token, 34560000) };
}
async function newAccount(env) {
  const id = random(24);
  await env.DB.prepare('INSERT INTO accounts (id, created) VALUES (?, ?)').bind(id, Date.now()).run();
  return id;
}
const hasGoogle = (env, account) => env.DB.prepare('SELECT 1 AS x FROM logins WHERE account = ?').bind(account).first().then(Boolean);
const box = (env, account) => env.BINDER.get(env.BINDER.idFromName(account));
// The sign-in lives in the server of Clever Hour. An older one does not know this question yet: then the button stays away.
let ready = { t: 0, v: false };
async function googleReady(env) {
  if (Date.now() - ready.t > (ready.v ? 36e5 : 6e4)) {
    const v = await fetch(env.LOGIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"app":"binderful"}' }).then((r) => r.status === 422, () => false);
    ready = { t: Date.now(), v };
  }
  return ready.v;
}
// A device leaves an account without a Google login for one that has it: its other devices come along
async function moveInto(env, from, into) {
  if (!from || from === into || (await hasGoogle(env, from))) return;
  const items = await box(env, from).everything();
  for (let i = 0; i < items.length; i += 2000) await box(env, into).put(items.slice(i, i + 2000));
  await env.DB.batch([
    env.DB.prepare('UPDATE sessions SET account = ?2 WHERE account = ?1').bind(from, into),
    env.DB.prepare('DELETE FROM links WHERE account = ?').bind(from),
    env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(from),
    // Cardstand knows this collection by its old number
    env.DB.prepare('UPDATE moved SET account = ?2 WHERE account = ?1').bind(from, into),
    env.DB.prepare('INSERT INTO moved (old, account) VALUES (?1, ?2) ON CONFLICT DO UPDATE SET account = ?2').bind(from, into),
  ]);
  await box(env, from).close(true);
}

const useCode = async (env, code) => code.length === 8 && env.DB.prepare('DELETE FROM links WHERE hash = ? AND until > ? RETURNING account').bind(await hash('link:' + code), Date.now()).first();
// Set data as text, or null when there is no such set
async function setData(env, id, n) {
  if (!Core.isReal(id) || !JSON.parse(await (JA.is(id) ? japanese : allSets)(env)).some((s) => s.id === id)) throw new Refused(404, 'no-set');
  return n === undefined ? setCards(env, id) : part(env, id, +n);
}

async function api(request, env, url) {
  const path = `${request.method} ${url.pathname}`, ip = request.headers.get('cf-connecting-ip') || 'local';
  const limit = async (l) => { if (l && !env.DEX && !(await l.limit({ key: ip })).success) throw new Refused(429, 'slow-down'); };
  if (path === 'GET /api/health') return reply({ ok: true });
  await limit(env.READ_LIMIT);
  const raw = (v) => new Response(v, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });
  if (path === 'GET /api/sets') return raw(url.searchParams.get('of') === 'ja' ? await japanese(env) : await allSets(env));
  const set = request.method === 'GET' && url.pathname.match(/^\/api\/set\/([A-Za-z0-9.-]{1,24})(?:\/(\d{1,2}))?$/);
  if (set) {
    return raw(await setData(env, set[1], set[2]));
  }

  const same = request.headers.get('origin') === url.origin;
  const me = await session(request, env);
  if (path === 'GET /api/me') return reply({ account: !!me, google: !!me && await hasGoogle(env, me.account), ready: await googleReady(env) });
  if (path === 'GET /api/live') {
    if (!same || request.headers.get('upgrade') !== 'websocket') throw new Refused(400, 'bad-request');
    if (!me) throw new Refused(401, 'signed-out');
    const to = new Request('https://binder/live', request); to.headers.set('x-tag', (await hash('tag:' + me.account)).slice(0, 12));
    return box(env, me.account).fetch(to);
  }
  if (request.method !== 'POST' || !same) throw new Refused(404, 'not-found');
  // The live line by plain requests, for networks that stop it
  if (path === 'POST /api/sync') {
    if (!me) throw new Refused(401, 'signed-out');
    const m = await request.text().then((t) => (t.length > 1e6 ? null : JSON.parse(t))).catch(() => null);
    if (!m || typeof m !== 'object') throw new Refused(400, 'bad-request');
    return reply(await box(env, me.account).answer(m, (await hash('tag:' + me.account)).slice(0, 12)));
  }
  await limit(env.DOOR_LIMIT);
  const body = await request.text().then((t) => (t.length > 2000 ? null : JSON.parse(t || '{}'))).catch(() => null);
  if (!body || typeof body !== 'object') throw new Refused(400, 'bad-request');

  if (path === 'POST /api/login/google') {
    const r = await fetch(env.LOGIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket: body.ticket, verifier: body.verifier, app: 'binderful' }) });
    const { subject } = r.ok ? await r.json() : {};
    if (!/^[0-9a-f]{64}$/.test(subject || '')) throw new Refused(422, 'bad-ticket');
    let account = (await env.DB.prepare('SELECT account FROM logins WHERE subject = ?').bind(subject).first())?.account;
    if (account) await moveInto(env, me?.account, account);
    else {
      account = me && !(await hasGoogle(env, me.account)) ? me.account : await newAccount(env);
      await env.DB.prepare('INSERT INTO logins (subject, account) VALUES (?, ?)').bind(subject, account).run();
    }
    if (me) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run();
    return reply({ ok: true }, 200, await open(env, account));
  }
  if (path === 'POST /api/link') {
    const account = me?.account || (await newAccount(env)), code = random(8), until = Date.now() + 6e5;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM links WHERE until < ? OR account = ?').bind(Date.now(), account),
      env.DB.prepare('INSERT INTO links (hash, account, until) VALUES (?, ?, ?)').bind(await hash('link:' + code), account, until),
    ]);
    return reply({ code, until }, 200, me ? {} : await open(env, account));
  }
  if (path === 'POST /api/join') {
    const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    // One use: taking the code and removing it is one step
    const row = await useCode(env, code);
    if (!row) throw new Refused(422, 'bad-code');
    await moveInto(env, me?.account, row.account);
    if (me) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run();
    return reply({ ok: true }, 200, await open(env, row.account));
  }
  if (!me) throw new Refused(401, 'signed-out');
  if (path === 'POST /api/logout') {
    await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run();
    return reply({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }
  if (path === 'POST /api/delete') {
    await env.DB.batch(['sessions', 'logins', 'links', 'moved'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(me.account)).concat(env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(me.account)));
    await box(env, me.account).close(true);
    return reply({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }
  throw new Refused(404, 'not-found');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    try { return await api(request, env, url); }
    catch (e) {
      if (e instanceof Refused) return reply({ error: e.message }, e.status);
      console.error(e); return reply({ error: 'oops' }, 500);
    }
  },
};

// The door for Cardstand, the sister app that sells. Only our own Workers can reach it, never the internet
export class Sister extends WorkerEntrypoint {
  async claim(code) { return (await useCode(this.env, String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')))?.account || null; }
  // The number of this collection today, or null when its owner deleted it
  async who(account) {
    const to = (await this.env.DB.prepare('SELECT account FROM moved WHERE old = ?').bind(account).first())?.account || account;
    return (await this.env.DB.prepare('SELECT id FROM accounts WHERE id = ?').bind(to).first())?.id || null;
  }
  collection(account) { return box(this.env, account).cards(); }
  vaults(account) { return box(this.env, account).vaults(); }
  sell(account, id, on) { return box(this.env, account).sell(String(id), !!on); }
  // Sold: out of the binder, on every device at once. A negative number puts it back
  take(account, key, n) { return box(this.env, account).take(key, n); }
  async data(path) {
    try { const m = path.match(/^\/api\/set\/([A-Za-z0-9.-]{1,24})(?:\/(\d{1,2}))?$/); return { v: path === '/api/sets' ? await allSets(this.env) : path === '/api/sets?of=ja' ? await japanese(this.env) : m ? await setData(this.env, m[1], m[2]) : null }; }
    catch (e) { if (e instanceof Refused) return { status: e.status, error: e.message }; throw e; }
  }
}

// One per account: holds the collection and tells every open device about a change at once
export class Binder extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, t INTEGER NOT NULL, n INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS kv_n ON kv (n);');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  good(e) { return Core.goodEntry(e); }
  entries(like) { return this.sql.exec('SELECT k, v, t FROM kv WHERE k LIKE ? AND v != ?', like, 'null').toArray().map((r) => [r.k.slice(2), JSON.parse(r.v), r.t]); }
  value(k) { const r = this.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  write(entries) { const now = Date.now(); this.put(Object.entries(entries).map(([k, v]) => { const old = this.sql.exec('SELECT v, t FROM kv WHERE k = ?', k).toArray()[0]; return (old ? old.v === JSON.stringify(v) : v === null) ? null : [k, v, Math.max(now, (old?.t || 0) + 1)]; }).filter(Boolean)); }
  // The vaults, for Cardstand: their names, how many cards lie in them and whether they are for sale
  vaults() {
    const list = this.entries('v:%').map(([id, v]) => [id, v]), main = this.value('s:main'), ids = Core.idsOf(list), sell = Core.selling(list, main), n = {}, parts = new Map(this.entries('p:%').map(([k, v]) => [k, v]));
    for (const [k, total] of this.entries('c:%')) for (const [id, x] of Object.entries(Core.spread(total, ids, (v) => parts.get(`${v}:${k}`)))) n[id] = (n[id] || 0) + x;
    return [['main', [Array.isArray(main) ? main[0] : '']], ...list].map(([id, v]) => ({ id, name: v[0], cards: n[id] || 0, sell: sell.includes(id) }));
  }
  sell(id, on) {
    if (id === 'main') { const m = this.value('s:main'); this.write({ 's:main': [Array.isArray(m) ? m[0] : '', on ? 1 : 0] }); } else { const v = this.value('v:' + id); if (!v) return false; const main = this.value('s:main'), was = this.vaults()[0].sell; this.write({ ['v:' + id]: [v[0], on ? 1 : 0, v[2] || 0], ...(!Array.isArray(main) || main[1] == null ? { 's:main': [Array.isArray(main) ? main[0] : '', was ? 1 : 0] } : {}) }); }
    return true;
  }
  // The cards that may be sold: only those in the vaults chosen for that
  cards() {
    const list = this.entries('v:%').map(([id, v]) => [id, v]), all = this.entries('c:%'); if (!list.length && this.value('s:main')?.[1] !== 0) return all;
    const ids = Core.idsOf(list), sell = Core.selling(list, this.value('s:main')), parts = new Map(this.entries('p:%').map(([k, v]) => [k, v]));
    return all.map(([k, total, t]) => { const s = Core.spread(total, ids, (v) => parts.get(`${v}:${k}`)); return [k, sell.reduce((n, id) => n + s[id], 0), t]; }).filter((x) => x[1]);
  }
  // Sold: out of the vaults that sell. A negative number puts it back where it came from
  take(key, n) {
    this.sql.exec('CREATE TABLE IF NOT EXISTS sold (n INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL, vault TEXT NOT NULL)');
    const list = this.entries('v:%').map(([id, v]) => [id, v]), ids = Core.idsOf(list), sell = Core.selling(list, this.value('s:main')), at = Core.spreadOf((k) => this.value(k), ids, key), was = { ...at };
    for (let i = 0; i < Math.min(999, Math.abs(n)); i++) {
      if (n > 0) { const id = sell.find((x) => at[x] > 0); if (!id) break; at[id]--; this.sql.exec('INSERT INTO sold (k, vault) VALUES (?, ?)', key, id); }
      else { const last = this.sql.exec('SELECT n, vault FROM sold WHERE k = ? ORDER BY n DESC LIMIT 1', key).toArray()[0]; if (last) this.sql.exec('DELETE FROM sold WHERE n = ?', last.n); const id = last && last.vault in at ? last.vault : sell[0] || 'main'; at[id]++; }
    }
    if (JSON.stringify(was) !== JSON.stringify(at)) this.write(Core.lay(ids, key, at));
    return sell.reduce((x, id) => x + at[id], 0);
  }
  last() { return this.sql.exec('SELECT COALESCE(MAX(n), 0) AS n FROM kv').one().n; }
  everything() { return this.sql.exec('SELECT k, v, t FROM kv').toArray().map((r) => [r.k, JSON.parse(r.v), r.t]); }
  // Returns what won, and what the sender has to take over because this side was newer
  put(items, from) {
    const now = Date.now(), won = [], fix = [];
    let n = this.last(), size = this.sql.exec('SELECT COUNT(*) AS c FROM kv').one().c;
    this.ctx.storage.transactionSync(() => {
      for (const e of items) {
        if (!this.good(e)) continue;
        const [k, v] = e, t = Math.min(e[2], now + 60000); // a clock that runs ahead must not win forever
        const old = this.sql.exec('SELECT v, t FROM kv WHERE k = ?', k).toArray()[0];
        if (old && !Core.newer(v, t, [JSON.parse(old.v), old.t])) { if (old.t !== t || old.v !== JSON.stringify(v)) fix.push([k, JSON.parse(old.v), old.t]); continue; }
        if (!old && ++size > MAX_ENTRIES) break;
        this.sql.exec('INSERT INTO kv (k, v, t, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET v = ?2, t = ?3, n = ?4', k, JSON.stringify(v), t, ++n);
        won.push([k, v, t]);
        if (t !== e[2]) fix.push([k, v, t]); // the sender takes over the corrected moment, or it would ignore newer changes
      }
    });
    if (won.length) this.tell({ items: won, n }, from);
    return { fix, n };
  }
  tell(message, except) { const m = JSON.stringify(message); for (const ws of this.ctx.getWebSockets()) if (ws !== except) try { ws.send(m); } catch { /* just left */ } }
  devices(gone) { return this.ctx.getWebSockets().filter((w) => w !== gone && w.readyState === 1).length; }
  async close(wipe) {
    for (const ws of this.ctx.getWebSockets()) try { ws.close(4001, 'moved'); } catch { /* gone */ }
    if (wipe) this.sql.exec('DELETE FROM kv; DROP TABLE IF EXISTS sold;');
  }
  async fetch(request) {
    const [client, server] = Object.values(new WebSocketPair());
    if (this.ctx.getWebSockets().length >= 20) return new Response('Too many devices', { status: 429 });
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(request.headers.get('x-tag'));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, data) {
    let m; try { m = JSON.parse(data); } catch { return; }
    for (const x of this.answer(m, ws.deserializeAttachment(), ws)) ws.send(JSON.stringify(x));
    if (m?.hello) this.tell({ devices: this.devices() });
  }
  answer(m, tag, ws) {
    const out = [];
    if (m?.hello) {
      const since = m.tag === tag && Number.isSafeInteger(m.since) ? m.since : 0;
      const rows = this.sql.exec('SELECT k, v, t, n FROM kv WHERE n > ? ORDER BY n', since).toArray();
      // "fresh" tells a device that comes from somewhere else to send everything it has
      out.push({ welcome: true, tag, fresh: m.tag !== tag, n: since });
      for (let i = 0; i < rows.length; i += 2000) { const some = rows.slice(i, i + 2000); out.push({ items: some.map((r) => [r.k, JSON.parse(r.v), r.t]), n: some[some.length - 1].n, old: true }); }
      out.push({ ready: true });
    } else if (Array.isArray(m?.put) && m.put.length <= 2000) {
      const { fix, n } = this.put(m.put, ws);
      out.push({ ack: m.id, fix, n });
    }
    return out;
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed */ } this.tell({ devices: this.devices(ws) }, ws); }
}
