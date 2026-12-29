// The server of Rip Room: accounts, saved games and crews. The game itself lives on the studio's site.
import { DurableObject } from 'cloudflare:workers';
import { checkName } from './names.js';

const ABC = '23456789abcdefghjkmnpqrstuvwxyz2', CODE = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', MAX_SAVE = 1.9e6, MAX_CREW = 8;
class Refused extends Error { constructor(status, why) { super(why); this.status = status; } }
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (n, abc = ABC) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % 32]).join('');
const save = (env, account) => env.SAVE.get(env.SAVE.idFromName(account)), crewOf = (env, id) => env.CREW.get(env.CREW.idFromName(id));
const NAMES = ['Lucky', 'Shiny', 'Holo', 'Golden', 'Swift', 'Sleepy', 'Brave', 'Fresh', 'Crispy', 'Salty'], THINGS = ['Ripper', 'Pickle', 'Gherkin', 'Binder', 'Sleeve', 'Booster', 'Puller', 'Collector'];
const anyName = () => { const [a, b] = crypto.getRandomValues(new Uint8Array(2)); return `${NAMES[a % NAMES.length]} ${THINGS[b % THINGS.length]}`.slice(0, 16); };
// Friends know each other by this, never by the account itself
const publicId = async (account) => (await hash('player:' + account)).slice(0, 10);

