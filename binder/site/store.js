// The collection on this device, the card data, and the line to your other devices.
const Store = (() => {
  'use strict';
  // Cardstand uses this same file, under its own name
  const APP = globalThis.APP_NAME || 'binderful', PART = 40, FRESH = 20 * 36e5;
  const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(APP + '.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem(APP + '.' + k) : localStorage.setItem(APP + '.' + k, JSON.stringify(v)); } catch { /* blocked */ } } };
  let db = null; const mem = new Map(), dirty = new Set(), hooks = [], cards = new Map();
  const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const table = (name, mode) => db && db.transaction(name, mode || 'readonly').objectStore(name);
  async function open() {
    try {
      const r = indexedDB.open(APP, 1); r.onupgradeneeded = () => { r.result.createObjectStore('own'); r.result.createObjectStore('cards'); };
      db = await ask(r); const t = table('own'), [ks, vs] = await Promise.all([ask(t.getAllKeys()), ask(t.getAll())]);
      ks.forEach((k, i) => { mem.set(k, [vs[i][0], vs[i][1]]); if (vs[i][2]) dirty.add(k); });
      navigator.storage?.persist?.().catch(() => 0);
    } catch { db = null; }
  }
  const save = (keys) => { const t = table('own', 'readwrite'); if (t) for (const k of keys) { const e = mem.get(k); e ? t.put([e[0], e[1], dirty.has(k) ? 1 : 0], k) : t.delete(k); } };
  const tell = (keys, remote) => [...hooks].forEach((f) => f(keys, remote));
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel(APP) : null;
  if (tabs) tabs.onmessage = (e) => { if (e.data === 'wiped') return location.reload(); for (const [k, v, t] of e.data) mem.set(k, [v, t]); tell(e.data.map((x) => x[0]), true); };

  const get = (k) => { const e = mem.get(k); return e && e[0] !== null ? e[0] : undefined; };
  function set(entries) {
    const keys = [], now = Date.now();
    for (const [k, v] of Object.entries(entries)) { const old = mem.get(k); if (old ? JSON.stringify(old[0]) === JSON.stringify(v) : v === null) continue; mem.set(k, [v, Math.max(now, (old?.[1] || 0) + 1)]); dirty.add(k); keys.push(k); }
    if (!keys.length) return; save(keys); tabs?.postMessage(keys.map((k) => [k, ...mem.get(k)])); tell(keys, false); push();
  }
  const when = (k) => mem.get(k)?.[1] || 0;
  const all = (prefix) => [...mem].filter(([k, e]) => k.startsWith(prefix) && e[0] !== null).map(([k, e]) => [k.slice(prefix.length), e[0]]);

  // ---- live line ----
  let ws = null, tries = 0, timer = 0, account = ls.get('account', null), state = account ? 'off' : 'none', devices = 1, sent = new Map(), no = 0, ready = false, beat = 0, shut = 0;
  const status = (s, d) => { if (d) devices = d; state = s; hooks.status?.(); };
  function push() { clearTimeout(push.t); push.t = setTimeout(() => {
    if (!ready || !ws) return; const waiting = new Set([...sent.values()].flatMap((m) => m.map((x) => x[0])));
    const some = [...dirty].filter((k) => !waiting.has(k)).slice(0, 1500).map((k) => [k, ...mem.get(k)]); if (!some.length) return status('live');
    sent.set(++no, some); ws.send(JSON.stringify({ id: no, put: some })); status('busy'); if (dirty.size > some.length) push();
  }, 60); }
  function take(items) {
    const keys = []; for (const [k, v, t] of items) { const old = mem.get(k); if (Core.newer(v, t, old)) { mem.set(k, [v, t]); dirty.delete(k); keys.push(k); } }
    if (keys.length) { save(keys); tabs?.postMessage(keys.map((k) => [k, ...mem.get(k)])); }
    return keys;
  }
  // Some networks (schools, offices) stop a live line. Then the same messages go by plain requests, and "ping" asks for news.
  function plainLine() {
    let row = Promise.resolve();
    const me = { readyState: 1, close(code) { if (me.readyState === 3) return; me.readyState = 3; setTimeout(() => me.onclose({ code })); }, send(data) {
      row = row.then(async () => {
        if (me.readyState !== 1) return; const ping = data === 'ping'; if (ping && document.hidden) return me.onmessage({ data: 'pong' });
        const r = await fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: ping ? hello() : data }); if (!r.ok) return me.close(r.status === 401 ? 4001 : 1006);
        for (const m of await r.json()) if (me.readyState === 1) me.onmessage({ data: JSON.stringify(m) });
        if (ping) me.onmessage({ data: 'pong' });
      }).catch(() => me.close(1006));
    } };
    setTimeout(() => me.onopen()); return me;
  }
  const hello = () => JSON.stringify({ hello: true, tag: ls.get('tag', ''), since: ls.get('since', 0) });
  function connect() {
    clearTimeout(timer); if (!account || ws || !navigator.onLine) return;
    const plain = shut > 1, me = ws = plain ? plainLine() : new WebSocket(location.origin.replace('http', 'ws') + '/api/live'); let opened = false; ready = false; sent.clear();
    if (!plain) setTimeout(() => { if (me.readyState === 0) me.close(); }, 10000);
    me.onopen = () => { opened = true; me.send(hello()); };
    me.onmessage = (e) => {
      if (e.data === 'pong') { beat = 0; return; } const m = JSON.parse(e.data);
      if (m.welcome) { if (m.fresh) { for (const k of mem.keys()) dirty.add(k); ls.set('since', 0); } ls.set('tag', m.tag); }
      if (m.items) { const k = take(m.items); if (k.length) tell(k, m.old ? 'old' : true); }
      if (m.fix) { for (const [k, , t] of sent.get(m.ack) || []) if (mem.get(k)?.[1] === t) dirty.delete(k); save((sent.get(m.ack) || []).map((x) => x[0])); sent.delete(m.ack); const k = m.fix.map((x) => { mem.set(x[0], [x[1], x[2]]); dirty.delete(x[0]); return x[0]; }); if (k.length) { save(k); tell(k, true); } push(); }
      // By plain requests an answer to our own change says nothing about changes of others in between
      if (m.n && !(plain && m.fix)) ls.set('since', Math.max(m.n, ls.get('since', 0)));
      if (m.ready) { ready = true; tries = 0; status('live'); push(); }
      if (m.devices) status(state, m.devices);
    };
    me.onclose = (e) => { if (ws !== me) return; shut = opened ? 0 : shut + 1; ws = null; ready = false; status(account ? 'off' : 'none'); if (e.code === 4001) check(); else timer = setTimeout(tries > 2 ? check : connect, Math.min(60000, 1000 * 2 ** tries++) * (0.7 + Math.random() * 0.6)); };
  }
  setInterval(() => { if (ws?.readyState === 1) { if (++beat > 2) { beat = 0; ws.close(); } else ws.send('ping'); } }, 25000);
  addEventListener('online', () => { tries = 0; connect(); }); addEventListener('offline', () => { ws?.close(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tries = 0; if (!ws) connect(); else if (ws.readyState === 1) ws.send('ping'); } });

  const post = async (path, body) => { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); const b = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(b.error || 'oops'), { status: r.status }); return b; };
  let google = ls.get('google', false), googleReady = false;
  async function check() {
    try { const m = await (await fetch('/api/me')).json(); if (typeof m.account !== 'boolean') return; google = m.google; googleReady = m.ready; ls.set('google', google); account = m.account || null; ls.set('account', account); status(account ? state === 'none' ? 'off' : state : 'none'); if (account) connect(); }
    catch { if (account) timer = setTimeout(connect, 15000); }
  }
  const joined = async () => { const w = ws; ws = null; w?.close(); await check(); };
  const LOGIN = 'https://clever-hour.misterpicklestudios.workers.dev/v1/login/google';
  async function goGoogle() {
    const v = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join(''); ls.set('verifier', v);
    const c = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    location.href = `${LOGIN}?challenge=${c}&to=binderful`;
  }
  const backFromGoogle = async (ticket) => { const verifier = ls.get('verifier', ''); ls.set('verifier', null); await post('/api/login/google', { ticket, verifier }); await joined(); };
  const link = async () => { const r = await post('/api/link'); await joined(); return r; };
  const join = async (code) => { await post('/api/join', { code }); await joined(); };
  // Cardstand: a code from Binderful joins this device to the collection
  const connectCode = async (code) => { await post('/api/connect', { code }); await joined(); };
  async function wipe() { account = null; const w = ws; ws = null; w?.close(); for (const k of ['account', 'google', 'tag', 'since']) ls.set(k, null); mem.clear(); dirty.clear(); if (db) await ask(table('own', 'readwrite').clear()); tabs?.postMessage('wiped'); }
  const leave = async (path) => { await post(path); await wipe(); };

  // ---- cards ----
  const kept = async (k) => { try { return db ? await ask(table('cards').get(k)) : undefined; } catch { return undefined; } };
  const keep = (k, v) => { try { table('cards', 'readwrite')?.put({ t: Date.now(), v }, k); } catch { /* full */ } };
  const json = async (path) => { for (let i = 0; ; i++) { try { const r = await fetch(path); if (r.ok) return await r.json(); throw Object.assign(new Error('http'), { status: r.status }); } catch (e) { if (i > 1 || e.status === 404) throw e; await new Promise((f) => setTimeout(f, 1200 * (i + 1))); } } };
  let setsOnce = null;
  const sets = () => (setsOnce ||= (async () => {
    const old = await kept('sets2'), load = Promise.all([json('/api/sets'), json('/api/sets?of=ja').catch(() => null)]).then(([en, ja]) => { const v = en.concat(ja || (old?.v || []).filter((s) => JA.is(s.id))); if (ja) keep('sets2', v); return v; });
    if (old) { load.catch(() => 0); return old.v; } return load.catch((e) => { setsOnce = null; throw e; });
  })());
  async function loadSet(id, step) {
    const info = await json('/api/set/' + id), n = Math.ceil(info.ids.length / PART); let done = 0;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => json(`/api/set/${id}/${i}`).then((p) => { done += p.length; step?.(done, info.ids.length); return p; })));
    const { ids, ...rest } = info, v = { ...rest, cards: parts.flat().map((c) => ({ ...c, n: Photos.name(c.id, c.n) })).sort(Core.byNumber) }; keep('st:' + id, v); return v;
  }
  // A set from this device at once, and newer prices behind it when they are a day old
  async function setOf(id, step, renew) {
    const hit = cards.get(id); if (hit) return hit;
    const old = await kept('st:' + id);
    if (old) { cards.set(id, old.v); if (Date.now() - old.t > FRESH && navigator.onLine) loadSet(id).then((v) => { cards.set(id, v); renew?.(v); }).catch(() => 0); return old.v; }
    const run = loadSet(id, step).then((v) => { cards.set(id, v); return v; }, (e) => { cards.delete(id); throw e; });
    cards.set(id, run); return run;
  }
  async function rate() {
    const old = ls.get('rate', null); if (old && Date.now() - old.t < 864e5) return old.r;
    try { const r = (await (await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD')).json()).rates.USD; if (r > 0.5 && r < 2) { ls.set('rate', { r, t: Date.now() }); return r; } } catch { /* offline */ }
    return old?.r || null;
  }
  return { ls, open, get, set, all, when, on: (f) => { hooks.push(f); return () => { const i = hooks.indexOf(f); if (i >= 0) hooks.splice(i, 1); }; }, onStatus: (f) => { hooks.status = f; }, connect, check, post, connectCode, goGoogle, backFromGoogle, link, join, leave, wipe, sets, setOf, rate, kept, keep, json,
    get state() { return state; }, get devices() { return devices; }, get google() { return google; }, get googleReady() { return googleReady; }, get account() { return !!account; }, get waiting() { return dirty.size; } };
})();
