// Pickle Premium: who has it, and the codes that turn it on. Kept per collection, so more apps can use it later.
export class Refused extends Error { constructor(status, why) { super(why); this.status = status; } }
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', DAY = 864e5, AGAIN = DAY / 2, GRACE = 7 * DAY;
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

// Asks Gumroad whether a licence runs. null = no answer, false = not a licence of ours, otherwise when it ends (0 = it goes on)
async function gumroad(env, key) {
  if (!env.GUMROAD_PRODUCT) return false; let r;
  try { r = await fetch(env.GUMROAD_API || 'https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: new URLSearchParams({ product_id: env.GUMROAD_PRODUCT, license_key: key, increment_uses_count: 'false' }), signal: AbortSignal.timeout(8000) }); } catch { return null; }
  if (r.status === 404) return false; if (!r.ok) return null; const b = await r.json().catch(() => null); if (!b) return null; const p = b.success && b.purchase; if (!p) return false;
  if (p.refunded || p.chargebacked || (p.disputed && !p.dispute_won)) return 1;
  // The moments a membership ends: cancelled, failed to renew, or simply over. Paid time that is left still counts
  const ends = [p.subscription_ended_at, p.subscription_cancelled_at, p.subscription_failed_at].filter(Boolean).map((x) => Date.parse(x)).filter(Number.isFinite); return ends.length ? Math.max(1, Math.min(...ends)) : 0;
}

export async function premium(env, account) {
  const now = Date.now(), rows = (await env.DB.prepare('SELECT * FROM premium WHERE account = ?').bind(account).all()).results; let best = null;
  for (const r of rows) {
    if (r.kind === 'gumroad' && now - r.checked > (env.TEST ? 0 : AGAIN)) {
      const end = await gumroad(env, r.secret);
      // No answer from Gumroad is not the fault of who paid: that gets a week
      if (end !== null) { r.until = end === false ? 1 : end || null; r.checked = now; await env.DB.prepare('UPDATE premium SET until = ?, checked = ? WHERE id = ?').bind(r.until, now, r.id).run(); } else if (now - r.checked > GRACE) continue;
    }
    if (r.until && r.until <= now) { best ||= { on: false, kind: r.kind, until: r.until }; continue; }
    if (!best?.on || r.kind === 'owner' || (best.kind !== 'owner' && best.until && (!r.until || r.until > best.until))) best = { on: true, kind: r.kind, until: r.until };
  }
  return best || { on: false };
}
export const moved = (env, from, to) => env.DB.prepare('UPDATE premium SET account = ? WHERE account = ?').bind(to, from).run();

// A code works for one collection at a time. Typed in at another one, it moves there
export async function redeem(env, account, input) {
  const code = String(input || '').trim().slice(0, 100), id = await hash('code:' + code.toUpperCase().replace(/[^A-Z0-9]/g, '')), now = Date.now(); if (code.length < 8) throw new Refused(422, 'bad-code');
  const put = (kind, secret, until) => env.DB.prepare('INSERT INTO premium (id, account, kind, secret, until, checked, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT DO UPDATE SET account = ?2, until = ?5, checked = ?6').bind(id, account, kind, secret, until, now).run();
  if (env.OWNER && id === env.OWNER) return put('owner', null, null);
  const g = await env.DB.prepare('SELECT days FROM gifts WHERE id = ?').bind(id).first();
  if (g) { const had = await env.DB.prepare('SELECT until FROM premium WHERE id = ?').bind(id).first(); if (had?.until && had.until <= now) throw new Refused(422, 'over'); return put('gift', null, had ? had.until : g.days ? now + g.days * DAY : null); }
  const end = await gumroad(env, code); if (end === null) throw new Refused(502, 'no-answer'); if (end === false) throw new Refused(422, 'bad-code'); if (end && end <= now) throw new Refused(422, 'over'); return put('gumroad', code, end || null);
}
export async function gift(env, days) {
  if (![0, 30, 365].includes(days)) throw new Refused(400, 'bad-request'); const raw = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => ABC[b % 32]).join(''), code = 'PICKLE-' + raw.match(/.{5}/g).join('-');
  await env.DB.prepare('INSERT INTO gifts (id, days, created) VALUES (?, ?, ?)').bind(await hash('code:' + code.replace(/-/g, '')), days || null, Date.now()).run(); return code;
}