const homeOf = (env, origin) => origin === env.GAME || (env.TEST && /^http:\/\/localhost:\d+$/.test(origin || ''));
async function session(token, env) {
  if (!/^[a-z0-9]{40}$/.test(token || '')) return null;
  const h = await hash(token), r = await env.DB.prepare('SELECT a.id, a.name, a.crew FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.hash = ?').bind(h).first();
  return r && { ...r, hash: h };
}
async function open(env, account) { const token = random(40); await env.DB.prepare('INSERT INTO sessions (hash, account, created) VALUES (?, ?, ?)').bind(await hash(token), account, Date.now()).run(); return token; }
async function newAccount(env) { const id = random(24); await env.DB.prepare('INSERT INTO accounts (id, name, created) VALUES (?, ?, ?)').bind(id, anyName(), Date.now()).run(); return id; }
const hasGoogle = (env, account) => env.DB.prepare('SELECT 1 AS x FROM logins WHERE account = ?').bind(account).first().then(Boolean);
let ready = { t: 0, v: false };
async function googleReady(env) {
  if (Date.now() - ready.t > (ready.v ? 36e5 : 6e4)) ready = { v: await fetch(env.LOGIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"app":"riproom"}' }).then((r) => r.status === 422, () => false), t: Date.now() };
  return ready.v;
}
const about = async (env, me) => { const crew = me.crew && await env.DB.prepare('SELECT id, code, name, owner FROM crews WHERE id = ?').bind(me.crew).first(); return { name: me.name, me: await publicId(me.id), google: await hasGoogle(env, me.id), ready: await googleReady(env), crew: crew ? { name: crew.name, code: crew.code, mine: crew.owner === me.id } : null }; };
async function leave(env, me) {
  if (!me.crew) return; const left = await crewOf(env, me.crew).remove(await publicId(me.id)); await env.DB.prepare('UPDATE accounts SET crew = NULL WHERE id = ?').bind(me.id).run();
  if (!left) { await env.DB.prepare('DELETE FROM crews WHERE id = ?').bind(me.crew).run(); return; }
  // The one who made the crew leaves: the next one in line takes over
  await env.DB.prepare('UPDATE crews SET owner = (SELECT id FROM accounts WHERE crew = ?1 ORDER BY created LIMIT 1) WHERE id = ?1 AND owner = ?2').bind(me.crew, me.id).run();
}

async function api(request, env, url) {
  const path = `${request.method} ${url.pathname}`, ip = request.headers.get('cf-connecting-ip') || 'local', limit = async (l) => { if (l && !env.TEST && !(await l.limit({ key: ip })).success) throw new Refused(429, 'slow-down'); };
  if (path === 'GET /api/health') return { ok: true };
  if (path === 'GET /v1/crew/live') {
    const [, token] = (request.headers.get('sec-websocket-protocol') || '').split(/,\s*/);
    if (!homeOf(env, request.headers.get('origin')) || request.headers.get('upgrade') !== 'websocket') throw new Refused(400, 'bad-request');
    const me = await session(token, env); if (!me) throw new Refused(401, 'signed-out'); if (!me.crew) throw new Refused(404, 'no-crew');
    const to = new Request('https://crew/live', request); to.headers.set('x-member', await publicId(me.id)); return crewOf(env, me.crew).fetch(to);
  }
  await limit(env.READ_LIMIT); const token = (request.headers.get('authorization') || '').replace(/^Bearer /, ''), me = await session(token, env);
  if (path === 'GET /v1/me') { if (!me) return { ready: await googleReady(env) }; return about(env, me); }
  if (request.method !== 'POST') throw new Refused(404, 'not-found');
  const raw = await request.text(); if (raw.length > MAX_SAVE + 4000) throw new Refused(413, 'too-big'); let body; try { body = JSON.parse(raw || '{}'); } catch { body = null; } if (!body || typeof body !== 'object') throw new Refused(400, 'bad-request');

  if (/ \/v1\/(login|guest|join|link|crew\/(new|join))$/.test(path)) await limit(env.DOOR_LIMIT);
  if (path === 'POST /v1/login') {
    const r = await fetch(env.LOGIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket: body.ticket, verifier: body.verifier, app: 'riproom' }) }), { subject } = r.ok ? await r.json() : {};
    if (!/^[0-9a-f]{64}$/.test(subject || '')) throw new Refused(422, 'bad-ticket');
    let account = (await env.DB.prepare('SELECT account FROM logins WHERE subject = ?').bind(subject).first())?.account;
    // First time with Google: an account you already play with gets it, so nothing moves
    if (!account) { account = me && !(await hasGoogle(env, me.id)) ? me.id : await newAccount(env); await env.DB.prepare('INSERT INTO logins (subject, account) VALUES (?, ?)').bind(subject, account).run(); }
    return { token: await open(env, account) };
  }
  if (path === 'POST /v1/guest') return { token: me ? token : await open(env, await newAccount(env)) };
  if (path === 'POST /v1/join') {
    const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), row = code.length === 8 && await env.DB.prepare('DELETE FROM links WHERE hash = ? AND until > ? RETURNING account').bind(await hash('link:' + code), Date.now()).first();
    if (!row) throw new Refused(422, 'bad-code'); return { token: await open(env, row.account) };
  }
  if (!me) throw new Refused(401, 'signed-out');
  if (path === 'POST /v1/link') {
    const code = random(8, CODE), until = Date.now() + 6e5; await env.DB.batch([env.DB.prepare('DELETE FROM links WHERE until < ? OR account = ?').bind(Date.now(), me.id), env.DB.prepare('INSERT INTO links (hash, account, until) VALUES (?, ?, ?)').bind(await hash('link:' + code), me.id, until)]); return { code, until };
  }
  if (path === 'POST /v1/name') { const name = checkName(body.name); if (!name) throw new Refused(422, 'bad-name'); await env.DB.prepare('UPDATE accounts SET name = ? WHERE id = ?').bind(name, me.id).run(); if (me.crew) await crewOf(env, me.crew).rename(await publicId(me.id), name); return { name }; }
  if (path === 'POST /v1/logout') { await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run(); return { ok: true }; }
  if (path === 'POST /v1/delete') { await leave(env, me); await env.DB.batch([...['sessions', 'logins', 'links'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(me.id)), env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(me.id)]); await save(env, me.id).wipe(); return { ok: true }; }

  // ---- the saved game. One device plays at a time: the last one that opened the game
  const device = /^[a-z0-9]{8,24}$/.test(body.device || '') ? body.device : '', good = (d) => typeof d === 'string' && /^RIP1\.[A-Za-z0-9+/=]+$/.test(d) && d.length < MAX_SAVE, meta = body.meta && typeof body.meta === 'object' && JSON.stringify(body.meta).length < 500 ? body.meta : {};
  if (path === 'POST /v1/claim') { if (!device) throw new Refused(400, 'bad-request'); return { ...(await save(env, me.id).claim(device, body.rev)), me: await about(env, me) }; }
  if (path === 'POST /v1/holds') return { ok: await save(env, me.id).holds(device) };
  if (path === 'POST /v1/save') { if (!device || !good(body.data)) throw new Refused(400, 'bad-request'); const r = await save(env, me.id).put(device, body.base, body.data, meta); if (r.no) throw new Refused(409, r.no); return r; }
  if (path === 'POST /v1/keep') { if (!good(body.data)) throw new Refused(400, 'bad-request'); await save(env, me.id).keep(body.data, meta); return { ok: true }; }
  if (path === 'POST /v1/saves') return { saves: await save(env, me.id).list() };
  if (path === 'POST /v1/old') { const r = await save(env, me.id).old(+body.n); if (!r) throw new Refused(404, 'no-save'); return r; }

  // ---- crews
  if (path === 'POST /v1/crew/new') {
    if (me.crew) throw new Refused(409, 'in-crew'); const name = checkName(body.name, 24); if (!name) throw new Refused(422, 'bad-name'); const id = random(24), code = random(6, CODE);
    await env.DB.batch([env.DB.prepare('INSERT INTO crews (id, code, name, owner, created) VALUES (?, ?, ?, ?, ?)').bind(id, code, name, me.id, Date.now()), env.DB.prepare('UPDATE accounts SET crew = ? WHERE id = ?').bind(id, me.id)]); await crewOf(env, id).add(await publicId(me.id), me.name); return about(env, { ...me, crew: id });
  }
  if (path === 'POST /v1/crew/join') {
    const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), c = await env.DB.prepare('SELECT id FROM crews WHERE code = ?').bind(code).first(); if (!c) throw new Refused(422, 'bad-code'); if (me.crew === c.id) return about(env, me); if (me.crew) throw new Refused(409, 'in-crew');
    if (!(await crewOf(env, c.id).add(await publicId(me.id), me.name))) throw new Refused(409, 'full'); await env.DB.prepare('UPDATE accounts SET crew = ? WHERE id = ?').bind(c.id, me.id).run(); return about(env, { ...me, crew: c.id });
  }
  if (path === 'POST /v1/crew/leave') { await leave(env, me); return about(env, { ...me, crew: null }); }
  const mine = async () => { if (!me.crew || (await env.DB.prepare('SELECT owner FROM crews WHERE id = ?').bind(me.crew).first())?.owner !== me.id) throw new Refused(403, 'not-yours'); };
  if (path === 'POST /v1/crew/code') { await mine(); await env.DB.prepare('UPDATE crews SET code = ? WHERE id = ?').bind(random(6, CODE), me.crew).run(); return about(env, me); }
  if (path === 'POST /v1/crew/kick') {
    await mine(); for (const a of (await env.DB.prepare('SELECT id, name, crew, created FROM accounts WHERE crew = ? AND id != ?').bind(me.crew, me.id).all()).results) if (await publicId(a.id) === body.id) { await leave(env, a); return about(env, me); } throw new Refused(404, 'not-found');
  }
  throw new Refused(404, 'not-found');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('origin'), home = homeOf(env, origin);
    const cors = home ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400', vary: 'origin' } : {}, reply = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...cors } });
    if (request.method === 'OPTIONS') return new Response(null, { status: home ? 204 : 403, headers: cors });
    if (request.method === 'POST' && !home) return reply({ error: 'not-found' }, 404);
    try { const r = await api(request, env, url); return r instanceof Response ? r : reply(r); }
    catch (e) { if (e instanceof Refused) return reply({ error: e.message }, e.status); console.error(e); return reply({ error: 'oops' }, 500); }
  },
};

