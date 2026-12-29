(() => {
  'use strict';
  const { ls, h, put, money, verName, face, toast, modal, confirm, copy, save, sel, amount, oneCard } = Kit, $app = document.getElementById('app');
  const BINDERFUL = 'https://binderful.misterpicklesstudios.workers.dev/', CHASE = 'https://chaselist.misterpicklesstudios.workers.dev/';
  let T = Kit.T, S = Logic.settings([]), items = [], own = [], sets = new Map(), rate = null, slug = ls.get('slug', ''), screen = null, busy = [0, 0], first = true;

  // ---- the numbers behind everything ----
  const readSettings = () => { S = Logic.settings(Store.all('s:')); };
  const choice = (k) => Store.get('i:' + k);
  // Every choice goes through here. Empty choices are not kept
  function choose(k, change) { const o = { ...choice(k), ...change }; for (const x of Object.keys(o)) if (o[x] === null || o[x] === undefined || o[x] === '' || (Array.isArray(o[x]) && !o[x].length)) delete o[x]; Store.set({ ['i:' + k]: Object.keys(o).length ? o : null }); }
  function state(x) {
    const o = choice(x.k), qty = Logic.forSale(x.own, o, S), price = Logic.price(x.market, o, S);
    return { o, qty, price, cond: Logic.condOf(o, S), lang: Logic.langOf(x.k, o), photos: o?.ph || [], ebay: Math.min(o?.e || 0, qty), cm: Math.min(o?.m || 0, qty) };
  }
  const forListing = (x, st, qty) => ({ key: x.k, name: x.c.n, no: x.no, set: x.set, setId: x.setId, version: verName(x.v, S.ad), rarity: x.c.r === 'None' ? '' : x.c.r, lang: st.lang, cond: st.cond, qty, price: st.price, photos: st.photos });

  // ---- the collection, read live from Binderful ----
  const cardsOf = new Map();
  function build() {
    items = [];
    for (const [k, n, t] of own) {
      const [id, ver] = k.split('|'), setId = Core.setIdOf(id), c = cardsOf.get(id); if (!c) continue; const s = sets.get(setId), v = Core.versions(c).find((x) => x.key === ver) || { key: ver, type: ver.split('.')[0], foil: '', stamp: [], subtype: '' };
      items.push({ k, own: n, t, id, setId, c, v, set: (s?.name || setId) + (JA.is(setId) ? ' (Japanese)' : ''), date: s?.date || '', no: c.l + (s?.official && /^\d+$/.test(c.l) ? '/' + String(s.official).padStart(c.l.length, '0') : ''), market: Core.price(v, 'EUR', rate)?.amount || 0, cm: (c.v.find((x) => x.cm) || {}).cm });
    }
  }
  let reading = null, again = false;
  async function read() {
    if (!Store.account) return; if (reading) { again = true; return reading; }
    reading = (async () => {
      let list = null; try { const r = await fetch('/api/collection'); if (r.status === 401) { await Store.check(); route(); return; } if (r.ok) list = (await r.json()).items; } catch { /* offline */ }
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

  // ---- frame ----
  const I = { stock: 'M4 9h16v11H4zM3 9l2-5h14l2 5M9 13h6', ebay: 'M3 12V4h8l10 10-8 8zM7.500 7.500v.01', market: 'M5 4h14v16H5zM8.500 9l1.500 1.500L12.500 8M8.500 15l1.500 1.500 2.500-2.500M15 9.500h1.500M15 15.500h1.500', shop: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5', more: 'M4 7h16M4 12h16M4 17h16' };
  const icon = (d) => { const s = h('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }); s.append(h('path', { d })); return s; };
  const live = h('span', { class: 'live' }), drawLive = () => { live.dataset.s = Store.state; live.title = Store.state === 'live' || Store.state === 'busy' ? T.live : T.off; }; Store.onStatus(drawLive);
  function frame(at, ...kids) {
    const tab = (id, hash) => h('a', { href: hash, class: at === id ? 'here' : '', 'aria-current': at === id ? 'page' : null }, icon(I[id]), h('span', {}, T[id]));
    put($app, h('header', {}, h('a', { class: 'brand', href: '#/' }, h('img', { src: '/icon.svg', width: 40, height: 40, alt: '' }), 'Cardstand'), at && live), at && h('nav', {}, tab('stock', '#/'), tab('ebay', '#/ebay'), tab('market', '#/market'), tab('shop', '#/shop'), tab('more', '#/more')), h('div', { class: 'awning', 'aria-hidden': 'true' }), h('main', { class: at || 'door' }, kids)); drawLive();
  }
  const foot = () => h('footer', {}, h('img', { src: '/pickle.svg', width: 34, height: 30, alt: '' }), h('p', {}, h('a', { href: 'https://misterpicklestudios.github.io/PicklePortfolio/' }, T.by)), h('small', {}, T.legal));
  const setTo = (k, v) => Store.set({ ['s:' + k]: v });

  // ---- not connected yet ----
  function door(code) {
    const steps = h('ol', { class: 'steps' }, [[T.s1, T.s1p], [T.s2, T.s2p], [T.s3, T.s3p]].map(([a, b]) => h('li', {}, h('b', {}, a), h('span', {}, b)))), go = async (c, b) => { if (b) b.disabled = true; try { await Store.connectCode(c); toast('✓ ' + T.connected); await enter(); } catch (e) { toast(e.status === 422 ? T.badCode : T.offline); if (b) b.disabled = false; } };
    const type = () => { const inp = h('input', { type: 'text', autocapitalize: 'characters', autocomplete: 'off', placeholder: 'ABCD EFGH', 'aria-label': T.haveCode }), d = modal('ask', h('h2', {}, T.haveCode), h('p', {}, T.codeP), h('form', { onsubmit: async (e) => { e.preventDefault(); await go(inp.value); if (Store.account) d.close(); } }, inp, h('button', { class: 'main' }, T.readyB))); inp.focus(); };
    frame('', code ? h('section', { class: 'hello' }, h('h1', {}, T.ready), h('p', {}, T.readyP), h('button', { type: 'button', class: 'main big', onclick: (e) => go(code, e.currentTarget) }, T.readyB))
      : h('section', { class: 'hello' }, h('h1', {}, T.heroT), h('p', {}, T.heroP), h('a', { class: 'btn main big', href: BINDERFUL + '#cardstand' }, T.connect), h('small', {}, T.connectP), h('button', { type: 'button', class: 'lnk', onclick: type }, T.haveCode)), steps, foot()); screen = {};
  }

  // ---- stock ----
  const view = { q: '', set: '', show: 'sale', sort: ls.get('sort', 'worth') };
  function rulesPanel(redraw) {
    const num = (label, key, min, max, unit) => h('label', { class: 'field' }, h('span', {}, label), h('span', { class: 'unit' }, h('input', { type: 'text', inputmode: 'decimal', value: String(S[key]).replace('.', Kit.lang === 'nl' ? ',' : '.'), onchange: (e) => { const n = amount(e.target.value); if (n >= min && n <= max) setTo(key, n); e.target.value = String(S[key]).replace('.', Kit.lang === 'nl' ? ',' : '.'); redraw(); } }), unit));
    return h('div', { class: 'fields' }, sel(T.keep, S.keep, [0, 1, 2, 3, 4].map((n) => [n, n]), (v) => { setTo('keep', +v); redraw(); }), num(T.pct, 'pct', 1, 500, '%'), num(T.min, 'min', 0.01, 100, '€'), sel(T.step, S.step, [[1, money(0.01)], [5, money(0.05)], [10, money(0.1)], [50, money(0.5)], [100, money(1)]], (v) => { setTo('step', +v); redraw(); }), sel(T.cond, S.cond, Logic.CONDS.map((c) => [c, `${c} · ${COND_T.en[c]}`]), (v) => { setTo('cond', v); redraw(); }));
  }
  function filtered() {
    const w = view.q.trim().toLowerCase().split(/\s+/).filter(Boolean), out = [];
    for (const x of items) { const st = state(x), o = st.o; if (view.set && x.setId !== view.set) continue; if (!{ sale: st.qty, no: !st.qty, noprice: !st.price, photo: st.photos.length, ebay: o?.e, market: o?.m, all: 1 }[view.show]) continue; if (w.length && !w.every((q) => `${x.c.n} ${x.c.j || ''} ${x.no} ${x.set} ${verName(x.v)}`.toLowerCase().includes(q))) continue; out.push([x, st]); }
    const by = { worth: (a, b) => b[1].price - a[1].price, new: (a, b) => b[0].t - a[0].t, set: () => 0, name: (a, b) => a[0].c.n.localeCompare(b[0].c.n) }; return out.sort((a, b) => by[view.sort](a, b) || b[0].date.localeCompare(a[0].date) || a[0].setId.localeCompare(b[0].setId) || Core.byNumber(a[0].c, b[0].c) || a[0].k.localeCompare(b[0].k));
  }
  function row(x) {
    const e = h('li', { class: 'item', 'data-k': x.k }), qty = h('output', {}), of = h('small', {}), less = h('button', { type: 'button', 'aria-label': `${T.less}: ${x.c.n}`, onclick: () => step(-1) }, '−'), more = h('button', { type: 'button', 'aria-label': `${T.plus}: ${x.c.n}`, onclick: () => step(1) }, '+'), marks = h('span', { class: 'marks' }), hint = h('small', { class: 'hint' });
    const step = (d) => { const n = Math.max(0, Math.min(x.own, state(x).qty + d)); choose(x.k, { q: n, off: null }); };
    const cond = h('select', { 'aria-label': `${T.condL}: ${x.c.n}`, onchange: () => choose(x.k, { c: cond.value === S.cond ? null : cond.value }) }, Logic.CONDS.map((c) => h('option', { value: c }, c)));
    const price = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': `${T.price}: ${x.c.n}`, placeholder: '…', onfocus: () => price.select(), onkeydown: (k) => { if (k.key === 'Enter') price.blur(); }, onchange: () => { const n = amount(price.value); choose(x.k, { p: n && n !== Logic.price(x.market, { ...choice(x.k), p: null }, S) ? n : null }); e.update(); } });
    e.append(h('button', { type: 'button', class: 'thumb', 'aria-label': `${T.details}: ${x.c.n}`, onclick: () => sheet(x) }, face(x.c)), h('button', { type: 'button', class: 'what', onclick: () => sheet(x) }, h('b', {}, x.c.n), h('small', {}, `${x.set} · ${x.no}`), h('small', { class: 'ver' }, verName(x.v)), marks), h('label', { class: 'cond' }, cond), h('span', { class: 'qty' }, less, h('span', {}, qty, of), more), h('label', { class: 'price' }, h('i', {}, '€'), price, hint));
    e.x = x; e.update = () => {
      const st = state(x); e.classList.toggle('off', !st.qty); qty.textContent = st.qty; of.textContent = `${T.of} ${x.own}`; less.disabled = !st.qty; more.disabled = st.qty >= x.own; cond.value = st.cond; if (document.activeElement !== price) price.value = st.price ? st.price.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.') : ''; price.classList.toggle('mine', !!st.o?.p); price.classList.toggle('ask', !st.price);
      hint.textContent = !st.price ? T.noPrice : st.o?.p && x.market ? `${T.market1} ${money(x.market)}` : ''; put(marks, st.lang !== (JA.is(x.setId) ? 'ja' : 'en') && h('i', {}, st.lang.toUpperCase()), st.photos.length > 0 && h('i', { class: 'ph' }, T.photoN(st.photos.length)), st.ebay > 0 && h('i', { class: 'eb' }, 'eBay'), st.cm > 0 && h('i', { class: 'cm' }, 'Cardmarket'));
    }; e.update(); return e;
  }
  function stockScreen() {
    const stats = h('div', { class: 'stats' }), sum = h('summary', {}), rules = h('details', { class: 'rules' }, sum), tools = h('div', { class: 'tools' }), list = h('ul', { class: 'items' }), more = h('div', { class: 'more-row' }), load = h('p', { class: 'loading', hidden: true }); let shown = 60, some = [];
    const search = h('input', { type: 'search', placeholder: T.search, 'aria-label': T.search, value: view.q, oninput: () => { clearTimeout(search.t); search.t = setTimeout(() => { view.q = search.value; shown = 60; draw(); }, 160); } });
    const top = () => {
      let n = 0, total = 0; for (const x of items) { const st = state(x); n += st.qty; total += st.qty * st.price; } const sold = Store.all('o:').reduce((a, [, o]) => a + o.n * o.p, 0);
      put(stats, h('span', {}, h('b', {}, n), h('small', {}, T.forSale)), h('span', {}, h('b', {}, money(total)), h('small', {}, T.asking)), h('a', { href: '#/sold' }, h('b', {}, money(sold)), h('small', {}, T.soldL + ' ›')));
      put(sum, h('b', {}, T.rules), h('small', {}, [T.keepN(S.keep), T.pctN(S.pct), T.minN(money(S.min)), S.cond].join(' · '))); load.hidden = busy[0] >= busy[1]; load.textContent = T.adding(...busy);
    };
    const bulk = () => { const act = (change, ask) => async () => { menu.open = false; const all = some.map((x) => x[0]); if (all.length > 20 && !(await confirm(`${ask} · ${T.cards(all.length)}?`, '', ask))) return; const before = Object.fromEntries(all.map((x) => ['i:' + x.k, choice(x.k) || null])), next = {}; for (const x of all) { const o = { ...choice(x.k), ...change }; for (const y of Object.keys(o)) if (o[y] === null) delete o[y]; next['i:' + x.k] = Object.keys(o).length ? o : null; } Store.set(next); draw(); toast(T.bulkDone(all.length), () => { Store.set(before); draw(); }); };
      const menu = h('details', { class: 'menu' }, h('summary', {}, T.bulk), h('div', {}, h('button', { type: 'button', onclick: act({ off: 1, q: null }, T.bulkOff) }, T.bulkOff), h('button', { type: 'button', onclick: act({ off: null, q: null }, T.bulkOn) }, T.bulkOn), h('span', {}, T.bulkCond), h('div', { class: 'row' }, Logic.CONDS.map((c) => h('button', { type: 'button', onclick: act({ c: c === S.cond ? null : c }, `${T.bulkCond} ${c}`) }, c))))); return menu; };
    function draw() {
      if (!own.length) { put(list); put(more); put(tools); rules.hidden = true; put(stats); put(load); load.hidden = true; if (!first) put(list, h('li', { class: 'nothing' }, h('p', {}, T.noneYet), h('a', { class: 'btn main', href: BINDERFUL }, T.openBinder))); else put(list, h('li', { class: 'nothing' }, T.loading)); return; }
      rules.hidden = false; top(); const ids = [...new Set(items.map((x) => x.setId))].sort((a, b) => (sets.get(b)?.date || '').localeCompare(sets.get(a)?.date || '')); if (view.set && !ids.includes(view.set)) view.set = '';
      const pick = (label, value, options, on) => h('select', { 'aria-label': label, onchange: (e) => { on(e.target.value); shown = 60; draw(); } }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
      put(tools, pick(T.allSets, view.set, [['', T.allSets], ...ids.map((id) => [id, items.find((x) => x.setId === id).set])], (v) => { view.set = v; }), pick(T.show.all, view.show, Object.entries(T.show), (v) => { view.show = v; }), pick(T.sorts.worth, view.sort, Object.entries(T.sorts), (v) => { view.sort = v; ls.set('sort', v); }), bulk());
      some = filtered(); put(list, some.length ? some.slice(0, shown).map(([x]) => row(x)) : h('li', { class: 'nothing' }, busy[0] < busy[1] ? T.loading : T.none)); drawMore();
    }
    const drawMore = () => put(more, some.length > shown && h('button', { type: 'button', onclick: () => { list.append(...some.slice(shown, shown + 120).map(([x]) => row(x))); shown += 120; drawMore(); } }, T.moreN(some.length - shown)));
    rules.append(rulesPanel(() => { top(); for (const e of list.children) e.update?.(); }));
    frame('stock', stats, rules, h('div', { class: 'find' }, search, tools), load, list, more, foot()); draw();
    screen = { data: () => { if (list.contains(document.activeElement) && document.activeElement.matches('input')) { document.activeElement.addEventListener('blur', () => setTimeout(() => screen?.data?.(), 200), { once: true }); return top(); } draw(); }, change: (keys) => { top(); const all = keys.some((k) => k.startsWith('s:')); for (const e of list.children) if (e.x && (all || keys.includes('i:' + e.x.k))) e.update(); } };
  }

  // ---- one card ----
  // Smaller, and without the place and time that a phone writes into its photos
  async function shrink(file) { const b = await createImageBitmap(file); for (const [max, q] of [[1600, 0.85], [1400, 0.75], [1100, 0.65]]) { const k = Math.min(1, max / Math.max(b.width, b.height)), c = h('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (out && out.size < 850000) return out; } throw new Error('too big'); }
  const photoUrl = (id) => `${location.origin}/p/${slug}/${id}.jpg`;
  function sheet(x) {
    const body = h('div', { class: 'info' }), shots = h('div', { class: 'shots' });
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden', 'aria-label': T.addPhoto, onchange: async () => { const fs = [...file.files]; file.value = ''; shots.classList.add('busy'); for (const f of fs) { if ((choice(x.k)?.ph || []).length >= 6) break; try { const r = await fetch('/api/photo', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: await shrink(f) }); if (!r.ok) throw 0; const { id } = await r.json(); choose(x.k, { ph: [...(choice(x.k)?.ph || []), id] }); } catch { toast(T.photoFail); } } shots.classList.remove('busy'); } });
    const drawShots = () => { const ph = choice(x.k)?.ph || []; put(shots, ph.map((id) => h('span', { class: 'shot' }, h('img', { src: photoUrl(id), alt: '' }), h('button', { type: 'button', 'aria-label': T.delPhoto, onclick: () => { choose(x.k, { ph: ph.filter((y) => y !== id) }); Store.post('/api/photo/delete', { id }).catch(() => 0); } }, '×'))), ph.length < 6 && h('button', { type: 'button', class: 'add', onclick: () => file.click() }, h('b', {}, '+'), T.addPhoto)); };
    const draw = () => {
      const st = state(x), num = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': T.price, value: st.price ? st.price.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.') : '', onfocus: () => num.select(), onchange: () => { const n = amount(num.value); choose(x.k, { p: n || null }); } });
      drawShots(); put(body, h('h2', {}, x.c.n), h('p', { class: 'where' }, `${x.set} · ${x.no} · ${verName(x.v)}`),
        h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', {}, T.price), h('span', { class: 'unit' }, num, '€')), sel(T.condL, st.cond, Logic.CONDS.map((c) => [c, `${c} · ${COND_T.en[c]}`]), (v) => choose(x.k, { c: v === S.cond ? null : v })), sel(T.lang, st.lang, Logic.LANGS.map((l) => [l, Logic.AD[Kit.lang].langs[l]]), (v) => choose(x.k, { l: v === (JA.is(x.setId) ? 'ja' : 'en') ? null : v }))),
        h('p', { class: 'hint' }, st.price ? `${x.market ? `${T.market1} ${money(x.market)}. ` : ''}${T.net(money(Math.max(0, st.price - Logic.fees(st.price))))}.` : T.noPrice, st.o?.p && x.market ? [' ', h('button', { type: 'button', class: 'lnk', onclick: () => choose(x.k, { p: null }) }, T.reset)] : null),
        h('h3', {}, T.photos), h('p', { class: 'hint' }, T.photoP), shots, file, h('label', { class: 'field' }, h('span', {}, T.note), h('input', { type: 'text', maxlength: 160, value: st.o?.n || '', placeholder: T.noteP, onchange: (e) => choose(x.k, { n: e.target.value.trim() || null }) })),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'sold', onclick: () => { d.close(); sell(x); } }, T.sold), h('button', { type: 'button', onclick: () => choose(x.k, st.qty ? { off: 1, q: null } : { off: null, q: x.own }) }, st.qty ? T.keepIt : T.sellThis)));
    };
    const d = modal('card', h('div', { class: 'pic' }, face(x.c, true)), body), off = Store.on((keys) => { if (!keys.includes('i:' + x.k)) return; const a = document.activeElement; if (a && body.contains(a) && a.matches('input[type=text]') && a.value !== a.defaultValue && !keys.length) return; draw(); }); d.addEventListener('close', off); draw();
  }
  function sell(x) {
    const st = state(x), n = h('input', { type: 'number', min: 1, max: x.own, value: 1, 'aria-label': T.count }), p = h('input', { type: 'text', inputmode: 'decimal', value: st.price ? st.price.toFixed(2).replace('.', Kit.lang === 'nl' ? ',' : '.') : '', 'aria-label': T.each }); let w = ls.get('where', st.ebay ? 'ebay' : 'shop');
    const d = modal('ask', h('h2', {}, T.soldQ), h('p', {}, `${x.c.n} · ${x.set} · ${x.no} · ${verName(x.v)}`), h('form', { onsubmit: async (e) => {
      e.preventDefault(); const q = Math.max(1, Math.min(x.own, +n.value || 1)), b = d.querySelector('.main'); b.disabled = true;
      try { await Store.post('/api/sold', { key: x.k, n: q }); } catch { b.disabled = false; return toast(T.failed); }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), o = choice(x.k) || {}, now = {}; if (o.q > 0) now.q = Math.max(0, o.q - q); if (o.e) now.e = Math.max(0, o.e - q) || null; if (o.m) now.m = Math.max(0, o.m - q) || null;
      Store.set({ ['o:' + id]: { k: x.k, t: `${x.c.n} ${x.no} · ${x.set}`.slice(0, 160), n: q, p: amount(p.value), w, d: Date.now() } }); if (Object.keys(now).length) choose(x.k, now); ls.set('where', w);
      const y = own.find((i) => i[0] === x.k); if (y) y[1] -= q; own = own.filter((i) => i[1] > 0); build(); screen?.data?.(); read(); d.close();
      const also = [w !== 'ebay' && o.e && 'eBay', w !== 'cardmarket' && o.m && 'Cardmarket'].filter(Boolean); toast(`${T.soldOk(q)}${also.length ? '. ' + T.alsoOff(also.join(' & ')) : ''}`, () => unsell('o:' + id));
    } }, h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', {}, T.count + ` (${T.of} ${x.own})`), n), h('label', { class: 'field' }, h('span', {}, T.each), h('span', { class: 'unit' }, p, '€')), sel(T.where, w, Object.entries(T.wheres), (v) => { w = v; })), h('button', { class: 'main big' }, T.soldB)));
  }
  async function unsell(key) { const o = Store.get(key); if (!o) return; try { await Store.post('/api/sold', { key: o.k, n: -o.n }); Store.set({ [key]: null }); await read(); screen?.data?.(); } catch { toast(T.failed); } }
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
    const draw = () => {
      const max = +ls.get('take', 0), site = ls.get('site', 'be'), tpl = ls.get('tpl', null), left = order().map(([x, st]) => forListing(x, st, all2 ? st.qty : st.qty - st.ebay)).filter((x) => x.qty > 0);
      let list = Logic.listings(left, S), wait = list.wait; list.sort((a, b) => b.price - a.price); const many = list.length; if (max) list = list.slice(0, max); const total = list.reduce((a, l) => a + l.price * l.qty, 0), net = list.reduce((a, l) => a + (l.price - Logic.fees(l.price)) * l.qty, 0), bare = list.filter((l) => !l.lot && !l.photos.length).length;
      const make = () => {
        const f = Logic.ebayFile(list, { site, template: tpl?.text, photo: photoUrl }); if (!f) return toast(T.tplBad); save(`cardstand-ebay-${new Date().toISOString().slice(0, 10)}.csv`, f.text);
        setTimeout(async () => { if (!(await confirm(T.marked(list.length), T.up + ' ' + T.markP, T.yes, T.no))) return; mark(list); toast(T.markOk); }, 900);
      };
      const mark = (ls2) => { const set = {}; for (const l of ls2) for (const y of l.lot || [l.x]) set['i:' + y.key] = { ...choice(y.key), e: (all2 ? 0 : choice(y.key)?.e || 0) + y.qty }; Store.set(set); };
      const file = h('input', { type: 'file', accept: '.csv,text/csv', class: 'hidden', 'aria-label': T.tpl, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; const text = f.size < 400000 ? await f.text() : ''; if (!text || !Logic.ebayFile([], { template: text })) return toast(T.tplBad); ls.set('tpl', { text: text.slice(0, 60000), name: f.name }); draw(); } });
      put(body, h('div', { class: 'panels' },
        h('section', { class: 'panel go' }, !first && h('h2', {}, T.eN(list.length)), list.length ? [h('p', {}, T.eSum(money(total), money(Math.max(0, net)))), bare ? h('p', { class: 'hint' }, T.noPhotoN(bare)) : null, list.length > 150 ? h('p', { class: 'warn' }, T.eFree(list.length - 150)) : null, h('button', { type: 'button', class: 'main big', onclick: make }, T.file), h('p', { class: tpl && !Logic.ebayFile([], { template: tpl.text })?.draft ? 'warn' : 'hint' }, tpl && !Logic.ebayFile([], { template: tpl.text })?.draft ? T.fileAdd : T.fileDraft)] : h('p', {}, first || busy[0] < busy[1] ? T.loading : T.nothingE), wait ? h('p', { class: 'hint' }, T.eWait(wait, money(S.lot))) : null),
        h('details', { class: 'panel', open: !items.some((x) => choice(x.k)?.e) }, h('summary', {}, T.eStart), h('ol', {}, h('li', {}, T.eStart1), h('li', {}, T.eStart2), h('li', {}, T.eStart3))),
        h('section', { class: 'panel' }, h('div', { class: 'fields' }, sel(T.take, max, [[0, `${T.takeAll} (${many})`], [10, 10], [25, 25], [50, 50], [100, 100], [150, 150]], (v) => { ls.set('take', +v); draw(); }), sel(T.lot, S.lot, [[0, T.lotNo], [1, money(1)], [2, money(2)], [3, money(3)], [5, money(5)], [10, money(10)]], (v) => setTo('lot', +v)), sel(T.ad, S.ad, [['nl', 'Nederlands'], ['en', 'English']], (v) => setTo('ad', v)), sel(T.site, site, [['be', 'eBay.be'], ['nl', 'eBay.nl'], ['de', 'eBay.de'], ['com', 'eBay.com ($)']], (v) => { ls.set('site', v); draw(); })), h('p', { class: 'hint' }, T.lotP),
          h('label', { class: 'field' }, h('span', {}, T.noteAll), h('input', { type: 'text', maxlength: 300, value: S.note, placeholder: T.noteAllP, onchange: (e) => setTo('note', e.target.value.trim()) })), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: all2, onchange: (e) => { all2 = e.target.checked; draw(); } }), T.again2),
          h('h3', {}, T.tpl), h('p', { class: 'hint' }, T.tplP), tpl ? h('div', { class: 'row' }, h('span', {}, `✓ ${T.tplOn}: ${tpl.name}`), h('button', { type: 'button', onclick: () => { ls.set('tpl', null); draw(); } }, T.tplOff)) : h('button', { type: 'button', onclick: () => file.click() }, 'CSV…'), file)),
      h('ul', { class: 'ads' }, list.slice(0, 150).map((l) => h('li', {}, l.photos[0] ? h('img', { class: 'face', src: photoUrl(l.photos[0]), alt: '' }) : face(items.find((x) => x.k === l.x.key).c), h('span', {}, h('b', {}, l.title), h('small', {}, [l.lot ? T.lotOf(l.lot.reduce((a, y) => a + y.qty, 0)) : l.qty > 1 ? `${l.qty} ×` : '', Logic.AD[Kit.lang].langs[l.x.lang], l.cond].filter(Boolean).join(' · ')), h('span', { class: 'row' }, h('button', { type: 'button', class: 'lnk', onclick: () => copy(l.title) }, T.copyT), h('button', { type: 'button', class: 'lnk', onclick: () => copy(plain(l.text)) }, T.copyX))), h('b', { class: 'tag' }, money(l.price))))));
    };
    const plain = (t) => { const d = new DOMParser().parseFromString(t, 'text/html'); return [...d.querySelectorAll('p, li')].map((e) => (e.tagName === 'LI' ? '• ' : '') + e.textContent).join('\n'); };
    frame('ebay', h('h1', {}, T.eT), body, foot()); draw(); screen = { draw, data: calmly(draw), change: calmly(draw) };
  }

  // ---- Cardmarket ----
  function marketScreen() {
    const body = h('div'); let hide = ls.get('hide', false), hold = new Set();
    const draw = () => {
      const all = order().filter(([, st]) => st.qty && st.price), todo = all.filter(([, st]) => st.cm < st.qty), some = hide ? all.filter(([x, st]) => st.cm < st.qty || hold.has(x.k)) : all, groups = new Map(); for (const e of some) groups.get(e[0].setId)?.push(e) || groups.set(e[0].setId, [e]);
      put(body, h('div', { class: 'row bar' }, h('b', {}, todo.length ? T.mLeft(todo.length) : all.length ? T.mAll : T.none), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: hide, onchange: (e) => { hide = e.target.checked; hold = new Set(); ls.set('hide', hide); draw(); } }), T.mHide), h('button', { type: 'button', onclick: () => save('cardstand-cardmarket.csv', '\ufeff' + Logic.toCsv([['idProduct', 'name', 'set', 'number', 'version', 'language', 'condition', 'quantity', 'price'], ...todo.map(([x, st]) => [x.cm || '', x.c.n, x.set, x.c.l, verName(x.v, 'en'), Logic.AD.en.langs[st.lang], st.cond, st.qty - st.cm, st.price.toFixed(2)])])) }, T.mCsv)),
        [...groups.values()].slice(0, 80).map((g) => h('section', { class: 'mset' }, h('h2', {}, g[0][0].set), h('ul', { class: 'plain' }, g.map(([x, st]) => h('li', { class: st.cm >= st.qty ? 'done' : '' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.cm >= st.qty, 'aria-label': `${T.mTick}: ${x.c.n}`, onchange: (e) => { hold.add(x.k); choose(x.k, { m: e.target.checked ? st.qty : null }); } })), h('span', {}, h('b', {}, `${x.c.n} ${x.c.l}`), h('small', {}, `${verName(x.v)} · ${Logic.AD[Kit.lang].langs[st.lang]} · ${st.cond} · ${st.qty} ×`)), h('b', {}, money(st.price)), h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: x.cm ? `https://www.cardmarket.com/en/Pokemon/Products?idProduct=${x.cm}` : `https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=${encodeURIComponent(x.c.n)}` }, T.mOpen)))))));
    };
    frame('market', h('h1', {}, T.mT), h('p', { class: 'lead' }, T.mP), body, foot()); draw(); screen = { draw, data: calmly(draw), change: calmly(draw) };
  }

  // ---- the shop page ----
  function qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`; const s = h('svg', { viewBox: `0 0 ${n + 6} ${n + 6}`, class: 'qr', 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': 'QR' }); s.append(h('path', { d })); return s; }
  function shopScreen() {
    const body = h('div', { class: 'panels wide' });
    const draw = () => {
      const url = `${location.origin}/s/${slug}`, n = items.reduce((a, x) => a + state(x).qty, 0), text = (label, key, ph, max) => h('label', { class: 'field' }, h('span', {}, label), h('input', { type: 'text', maxlength: max, value: S[key], placeholder: ph, onchange: (e) => setTo(key, e.target.value.trim()) }));
      put(body, h('section', { class: 'panel go' }, h('h2', {}, S.shop ? T.wOpen : T.wP.split('.')[0] + '.'), h('p', {}, S.shop ? T.bCards(n) : T.wClosed), S.shop ? [h('a', { class: 'url', href: url, target: '_blank' }, url.replace('https://', '')), h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: () => copy(url) }, T.wCopy), navigator.share && h('button', { type: 'button', onclick: () => navigator.share({ title: S.name || 'Cardstand', url }).catch(() => 0) }, T.wShare), h('a', { class: 'btn', href: url, target: '_blank' }, T.wSee)), qr(url)] : null, h('button', { type: 'button', class: S.shop ? '' : 'main big', onclick: () => setTo('shop', S.shop ? 0 : 1) }, S.shop ? T.wOff : T.wOn)),
        h('section', { class: 'panel' }, text(T.wName, 'name', T.wNameP, 40), text(T.wContact, 'contact', T.wContactP, 80), h('p', { class: 'warn' }, T.wWarn), h('p', { class: 'hint' }, T.wP)));
    };
    frame('shop', h('h1', {}, T.wT), body, foot()); draw(); screen = { draw, data: calmly(draw), change: calmly(draw) };
  }

  // ---- more ----
  let installer = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; });
  function moreScreen() {
    frame('more', h('h1', {}, T.more), h('div', { class: 'panels wide' },
      h('section', { class: 'panel' }, h('h2', {}, T.sync), h('p', {}, '✓ ' + T.connected), h('p', { class: 'hint' }, T.readyP), h('div', { class: 'row' }, h('a', { class: 'btn', href: BINDERFUL }, T.binder), h('a', { class: 'btn', href: CHASE }, T.chase)), h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => { if (await confirm(T.leave, T.leaveQ, T.leave)) try { await Store.leave('/api/logout'); location.reload(); } catch { toast(T.offline); } } }, T.leave), h('button', { type: 'button', class: 'danger', onclick: async () => { if (await confirm(T.del, T.delQ, T.delB, '', true)) try { await Store.leave('/api/delete'); location.reload(); } catch { toast(T.offline); } } }, T.del))),
      h('section', { class: 'panel' }, h('h2', {}, T.set), sel(T.langA, Kit.lang, [['en', 'English'], ['nl', 'Nederlands']], (v) => { Kit.lang = v; T = Kit.T; route(); }), h('h3', {}, T.install), installer ? h('button', { type: 'button', class: 'main', onclick: () => { installer.prompt(); installer = null; } }, T.install) : h('p', { class: 'hint' }, T.installP), h('a', { class: 'btn', href: '#/sold' }, T.soldT))), foot()); screen = {};
  }

  // ---- start ----
  function route() {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const from = location.hash.match(/^#from=([A-Za-z0-9]{8})$/); T = Kit.T;
    if (from) { history.replaceState(null, '', '/'); return door(from[1]); } if (!Store.account) return door();
    const a = location.hash.split('/')[1]; ({ ebay: ebayScreen, market: marketScreen, shop: shopScreen, more: moreScreen, sold: soldScreen }[a] || stockScreen)(); scrollTo(0, 0);
  }
  async function enter() { try { const m = await (await fetch('/api/me')).json(); if (m.slug) { slug = m.slug; ls.set('slug', slug); } } catch { /* offline */ } readSettings(); route(); read(); }
  Store.on((keys) => { if (keys.some((k) => k.startsWith('s:'))) readSettings(); screen?.change?.(keys); });
  addEventListener('hashchange', route); addEventListener('click', (e) => document.querySelectorAll('details.menu[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }));
  (async () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => 0);
    await Store.open(); readSettings(); route(); await Store.check(); if (!Store.account && $app.querySelector('nav')) route();
    try { const [s, r] = await Promise.all([Store.sets(), Store.rate(), Photos.load('/photos.json')]); sets = new Map(s.map((x) => [x.id, x])); rate = r; } catch { toast(T.offline); }
    if (Store.account) enter();
  })();
})();
