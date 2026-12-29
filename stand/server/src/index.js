import { Binder } from '../../../binder/server/src/index.js';
import Logic from '../../site/logic.js';
import Ads from '../../ads.js';
import { Refused, redeem, gift, premium, moved } from './premium.js';

const ABC = '23456789abcdefghjkmnpqrstuvwxyz2', MAX_PHOTOS = 6000, MAX_BYTES = 900000;
const reply = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % 32]).join('');
const cookie = (value, age) => `__Host-cardstand=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const box = (env, id) => env.STAND.get(env.STAND.idFromName(id));

async function session(request, env) {
  const token = (request.headers.get('cookie') || '').match(/(?:^|; )__Host-cardstand=([a-z0-9]{40})/)?.[1]; if (!token) return null;
  const h = await hash(token), row = await env.DB.prepare('SELECT s.id, s.account, s.slug FROM sessions x JOIN stands s ON s.id = x.stand WHERE x.hash = ?').bind(h).first();
  return row && { ...row, hash: h };
}
async function remove(env, me) {
  await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE stand = ?').bind(me.id), env.DB.prepare('DELETE FROM stands WHERE id = ?').bind(me.id)]);
  await box(env, me.id).close(true);
}
// The collection may have moved into another account (signing in with Google), or be gone
async function current(env, me) {
  const now = await env.BINDERFUL.who(me.account); if (now === me.account) return me;
  if (!now) { await remove(env, me); return null; } await moved(env, me.account, now);
  const other = await env.DB.prepare('SELECT id, account, slug FROM stands WHERE account = ?').bind(now).first();
  if (!other) { await env.DB.prepare('UPDATE stands SET account = ? WHERE id = ?').bind(now, me.id).run(); return { ...me, account: now }; }
  const from = box(env, me.id), to = box(env, other.id), items = await from.everything();
  for (let i = 0; i < items.length; i += 2000) await to.put(items.slice(i, i + 2000));
  for (const p of await from.photoIds()) { const v = await from.photo(p); if (v) await to.addPhoto(p, v); }
  await env.DB.prepare('UPDATE sessions SET stand = ? WHERE stand = ?').bind(other.id, me.id).run(); await remove(env, me);
  return { ...me, ...other };
}

async function api(request, env, url) {
  const path = `${request.method} ${url.pathname}`, ip = request.headers.get('cf-connecting-ip') || 'local';
  const limit = async (l) => { if (l && !env.TEST && !(await l.limit({ key: ip })).success) throw new Refused(429, 'slow-down'); };
  if (path === 'GET /api/health') return reply({ ok: true });
  await limit(env.READ_LIMIT);
  if (path === 'GET /api/sets' || /^GET \/api\/set\//.test(path)) {
    const r = await env.BINDERFUL.data(url.pathname + (url.pathname === '/api/sets' ? url.search : '')); if (!r.v) throw new Refused(r.status || 404, r.error || 'not-found');
    return new Response(r.v, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });
  }
  // The shop page: what is for sale and nothing else of the collection
  const shop = path.match(/^GET \/api\/shop\/([a-z2-9]{10})$/);
  if (shop) {
    let s = await env.DB.prepare('SELECT id, account, slug FROM stands WHERE slug = ?').bind(shop[1]).first(); if (s) s = await current(env, s); if (!s || !(await premium(env, s.account)).on) throw new Refused(404, 'no-shop');
    const items = await box(env, s.id).everything(), set = Logic.settings(items.filter((e) => e[0].startsWith('s:')).map((e) => [e[0].slice(2), e[1]])); if (!set.shop) throw new Refused(404, 'no-shop');
    const mine = new Map(items.filter((e) => e[0].startsWith('i:') && e[1]).map((e) => [e[0].slice(2), e[1]])), out = [];
    for (const [key, own, t] of await env.BINDERFUL.collection(s.account)) for (const [k, h, o, keep] of Logic.piles(key, own, mine.get(key), set)) { const q = Logic.forSale(h, o, set, keep); if (q) out.push([k, q, { p: o?.p, c: Logic.condOf(o, set), l: Logic.langOf(k, o, set), n: o?.n, ph: o?.ph }, t]); }
    return reply({ name: set.name, contact: set.contact, note: set.note, order: set.order, rule: { pct: set.pct, min: set.min, step: set.step }, items: out }, 200, { 'cache-control': 'public, max-age=20' });
  }

  const same = request.headers.get('origin') === url.origin; let me = await session(request, env);
  if (path === 'GET /api/me') { me = me && await current(env, me); return reply({ account: !!me, google: false, ready: false, slug: me?.slug, premium: me ? await premium(env, me.account) : { on: false }, buy: env.GUMROAD_PRODUCT ? env.GUMROAD_URL : '' }); }
  if (path === 'GET /api/collection') { me = me && await current(env, me); if (!me) throw new Refused(401, 'signed-out'); const [items, vaults] = await Promise.all([env.BINDERFUL.collection(me.account), env.BINDERFUL.vaults(me.account)]); return reply({ items, vaults }); }
  if (path === 'GET /api/live') {
    if (!same || request.headers.get('upgrade') !== 'websocket') throw new Refused(400, 'bad-request'); if (!me) throw new Refused(401, 'signed-out');
    const to = new Request('https://stand/live', request); to.headers.set('x-tag', (await hash('tag:' + me.id)).slice(0, 12)); return box(env, me.id).fetch(to);
  }
  if (request.method !== 'POST' || !same) throw new Refused(404, 'not-found');
  if (path === 'POST /api/sync') {
    if (!me) throw new Refused(401, 'signed-out'); const m = await request.text().then((t) => (t.length > 3e6 ? null : JSON.parse(t))).catch(() => null);
    if (!m || typeof m !== 'object') throw new Refused(400, 'bad-request'); return reply(await box(env, me.id).answer(m, (await hash('tag:' + me.id)).slice(0, 12)));
  }
  // What Pickle Premium is for
  const paid = async () => { if (!me) throw new Refused(401, 'signed-out'); me = await current(env, me); if (!me) throw new Refused(401, 'signed-out'); if (!(await premium(env, me.account)).on) throw new Refused(402, 'premium'); };
  if (path === 'POST /api/ads') {
    await paid(); const m = await request.text().then((t) => (t.length > 6e6 ? null : JSON.parse(t))).catch(() => null); if (!m || !Array.isArray(m.items) || m.items.length > 20000) throw new Refused(400, 'bad-request'); return reply(makeAds(m, `${url.origin}/p/${me.slug}/`));
  }
  await limit(env.DOOR_LIMIT);
  if (path === 'POST /api/photo') {
    await paid();
    if (+request.headers.get('content-length') > MAX_BYTES) throw new Refused(413, 'too-big');
    const v = await request.arrayBuffer(), b = new Uint8Array(v); if (v.byteLength > MAX_BYTES) throw new Refused(413, 'too-big'); if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Refused(415, 'no-jpeg');
    const id = random(20); if (!(await box(env, me.id).addPhoto(id, v))) throw new Refused(507, 'full'); return reply({ id });
  }
  const body = await request.text().then((t) => (t.length > 4000 ? null : JSON.parse(t || '{}'))).catch(() => null); if (!body || typeof body !== 'object') throw new Refused(400, 'bad-request');
  if (path === 'POST /api/connect') {
    const account = await env.BINDERFUL.claim(body.code); if (!account) throw new Refused(422, 'bad-code');
    await env.DB.prepare('INSERT INTO stands (id, account, slug, created) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(random(24), account, random(10), Date.now()).run();
    const s = await env.DB.prepare('SELECT id FROM stands WHERE account = ?').bind(account).first(), token = random(40);
    await env.DB.prepare('INSERT INTO sessions (hash, stand, created) VALUES (?, ?, ?)').bind(await hash(token), s.id, Date.now()).run();
    if (me) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run();
    return reply({ ok: true }, 200, { 'set-cookie': cookie(token, 34560000) });
  }
  if (!me) throw new Refused(401, 'signed-out');
  if (path === 'POST /api/sold') {
    if (!Logic.KEY.test('i:' + body.key) || !Number.isInteger(body.n) || !body.n || Math.abs(body.n) > 99) throw new Refused(400, 'bad-request');
    // Taking a sale back always works
    if (body.n > 0) await paid(); else me = await current(env, me); if (!me) throw new Refused(401, 'signed-out'); return reply({ left: await env.BINDERFUL.take(me.account, body.key, body.n) });
  }
  // Which vaults of Binderful are for sale here: the same choice as in Binderful itself
  if (path === 'POST /api/vault') {
    if (!/^(main|[a-z0-9]{6})$/.test(body.id) || typeof body.sell !== 'boolean') throw new Refused(400, 'bad-request');
    me = await current(env, me); if (!me) throw new Refused(401, 'signed-out'); if (!(await env.BINDERFUL.sell(me.account, body.id, body.sell))) throw new Refused(404, 'no-vault'); return reply({ ok: true });
  }
  if (path === 'POST /api/premium') { me = await current(env, me); if (!me) throw new Refused(401, 'signed-out'); await redeem(env, me.account, body.code); return reply({ premium: await premium(env, me.account), buy: env.GUMROAD_PRODUCT ? env.GUMROAD_URL : '' }); }
  if (path === 'POST /api/premium/gift') { me = await current(env, me); if (!me || (await premium(env, me.account)).kind !== 'owner') throw new Refused(403, 'not-yours'); return reply({ code: await gift(env, body.days) }); }
  if (path === 'POST /api/photo/delete') { if (Logic.goodPhoto(body.id)) await box(env, me.id).dropPhoto(body.id); return reply({ ok: true }); }
  if (path === 'POST /api/logout') { await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run(); return reply({ ok: true }, 200, { 'set-cookie': cookie('', 0) }); }
  if (path === 'POST /api/delete') { await remove(env, me); return reply({ ok: true }, 200, { 'set-cookie': cookie('', 0) }); }
  throw new Refused(404, 'not-found');
}

// The ads for these cards, and the file that puts them on eBay
const word = (x, n) => String(x ?? '').slice(0, n), LANG = new Set(Logic.LANGS), COND = new Set(Logic.CONDS);
function makeAds(m, photos) {
  const s = Logic.settings(Object.entries(m.settings || {})), n = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1e6, x)) : 0);
  const items = m.items.filter((x) => x && typeof x === 'object' && LANG.has(x.lang) && COND.has(x.cond)).map((x) => ({ key: word(x.key, 200), name: word(x.name, 120), local: word(x.local, 120), note: word(x.note, 160), vital: !!x.vital, no: word(x.no, 20), set: word(x.set, 90), setId: word(x.setId, 40), version: word(x.version, 160), rarity: word(x.rarity, 60), lang: x.lang, cond: x.cond, qty: Math.floor(n(x.qty)), price: n(x.price), photos: (Array.isArray(x.photos) ? x.photos : []).filter(Logic.goodPhoto).slice(0, 6) }));
  const all = Ads.listings(items, s); all.sort((a, b) => b.total / (b.pick ? b.qty : 1) - a.total / (a.pick ? a.qty : 1)); const list = m.take > 0 ? all.slice(0, m.take) : all, f = Ads.ebayFile(list, { site: word(m.site, 4), template: typeof m.template === 'string' ? m.template.slice(0, 60000) : null, photo: (id) => `${photos}${id}.jpg` });
  const net = list.reduce((a, l) => a + (l.pick ? l.total * 0.8858 - l.qty * 0.05 : (l.price - Logic.fees(l.price)) * l.qty), 0);
  return { many: all.length, count: list.length, wait: all.wait, left: all.left, total: Logic.cents(list.reduce((a, l) => a + l.total, 0)), net: Logic.cents(Math.max(0, net)), bare: list.filter((l) => !l.of && !l.photos.length).length, raised: list.filter((l) => !l.of && l.x.price < l.price).length, picks: list.filter((l) => l.pick).length, file: f && { text: f.text, skipped: f.skipped },
    ads: list.slice(0, 150).map((l) => ({ title: l.title, text: l.text, price: l.price, qty: l.qty, cond: l.cond, lang: l.x.lang, key: l.x.key, photo: l.photos[0], n: l.n, lot: !!l.lot, pick: l.pick?.map((y) => [y.name, y.price, y.qty]) })), on: list.filter((l) => !(l.pick && f?.skipped)).map((l) => (l.of || [l.x]).map((y) => [y.key, y.qty])) };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      // Photos have an address that eBay can fetch: /p/<shop>/<photo>.jpg
      const p = url.pathname.match(/^\/p\/([a-z2-9]{10})\/([a-z2-9]{20})\.jpg$/);
      if (p) {
        const s = await env.DB.prepare('SELECT id FROM stands WHERE slug = ?').bind(p[1]).first(), v = s && await box(env, s.id).photo(p[2]);
        return v ? new Response(v, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : new Response('Not found', { status: 404 });
      }
      if (/^\/s\/[a-z2-9]{10}\/?$/.test(url.pathname)) return env.ASSETS.fetch(new Request(new URL('/shop', url), request));
      if (url.pathname.startsWith('/api/')) return await api(request, env, url);
      return env.ASSETS.fetch(request);
    } catch (e) { if (e instanceof Refused) return reply({ error: e.message }, e.status); console.error(e); return reply({ error: 'oops' }, 500); }
  },
};

// One per stand: the choices, the sales and the photos. The live line is that of Binderful
export class Stand extends Binder {
  constructor(ctx, env) { super(ctx, env); this.sql.exec('CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, v BLOB NOT NULL, t INTEGER NOT NULL)'); }
  good(e) { return Logic.goodEntry(e); }
  addPhoto(id, v) { if (this.sql.exec('SELECT COUNT(*) AS c FROM photos').one().c >= MAX_PHOTOS) return false; this.sql.exec('INSERT OR REPLACE INTO photos (id, v, t) VALUES (?, ?, ?)', id, v, Date.now()); return true; }
  photo(id) { return this.sql.exec('SELECT v FROM photos WHERE id = ?', id).toArray()[0]?.v || null; }
  photoIds() { return this.sql.exec('SELECT id FROM photos').toArray().map((r) => r.id); }
  dropPhoto(id) { this.sql.exec('DELETE FROM photos WHERE id = ?', id); }
  async close(wipe) { await super.close(wipe); if (wipe) this.sql.exec('DELETE FROM photos'); }
}