// The game of one player, with some older ones to go back to
export class Save extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.sql.exec('CREATE TABLE IF NOT EXISTS cur (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, t INTEGER NOT NULL, meta TEXT NOT NULL, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS holder (id INTEGER PRIMARY KEY, device TEXT NOT NULL); CREATE TABLE IF NOT EXISTS old (n INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, kind TEXT NOT NULL, meta TEXT NOT NULL, data TEXT NOT NULL)'); }
  now() { return this.sql.exec('SELECT rev, t, meta, data FROM cur').toArray()[0]; }
  claim(device, rev) { this.sql.exec('INSERT INTO holder (id, device) VALUES (1, ?1) ON CONFLICT DO UPDATE SET device = ?1', device); const c = this.now(); return c ? { rev: c.rev, t: c.t, meta: JSON.parse(c.meta), data: c.rev === rev ? null : c.data } : { rev: 0 }; }
  put(device, base, data, meta) {
    const h = this.sql.exec('SELECT device FROM holder').toArray()[0], c = this.now(); if (h && h.device !== device) return { no: 'elsewhere' }; // A device that holds the game may always go on: an answer that got lost on the way is no reason to stop
    if (!h && c && c.rev !== base) return { no: 'newer' }; base = c?.rev || 0;
    const now = Date.now(), last = this.sql.exec("SELECT COALESCE(MAX(t), 0) AS t FROM old WHERE kind = 'day'").one().t; if (c && now - last > 20 * 36e5) this.store('day', c.t, c.meta, c.data);
    this.sql.exec('INSERT INTO cur (id, rev, t, meta, data) VALUES (1, ?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET rev = ?1, t = ?2, meta = ?3, data = ?4', base + 1, now, JSON.stringify(meta), data); return { rev: base + 1 };
  }
  holds(device) { const h = this.sql.exec('SELECT device FROM holder').toArray()[0]; return !h || h.device === device; }
  store(kind, t, meta, data) { this.sql.exec('INSERT INTO old (t, kind, meta, data) VALUES (?, ?, ?, ?)', t, kind, meta, data); this.sql.exec('DELETE FROM old WHERE kind = ?1 AND n NOT IN (SELECT n FROM old WHERE kind = ?1 ORDER BY n DESC LIMIT 4)', kind); }
  keep(data, meta) { this.store('other', Date.now(), JSON.stringify(meta), data); }
  list() { return this.sql.exec('SELECT n, t, kind, meta FROM old ORDER BY t DESC').toArray().map((r) => ({ ...r, meta: JSON.parse(r.meta) })); }
  old(n) { const r = this.sql.exec('SELECT data FROM old WHERE n = ?', n).toArray()[0]; return r || null; }
  wipe() { this.sql.exec('DELETE FROM cur; DELETE FROM old; DELETE FROM holder;'); }
}

