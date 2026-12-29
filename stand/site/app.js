(() => {
  'use strict';
  const { ls, h, put, money, verName, face, toast, modal, confirm, copy, save, sel, amount, oneCard, as } = Kit, $app = document.getElementById('app');
  const BINDERFUL = 'https://binderful.misterpicklesstudios.workers.dev/', CHASE = 'https://chaselist.misterpicklesstudios.workers.dev/';
  let T = Kit.T, S = Logic.settings([]), items = [], own = [], sets = new Map(), rate = null, slug = ls.get('slug', ''), screen = null, busy = [0, 0], first = true;
  // Pickle Premium: the server decides, this only remembers it so the right page is there at once
  let P = ls.get('premium', { on: false }), buyAt = ls.get('buy', '');

  // ---- the numbers behind everything ----
  const readSettings = () => { S = Logic.settings(Store.all('s:')); };
  const choice = (k) => { const [base, id] = k.split('#'), o = Store.get('i:' + base); return id ? o?.x?.find((b) => b.i === id) : o; };
  // Every choice goes through here. Empty choices are not kept
  const choose = (k, change) => { const b = Logic.baseOf(k); Store.set({ ['i:' + b]: Logic.edit(Store.get('i:' + b), k, change) }); };
  // The same for many at once: gives [what it was, what it becomes]
  function chooseAll(list) { const was = {}, now = {}; for (const [k, change] of list) { const b = 'i:' + Logic.baseOf(k); if (!(b in was)) was[b] = now[b] = Store.get(b) || null; now[b] = Logic.edit(now[b], k, change); } return [was, now]; }
  const usual = (x) => (JA.is(x.setId) ? 'ja' : S.lang), hit = (keys, x) => keys.includes('i:' + Logic.baseOf(x.k)), num2 = (n) => n.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.');
  // Some copies put apart, because they are in another language or condition
  function split(x, h, change) { const id = Math.random().toString(36).slice(2, 6), b = Logic.baseOf(x.k), o = Store.get('i:' + b) || {}, own1 = x.k.split('#')[1], list = (o.x || []).map((y) => (y.i === own1 ? { ...y, h: y.h - h } : y)).filter((y) => y.h > 0); if (list.length >= 12) return; const pile = Object.fromEntries(Object.entries({ i: id, h, l: x.o?.l, c: x.o?.c, ...change }).filter(([, v]) => v)); Store.set({ ['i:' + b]: { ...o, x: [...list, pile] } }); return `${b}#${id}`; }
  function state(x) {
    const o = choice(x.k), qty = Logic.forSale(x.own, o, S, x.keep), price = Logic.price(x.market, o, S);
    return { o, qty, price, cond: Logic.condOf(o, S), lang: Logic.langOf(x.k, o, S), photos: o?.ph || [], ebay: Math.min(o?.e || 0, qty), cm: Math.min(o?.m || 0, qty) };
  }
  // Names in the language of a card can come in after the page is drawn: then the ads are written again
  const late = () => screen?.late?.();
  const forListing = (x, st, qty) => ({ key: x.k, name: x.c.n, local: as(x.c, st.lang, late).n, note: st.o?.n, vital: Logic.vital(x.v), no: x.no, set: x.set, setId: x.setId, version: verName(x.v, S.ad), rarity: x.c.r === 'None' ? '' : x.c.r, lang: st.lang, cond: st.cond, qty, price: st.price, photos: st.photos });

  // ---- the collection, read live from Binderful ----
  const cardsOf = new Map(); let shape = '';
  const shapeOf = () => Store.all('i:').filter(([, o]) => o.x).map(([k, o]) => k + o.x.map((b) => b.i + b.h)).join() + S.keep;
  function build() {
    items = []; shape = shapeOf();
    for (const [k, n, t] of own) {
      const [id, ver] = k.split('|'), setId = Core.setIdOf(id), c = cardsOf.get(id); if (!c) continue; const s = sets.get(setId), v = Core.versions(c).find((x) => x.key === ver) || { key: ver, type: ver.split('.')[0], foil: '', stamp: [], subtype: '' };
      for (const [pk, h1, , keep] of Logic.piles(k, n, Store.get('i:' + k), S)) items.push({ k: pk, own: h1, all: n, keep, t, id, setId, c, v, set: (s?.name || setId) + (JA.is(setId) ? ' (Japanese)' : ''), date: s?.date || '', no: c.l + (s?.official && /^\d+$/.test(c.l) ? '/' + String(s.official).padStart(c.l.length, '0') : ''), market: Core.price(v, 'EUR', rate)?.amount || 0, cm: (c.v.find((x) => x.cm) || {}).cm });
    }
  }
  let vaults = [], reading = null, again = false;
  async function read() {
    if (!Store.account) return; if (reading) { again = true; return reading; }
    reading = (async () => {
      let list = null; try { const r = await fetch('/api/collection'); if (r.status === 401) { await Store.check(); route(); return; } if (r.ok) { const b = await r.json(), was = JSON.stringify(vaults); list = b.items; vaults = b.vaults || []; if (JSON.stringify(vaults) !== was) screen?.vaults?.(); } } catch { /* offline */ }
      if (list) { if (!first && JSON.stringify(list) === JSON.stringify(own)) return; Store.keep('col', list); } else if (!own.length) list = (await Store.kept('col'))?.v || [];
      if (list) own = list; first = false;
      const ids = [...new Set(own.map(([k]) => Core.setIdOf(k.split('|')[0])))], need = ids.filter((id) => own.some(([k]) => Core.setIdOf(k.split('|')[0]) === id && !cardsOf.has(k.split('|')[0]))); busy = [0, need.length]; build(); screen?.data?.();
      let line = Promise.resolve(); const work = async () => { while (need.length) { const id = need.shift();
        try { const s = await Store.setOf(id); for (const c of s.cards) cardsOf.set(c.id, c); } catch { /* the rest goes on */ }
        // A promo that the set does not list is fetched by itself
        for (const [k] of own) { const cid = k.split('|')[0]; if (Core.setIdOf(cid) === id && !cardsOf.has(cid)) try { cardsOf.set(cid, await oneCard(cid)); } catch { cardsOf.set(cid, { id: cid, n: cid, l: cid.slice(id.length + 1), img: '', r: '', v: [] }); } }
        busy[0]++; line = line.then(() => { build(); screen?.data?.(); }); } };
      await Promise.all([work(), work(), work()]); await line; build(); screen?.data?.();
    })().finally(() => { reading = null; if (again) { again = false; read(); } });
    return reading;
  }
  setInterval(() => { if (!document.hidden && navigator.onLine) read(); }, 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) read(); });

  // A screen is not drawn again between pressing and letting go of a button: the press would be lost
  let down = false; const wait = new Set(); const up = () => setTimeout(() => { down = false; for (const f of [...wait]) { wait.delete(f); f(); } }, 30);
  addEventListener('pointerdown', () => { down = true; }, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  const calmly = (draw) => { const mine = () => { if (screen?.draw === draw) draw(); }; return () => { down ? wait.add(mine) : draw(); }; };

  Store.on((keys) => { if (keys.some((k) => k.startsWith('s:'))) readSettings(); if (own.length && shape !== shapeOf()) { build(); down ? wait.add(() => screen?.data?.()) : screen?.data?.(); } screen?.change?.(keys); });

  // ---- frame ----
  const I = { stock: 'M4 9h16v11H4zM3 9l2-5h14l2 5M9 13h6', ebay: 'M3 12V4h8l10 10-8 8zM7.500 7.500v.01', market: 'M5 4h14v16H5zM8.500 9l1.500 1.500L12.500 8M8.500 15l1.500 1.500 2.500-2.500M15 9.500h1.500M15 15.500h1.500', shop: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5', more: 'M4 7h16M4 12h16M4 17h16' };
  const icon = (d) => { const s = h('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }); s.append(h('path', { d })); return s; };
  const live = h('span', { class: 'live' }), drawLive = () => { live.dataset.s = Store.state; live.title = Store.state === 'live' || Store.state === 'busy' ? T.live : T.off; }; Store.onStatus(drawLive);
  function frame(at, ...kids) {
    const tab = (id, hash) => h('a', { href: hash, class: at === id ? 'here' : '', 'aria-current': at === id ? 'page' : null }, icon(I[id]), h('span', {}, T[id]));
    put($app, h('header', {}, h('a', { class: 'brand', href: '#/' }, h('img', { src: '/icon.svg', width: 40, height: 40, alt: '' }), 'Cardstand'), at && live), at && h('nav', {}, tab('stock', '#/'), tab('ebay', '#/ebay'), tab('market', '#/market'), tab('shop', '#/shop'), tab('more', '#/more')), h('div', { class: 'awning', 'aria-hidden': 'true' }), h('main', { class: at || 'door' }, kids)); drawLive();
  }
  const foot = () => h('footer', {}, h('img', { src: '/pickle.svg', width: 34, height: 30, alt: '' }), h('p', {}, h('a', { href: 'https://misterpicklestudios.github.io/PicklePortfolio/' }, T.by)), h('small', {}, T.legal));
  // ---- Pickle Premium ----
  function setPremium(m) { const was = P.on + buyAt; P = m.premium || { on: false }; buyAt = /^https:\/\//.test(m.buy || '') ? m.buy : ''; ls.set('premium', P); ls.set('buy', buyAt); return was !== P.on + buyAt; }
  const lapsed = (e) => { if (e?.status !== 402) return false; P = { on: false }; ls.set('premium', P); route(); offer(); return true; };
  function codeForm(done) {
    const inp = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxlength: 80, 'aria-label': T.pCode, placeholder: T.pCode }), b = h('button', { class: '' }, T.pCodeB);
    return h('form', { class: 'code', onsubmit: async (e) => { e.preventDefault(); if (!inp.value.trim()) return inp.focus(); b.disabled = true; try { setPremium(await Store.post('/api/premium', { code: inp.value.trim() })); done?.(); toast('✓ ' + T.pOn); route(); } catch (er) { b.disabled = false; toast(er.status === 422 ? T.pBad : T.offline); } } }, inp, b);
  }
  // What it costs, what you get, and where to put a code. The same in the window and on a locked page
  function deal(done) {
    let year = true; const price = h('div', { class: 'plans', role: 'radiogroup', 'aria-label': 'Pickle Premium' }), plan = (y, name, cost, small) => h('label', {}, h('input', { type: 'radio', name: 'plan' + (done ? '1' : '0'), checked: year === y, onchange: () => { year = y; } }), h('span', {}, name, h('b', {}, cost, h('i', {}, ' ' + T.pVat)), h('small', {}, small)));
    put(price, plan(true, T.pYear, money(39.99), T.pWith(money(48.38))), plan(false, T.pMonth, money(4.99), T.pWith(money(6.03))));
    return [price, buyAt ? h('button', { type: 'button', class: 'main big', onclick: () => { const u = new URL(buyAt); u.searchParams.set('wanted', 'true'); u.searchParams.set(year ? 'yearly' : 'monthly', 'true'); window.open(u, '_blank', 'noopener'); } }, T.pBuy) : h('p', { class: 'soon' }, T.pSoon), h('p', { class: 'hint' }, T.pPay), h('b', { class: 'have' }, T.pHave), codeForm(done)];
  }
  const gets = () => h('ul', { class: 'gets' }, T.pGets.map((t) => h('li', {}, t)));
  function offer() { const d = modal('premium', h('p', { class: 'mark' }, 'Pickle Premium'), h('h2', {}, T.pT), gets(), ...deal(() => d.close())); }
  // In the place of a page that is for Premium
  const locked = (title, text) => [h('h1', {}, title), h('section', { class: 'premium page' }, h('div', { class: 'why' }, h('p', { class: 'mark' }, 'Pickle Premium'), h('h2', {}, text), gets(), h('p', { class: 'hint' }, T.pKeep)), h('div', { class: 'deal' }, deal()))];
  const only = (go) => (P.on ? go() : offer());
  const setTo = (k, v) => Store.set({ ['s:' + k]: v });

  // ---- not connected yet ----
  function door(code) {
    const steps = h('ol', { class: 'steps' }, [[T.s1, T.s1p], [T.s2, T.s2p], [T.s3, T.s3p]].map(([a, b]) => h('li', {}, h('b', {}, a), h('span', {}, b)))), go = async (c, b) => { if (b) b.disabled = true; try { await Store.connectCode(c); toast('✓ ' + T.connected); await enter(); } catch (e) { toast(e.status === 422 ? T.badCode : T.offline); if (b) b.disabled = false; } };
    const type = () => { const inp = h('input', { type: 'text', autocapitalize: 'characters', autocomplete: 'off', placeholder: 'ABCD EFGH', 'aria-label': T.haveCode }), d = modal('ask', h('h2', {}, T.haveCode), h('p', {}, T.codeP), h('form', { onsubmit: async (e) => { e.preventDefault(); if (inp.value.replace(/[^a-z0-9]/gi, '').length > 12) return toast(T.pFirst); await go(inp.value); if (Store.account) d.close(); } }, inp, h('button', { class: 'main' }, T.readyB))); inp.focus(); };
    frame('', code ? h('section', { class: 'hello' }, h('h1', {}, T.ready), h('p', {}, T.readyP), h('button', { type: 'button', class: 'main big', onclick: (e) => go(code, e.currentTarget) }, T.readyB))
      : h('section', { class: 'hello' }, h('h1', {}, T.heroT), h('p', {}, T.heroP), h('a', { class: 'btn main big', href: BINDERFUL + '#cardstand' }, T.connect), h('small', {}, T.connectP), h('p', { class: 'cost' }, T.pDoor(money(4.99), money(39.99))), h('button', { type: 'button', class: 'lnk', onclick: type }, T.haveCode)), steps, foot()); screen = {};
  }

  // ---- stock ----
  const view = { q: '', set: '', lang: '', show: 'sale', sort: ls.get('sort', 'worth') };
  function rulesPanel(redraw) {
    const num = (label, key, min, max, unit) => h('label', { class: 'field' }, h('span', {}, label), h('span', { class: 'unit' }, h('input', { type: 'text', inputmode: 'decimal', value: String(S[key]).replace('.', Kit.lang === 'nl' ? ',' : '.'), onchange: (e) => { const n = amount(e.target.value); if (n >= min && n <= max) setTo(key, n); e.target.value = String(S[key]).replace('.', Kit.lang === 'nl' ? ',' : '.'); redraw(); } }), unit));
    return h('div', { class: 'fields' }, sel(T.keep, S.keep, [0, 1, 2, 3, 4].map((n) => [n, n]), (v) => { setTo('keep', +v); redraw(); }), num(T.pct, 'pct', 1, 500, '%'), sel(T.step, S.step, [[1, money(0.01)], [5, money(0.05)], [10, money(0.1)], [50, money(0.5)], [100, money(1)]], (v) => { setTo('step', +v); redraw(); }), sel(T.cond, S.cond, Logic.CONDS.map((c) => [c, `${c} · ${COND_T.en[c]}`]), (v) => { setTo('cond', v); redraw(); }), sel(T.langD, S.lang, langs(), (v) => { setTo('lang', v); redraw(); }));
  }
  const langs = () => Logic.LANGS.map((l) => [l, Logic.AD[Kit.lang].langs[l]]);
  // The least that a card costs: the price of bulk
  function floor(redraw) {
    const quick = [0.25, 0.5, 1], other = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': T.minOther, placeholder: T.minOther, value: quick.includes(S.min) ? '' : num2(S.min), onchange: () => { const n = amount(other.value); if (n >= 0.02 && n <= 100) { setTo('min', n); redraw(); } } });
    return h('div', { class: 'floor' }, h('span', {}, h('b', {}, T.min), h('small', {}, T.minP)), h('div', { class: 'row', role: 'group', 'aria-label': T.min }, quick.map((n) => h('button', { type: 'button', 'aria-pressed': S.min === n, onclick: () => { setTo('min', n); redraw(); } }, money(n))), other));
  }
  // Binderful can hold cards in several vaults. Only the vaults you choose are for sale
  const vname = (v) => v.name || T.mainV;
  function from(redraw) {
    if (vaults.length < 2) return [];
    return h('div', { class: 'floor from' }, h('span', {}, h('b', {}, T.fromT), h('small', {}, T.fromP)), h('div', { class: 'row', role: 'group', 'aria-label': T.fromT }, vaults.map((v) => h('button', { type: 'button', 'aria-pressed': v.sell, onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await Store.post('/api/vault', { id: v.id, sell: !v.sell }); v.sell = !v.sell; } catch { toast(T.failed); } redraw(); await read(); } }, vname(v), h('small', {}, ` ${v.cards}`)))));
  }
  function filtered() {
    const w = view.q.trim().toLowerCase().split(/\s+/).filter(Boolean), out = [];
    for (const x of items) { const st = state(x), o = st.o; if ((view.set && x.setId !== view.set) || (view.lang && st.lang !== view.lang)) continue; if (!{ bulk: st.qty && st.price && st.price < Math.max(1, S.lot), stamp: x.v.stamp.length || x.v.subtype, sale: st.qty, no: !st.qty, noprice: !st.price, photo: st.photos.length, ebay: o?.e, market: o?.m, all: 1 }[view.show]) continue; if (w.length && !w.every((q) => `${x.c.n} ${as(x.c, st.lang, late).n} ${x.c.j || ''} ${x.no} ${x.set} ${verName(x.v)}`.toLowerCase().includes(q))) continue; out.push([x, st]); }
    const by = { worth: (a, b) => b[1].price - a[1].price, new: (a, b) => b[0].t - a[0].t, set: () => 0, name: (a, b) => a[0].c.n.localeCompare(b[0].c.n) }; return out.sort((a, b) => by[view.sort](a, b) || b[0].date.localeCompare(a[0].date) || a[0].setId.localeCompare(b[0].setId) || Core.byNumber(a[0].c, b[0].c) || a[0].k.localeCompare(b[0].k));
  }
  function row(x) {
    const e = h('li', { class: 'item', 'data-k': x.k }), qty = h('output', {}), of = h('small', {}), less = h('button', { type: 'button', 'aria-label': `${T.less}: ${x.c.n}`, onclick: () => step(-1) }, '−'), more = h('button', { type: 'button', 'aria-label': `${T.plus}: ${x.c.n}`, onclick: () => step(1) }, '+'), marks = h('span', { class: 'marks' }), hint = h('small', { class: 'hint' });
    const step = (d) => { const n = Math.max(0, Math.min(x.own, state(x).qty + d)); choose(x.k, { q: n, off: null }); };
    const cond = h('select', { 'aria-label': `${T.condL}: ${x.c.n}`, onchange: () => choose(x.k, { c: cond.value === S.cond ? null : cond.value }) }, Logic.CONDS.map((c) => h('option', { value: c }, c)));
    const price = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `${T.price}: ${x.c.n}`, placeholder: '…', onfocus: () => price.select(), onkeydown: (k) => { if (k.key === 'Enter') price.blur(); }, onchange: () => { const n = amount(price.value); choose(x.k, { p: n && n !== Logic.price(x.market, { ...choice(x.k), p: null }, S) ? n : null }); e.update(); } });
    const thumb = h('button', { type: 'button', class: 'thumb', 'aria-label': `${T.details}: ${x.c.n}`, onclick: () => sheet(x) }), title = h('b', {}); let drawn = '';
    const lang = h('select', { 'aria-label': `${T.lang}: ${x.c.n}`, onchange: () => { const l = lang.value, was = choice(x.k)?.l || null; choose(x.k, { l: l === usual(x) ? null : l }); if (x.own > 1) toast(T.langAll(x.own, Logic.AD[Kit.lang].langs[l]), () => { choose(x.k, { l: was }); split(x, 1, { l }); }, T.langOne); } }, Logic.LANGS.map((l) => h('option', { value: l }, l.toUpperCase())));
    e.append(thumb, h('button', { type: 'button', class: 'what', onclick: () => sheet(x) }, title, h('small', {}, `${x.set} · ${x.no}`), h('small', { class: 'ver' }, verName(x.v)), marks), h('label', { class: 'cond' }, lang), h('label', { class: 'cond' }, cond), h('span', { class: 'qty' }, less, h('span', {}, qty, of), more), h('label', { class: 'price' }, h('i', {}, '€'), price, hint));
    e.x = x; e.update = () => {
      const st = state(x), c = as(x.c, st.lang, () => e.isConnected && e.update()); if (drawn !== c.img + c.n) { drawn = c.img + c.n; put(thumb, face(c)); title.textContent = c.en && c.en !== c.n ? `${c.n} (${c.en})` : c.n; } lang.value = st.lang; e.classList.toggle('off', !st.qty); qty.textContent = st.qty; of.textContent = `${T.of} ${x.own}`; less.disabled = !st.qty; more.disabled = st.qty >= x.own; cond.value = st.cond; if (document.activeElement !== price) price.value = st.price ? st.price.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.') : ''; price.classList.toggle('mine', !!st.o?.p); price.classList.toggle('ask', !st.price);
      hint.textContent = !st.price ? T.noPrice : st.o?.p && x.market ? `${T.market1} ${money(x.market)}` : ''; put(marks, st.photos.length > 0 && h('i', { class: 'ph' }, T.photoN(st.photos.length)), st.ebay > 0 && h('i', { class: 'eb' }, 'eBay'), st.cm > 0 && h('i', { class: 'cm' }, 'Cardmarket'));
    }; e.update(); return e;
  }
  function stockScreen() {
    const stats = h('div', { class: 'stats' }), sum = h('summary', {}), rules = h('details', { class: 'rules' }, sum), tools = h('div', { class: 'tools' }), list = h('ul', { class: 'items' }), more = h('div', { class: 'more-row' }), load = h('p', { class: 'loading', hidden: true }); let shown = 60, some = [];
    const search = h('input', { type: 'search', placeholder: T.search, 'aria-label': T.search, value: view.q, oninput: () => { clearTimeout(search.t); search.t = setTimeout(() => { view.q = search.value; shown = 60; draw(); }, 160); } });
    const top = () => {
      let n = 0, total = 0; for (const x of items) { const st = state(x); n += st.qty; total += st.qty * st.price; } const sold = Store.all('o:').reduce((a, [, o]) => a + o.n * o.p, 0);
      put(stats, h('span', {}, h('b', {}, n), h('small', {}, T.forSale)), h('span', {}, h('b', {}, money(total)), h('small', {}, T.asking)), h('a', { href: '#/sold' }, h('b', {}, money(sold)), h('small', {}, T.soldL + ' ›')));
      put(sum, h('b', {}, T.rules), h('small', {}, [T.keepN(S.keep), T.pctN(S.pct), S.cond, Logic.AD[Kit.lang].langs[S.lang]].join(' · '))); load.hidden = busy[0] >= busy[1]; load.textContent = T.adding(...busy);
    };
    const bulk = () => { const act = (change, ask) => async () => { menu.open = false; const all = some.map((x) => x[0]); if (all.length > 20 && !(await confirm(`${ask} · ${T.cards(all.length)}?`, '', ask))) return; const [before, next] = chooseAll(all.map((x) => [x.k, typeof change === 'function' ? change(x) : change])); Store.set(next); draw(); toast(T.bulkDone(all.length), () => { Store.set(before); draw(); }); };
      const menu = h('details', { class: 'menu' }, h('summary', {}, T.bulk), h('div', {}, h('button', { type: 'button', onclick: act({ off: 1, q: null }, T.bulkOff) }, T.bulkOff), h('button', { type: 'button', onclick: act({ off: null, q: null }, T.bulkOn) }, T.bulkOn), h('span', {}, T.bulkCond), h('div', { class: 'row' }, Logic.CONDS.map((c) => h('button', { type: 'button', onclick: act({ c: c === S.cond ? null : c }, `${T.bulkCond} ${c}`) }, c))), h('span', {}, T.lang), h('div', { class: 'row' }, Logic.LANGS.map((l) => h('button', { type: 'button', title: Logic.AD[Kit.lang].langs[l], onclick: act((x) => ({ l: l === usual(x) ? null : l }), Logic.AD[Kit.lang].langs[l]) }, l.toUpperCase()))),
        h('span', {}, T.bulkPrice), h('div', { class: 'row' }, [0.25, 0.5, 1].map((n) => h('button', { type: 'button', onclick: act({ p: n }, `${T.bulkPrice} ${money(n)}`) }, money(n))), h('button', { type: 'button', onclick: act({ p: null }, T.reset) }, T.market1)))); return menu; };
    function draw() {
      if (!own.length) { put(list); put(more); put(tools); rules.hidden = low.hidden = true; put(stats); put(load); load.hidden = true; if (!first) put(list, h('li', { class: 'nothing' }, h('p', {}, vaults.some((v) => v.cards) ? T.noneFrom : T.noneYet), h('a', { class: 'btn main', href: BINDERFUL }, T.openBinder))); else put(list, h('li', { class: 'nothing' }, T.loading)); return; }
      rules.hidden = low.hidden = false; top(); const ids = [...new Set(items.map((x) => x.setId))].sort((a, b) => (sets.get(b)?.date || '').localeCompare(sets.get(a)?.date || '')); if (view.set && !ids.includes(view.set)) view.set = ''; const tongues = [...new Set(items.map((x) => state(x).lang))].sort((a, b) => Logic.LANGS.indexOf(a) - Logic.LANGS.indexOf(b)); if (view.lang && !tongues.includes(view.lang)) view.lang = '';
      const pick = (label, value, options, on) => h('select', { 'aria-label': label, onchange: (e) => { on(e.target.value); shown = 60; draw(); } }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
      put(tools, pick(T.allSets, view.set, [['', T.allSets], ...ids.map((id) => [id, items.find((x) => x.setId === id).set])], (v) => { view.set = v; }), tongues.length > 1 && pick(T.langsAll, view.lang, [['', T.langsAll], ...tongues.map((l) => [l, Logic.AD[Kit.lang].langs[l]])], (v) => { view.lang = v; }), pick(T.show.all, view.show, Object.entries(T.show), (v) => { view.show = v; }), pick(T.sorts.worth, view.sort, Object.entries(T.sorts), (v) => { view.sort = v; ls.set('sort', v); }), bulk());
      some = filtered(); put(list, some.length ? some.slice(0, shown).map(([x]) => row(x)) : h('li', { class: 'nothing' }, busy[0] < busy[1] ? T.loading : T.none)); drawMore();
    }
    const drawMore = () => put(more, some.length > shown && h('button', { type: 'button', onclick: () => { list.append(...some.slice(shown, shown + 120).map(([x]) => row(x))); shown += 120; drawMore(); } }, T.moreN(some.length - shown)));
    const redo = () => { top(); put(low, floor(redo)); for (const e of list.children) e.update?.(); }, low = h('div', {}), src = h('div', { class: 'src' }), drawFrom = () => put(src, from(drawFrom)); drawFrom(); rules.append(rulesPanel(redo)); put(low, floor(redo));
    frame('stock', stats, src, low, rules, h('div', { class: 'find' }, search, tools), load, list, more, foot()); draw();
    screen = { vaults: drawFrom, data: () => { if (list.contains(document.activeElement) && document.activeElement.matches('input')) { document.activeElement.addEventListener('blur', () => setTimeout(() => screen?.data?.(), 200), { once: true }); return top(); } draw(); }, change: (keys) => { top(); const all = keys.some((k) => k.startsWith('s:')); for (const e of list.children) if (e.x && (all || hit(keys, e.x))) e.update(); } };
  }

  // ---- one card ----
  // Smaller, and without the place and time that a phone writes into its photos
  async function shrink(file) { const b = await createImageBitmap(file); for (const [max, q] of [[1600, 0.85], [1400, 0.75], [1100, 0.65]]) { const k = Math.min(1, max / Math.max(b.width, b.height)), c = h('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (out && out.size < 850000) return out; } throw new Error('too big'); }
  const photoUrl = (id) => `${location.origin}/p/${slug}/${id}.jpg`;
  function sheet(x) {
    const body = h('div', { class: 'info' }), shots = h('div', { class: 'shots' });
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden', 'aria-label': T.addPhoto, onchange: async () => { const fs = [...file.files]; file.value = ''; shots.classList.add('busy'); for (const f of fs) { if ((choice(x.k)?.ph || []).length >= 6) break; try { const r = await fetch('/api/photo', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: await shrink(f) }); if (!r.ok) throw { status: r.status }; const { id } = await r.json(); choose(x.k, { ph: [...(choice(x.k)?.ph || []), id] }); } catch (er) { if (lapsed(er)) break; toast(T.photoFail); } } shots.classList.remove('busy'); } });
    const drawShots = () => { const ph = choice(x.k)?.ph || []; put(shots, ph.map((id) => h('span', { class: 'shot' }, h('img', { src: photoUrl(id), alt: '' }), h('button', { type: 'button', 'aria-label': T.delPhoto, onclick: () => { choose(x.k, { ph: ph.filter((y) => y !== id) }); Store.post('/api/photo/delete', { id }).catch(() => 0); } }, '×'))), ph.length < 6 && h('button', { type: 'button', class: 'add', onclick: () => only(() => file.click()) }, h('b', {}, '+'), T.addPhoto)); };
    const draw = () => {
      const st = state(x), num = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': T.price, value: st.price ? st.price.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.') : '', onfocus: () => num.select(), onchange: () => { const n = amount(num.value); choose(x.k, { p: n || null }); } });
      const c = as(x.c, st.lang, () => body.isConnected && draw()); if (shown !== c.img + c.n) { shown = c.img + c.n; put(pic, face(c, true)); }
      drawShots(); put(body, h('h2', {}, c.n), h('p', { class: 'where' }, `${c.en && c.en !== c.n ? c.en + ' · ' : ''}${x.set} · ${x.no} · ${verName(x.v)}`),
        h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', {}, T.price), h('span', { class: 'unit' }, num, '€')), sel(T.condL, st.cond, Logic.CONDS.map((c) => [c, `${c} · ${COND_T.en[c]}`]), (v) => choose(x.k, { c: v === S.cond ? null : v })), sel(T.lang, st.lang, langs(), (v) => choose(x.k, { l: v === usual(x) ? null : v }))),
        h('p', { class: 'hint' }, st.price ? `${x.market ? `${T.market1} ${money(x.market)}. ` : ''}${T.net(money(Math.max(0, st.price - Logic.fees(st.price))))}.` : T.noPrice, !['en', 'ja'].includes(st.lang) && x.market ? ' ' + T.langPrice : null, st.o?.p && x.market ? [' ', h('button', { type: 'button', class: 'lnk', onclick: () => choose(x.k, { p: null }) }, T.reset)] : null),
        x.own > 1 ? apart(x, st) : x.k.includes('#') ? h('p', { class: 'hint' }, T.pileP) : null, x.k.includes('#') && h('button', { type: 'button', class: 'lnk', onclick: () => { d.close(); choose(x.k, { h: 0 }); } }, T.together),
        h('h3', {}, T.photos), h('p', { class: 'hint' }, T.photoP), shots, file, h('label', { class: 'field' }, h('span', {}, T.note), h('input', { type: 'text', maxlength: 160, value: st.o?.n || '', placeholder: T.noteP, onchange: (e) => choose(x.k, { n: e.target.value.trim() || null }) })),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'sold', onclick: () => only(() => { d.close(); sell(x); }) }, T.sold), h('button', { type: 'button', onclick: () => choose(x.k, st.qty ? { off: 1, q: null } : { off: null, q: x.own }) }, st.qty ? T.keepIt : T.sellThis)));
    };
    // Two of the three are French: put those apart, with their own price and photos
    const apart = (x, st) => { let n = 1, l = st.lang, c = st.cond; return h('details', { class: 'apart' }, h('summary', {}, T.apart), h('p', { class: 'hint' }, T.apartP), h('div', { class: 'fields' }, sel(T.count, n, Array.from({ length: x.own - 1 }, (_, i) => [i + 1, i + 1]), (v) => { n = +v; }), sel(T.lang, l, langs(), (v) => { l = v; }), sel(T.condL, c, Logic.CONDS.map((y) => [y, y]), (v) => { c = v; })), h('button', { type: 'button', onclick: () => { x.o = st.o; const k = split(x, n, { l: l === usual(x) ? null : l, c: c === S.cond ? null : c, ph: null }); d.close(); const y = items.find((i) => i.k === k); if (y) sheet(y); } }, T.apartB)); };
    let shown = ''; const pic = h('div', { class: 'pic' }), d = modal('card', pic, body), off = Store.on((keys) => { if (!hit(keys, x)) return; const now = items.find((i) => i.k === x.k); if (!now) return d.close(); x = now; draw(); }); d.addEventListener('close', off); draw();
  }
  function sell(x) {
    const st = state(x), n = h('input', { type: 'number', min: 1, max: x.own, value: 1, 'aria-label': T.count }), p = h('input', { type: 'text', inputmode: 'decimal', value: st.price ? st.price.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.') : '', 'aria-label': T.each }); let w = ls.get('where', st.ebay ? 'ebay' : 'shop');
    const d = modal('ask', h('h2', {}, T.soldQ), h('p', {}, `${x.c.n} · ${x.set} · ${x.no} · ${verName(x.v)} · ${st.lang.toUpperCase()}`), h('form', { onsubmit: async (e) => {
      e.preventDefault(); const q = Math.max(1, Math.min(x.own, +n.value || 1)), b = d.querySelector('.main'); b.disabled = true;
      try { await Store.post('/api/sold', { key: Logic.baseOf(x.k), n: q }); } catch (er) { if (lapsed(er)) return; b.disabled = false; return toast(T.failed); }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), o = choice(x.k) || {}, now = {}; if (o.q > 0) now.q = Math.max(0, o.q - q); if (o.e) now.e = Math.max(0, o.e - q) || null; if (o.m) now.m = Math.max(0, o.m - q) || null; if (o.h) now.h = Math.max(0, o.h - q);
      Store.set({ ['o:' + id]: { k: x.k, t: `${x.c.n} ${x.no} · ${x.set} · ${[verName(x.v), st.lang.toUpperCase(), st.cond].join(' · ')}`.slice(0, 160), n: q, p: amount(p.value), w, d: Date.now() } }); if (Object.keys(now).length) choose(x.k, now); ls.set('where', w);
      const y = own.find((i) => i[0] === Logic.baseOf(x.k)); if (y) y[1] -= q; own = own.filter((i) => i[1] > 0); build(); screen?.data?.(); read(); d.close();
      const also = [w !== 'ebay' && o.e && 'eBay', w !== 'cardmarket' && o.m && 'Cardmarket'].filter(Boolean); toast(`${T.soldOk(q)}${also.length ? '. ' + T.alsoOff(also.join(' & ')) : ''}`, () => unsell('o:' + id));
    } }, h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', {}, T.count + ` (${T.of} ${x.own})`), n), h('label', { class: 'field' }, h('span', {}, T.each), h('span', { class: 'unit' }, p, '€')), sel(T.where, w, Object.entries(T.wheres), (v) => { w = v; })), h('button', { class: 'main big' }, T.soldB)));
  }
  async function unsell(key) { const o = Store.get(key); if (!o) return; try { await Store.post('/api/sold', { key: Logic.baseOf(o.k), n: -o.n }); Store.set({ [key]: null }); const b = o.k.includes('#') && choice(o.k); if (b) choose(o.k, { h: b.h + o.n }); await read(); screen?.data?.(); } catch { toast(T.failed); } }
  function soldScreen() {
    const draw = () => { const all = Store.all('o:').sort((a, b) => b[1].d - a[1].d), total = all.reduce((a, [, o]) => a + o.n * o.p, 0);
      frame('stock', h('div', { class: 'head' }, h('h1', {}, T.soldT), h('a', { class: 'btn', href: '#/' }, '‹ ' + T.stock)), all.length ? [h('p', { class: 'sumline' }, h('b', {}, money(total)), ' ' + T.cards(all.reduce((a, [, o]) => a + o.n, 0))), h('ul', { class: 'plain' }, all.map(([id, o]) => h('li', {}, h('span', {}, h('b', {}, `${o.n} × ${o.t}`), h('small', {}, `${new Date(o.d).toLocaleDateString(Kit.lang === 'nl' ? 'nl-BE' : 'en-IE', { day: 'numeric', month: 'long', year: 'numeric' })} · ${T.wheres[o.w] || ''}`)), h('b', {}, money(o.n * o.p)), h('button', { type: 'button', class: 'lnk', onclick: () => unsell('o:' + id) }, T.soldBack)))), h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => save('cardstand-sold.csv', '\ufeff' + Logic.toCsv([['date', 'card', 'quantity', 'price each', 'total', 'where'], ...all.map(([, o]) => [new Date(o.d).toISOString().slice(0, 10), o.t, o.n, o.p.toFixed(2), (o.n * o.p).toFixed(2), o.w])])) }, T.backup), h('small', {}, T.saveP))] : h('p', { class: 'nothing' }, T.soldNone), foot()); };
    draw(); screen = { change: (k) => { if (k.some((x) => x.startsWith('o:'))) draw(); } };
  }

  // ---- eBay ----
  const order = () => items.map((x) => [x, state(x)]).sort((a, b) => a[0].date.localeCompare(b[0].date) || a[0].setId.localeCompare(b[0].setId) || Core.byNumber(a[0].c, b[0].c));
  let all2 = false;
  function ebayScreen() {
    const body = h('div', { class: 'two' });
    // The ads are made on the server. Asked again only when something in them changed
    let R = null, asked = '', busyAt = 0, timer = 0, went = false;
    async function ask(m) { if (screen?.draw !== draw) return; const at = ++busyAt; try { const got = await Store.post('/api/ads', m); if (at !== busyAt) return; R = got; went = false; } catch (e) { if (at !== busyAt || lapsed(e)) return; asked = ''; went = true; } if (screen?.draw === draw) draw(); }
    const draw = () => {
      if (!P.on) return;
      const max = +ls.get('take', 0), site = ls.get('site', 'be'), tpl = ls.get('tpl', null), left = order().map(([x, st]) => forListing(x, st, all2 ? st.qty : st.qty - st.ebay)).filter((x) => x.qty > 0);
      const m = { items: left, settings: S, site, take: max, template: tpl?.text || null }, key = JSON.stringify(m); if (key !== asked && !went) { asked = key; clearTimeout(timer); timer = setTimeout(() => ask(m), R ? 250 : 0); }
      const list = R?.ads || [], { count = 0, many = 0, wait = 0, left: not = 0, total = 0, net = 0, picks = 0, bare = 0, raised = 0 } = R || {}, kind = tpl && Logic.template(tpl.text);
      const make = () => {
        if (key !== asked || !R.file) return toast(T.tplBad); if (!R.on.length) return toast(T.pickNeeds); const done = R.on; save(`cardstand-ebay-${new Date().toISOString().slice(0, 10)}.csv`, R.file.text);
        setTimeout(async () => { if (!(await confirm(T.marked(done.length), T.up + ' ' + T.markP, T.yes, T.no))) return; mark(done); toast(T.markOk); }, 900);
      };
      const mark = (ls2) => { const set = []; for (const l of ls2) for (const [k, q] of l) set.push([k, { e: (all2 ? 0 : choice(k)?.e || 0) + q }]); Store.set(chooseAll(set)[1]); };
      const file = h('input', { type: 'file', accept: '.csv,text/csv', class: 'hidden', 'aria-label': T.tpl, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; const text = f.size < 400000 ? await f.text() : ''; if (!text || !Logic.template(text)) return toast(T.tplBad); ls.set('tpl', { text: text.slice(0, 60000), name: f.name }); draw(); } });
      put(body, h('div', { class: 'panels' },
        h('section', { class: 'panel go' }, R && h('h2', {}, T.eN(count)), count ? [h('p', {}, T.eSum(money(total), money(net))), raised ? h('p', { class: 'hint' }, T.eRaised(raised)) : null, bare ? h('p', { class: 'hint' }, T.noPhotoN(bare)) : null, count > 150 ? h('p', { class: 'warn' }, T.eFree(count - 150)) : null, h('button', { type: 'button', class: 'main big', onclick: make }, T.file), h('p', { class: kind && !kind.draft ? 'warn' : 'hint' }, kind && !kind.draft ? T.fileAdd : T.fileDraft)] : went ? [h('p', { class: 'warn' }, T.offline), h('button', { type: 'button', onclick: () => { went = false; draw(); } }, T.again)] : h('p', {}, !R || first || busy[0] < busy[1] ? T.loading : T.nothingE), picks && !kind?.pick ? h('p', { class: 'warn' }, T.pickNeeds) : null, wait ? h('p', { class: 'hint' }, S.bulk === 'pick' ? T.eWait1(wait) : T.eWait(wait, money(Math.max(1, S.lot)))) : null, not ? h('p', { class: 'hint' }, T.eNot(not)) : null),
        h('details', { class: 'panel', open: !items.some((x) => choice(x.k)?.e) }, h('summary', {}, T.eStart), h('ol', {}, h('li', {}, T.eStart1), h('li', {}, T.eStart2), h('li', {}, T.eStart3))),
        h('section', { class: 'panel' }, h('div', { class: 'fields' }, sel(T.take, max, [[0, `${T.takeAll} (${many})`], [10, 10], [25, 25], [50, 50], [100, 100], [150, 150]], (v) => { ls.set('take', +v); draw(); }), S.bulk !== 'each' && sel(T.lot, Math.max(1, S.lot), [[1, money(1)], [2, money(2)], [3, money(3)], [5, money(5)], [10, money(10)]], (v) => setTo('lot', +v)), sel(T.ad, S.ad, Object.entries(Logic.AD).map(([k, v]) => [k, v.name]), (v) => setTo('ad', v)), sel(T.site, site, [['be', 'eBay.be'], ['nl', 'eBay.nl'], ['de', 'eBay.de'], ['com', 'eBay.com ($)']], (v) => { ls.set('site', v); draw(); })), h('div', { class: 'choices', role: 'radiogroup', 'aria-label': T.bulkT }, h('b', {}, T.bulkT), ['each', 'lot', 'pick', 'no'].map((k) => h('label', {}, h('input', { type: 'radio', name: 'bulk', checked: S.bulk === k, onchange: () => setTo('bulk', k) }), h('span', {}, T.bulks[k][0], h('small', {}, T.bulks[k][1]))))),
          h('label', { class: 'field' }, h('span', {}, T.noteAll), h('input', { type: 'text', maxlength: 300, value: S.note, placeholder: T.noteAllP, onchange: (e) => setTo('note', e.target.value.trim()) })), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: all2, onchange: (e) => { all2 = e.target.checked; draw(); } }), T.again2),
          h('h3', {}, T.tpl), h('p', { class: 'hint' }, T.tplP), tpl ? h('div', { class: 'row' }, h('span', {}, `✓ ${T.tplOn}: ${tpl.name}`), h('button', { type: 'button', onclick: () => { ls.set('tpl', null); draw(); } }, T.tplOff)) : h('button', { type: 'button', onclick: () => file.click() }, 'CSV…'), file)),
      h('ul', { class: 'ads' }, list.map((l) => h('li', {}, l.photo ? h('img', { class: 'face', src: photoUrl(l.photo), alt: '' }) : ((y) => (y ? face(as(y.c, l.lang, late)) : h('span')))(items.find((x) => x.k === l.key)), h('span', {}, h('b', {}, l.title), h('small', {}, [l.lot ? T.lotOf(l.n) : l.pick ? T.pickOf(l.pick.length) : l.qty > 1 ? `${l.qty} ×` : '', Logic.AD[Kit.lang].langs[l.lang], l.cond].filter(Boolean).join(' · ')), h('span', { class: 'row' }, h('button', { type: 'button', class: 'lnk', onclick: () => copy(l.title) }, T.copyT), h('button', { type: 'button', class: 'lnk', onclick: () => copy(plain(l.text) + (l.pick ? '\n' + l.pick.map(([n, p, q]) => `${n}: ${money(p)} (${q})`).join('\n') : '')) }, T.copyX))), h('b', { class: 'tag' }, l.pick && l.pick.some((y) => y[1] !== l.price) ? T.from(money(l.price)) : money(l.price))))));
    };
    const plain = (t) => { const d = new DOMParser().parseFromString(t, 'text/html'); return [...d.querySelectorAll('p, li')].map((e) => (e.tagName === 'LI' ? '• ' : '') + e.textContent).join('\n'); };
    if (!P.on) { const n = () => T.pEbay(order().filter(([, st]) => st.qty && st.price).length); frame('ebay', locked(T.eT, n()), foot()); const t = $app.querySelector('.why h2'), say = () => { t.textContent = n(); }; screen = { data: say, change: say }; return; }
    frame('ebay', h('h1', {}, T.eT), body, foot()); screen = { draw, data: calmly(draw), change: calmly(draw), late: calmly(draw) }; draw();
  }

  // ---- Cardmarket ----
  function marketScreen() {
    const body = h('div'); let hide = ls.get('hide', false), hold = new Set();
    const draw = () => {
      const all = order().filter(([, st]) => st.qty && st.price), todo = all.filter(([, st]) => st.cm < st.qty), some = hide ? all.filter(([x, st]) => st.cm < st.qty || hold.has(x.k)) : all, groups = new Map(); for (const e of some) groups.get(e[0].setId)?.push(e) || groups.set(e[0].setId, [e]);
      put(body, h('div', { class: 'row bar' }, h('b', {}, todo.length ? T.mLeft(todo.length) : all.length ? T.mAll : T.none), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: hide, onchange: (e) => { hide = e.target.checked; hold = new Set(); ls.set('hide', hide); draw(); } }), T.mHide), h('button', { type: 'button', onclick: () => save('cardstand-cardmarket.csv', '\ufeff' + Logic.toCsv([['idProduct', 'name', 'set', 'number', 'version', 'language', 'condition', 'quantity', 'price'], ...todo.map(([x, st]) => [x.cm || '', x.c.n, x.set, x.c.l, verName(x.v, 'en'), Logic.AD.en.langs[st.lang], st.cond, st.qty - st.cm, st.price.toFixed(2)])])) }, T.mCsv)),
        [...groups.values()].slice(0, 80).map((g) => h('section', { class: 'mset' }, h('h2', {}, g[0][0].set), h('ul', { class: 'plain' }, g.map(([x, st]) => h('li', { class: st.cm >= st.qty ? 'done' : '' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.cm >= st.qty, 'aria-label': `${T.mTick}: ${x.c.n}`, onchange: (e) => { hold.add(x.k); choose(x.k, { m: e.target.checked ? st.qty : null }); } })), h('span', {}, h('b', {}, `${as(x.c, st.lang, late).n} ${x.c.l}`), h('small', {}, `${verName(x.v)} · ${Logic.AD[Kit.lang].langs[st.lang]} · ${st.cond} · ${st.qty} ×`)), h('b', {}, money(st.price)), h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: x.cm ? `https://www.cardmarket.com/en/Pokemon/Products?idProduct=${x.cm}${{ en: '&language=1', fr: '&language=2', de: '&language=3', es: '&language=4', it: '&language=5', ja: '&language=7', pt: '&language=8', ko: '&language=10' }[st.lang] || ''}` : `https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=${encodeURIComponent(x.c.n)}` }, T.mOpen)))))));
    };
    if (!P.on) { frame('market', locked(T.mT, T.pMarket), foot()); screen = {}; return; }
    frame('market', h('h1', {}, T.mT), h('p', { class: 'lead' }, T.mP), body, foot()); screen = { draw, data: calmly(draw), change: calmly(draw), late: calmly(draw) }; draw();
  }

  // ---- the shop page ----
  function qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`; const s = h('svg', { viewBox: `0 0 ${n + 6} ${n + 6}`, class: 'qr', 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': 'QR' }); s.append(h('path', { d })); return s; }
  function shopScreen() {
    const body = h('div', { class: 'panels wide' });
    const draw = () => {
      const url = `${location.origin}/s/${slug}`, n = items.reduce((a, x) => a + state(x).qty, 0), text = (label, key, ph, max) => h('label', { class: 'field' }, h('span', {}, label), h('input', { type: 'text', maxlength: max, value: S[key], placeholder: ph, onchange: (e) => setTo(key, e.target.value.trim()) }));
      put(body, h('section', { class: 'panel go' }, h('h2', {}, S.shop ? T.wOpen : T.wP.split('.')[0] + '.'), h('p', {}, S.shop ? T.bCards(n) : T.wClosed), S.shop ? [h('a', { class: 'url', href: url, target: '_blank' }, url.replace('https://', '')), h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: () => copy(url) }, T.wCopy), navigator.share && h('button', { type: 'button', onclick: () => navigator.share({ title: S.name || 'Cardstand', url }).catch(() => 0) }, T.wShare), h('a', { class: 'btn', href: url, target: '_blank' }, T.wSee)), qr(url)] : null, h('button', { type: 'button', class: S.shop ? '' : 'main big', onclick: () => setTo('shop', S.shop ? 0 : 1) }, S.shop ? T.wOff : T.wOn)),
        h('section', { class: 'panel' }, text(T.wName, 'name', T.wNameP, 40), text(T.wContact, 'contact', T.wContactP, 80), sel(T.wOrder, S.order, [[0, T.wOrder0], [2, money(2)], [3, money(3)], [5, money(5)], [10, money(10)], [20, money(20)]], (v) => setTo('order', +v)), h('p', { class: 'hint' }, T.wOrderP), h('p', { class: 'warn' }, T.wWarn), h('p', { class: 'hint' }, T.wP)));
    };
    if (!P.on) { frame('shop', locked(T.wT, T.pShop), foot()); screen = {}; return; }
    frame('shop', h('h1', {}, T.wT), body, foot()); screen = { draw, data: calmly(draw), change: calmly(draw), late: calmly(draw) }; draw();
  }

  // ---- more ----
  let installer = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; });
  function premiumPanel() {
    if (!P.on) return h('section', { class: 'panel premium' }, h('h2', {}, 'Pickle Premium'), P.until ? h('p', { class: 'warn' }, T.pOver) : null, h('p', {}, T.pT), h('button', { type: 'button', class: 'main', onclick: offer }, T.pSee), h('b', {}, T.pHave), codeForm());
    const made = h('div', { class: 'made', 'aria-live': 'polite' }); let days = 30;
    return h('section', { class: 'panel premium' }, h('h2', {}, 'Pickle Premium'), h('p', {}, '✓ ' + (P.kind === 'owner' ? T.pOwner : P.until ? T.pUntil(new Date(P.until).toLocaleDateString(Kit.lang === 'nl' ? 'nl-BE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) : T.pRuns)), P.kind === 'gumroad' && h('p', { class: 'hint' }, T.pStop),
      P.kind === 'owner' && [h('h3', {}, T.gT), h('p', { class: 'hint' }, T.gP), h('div', { class: 'row' }, sel(T.gFor, days, [[30, T.g30], [365, T.g365], [0, T.g0]], (v) => { days = +v; }), h('button', { type: 'button', onclick: async () => { try { const { code } = await Store.post('/api/premium/gift', { days }); put(made, h('code', {}, code), h('button', { type: 'button', class: 'lnk', onclick: () => copy(code) }, T.gCopy)); } catch { toast(T.failed); } } }, T.gB)), made]);
  }
  function moreScreen() {
    frame('more', h('h1', {}, T.more), h('div', { class: 'panels wide' },
      h('section', { class: 'panel' }, h('h2', {}, T.sync), h('p', {}, '✓ ' + T.connected), h('p', { class: 'hint' }, T.readyP), h('div', { class: 'row' }, h('a', { class: 'btn', href: BINDERFUL }, T.binder), h('a', { class: 'btn', href: CHASE }, T.chase)), h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => { if (await confirm(T.leave, T.leaveQ, T.leave)) try { await Store.leave('/api/logout'); location.reload(); } catch { toast(T.offline); } } }, T.leave), h('button', { type: 'button', class: 'danger', onclick: async () => { if (await confirm(T.del, T.delQ, T.delB, '', true)) try { await Store.leave('/api/delete'); location.reload(); } catch { toast(T.offline); } } }, T.del))),
      premiumPanel(),
      h('section', { class: 'panel' }, h('h2', {}, T.set), sel(T.langA, Kit.lang, [['en', 'English'], ['nl', 'Nederlands']], (v) => { Kit.lang = v; T = Kit.T; route(); }), h('h3', {}, T.install), installer ? h('button', { type: 'button', class: 'main', onclick: () => { installer.prompt(); installer = null; } }, T.install) : h('p', { class: 'hint' }, T.installP), h('a', { class: 'btn', href: '#/sold' }, T.soldT))), foot()); screen = {};
  }

  // ---- start ----
  function route() {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const from = location.hash.match(/^#from=([A-Za-z0-9]{8})$/); T = Kit.T;
    if (from) { history.replaceState(null, '', '/'); return door(from[1]); } if (!Store.account) return door();
    const a = location.hash.split('/')[1]; ({ ebay: ebayScreen, market: marketScreen, shop: shopScreen, more: moreScreen, sold: soldScreen }[a] || stockScreen)(); scrollTo(0, 0);
  }
  // When the page is already there it is only filled in: an open window stays open and you stay where you were
  async function enter(here) { try { const m = await (await fetch('/api/me')).json(); if (m.account && setPremium(m)) here = false; if (m.slug) { slug = m.slug; ls.set('slug', slug); } } catch { /* offline */ } readSettings(); if (here) screen?.data?.(); else route(); read(); }
  addEventListener('hashchange', route); addEventListener('click', (e) => document.querySelectorAll('details.menu[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }));
  (async () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => 0);
    await Store.open(); readSettings(); route(); await Store.check(); if (!Store.account && $app.querySelector('nav')) route();
    try { const [s, r] = await Promise.all([Store.sets(), Store.rate(), Photos.load('/photos.json')]); sets = new Map(s.map((x) => [x.id, x])); rate = r; } catch { toast(T.offline); }
    if (Store.account) enter(!!$app.querySelector('nav'));
  })();
})();