const KEY = /^[\w.-]{1,24}$/, ID = /^[\w.-]{1,16}$/;
// A group of friends that fills its binders together
export class Crew extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.sql.exec("CREATE TABLE IF NOT EXISTS member (id TEXT PRIMARY KEY, name TEXT NOT NULL, joined INTEGER NOT NULL, seen INTEGER NOT NULL, stat TEXT NOT NULL DEFAULT '{}', wish TEXT NOT NULL DEFAULT '[]'); CREATE TABLE IF NOT EXISTS own (m TEXT NOT NULL, k TEXT NOT NULL, ids TEXT NOT NULL, PRIMARY KEY (k, m)); CREATE TABLE IF NOT EXISTS feed (n INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, m TEXT NOT NULL, kind TEXT NOT NULL, v TEXT NOT NULL, cheers TEXT NOT NULL DEFAULT '{}'); CREATE TABLE IF NOT EXISTS gift (id TEXT PRIMARY KEY, giver TEXT NOT NULL, getter TEXT NOT NULL, t INTEGER NOT NULL, v TEXT NOT NULL); CREATE TABLE IF NOT EXISTS done (k TEXT PRIMARY KEY)");
  }
  rows(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  add(id, name) { if (this.rows('SELECT id FROM member WHERE id = ?', id).length) return true; if (this.rows('SELECT id FROM member').length >= MAX_CREW) return false; this.sql.exec('INSERT INTO member (id, name, joined, seen) VALUES (?1, ?2, ?3, ?3)', id, name, Date.now()); this.tell({ members: this.members() }); this.news(id, 'join', {}); return true; }
  remove(id) {
    for (const ws of this.ctx.getWebSockets(id)) try { ws.close(4001, 'left'); } catch { /* gone */ }
    // Cards on their way to someone who leaves go back to who gave them
    for (const g of this.rows('SELECT * FROM gift WHERE getter = ?', id)) if (g.giver !== id && this.rows('SELECT id FROM member WHERE id = ?', g.giver).length) { this.sql.exec('UPDATE gift SET getter = giver WHERE id = ?', g.id); this.to(g.giver, { gift: this.giftOf({ ...g, getter: g.giver }) }); } else this.sql.exec('DELETE FROM gift WHERE id = ?', g.id);
    for (const t of ['member WHERE id', 'own WHERE m', 'feed WHERE m']) this.sql.exec(`DELETE FROM ${t} = ?`, id); const left = this.rows('SELECT id FROM member').length;
    if (!left) this.sql.exec('DELETE FROM feed; DELETE FROM gift; DELETE FROM done;'); this.tell({ members: this.members(), counts: this.counts(), feed: this.feed(), all: true }); return left;
  }
  rename(id, name) { this.sql.exec('UPDATE member SET name = ? WHERE id = ?', name, id); this.tell({ members: this.members() }); }
  members(gone) { const on = new Set(this.ctx.getWebSockets().filter((w) => w !== gone && w.readyState === 1).map((w) => w.deserializeAttachment()?.m)); return this.rows('SELECT * FROM member ORDER BY joined').map((r) => ({ id: r.id, name: r.name, seen: r.seen, on: on.has(r.id), stat: JSON.parse(r.stat), wish: JSON.parse(r.wish) })); }
  // Per set: how many different cards the crew has together, and how many each of you
  counts(keys) {
    const out = {}; for (const r of keys ? keys.flatMap((k) => this.rows('SELECT m, k, ids FROM own WHERE k = ?', k)) : this.rows('SELECT m, k, ids FROM own')) { const ids = r.ids ? r.ids.split(',') : [], c = out[r.k] ||= { s: new Set(), m: {} }; for (const i of ids) c.s.add(i); c.m[r.m] = ids.length; }
    for (const k of keys || []) out[k] ||= { s: new Set(), m: {} }; return Object.fromEntries(Object.entries(out).map(([k, c]) => [k, [c.s.size, c.m]]));
  }
  feed() { return this.rows('SELECT * FROM feed ORDER BY n DESC LIMIT 60').map((r) => ({ n: r.n, t: r.t, m: r.m, kind: r.kind, ...JSON.parse(r.v), cheers: JSON.parse(r.cheers) })); }
  news(m, kind, v) { const t = Date.now(), { n } = this.sql.exec('INSERT INTO feed (t, m, kind, v) VALUES (?, ?, ?, ?) RETURNING n', t, m, kind, JSON.stringify(v)).one(); this.sql.exec('DELETE FROM feed WHERE n <= ?', n - 200); this.tell({ news: { n, t, m, kind, ...v, cheers: {} } }); }
  giftOf(g) { return { id: g.id, from: g.giver, back: g.giver === g.getter, ...JSON.parse(g.v) }; }
  tell(message, except) { const s = JSON.stringify(message); for (const ws of this.ctx.getWebSockets()) if (ws !== except) try { ws.send(s); } catch { /* just left */ } }
  to(id, message) { const s = JSON.stringify(message); for (const ws of this.ctx.getWebSockets(id)) try { ws.send(s); } catch { /* just left */ } }
  fetch(request) {
    const id = request.headers.get('x-member'); if (!this.rows('SELECT id FROM member WHERE id = ?', id).length) return new Response('No member', { status: 404 }); const [client, server] = Object.values(new WebSocketPair());
    for (const ws of this.ctx.getWebSockets(id).slice(0, -2)) ws.close(4002, 'too-many'); this.ctx.acceptWebSocket(server, [id]); server.serializeAttachment({ m: id }); return new Response(null, { status: 101, webSocket: client, headers: { 'sec-websocket-protocol': 'rip' } });
  }
  webSocketMessage(ws, data) {
    const { m: me } = ws.deserializeAttachment() || {}; if (!me || typeof data !== 'string' || data.length > 4e5 || !this.rows('SELECT id FROM member WHERE id = ?', me).length) return; let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return; const send = (x) => ws.send(JSON.stringify(x)), str = (x, n) => String(x ?? '').slice(0, n), num = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1e12, x)) : 0);
    const cardOf = (c) => c && KEY.test(c.k) && ID.test(c.id) ? { k: c.k, id: c.id, name: str(c.name, 60), v: num(c.v), g: str(c.g, 8), num: str(c.num, 12) } : null;
    if (m.hello) { this.sql.exec('UPDATE member SET seen = ? WHERE id = ?', Date.now(), me); send({ welcome: me, members: this.members(), counts: this.counts(), feed: this.feed(), done: this.rows('SELECT k FROM done').map((r) => r.k), gifts: this.rows('SELECT * FROM gift WHERE getter = ?', me).map((g) => this.giftOf(g)) }); this.tell({ members: this.members() }, ws); }
    if (m.own && typeof m.own === 'object') {
      const keys = []; for (const [k, ids] of Object.entries(m.own).slice(0, 60)) { if (!KEY.test(k) || !Array.isArray(ids) || ids.length > 1500) continue; const good = [...new Set(ids.map(String))].filter((x) => ID.test(x)); if (good.length) this.sql.exec('INSERT INTO own (m, k, ids) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET ids = ?3', me, k, good.join(',')); else this.sql.exec('DELETE FROM own WHERE m = ? AND k = ?', me, k); keys.push(k); }
      if (keys.length) this.tell({ counts: this.counts(keys) });
    }
    if (m.stat && typeof m.stat === 'object') { const s = m.stat; this.sql.exec('UPDATE member SET stat = ?, seen = ? WHERE id = ?', JSON.stringify({ packs: num(s.packs), value: num(s.value), sets: num(s.sets), now: KEY.test(s.now) ? s.now : '' }), Date.now(), me); this.tell({ members: this.members() }); }
    if (m.hit) { const c = cardOf(m.hit); if (c) this.news(me, 'hit', { card: { ...c, god: !!m.hit.god } }); }
    if (Array.isArray(m.wish)) { this.sql.exec('UPDATE member SET wish = ? WHERE id = ?', JSON.stringify(m.wish.slice(0, 8).map(cardOf).filter(Boolean)), me); this.tell({ members: this.members() }); }
    if (KEY.test(m.see || '')) send({ see: m.see, by: Object.fromEntries(this.rows('SELECT m, ids FROM own WHERE k = ?', m.see).map((r) => [r.m, r.ids.split(',')])) });
    if (KEY.test(m.done || '') && !this.rows('SELECT k FROM done WHERE k = ?', m.done).length) { this.sql.exec('INSERT INTO done (k) VALUES (?)', m.done); this.news(me, 'set', { k: m.done }); }
    if (m.cheer && Number.isInteger(m.cheer.n) && Number.isInteger(m.cheer.e) && m.cheer.e >= -1 && m.cheer.e < 6) { const r = this.rows('SELECT cheers FROM feed WHERE n = ?', m.cheer.n)[0]; if (r) { const c = JSON.parse(r.cheers); if (m.cheer.e < 0) delete c[me]; else c[me] = m.cheer.e; this.sql.exec('UPDATE feed SET cheers = ? WHERE n = ?', JSON.stringify(c), m.cheer.n); this.tell({ cheer: { n: m.cheer.n, c } }); } }
    if (m.gift) {
      const c = cardOf(m.gift), to = str(m.gift.to, 10), ok = c && to !== me && this.rows('SELECT id FROM member WHERE id = ?', to).length && this.rows('SELECT id FROM gift WHERE getter = ?', to).length < 50; if (!ok) send({ gave: m.gift.ref, no: true });
      else { const g = { id: random(12), giver: me, getter: to, t: Date.now(), v: JSON.stringify({ card: c, c: [0, 1, 2].includes(m.gift.c) ? m.gift.c : 0 }) }; this.sql.exec('INSERT INTO gift (id, giver, getter, t, v) VALUES (?, ?, ?, ?, ?)', g.id, g.giver, g.getter, g.t, g.v); send({ gave: m.gift.ref }); this.to(to, { gift: this.giftOf(g) }); this.news(me, 'gift', { card: c, to }); }
    }
    // A gift is handed over once, whatever happens on the way
    if (m.take) { const g = this.rows('DELETE FROM gift WHERE id = ? AND getter = ? RETURNING *', str(m.take, 12), me)[0]; if (g) send({ yours: this.giftOf(g) }); }
  }
  webSocketClose(ws, code) { const { m } = ws.deserializeAttachment() || {}; try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed */ } if (m) { this.sql.exec('UPDATE member SET seen = ? WHERE id = ?', Date.now(), m); this.tell({ members: this.members(ws) }, ws); } }
}
