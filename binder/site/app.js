(() => {
  'use strict';
  const { ls } = Store, $app = document.getElementById('app'), CHASE = 'https://chaselist.misterpicklesstudios.workers.dev/', STAND = 'https://cardstand.misterpicklesstudios.workers.dev/', LEVELS = ['set', 'master', 'grand'];
  let lang = ls.get('lang', 'en'); if (!TEXT[lang]) lang = 'en';
  let T = TEXT[lang], sets = [], byId = new Map(), rate = null, screen = null;
  document.documentElement.lang = lang;

  // ---- vaults ----
  // here: the vault you are looking at. '' = all your cards, 'main' = the first one, otherwise the id of one you made
  let list0 = null, here = ls.get('vaultat', '');
  const vaults = () => (list0 ||= Store.all('v:').filter(([, v]) => Array.isArray(v)).sort((a, b) => String(a[1][0]).localeCompare(String(b[1][0])))), ids = () => Core.idsOf(vaults()), many = () => vaults().length > 0;
  const mainV = () => { const m = Store.get('s:main'); return Array.isArray(m) ? m : ['', null]; }, vname = (id) => (id === '' ? T.allV : id === 'main' ? mainV()[0] || T.mainV : vaults().find((v) => v[0] === id)?.[1][0] || '');
  const at = () => (!many() ? '' : here === '' || here === 'main' || vaults().some((v) => v[0] === here) ? here : ''), into = () => at() || 'main';
  const lie = (k) => Core.spreadOf(Store.get, ids(), k), have = (k) => { const n = Store.get('c:' + k) || 0; return !n || !at() ? n : lie(k)[at()]; };
  const own = (prefix = '') => Store.all('c:' + prefix).map(([k, n]) => [k, at() ? have(prefix + k) : n]).filter((x) => x[1] > 0);
  // Changes how many lie in the vault you look at. Looking at everything: new ones go to the main vault, and they leave that one first
  function laid(k, n) { const now = lie(k), d = n - have(k), v = into(); if (at() || d > 0) now[v] += d; else { let left = -d; for (const id of ['main', ...ids()]) { const x = Math.min(left, now[id]); now[id] -= x; left -= x; } } return Core.lay(ids(), k, now); }
  const before = (keys) => Object.fromEntries(keys.flatMap((k) => ['c:' + k, ...ids().map((id) => `p:${id}:${k}`)]).map((k) => [k, Store.get(k) ?? null])), setN = (k, n) => Store.set(laid(k, Math.max(0, Math.min(999, n))));
  const bkey = (set) => (at() && at() !== 'main' ? `q:${at()}:${set}` : 'b:' + set), level0 = (set) => { const l = Store.get(bkey(set)) || Store.get('b:' + set); return LEVELS.includes(l) ? l : 'set'; };
  const shelved = () => (at() === '' ? [...Store.all('b:').map(([k]) => k), ...ids().flatMap((id) => Store.all(`q:${id}:`).map(([k]) => k))] : Store.all(bkey('')).map(([k]) => k));

  // ---- small helpers ----
  function h(tag, props, ...kids) {
    const e = tag === 'svg' || tag === 'path' || tag === 'circle' ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || (v === false && !k.startsWith('aria-'))) continue; if (k.startsWith('aria-')) e.setAttribute(k, String(v)); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (['value', 'checked', 'textContent', 'srcObject', 'playsInline', 'muted'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
    e.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false)); return e;
  }
  // Like replaceChildren, but with the same freedom as h(): lists and nothings are fine
  const put = (e, ...kids) => { e.replaceChildren(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false)); };
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wide = () => innerWidth >= 860;
  const cur = () => Store.get('s:cur') || 'EUR', perPage = () => +Store.get('s:pockets') || 9;
  const money = (n, whole) => new Intl.NumberFormat(lang === 'nl' ? 'nl-BE' : 'en-IE', { style: 'currency', currency: cur(), maximumFractionDigits: whole || n >= 1000 ? 0 : 2, minimumFractionDigits: whole || n >= 1000 ? 0 : 2 }).format(n);
  const priceOf = (v) => Core.price(v, cur(), rate);
  const showPrice = (v) => { const p = priceOf(v); return p ? (p.about ? '± ' : '') + money(p.amount) : T.noPrice; };
  const nice = (s) => s.split(/[-_ ]/).map((w) => w && w[0].toUpperCase() + w.slice(1)).join(' ');
  const verName = (v) => [T[v.type] || nice(v.type), v.foil && (T.foils[v.foil] || nice(v.foil)), v.subtype && (T.subs[v.subtype] || nice(v.subtype)), ...v.stamp.map((s) => T.subs[s] || `${nice(s)}`)].filter(Boolean).join(' · ');
  const verShort = (v) => v.stamp.length ? '★' : v.foil ? nice(v.foil).split(' ').map((w) => w[0]).join('') + (v.foil.endsWith('ball') ? 'B' : '') : v.subtype ? (v.subtype === 'shadowless' ? 'SL' : '1') : v.type === 'reverse' ? 'R' : v.type === 'holo' ? 'H' : '';
  const picture = (id, img, big, done) => Photos.show(h('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }), Photos.options(id, img), big, done);
  const art = (url) => (url ? url + '.webp' : '');
  let toastTimer; const $toast = document.getElementById('toast');
  function toast(text, act, label) { clearTimeout(toastTimer); $toast.replaceChildren(h('span', {}, text), act ? h('button', { type: 'button', onclick: () => { $toast.className = ''; act(); } }, label || T.undo) : ''); $toast.className = 'on'; toastTimer = setTimeout(() => { $toast.className = ''; }, act ? 6000 : 3200); }
  function modal(cls, ...kids) {
    const born = performance.now();    const d = h('dialog', { class: cls, onclose: () => d.remove(), onclick: (e) => { if (e.target === d && performance.now() - born > 350) d.close(); } }, h('button', { type: 'button', class: 'x', 'aria-label': T.close, onclick: () => d.close() }, '×'), kids);
    document.body.append(d); d.showModal(); return d;
  }
  function confirm(text, yes, danger) { return new Promise((ok) => { let r = false; const d = modal('ask', h('p', {}, text), h('div', { class: 'row' }, h('button', { type: 'button', class: danger ? 'danger' : 'main', onclick: () => { r = true; d.close(); } }, yes), h('button', { type: 'button', onclick: () => d.close() }, T.cancel))); d.addEventListener('close', () => ok(r)); }); }
  const icon = (d) => { const s = h('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }); s.append(h('path', { d })); return s; };
  const I = { shelf: 'M4 4h4v16H4zM10 4h4v16h-4zM16.2 4.8l3.8-1 3.2 15.4-3.8 1z', scan: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 7h8v10H8z', vault: 'M4 4h16v15H4zM7 19v2M17 19v2M12 8a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 6.500v2.500M12 14v2.500M7 11.500h2.500M14.500 11.500H17', find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21', you: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 3.6-6.5 8-6.5s8 2.500 8 6.500' };
  const go = (hash) => { location.hash = hash; };
  const count = (e, n) => { // the number runs up to its new value
    const from = e._n ?? n, t0 = performance.now(); e._n = n; if (calm() || from === n) { e.textContent = money(n); return; }
    const f = (t) => { if (e._n !== n) return; const k = Math.min(1, (t - t0) / 600); e.textContent = money(from + (n - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
  };

  // ---- frame around every screen ----
  const live = h('a', { class: 'live', href: '#/you' });
  function drawLive() { const s = Store.state; live.dataset.s = s; live.title = live.ariaLabel = { live: T.syncOn(Store.devices), busy: T.syncBusy, off: T.syncOff, none: T.syncNone }[s]; live.replaceChildren(h('i'), s === 'live' && Store.devices > 1 ? h('b', {}, Store.devices) : ''); screen?.status?.(); }
  Store.onStatus(drawLive);
  const brand = h('a', { class: 'brand', href: '#/' }, h('img', { src: 'icon.svg', width: 38, height: 38, alt: '' }), 'Binderful');
  function frame(at, cls, ...kids) {
    const tab = (id, hash) => h('a', { href: hash, class: at === id ? 'here' : '', 'aria-current': at === id ? 'page' : null }, icon(I[id]), h('span', {}, T[id]));
    $app.replaceChildren(h('header', {}, brand, live), h('nav', {}, tab('shelf', '#/'), tab('vault', '#/vault'), tab('scan', cls === 'inset' ? '#/scan/' + ls.get('last', '') : '#/scan'), tab('find', '#/find'), tab('you', '#/you')), vbar(at, cls), h('main', { class: cls }, kids)); drawLive();
  }
  // The vaults, as tabs above everything that shows cards
  let tabAt = '', tabIn = false; const strip = h('div', { class: 'vbar' });
  function vbar(tab, cls) { tabAt = tab; tabIn = ['home', 'vaultbox'].includes(cls); drawBar(); return strip; }
  const goTo = (id) => { here = id; ls.set('vaultat', id); route(); };
  function drawBar() {
    const goal = tabAt === 'scan' || tabAt === 'find', now = goal ? into() : at(); strip.hidden = tabAt === 'you' || (!many() && (!tabIn || !Store.all('c:').length)); if (strip.hidden) return put(strip);
    const one = (id) => h('button', { type: 'button', 'aria-pressed': id === now, class: id === now ? 'on' : '', onclick: () => goTo(id) }, vname(id));
    put(strip, h('div', { class: 'vtabs', role: 'group', 'aria-label': T.vaultsL }, many() ? [goal ? h('span', {}, T.goesIn) : one(''), one('main'), vaults().map(([id]) => one(id))] : h('span', {}, T.vaultTip)), many() && now ? h('button', { type: 'button', class: 'round', title: T.editV, 'aria-label': `${T.editV}: ${vname(now)}`, onclick: () => vaultForm(now) }, '✎') : null, h('button', { type: 'button', class: 'plusv' + (many() ? ' few' : ''), 'aria-label': T.newV, title: T.newV, onclick: () => vaultForm() }, '+', h('span', {}, ' ' + T.newV)));
    strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => '23456789abcdefghjkmnpqrstuvwxyz2'[b % 32]).join('');
  // Make a vault, or change the name and what Cardstand may do with it. Resolves to its id
  function vaultForm(id) {
    return new Promise((ok) => {
      let made = null; const isMain = id === 'main', old = isMain ? mainV() : vaults().find((v) => v[0] === id)?.[1], sells = id && Core.selling(vaults(), mainV()).includes(id);
      const name = h('input', { type: 'text', maxlength: 40, placeholder: T.vaultPh, 'aria-label': T.nameV, value: old ? (isMain ? vname('main') : old[0]) : '', autocomplete: 'off' }), sell = h('input', { type: 'checkbox', checked: !!sells });
      const d = modal('ask vform', h('h2', {}, id ? T.editV : T.newV), id ? null : h('p', {}, T.newVP), h('form', { onsubmit: (e) => {
        e.preventDefault(); const n = name.value.trim().slice(0, 40); if (!n) return name.focus(); if ([...(isMain ? [] : ['main']), ...ids().filter((x) => x !== id)].some((x) => vname(x).toLowerCase() === n.toLowerCase())) return toast(T.sameName);
        made = id || newId(); const wasMain = Core.selling(vaults(), mainV()).includes('main');
        Store.set(isMain ? { 's:main': [n === T.mainV ? '' : n, sell.checked === sells ? mainV()[1] : +sell.checked] } : { ['v:' + made]: [n, +sell.checked], ...(id && sell.checked !== sells && mainV()[1] === null ? { 's:main': [mainV()[0], +wasMain] } : {}) });
        d.close(); if (!id) toast(sell.checked && mainV()[1] === null ? T.onlySells(n) : T.madeV(n));
      } }, name, h('label', { class: 'check' }, sell, T.sellV), h('div', { class: 'row' }, h('button', { class: 'main' }, id ? T.saveB : T.makeV), id && !isMain ? h('button', { type: 'button', class: 'danger', onclick: async () => { if (await confirm(T.delVQ(old[0], vname('main')), T.delV, true)) { d.close(); dropVault(id); } } }, T.delV) : null)));
      d.addEventListener('close', () => ok(made)); name.focus();
    });
  }
  // The cards of a vault that goes away lie in the main one again
  function dropVault(id) { const back = {}, out = {}; for (const [k, v] of [['v:' + id, Store.get('v:' + id)], ...Store.all(`p:${id}:`).map(([k, v]) => [`p:${id}:${k}`, v]), ...Store.all(`q:${id}:`).map(([k, v]) => [`q:${id}:${k}`, v])]) { back[k] = v; out[k] = null; if (k[0] === 'q' && !Store.get('b:' + k.split(':')[2])) { back['b:' + k.split(':')[2]] = null; out['b:' + k.split(':')[2]] = v; } } const n = vname(id); here = ''; ls.set('vaultat', ''); Store.set(out); toast(T.goneV(n), () => Store.set(back)); }

  // ---- numbers ----
  const ownSets = () => [...new Set(own().map(([k]) => Core.setIdOf(k.split('|')[0])))];
  const shelf = () => [...new Set([...shelved(), ...ownSets()])].filter((id) => byId.has(id)).sort((a, b) => byId.get(b).date.localeCompare(byId.get(a).date));
  const setCards = async (id, step, renew) => { const s = await Store.setOf(id, step, renew), extra = await Promise.all(Store.all(`x:${id}|`).map(([cid]) => oneCard(cid).catch(() => null))); return { ...s, cards: s.cards.concat(extra.filter(Boolean)) }; };
  async function oneCard(id) {
    const s = await Store.kept('st:' + Core.setIdOf(id)), hit = s?.v.cards.find((c) => c.id === id); if (hit) return hit;
    const k = await Store.kept('cd:' + id); if (k && Date.now() - k.t < 864e5) return k.v;
    const c = Core.trim(((c) => (JA.is(id) ? JA.card(c) : c))(await Store.json(JA.url(id, 'cards')))); c.n = Photos.name(id, c.n); Store.keep('cd:' + id, c); return c;
  }

  // ---- shelf ----
  const LOGO = (s) => { const urls = [art(s.logo), Photos.logo(s.id)].filter(Boolean), e = h('span', { class: 'logo' }, urls.length ? h('img', { src: urls.shift(), alt: s.name, loading: 'lazy', onerror: (x) => { if (urls.length) x.target.src = urls.shift(); else e.replaceChildren(s.name); } }) : s.name); return e; };
  // Japanese sets have no logo: their finest card looks out of the cover
  // Japanese sets wear their own booster pack and box as a logo. Only fetched when you can see them
  const near = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); e.target.fetchNow(); } }), { rootMargin: '400px' });
  function SEAL(s, other) {
    const e = h('span', { class: 'sealed', role: 'img', 'aria-label': s.name }), pic = (src, cls) => src && h('img', { src, alt: '', class: cls, draggable: 'false', onload: (x) => x.target.classList.toggle('wide', x.target.naturalWidth > x.target.naturalHeight * 0.7) });
    const fill = (g) => { if (g) { put(e, pic(g.logo, 'mark'), pic(g.pack, 'pack'), pic(g.box, 'box')); e.classList.toggle('shown', !g.logo); } else if (other) e.replaceWith(...[].concat(other())); };
    if (Photos.packs.has(s.id) && Photos.packs.get(s.id)) fill(Photos.packs.get(s.id)); else { e.fetchNow = () => Photos.sealed(s.id).then(fill); near.observe(e); } return e;
  }
  const FRONT = (s) => (JA.is(s.id) ? SEAL(s, () => CARD(s)) : LOGO(s)), TILE = (s) => (JA.is(s.id) ? h('span', { class: 'tilepic' }, SEAL(s, () => CROP(s))) : h('span', { class: 'tilepic' }, LOGO(s)));
  const CARD = (s) => { const id = Photos.cover(s.id); if (!id) return LOGO(s); const box = h('span', { class: 'front' }), low = h('span', { class: 'logo low' }, s.name); box.append(picture(id, '', false, (o) => { if (o) box.firstChild.classList.add('ok'); else { box.remove(); low.className = 'logo'; } })); return [box, low]; };
  const CROP = (s) => { const id = Photos.cover(s.id), e = h('span', { class: 'crop' + (id ? ' art' : '') }); e.append(id ? picture(id, '', false, (o) => { if (o) e.firstChild.classList.add('ok'); else { e.className = 'crop'; e.replaceChildren(LOGO(s)); } }) : LOGO(s)); return e; };
  const hue = (id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  const bars = (id) => { const l = level0(id); return h('span', { class: 'bar ' + l, 'data-l': l }, h('em', {}, T[l + 'S']), h('b', {}, ''), h('i', {}, h('u'))); };
  function setBars(b, cards) { const r = Core.progress(cards, b.dataset.l, have, cur(), rate), p = Core.percent(r); b.querySelector('u').style.width = p + '%'; b.querySelector('b').textContent = `${r.got}/${r.total}`; b.classList.toggle('full', p === 100); }
  function shelfScreen() {
    const ids = shelf();
    if (!ids.length && Store.all('c:').length) { screen = { change: () => { if (shelf().length) route(); } }; return frame('shelf', 'vaultbox', h('div', { class: 'novault' }, door(), h('h1', {}, T.emptyV(vname(at()))), h('p', {}, T.emptyVP), h('div', { class: 'row' }, h('a', { class: 'btn main', href: '#/sets' }, T.startSet), h('button', { type: 'button', onclick: () => { vaultScreen.pick = at(); here = ''; ls.set('vaultat', ''); go('#/vault'); } }, T.moveHere)))); }
    if (!ids.length) {
      const demo = ['#ff7d5c', '#7fd8c3', '', '#ffd96a', '', '#f3faf6', '', '#b9a6ff', '#d6f24b'];
      return frame('shelf', 'empty', h('div', { class: 'say' }, h('h1', {}, T.emptyT), h('p', {}, T.emptyP), h('div', { class: 'row' }, h('a', { class: 'btn main', href: '#/sets' }, T.startSet), h('a', { class: 'btn', href: '#/scan' }, T.startScan))),
        h('div', { class: 'demo', 'aria-hidden': 'true' }, h('div', { class: 'rings' }, h('i'), h('i'), h('i')), h('div', { class: 'page' }, demo.map((c, i) => h('span', { class: 'pocket' + (c ? ' in' : ''), style: `--d:${i * 0.12 + 0.3}s` }, c && h('i', { style: `background:${c}` }), h('small', {}, String(i + 1).padStart(3, '0')))))), foot());
    }
    const sum = h('strong', { class: 'sum' }, '…'), meta = h('p', {}, ''), graph = h('div', { class: 'graph' }), top = h('section', { class: 'top', hidden: true }), grid = h('div', { class: 'shelf' }), edit = h('button', { type: 'button', class: 'editb', 'aria-pressed': false, onclick: () => { const on = grid.classList.toggle('editing'); edit.setAttribute('aria-pressed', on); edit.textContent = on ? T.done : T.editShelf; } }, T.editShelf);
    const tiles = new Map(ids.map((id) => { const s = byId.get(id), b = bars(id), v = h('span', { class: 'val' }, ''); return [id, { b, v, el: h('div', { class: 'spot' }, h('button', { type: 'button', class: 'dropset', title: T.dropS, 'aria-label': `${T.dropS}: ${s.name}`, onclick: () => dropSet(id) }, '×'), h('a', { class: 'binder', href: '#/set/' + id, style: `--h:${hue(id)}` }, h('span', { class: 'cover' }, h('span', { class: 'spine' }), FRONT(s), JA.is(id) && h('span', { class: 'jp', title: T.langJa }, JA.bare(id))), h('span', { class: 'under' }, h('b', { class: 'name' }, s.name), v, b))) }]; }));
    grid.append(...[...tiles.values()].map((t) => t.el), h('a', { class: 'binder new', href: '#/sets' }, h('span', { class: 'cover' }, h('span', { class: 'plus' }, '+')), h('span', { class: 'under' }, h('b', { class: 'name' }, T.newBinder))));
    frame('shelf', 'home', h('section', { class: 'worth' }, h('div', {}, h('h1', {}, at() ? vname(at()) : T.total), sum, meta), graph), h('div', { class: 'shelfbar' }, edit), grid, top, foot());
    let run = 0;
    const fill = async () => {
      const my = ++run, best = []; let value = 0, n = 0, diff = 0, all = true;
      for (const [, v] of own()) { n += v; diff++; }
      meta.textContent = `${T.cardsN(n)} · ${T.diffN(diff)}`;
      await Promise.all([...tiles].map(async ([id, t]) => {
        try {
          const { cards } = await setCards(id); if (my !== run) return; let mine = 0;
          for (const c of cards) if (Core.setIdOf(c.id) === id) for (const v of Core.versions(c)) { const q = Core.count(have, c, v), p = q && priceOf(v); if (q) { mine += (p?.amount || 0) * q; if (p) best.push({ c, v, p: p.amount }); } }
          value += mine; setBars(t.b, cards); t.v.textContent = money(mine);
        } catch { all = false; }
      }));
      if (my !== run) return; count(sum, value); best.sort((a, b) => b.p - a.p);
      top.hidden = best.length < 3; top.replaceChildren(h('h2', {}, T.top), h('div', { class: 'strip' }, best.slice(0, 12).map(({ c, v }) => h('button', { type: 'button', class: 'mini', onclick: () => sheet(c) }, face(c, v), h('b', {}, showPrice(v)), h('small', {}, c.n)))));
      if (all && !at()) { const day = new Date().toISOString().slice(0, 10), eur = Math.round((cur() === 'USD' ? value / (rate || 1.1) : value) * 100) / 100; if (Math.abs((Store.get('w:' + day) ?? -1) - eur) > 0.5) Store.set({ ['w:' + day]: eur }); }
      if (!at()) drawGraph(graph);
    };
    screen = { change: (keys) => { if (keys.some((k) => k.startsWith('c:') || k.startsWith('b:'))) { if (shelf().join() === ids.join()) fill(); else { const d = document.querySelector('dialog[open]'); if (d) d.addEventListener('close', () => { if (screen === my) route(); }, { once: true }); else route(); } } } }; const my = screen; my.isShelf = true; fill();
  }
  function drawGraph(box) {
    const f = cur() === 'USD' ? rate || 1.1 : 1, pts = Store.all('w:').sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-90).map(([d, v]) => [Date.parse(d), v * f]); if (pts.length < 2) return box.replaceChildren();
    const [x0, x1] = [pts[0][0], pts[pts.length - 1][0]], ys = pts.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * 0.15 || 1, X = (x) => ((x - x0) / (x1 - x0)) * 300, Y = (y) => 76 - ((y - lo + pad) / (hi - lo + 2 * pad)) * 72;
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join(''), d = pts[pts.length - 1][1] - pts[0][1], s = h('svg', { viewBox: '0 0 300 80', preserveAspectRatio: 'none', role: 'img', 'aria-label': `${money(pts[0][1])} → ${money(pts[pts.length - 1][1])}` });
    s.append(h('path', { d: line + 'L300 80L0 80Z', class: 'area' }), h('path', { d: line, class: 'line' }));
    box.replaceChildren(s, h('small', { class: d >= 0 ? 'up' : 'down' }, `${d >= 0 ? '+' : '−'}${money(Math.abs(d))} ${T.sinceD(new Date(x0).toLocaleDateString(lang, { day: 'numeric', month: 'short' }))}`));
  }

  // A set off the shelf, after asking. Its cards go too: a binder on the shelf always shows what you have
  async function dropSet(id) {
    const s = byId.get(id), mine = own().filter(([k]) => Core.setIdOf(k.split('|')[0]) === id), n = mine.reduce((a, x) => a + x[1], 0), v = at();
    const yes = await new Promise((ok) => { let r = false; const d = modal('ask dropask', h('h2', {}, T.dropQ(s.name)), h('p', {}, n ? (v ? T.dropNV(n, vname(v)) : many() ? T.dropNA(n) : T.dropN(n)) : T.drop0), h('div', { class: 'row' }, h('button', { type: 'button', class: 'danger', onclick: () => { r = true; d.close(); } }, n ? T.dropYes(n) : T.dropS), h('button', { type: 'button', onclick: () => d.close() }, T.cancel))); d.addEventListener('close', () => ok(r)); });
    if (!yes) return false; const keys = mine.map((x) => x[0]), out = Object.assign({}, ...keys.map((k) => laid(k, 0))), shelfs = v ? [bkey(id)] : ['b:' + id, ...ids().map((x) => `q:${x}:${id}`), ...Store.all(`x:${id}|`).map(([c]) => `x:${id}|${c}`)], back = { ...before(keys), ...Object.fromEntries(shelfs.map((k) => [k, Store.get(k) ?? null])) };
    for (const k of shelfs) out[k] = null; Store.set(out); toast(T.dropped(s.name), () => { Store.set(back); if (screen?.isShelf) route(); }); return true;
  }

  // ---- the vault: every card you own ----
  function vaultScreen() {
    const opt = { sort: 'new', copies: false, double: false, set: '', ...ls.get('vault', {}) }, keepOpt = () => ls.set('vault', { sort: opt.sort, copies: opt.copies }); opt.double = false; opt.set = '';
    if (!own().length) { const any = Store.all('c:').length > 0; screen = { change: () => route() }; return frame('vault', 'vaultbox', h('div', { class: 'novault' }, door(), h('h1', {}, any ? T.emptyV(vname(at())) : T.vaultE), h('p', {}, any ? T.emptyVP : T.vaultEP), any ? h('button', { type: 'button', class: 'main', onclick: () => { vaultScreen.pick = at(); goTo(''); } }, T.moveHere) : null, h('div', { class: 'row' }, h('a', { class: 'btn main', href: '#/sets' }, T.startSet), h('a', { class: 'btn', href: '#/scan' }, T.startScan)))); }
    const tray = h('div', { class: 'tray', hidden: true }), sum = h('strong', { class: 'sum' }, '…'), facts = h('p', { class: 'facts' }), list = h('div', { class: 'flat vaultgrid' }), more = h('div', { class: 'more-row' }), q = h('input', { type: 'search', placeholder: T.findIn, 'aria-label': T.findIn, oninput: () => { clearTimeout(q.t); q.t = setTimeout(() => draw(true), 160); } }), tools = h('div', { class: 'tools' });
    frame('vault', 'vaultbox', h('section', { class: 'vaulthead' }, door(), h('div', {}, h('h1', {}, at() ? vname(at()) : many() ? T.allV : T.vaultT), sum, facts, h('div', { class: 'row' }, h('button', { type: 'button', class: 'sellb', onclick: askStand }, T.standO), h('button', { type: 'button', class: 'sellb', onclick: () => pick(true) }, T.pickB)))), h('div', { class: 'vaulttools' }, q, tools), list, more, tray);
    const my = (screen = {}); let all = [], size = 0, shown = 0, picking = false, some = []; const held = new Map(), picked = new Map(), tray0 = h('p', { 'aria-live': 'polite' });
    // Picking cards to put in another vault: a tap takes every copy, with - and + you take a part
    const key = (x) => `${x.c.id}|${x.v.key}`, target = h('select', { 'aria-label': T.toV });
    function pick(on, to) { if (on === picking) return; picking = on; picked.clear(); tray.hidden = !on; $app.classList.toggle('picking', on); if (on) targets(to || vaultScreen.pick); vaultScreen.pick = null; draw(false); drawTray(); }
    function targets(to) { put(target, ['main', ...vaults().map((v) => v[0])].filter((id) => id !== at()).map((id) => h('option', { value: id, selected: id === to }, vname(id))), h('option', { value: '+' }, '+ ' + T.newV)); if (!many()) target.value = '+'; else if (!to) target.value = vaults().map((v) => v[0]).find((id) => id !== at()) || 'main'; }
    function drawTray() { const n = [...picked.values()].reduce((a, b) => a + b, 0); tray0.textContent = n ? T.pickedN(n) : T.pickP; for (const b of tray.querySelectorAll('[data-n]')) b.disabled = !n; }
    function setPick(x, n) { n = Math.max(0, Math.min(x.n, n)); n ? picked.set(key(x), n) : picked.delete(key(x)); const e = list.querySelector(`[data-k="${CSS.escape(key(x))}"]`); if (e) e.replaceWith(tile(x, 0, false)); drawTray(); }
    async function moveIt() {
      let to = target.value; const what = [...picked]; if (!what.length) return; if (to === '+') { to = await vaultForm(); if (!to || screen !== my) return; }
      const back = before(what.map((x) => x[0])), out = {}; let n = 0; for (const [k, x] of what) { const now = lie(k), then = Core.move(now, at(), to, x); n += then[to] - (now[to] || 0); Object.assign(out, Core.lay(ids(), k, then)); }
      pick(false); Store.set(out); toast(n ? T.movedN(n, vname(to)) : T.wasThere(vname(to)), n ? () => Store.set(back) : null);
    }
    const read = async (keys) => {
      const ids = ownSets().filter((id) => byId.has(id)), got = await Promise.all(ids.map((id) => setCards(id).catch(() => null))); if (screen !== my) return;
      all = []; const seen = new Set(); if (!tray.firstChild) put(tray, tray0, h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => { const whole = some.every((x) => picked.get(key(x)) === x.n); for (const x of some) whole ? picked.delete(key(x)) : picked.set(key(x), x.n); draw(false); drawTray(); } }, T.pickAll), h('label', {}, h('span', {}, T.toV), target), h('button', { type: 'button', class: 'main', 'data-n': '', onclick: moveIt }, T.moveB), h('button', { type: 'button', onclick: () => pick(false) }, T.cancel)));
      ids.forEach((id, i) => (got[i]?.cards || []).forEach((c, at) => { if (seen.has(c.id)) return; seen.add(c.id); for (const v of Core.versions(c)) { const n = Core.count(have, c, v); if (n) all.push({ c, v, n, id, at, p: priceOf(v)?.amount || 0, t: Store.when(`c:${c.id}|${v.key}`) }); } }));
      const cards = all.reduce((n, x) => n + x.n, 0), spare = all.reduce((n, x) => n + x.n - 1, 0), fact = (n, l) => h('span', {}, h('b', {}, n), ' ' + l);
      count(sum, all.reduce((n, x) => n + x.n * x.p, 0)); put(facts, fact(cards, T.cardsL), fact(all.length, T.diffL), spare ? fact(spare, T.spareL) : null, spare ? fact(money(all.reduce((n, x) => n + (x.n - 1) * x.p, 0)), T.spareV) : null);
      if (opt.set && !ids.includes(opt.set)) opt.set = ''; if (!spare) opt.double = false;
      put(tools, h('select', { 'aria-label': T.set, onchange: (e) => { opt.set = e.target.value; draw(true); } }, h('option', { value: '' }, T.allSets), ids.map((id) => h('option', { value: id, selected: id === opt.set }, byId.get(id).name + (JA.is(id) ? ' (JP)' : '')))),
        h('select', { 'aria-label': T.sortBy, onchange: (e) => { opt.sort = e.target.value; keepOpt(); draw(true); } }, Object.entries(T.sorts).map(([k, l]) => h('option', { value: k, selected: k === opt.sort }, l))),
        spare ? h('button', { type: 'button', class: 'toggle', 'aria-pressed': opt.double, onclick: (e) => { opt.double = !opt.double; e.currentTarget.setAttribute('aria-pressed', opt.double); draw(true); } }, T.onlyDouble) : null,
        spare ? h('div', { class: 'seg' }, [[false, T.stacks], [true, T.copies]].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': v === opt.copies, onclick: (e) => { opt.copies = v; keepOpt(); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', b === e.currentTarget); draw(true); } }, l))) : null, fastTick(() => draw(false)));
      for (const [k, n] of picked) { const x = all.find((y) => key(y) === k); if (!x) picked.delete(k); else if (n > x.n) picked.set(k, x.n); }
      // With quick add a card stays where it is, also when the last one goes: nothing may move under your finger
      const spots = fast() && !picking && !opt.copies && keys?.every((k) => k.startsWith('c:')) && keys.map((k) => [k.slice(2), list.querySelector(`[data-k="${CSS.escape(k.slice(2))}"]`)]);
      if (spots && spots.every(([k, e]) => e && held.has(k))) { for (const [k, e] of spots) swap(e, tile(all.find((x) => `${x.c.id}|${x.v.key}` === k) || { ...held.get(k), n: 0 }, 0, false)); return; }
      draw(false); if (vaultScreen.pick) pick(true, vaultScreen.pick);
    };
    const order = { new: (a, b) => b.t - a.t, worth: (a, b) => b.p - a.p, name: (a, b) => a.c.n.localeCompare(b.c.n), many: (a, b) => b.n - a.n, set: () => 0 };
    const tile = (x, i, fresh) => {
      const e = tileBtn(x, i, fresh);
      if (picking) { const n = picked.get(key(x)) || 0, [pile, ...rest] = e.children, bar = fastBar(`${x.c.n}, ${verName(x.v)}`, n, (d) => setPick(x, n + d)); bar.querySelector('output').textContent = `${n}/${x.n}`; bar.lastChild.disabled = n >= x.n; return h('div', { class: e.className + ' pickable' + (n ? ' picked' : ''), 'data-k': key(x) }, h('div', { class: 'pk' }, h('button', { type: 'button', class: 'facebtn', 'data-f': 'card', 'aria-pressed': n > 0, 'aria-label': e.getAttribute('aria-label'), onclick: () => setPick(x, n ? 0 : x.n) }, pile), bar), rest); }
      if (!fast() || opt.copies) return e;
      const k = `${x.c.id}|${x.v.key}`, [pile, ...rest] = e.children; held.set(k, x);
      return h('div', { class: e.className + (x.n ? '' : ' none'), style: e.getAttribute('style'), 'data-k': k, 'data-same': x.n ? 'some' : 'none' }, h('div', { class: 'pk' }, h('button', { type: 'button', class: 'facebtn', 'data-f': 'card', 'aria-label': e.getAttribute('aria-label'), onclick: () => sheet(x.c) }, pile), fastBar(`${x.c.n}, ${verName(x.v)}`, x.n, (d) => bump(k, d))), rest);
    };
    const tileBtn = (x, i, fresh) => h('button', { type: 'button', class: `cell vcard ${!opt.copies && x.n > 1 ? 'stack' + (x.n > 2 ? ' tall' : '') : ''}${fresh ? ' deal' : ''}`, style: fresh ? `--i:${Math.min(i, 24)}` : null, 'data-k': `${x.c.id}|${x.v.key}`, 'aria-label': `${x.c.n}, ${verName(x.v)}, ${T.haveAlready(x.n)}`, onclick: () => sheet(x.c) },
      h('span', { class: 'pile' }, face(x.c, x.v), !opt.copies && x.n > 1 ? h('i', { class: 'times' }, '×' + x.n) : null, x.v.type !== 'normal' || x.v.foil || x.v.stamp.length || x.v.subtype ? h('i', { class: 'tag ' + (x.v.stamp.length || x.v.foil || x.v.subtype ? 'special' : x.v.type), title: verName(x.v) }, verShort(x.v)) : null), h('b', {}, x.c.n), h('small', {}, `${byId.get(x.id).name} · ${x.c.l}`), h('small', { class: 'val' }, showPrice(x.v) + (!opt.copies && x.n > 1 && x.p ? ` · ${money(x.p * x.n)}` : '')));
    function draw(fresh) {
      const w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean); some = all.filter((x) => (!opt.set || x.id === opt.set) && (!opt.double || x.n > 1) && w.every((k) => `${x.c.n} ${x.c.j || ''} ${x.c.l} ${byId.get(x.id).name} ${verName(x.v)}`.toLowerCase().includes(k)));
      some.sort((a, b) => order[opt.sort](a, b) || byId.get(b.id).date.localeCompare(byId.get(a.id).date) || a.at - b.at); if (opt.copies && !picking) some = some.flatMap((x) => Array.from({ length: Math.min(x.n, 60) }, () => x));
      const first = !shown; if (fresh || !shown) shown = 120; size = some.length; put(list, some.length ? some.slice(0, shown).map((x, i) => tile(x, i, fresh || first)) : h('p', { class: 'nothing' }, T.noCards));
      put(more, size > shown ? h('button', { type: 'button', onclick: () => { const from = shown; shown += 240; list.append(...some.slice(from, shown).map((x, i) => tile(x, i, true))); size > shown ? 0 : more.replaceChildren(); more.firstChild && (more.firstChild.textContent = T.moreN(size - shown)); } }, T.moreN(size - shown)) : null);
    }
    my.change = (keys) => { if (keys.some((k) => /^(c:|x:|s:cur)/.test(k))) read(keys); }; read();
  }
  const door = () => { const s = h('svg', { viewBox: '0 0 120 120', class: 'door', 'aria-hidden': 'true' }); s.innerHTML = '<rect class="d1" x="4" y="4" width="112" height="112" rx="18"/><circle class="d2" cx="60" cy="60" r="42"/><g class="wheel"><path d="M60 26v68M26 60h68M36 36l48 48M84 36 36 84"/><circle cx="60" cy="60" r="21"/><circle class="hub" cx="60" cy="60" r="7"/></g><g class="bolts"><circle cx="18" cy="18" r="3.500"/><circle cx="102" cy="18" r="3.500"/><circle cx="18" cy="102" r="3.500"/><circle cx="102" cy="102" r="3.500"/></g>'; return s; };

  // ---- choosing a set ----
  const langSeg = (ja, on) => h('div', { class: 'seg' }, [[false, T.langEn], [true, T.langJa]].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': v === ja, onclick: () => on(v) }, l)));
  function setsScreen() {
    const list = h('div', { class: 'series' }), q = h('input', { type: 'search', placeholder: T.findSet, 'aria-label': T.findSet, oninput: () => draw() }), mine = new Set(shelf()), tabs = h('div', {}), note = h('p', { class: 'hint' });
    const draw = () => {
      const ja = ls.get('ja', false); put(tabs, langSeg(ja, (v) => { ls.set('ja', v); draw(); })); note.textContent = ja ? T.jaNote : '';
      const w = q.value.trim().toLowerCase(), hit = sets.filter((s) => JA.is(s.id) === ja && (!w || (s.name + ' ' + JA.bare(s.id) + ' ' + s.serie + ' ' + (s.jp || '')).toLowerCase().includes(w))), groups = new Map(); [...hit].reverse().sort((a, b) => b.date.localeCompare(a.date)).forEach((s) => groups.set(s.serie, [...(groups.get(s.serie) || []), s]));
      list.replaceChildren(...[...groups].map(([name, some]) => h('section', {}, h('h2', {}, name.replace('Japanese: ', '')), h('div', { class: 'setgrid' }, some.map((s) => h('button', { type: 'button', class: 'settile', style: `--h:${hue(s.id)}`, onclick: () => { Store.set({ [bkey(s.id)]: level0(s.id) }); go('#/set/' + s.id); } }, TILE(s), h('b', {}, s.name), h('small', {}, mine.has(s.id) ? T.onShelf : `${JA.is(s.id) ? JA.bare(s.id) + ' · ' : ''}${T.cardsN(s.total)}${JA.is(s.id) && s.date < '2099' ? ' · ' + s.date.slice(0, 4) : ''}`)))))), hit.length ? '' : h('p', { class: 'nothing' }, T.noSets));
    };
    frame('shelf', 'sets', h('div', { class: 'head' }, h('h1', {}, T.pickSet), tabs, q), note, list); draw(); screen = {};
  }

  // ---- a card in a sleeve ----
  const face = (c, v, big, say) => { const e = h('span', { class: `face ${v ? v.type : ''} ${v?.foil ? 'foil' : ''}` }), i = Photos.options(c.id, c.img).length ? picture(c.id, c.img, big, (o) => { if (o) i.classList.add('ok'); else { e.replaceChildren(blank(c)); e.closest('.pocket')?.classList.add('bare'); } say?.(o); }) : null; e.append(i || blank(c)); return e; };
  // Quick add: a - and a + on every card, for whoever has a pile to get through
  const fast = () => ls.get('fast', false);
  const fastTick = (redraw) => h('label', { class: 'check fast', title: T.fastP }, h('input', { type: 'checkbox', checked: fast(), onchange: (e) => { ls.set('fast', e.target.checked); redraw(); } }), T.fast);
  const bump = (k, d) => { navigator.vibrate?.(8); setN(k, have(k) + d); };
  const fastBar = (name, n, on) => h('span', { class: 'fastbar' + (n ? ' some' : '') }, h('button', { type: 'button', 'data-f': 'less', 'aria-label': `${T.less}: ${name}`, disabled: !n, onclick: () => on(-1) }, '−'), h('output', {}, n), h('button', { type: 'button', 'data-f': 'more', 'aria-label': `${T.add}: ${name}`, onclick: () => on(1) }, '+'));
  // Puts the new version of a card in the place of the old one. Only the number changed: then the picture stays as it is
  function swap(old, e) {
    const f = old.contains(document.activeElement) ? document.activeElement.dataset.f || 'card' : '', bar = old.querySelector('.fastbar'), next = e.querySelector('.fastbar'); let now = e;
    if (bar && next && old.dataset.same && old.dataset.same === e.dataset.same) { bar.replaceWith(next); const [v, w] = [old, e].map((x) => x.querySelector('.val')); if (v && w) v.replaceWith(w); now = old; } else old.replaceWith(e);
    if (f) (now.querySelector(`[data-f="${f}"]:not(:disabled)`) || (now.matches('button') ? now : now.querySelector('button:not(:disabled)')))?.focus();
  }
  const blank = (c) => h('span', { class: 'blank' }, h('b', {}, /^#\d+$/.test(c.n) ? '' : c.n), c.j ? h('small', { lang: 'ja' }, c.j) : null, h('small', {}, c.l));
  function pocketEl(p, act) {
    const n = Core.inPocket(have, p), v = Core.shown(have, p, cur(), rate), short = p.ver || n ? verShort(v) : '', label = `${p.card.l} ${p.card.n}, ${verName(v)}, ${n ? T.haveAlready(n) : T.missing}`;
    const e = h('button', { type: 'button', class: `pocket ${n ? 'in' : 'out'}${Photos.options(p.card.id, p.card.img).length ? '' : ' bare'}`, 'data-id': p.id, 'aria-label': label, title: `${p.card.n} · ${verName(v)} · ${showPrice(v)}` }, face(p.card, v), n ? null : h('span', { class: 'gap' }, h('b', {}, p.card.l), h('small', {}, showPrice(v))), short && h('i', { class: 'tag ' + (v.stamp.length || v.foil || v.subtype ? 'special' : v.type), title: verName(v) }, short), n > 1 && h('i', { class: 'times' }, '×' + n), h('span', { class: 'gloss' }));
    let hold = 0, held = false;
    e.addEventListener('pointerdown', () => { held = false; hold = setTimeout(() => { held = true; navigator.vibrate?.(15); sheet(p.card, act.set); }, 480); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) e.addEventListener(t, () => clearTimeout(hold));
    e.addEventListener('contextmenu', (x) => { x.preventDefault(); clearTimeout(hold); if (!held) { held = true; sheet(p.card, act.set); setTimeout(() => { held = false; }, 600); } }); e.addEventListener('click', () => { if (held) return; n ? sheet(p.card, act.set) : putIn(p.card, p.ver || p.all[0]); });
    if (!fast()) return e;
    e.removeAttribute('data-id'); return h('div', { class: 'pk', 'data-id': p.id, 'data-same': v.key + (n ? '+' : '-') }, e, fastBar(`${p.card.l} ${p.card.n}, ${verName(v)}`, n, (d) => bump(`${p.card.id}|${v.key}`, d)));
  }
  function putIn(c, v, n = 1) { const k = `${c.id}|${v.key}`, back = before([k]); setN(k, have(k) + n); navigator.vibrate?.(12); toast(T.putIn(c.n + (v.type === 'normal' && !v.foil ? '' : ` (${verName(v)})`)), () => Store.set(back)); }

  // ---- one card with all its versions ----
  function sheet(c, inSet) {
    const all = Core.versions(c), s = byId.get(Core.setIdOf(c.id)), rows = h('div', { class: 'vers' }), pic = h('div', { class: 'pic tilt' }), print = h('p', { class: 'print', hidden: true }), said = (o) => { print.hidden = !['en', 'print'].includes(o?.kind); print.textContent = o?.kind === 'en' ? T.printEn : T.printOther; }; let seen = all.find((v) => Core.count(have, c, v)) || all[0];
    const draw = () => {
      pic.replaceChildren(face(c, seen, true, said));
      rows.replaceChildren(...all.map((v) => {
        const k = `${c.id}|${v.key}`, n = have(k), set = (x) => { seen = v; setN(k, x); }, lies = many() && Store.get('c:' + k) ? lie(k) : null, places = lies && ['main', ...vaults().map((x) => x[0])].filter((x) => lies[x]);
        return h('div', { class: `ver ${n ? 'got' : ''}`, onpointerenter: () => { if (seen !== v) { seen = v; pic.replaceChildren(face(c, seen, true, said)); } } }, h('span', { class: 'vn' }, h('b', {}, verName(v)), h('small', {}, showPrice(v), h('em', { class: v.grand ? 'grand' : 'master' }, v.grand ? T.grandS : T.masterS))), h('span', { class: 'qty' }, h('button', { type: 'button', 'aria-label': `${T.less}: ${verName(v)}`, disabled: !n, onclick: () => set(n - 1) }, '−'), h('output', {}, n), h('button', { type: 'button', class: 'main', 'aria-label': `${T.add}: ${verName(v)}`, onclick: () => set(n + 1) }, '+')), places ? h('div', { class: 'lies' }, places.map((x) => h('span', { class: x === at() ? 'on' : '' }, vname(x), ' ', h('b', {}, lies[x]))), h('button', { type: 'button', onclick: () => spreadOut(c, v) }, T.spreadB)) : null);
      }));
    };
    const cm = (c.v.find((x) => x.cm) || {}).cm, d = modal('card', pic, h('div', { class: 'info' }, h('h2', {}, c.n), c.j ? h('p', { lang: 'ja', class: 'jname' }, c.j) : null, h('p', { class: 'where' }, `${s ? s.name + (JA.is(s.id) ? ` (${T.langJa})` : '') : ''} · ${c.l}${s?.official ? '/' + s.official : ''}${c.r && c.r !== 'None' ? ' · ' + c.r : ''}`), h('h3', {}, T.versions, many() ? h('small', {}, ` · ${at() ? vname(at()) : T.allV}`) : null), rows, print,
      h('div', { class: 'row small' }, inSet !== Core.setIdOf(c.id) && s ? h('button', { type: 'button', onclick: () => { d.close(); go('#/set/' + s.id); } }, T.openBinder) : null, cm ? h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: `https://www.cardmarket.com/en/Pokemon/Products?idProduct=${cm}` }, T.openCm) : null)));
    const off = Store.on((keys) => { if (keys.some((k) => k.includes(`:${c.id}|`))) draw(); }); d.addEventListener('close', off);
    pic.addEventListener('pointermove', (e) => { const r = pic.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; pic.style.cssText = `--rx:${(0.5 - y) * 16}deg;--ry:${(x - 0.5) * 20}deg;--mx:${x * 100}%;--my:${y * 100}%`; }); pic.addEventListener('pointerleave', () => { pic.style.cssText = ''; });
    draw();
  }

  // The copies of one card over your vaults. The number of copies stays the same: what one vault gets, another one gives
  function spreadOut(c, v) {
    const k = `${c.id}|${v.key}`, rows = h('div', { class: 'spread' }), head = h('p', {});
    const draw = () => {
      const now = lie(k), total = Store.get('c:' + k) || 0, all = ['main', ...vaults().map((x) => x[0])], home = now[into()] ? into() : all.find((x) => now[x]); head.textContent = T.spreadP(total);
      put(rows, all.map((id) => { const from = id === home ? all.filter((x) => x !== id).find((x) => now[x]) : home; return h('div', { class: 'ver' + (now[id] ? ' got' : '') }, h('span', { class: 'vn' }, h('b', {}, vname(id))), h('span', { class: 'qty' }, h('button', { type: 'button', 'aria-label': `${T.less}: ${vname(id)}`, disabled: !now[id], onclick: () => shift(id, id === into() ? all.find((x) => x !== id) : into()) }, '−'), h('output', {}, now[id]), h('button', { type: 'button', class: 'main', 'aria-label': `${T.add}: ${vname(id)}`, disabled: !from || !now[from] || now[id] === total, onclick: () => shift(from, id) }, '+'))); }));
    };
    const shift = (from, to) => Store.set(Core.lay(ids(), k, Core.move(lie(k), from, to, 1)));
    const d = modal('ask spreadask', h('h2', {}, `${c.n} · ${verName(v)}`), head, rows, h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: () => d.close() }, T.done), h('button', { type: 'button', onclick: () => vaultForm() }, '+ ' + T.newV)));
    const off = Store.on((keys) => { if (keys.some((x) => x.endsWith(k) || x.startsWith('v:'))) draw(); }); d.addEventListener('close', off); draw();
  }

  // ---- the binder ----
  async function binderScreen(id) {
    const s = byId.get(id); if (!s) return go('#/');
    ls.set('last', id); let level = level0(id), view = ls.get('view', 'book'), order = ls.get('order', 'side'), only = 'all', page = ls.get('page:' + id, 0), cards = null, pk = [], done = {};
    if (!LEVELS.includes(level)) level = 'set';
    const box = h('div', { class: 'stage' }, h('div', { class: 'wait' }, h('span', { class: 'shuffle' }, h('i'), h('i'), h('i')), h('p', {}, T.loading))), stat = h('div', { class: 'stats' }), tabs = h('div', { class: 'levels', role: 'tablist' }), hint = h('p', { class: 'hint' }), tools = h('div', { class: 'tools' });
    frame('shelf', 'inset', h('div', { class: 'sethead', style: `--h:${hue(id)}` }, h('a', { class: 'btn round', href: '#/', 'aria-label': T.back }, '‹'), JA.is(id) ? SEAL(s, () => []) : LOGO(s), h('h1', { class: JA.is(id) ? '' : 'hide' }, s.name), JA.is(id) && h('span', { class: 'jp plain' }, `${JA.bare(id)} · ${T.langJa}`), stat), tabs, hint, tools, box);
    const my = (screen = {});
    try { const got = await setCards(id, (a, b) => { const p = box.querySelector('p'); if (p) p.textContent = T.gettingN(a, b); }, () => { if (screen === my) setCards(id).then((x) => { cards = x.cards; draw(); }); }); if (screen !== my) return; cards = got.cards; }
    catch { if (screen === my) box.replaceChildren(h('div', { class: 'wait' }, h('p', {}, navigator.onLine ? T.failed : T.offline), h('button', { type: 'button', class: 'main', onclick: route }, T.again))); return; }

    const pages = () => Math.ceil(pk.length / perPage());
    const numbers = (celebrate) => {
      const all = Object.fromEntries(LEVELS.map((l) => [l, Core.progress(cards, l, have, cur(), rate)])), r = all[level];
      tabs.replaceChildren(...LEVELS.map((l) => h('button', { type: 'button', role: 'tab', 'aria-selected': l === level, class: `${l} ${Core.percent(all[l]) === 100 ? 'full' : ''}`, onclick: () => { level = l; page = 0; Store.set({ [bkey(id)]: l }); draw(); } }, h('span', {}, wide() ? T[l] : T[l + 'S']), h('b', {}, `${all[l].got}/${all[l].total}`), h('i', {}, h('u', { style: `width:${Core.percent(all[l])}%` })))));
      hint.textContent = cards.length && /^#\d+$/.test(cards[0].n) ? T.bareSet : T[level + 'I'];
      stat.replaceChildren(h('span', {}, h('small', {}, T.have), h('b', {}, Core.percent(r) + '%')), h('span', {}, h('small', {}, T.worth), h('b', {}, money(r.value))), r.got === r.total ? h('span', { class: 'won' }, h('small', {}, T[level]), h('b', {}, T.complete)) : h('span', {}, h('small', {}, `${T.need} · ${T.needN(r.total - r.got)}`), h('b', { title: r.unknown ? T.unknownN(r.unknown) : null }, money(r.need) + (r.unknown ? ' +' : ''))));
      for (const l of LEVELS) { const full = Core.percent(all[l]) === 100; if (celebrate && full && done[l] === false) party(T.completeL(T[l])); done[l] = full; }
    };
    const act = { set: id };
    function drawTools() {
      const seg = (cls, options, value, on) => h('div', { class: 'seg ' + cls }, options.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': v === value, onclick: () => on(v) }, l)));
      put(tools, seg('', [['book', T.book], ['list', T.list]], view, (v) => { view = v; ls.set('view', v); draw(); }), view === 'list' ? seg('', [['all', T.all], ['missing', T.missing], ['owned', T.owned], ['double', T.double]], only, (v) => { only = v; draw(); }) : null, fastTick(draw),
        h('span', { class: 'gapfill' }), h('button', { type: 'button', onclick: quick }, T.fill), h('a', { class: 'btn scanlink', href: '#/scan/' + id }, T.scan), more());
    }
    function more() {
      const m = h('details', { class: 'more' }, h('summary', { 'aria-label': '…' }, '⋯'), h('div', {}, [level !== 'set' && [order === 'apart' ? T.side : T.apart, () => { order = order === 'apart' ? 'side' : 'apart'; ls.set('order', order); page = 0; draw(); }], [T.copyMiss, copyMissing], [T.toChase, chase], [T.dropS, async () => { if (await dropSet(id)) go('#/'); }]].filter(Boolean).map(([l, f]) => h('button', { type: 'button', onclick: () => { m.open = false; f(); } }, l)))); return m;
    }
    const missing = () => pk.filter((p) => !Core.inPocket(have, p)).map((p) => ({ c: p.card, v: p.ver || p.all[0], any: !p.ver }));
    async function copyMissing() { const m = missing(); if (!m.length) return toast(T.nothingMiss); await copy(`${s.name} · ${T[level]} · ${T.needN(m.length)}\n` + m.map(({ c, v, any }) => `${c.l} ${c.n}${any ? '' : ` (${verName(v)})`}`).join('\n')); }
    async function chase() {
      const m = missing(); if (!m.length) return toast(T.nothingMiss); if (m.length > 200) toast(T.chaseMany);
      const w = open('', '_blank'), rows = m.slice(0, 200).map(({ c, v }) => [c.id, [v.type, v.subtype, v.foil && 'foil-' + v.foil, ...v.stamp].filter(Boolean).map((x) => x.toLowerCase().replace(/[^a-z0-9-]+/g, '-')).join('.')]);
      const z = new Uint8Array(await new Response(new Blob([JSON.stringify([1, '', rows])]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let b = ''; z.forEach((x) => { b += String.fromCharCode(x); });
      const url = `${CHASE}#m=${btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; if (w) { w.opener = null; w.location = url; } else location.href = url;
    }
    function quick() {
      const inp = h('input', { type: 'text', placeholder: T.fillEx, 'aria-label': T.fill, autocapitalize: 'off', autocomplete: 'off' }), d = modal('ask', h('h2', {}, T.fill), h('p', {}, T.fillP), h('form', { onsubmit: (e) => { e.preventDefault(); const r = fromNumbers(inp.value, cards); if (Object.keys(r.put).length) Store.set(r.put); d.close(); toast([T.filled(r.n), r.bad.length && T.notFound(r.bad.slice(0, 6).join(', '))].filter(Boolean).join('. '), Object.keys(r.put).length ? () => Store.set(r.back) : null); } }, inp, h('button', { class: 'main' }, T.put))); inp.focus();
    }

    // The book: an open binder with two pages on a wide screen, one page on a phone
    const pageEl = (n) => { const e = h('div', { class: 'page', 'data-n': n }); if (n < 0) { e.classList.add('inside'); e.append(...[JA.is(id) ? SEAL(s, () => LOGO(s)) : LOGO(s), JA.is(id) && h('b', { class: 'inname' }, s.name)].filter(Boolean), h('p', {}, T[level]), h('small', {}, T.by)); } else if (n >= pages()) e.classList.add('inside', 'end'); else for (let i = n * perPage(); i < (n + 1) * perPage(); i++) e.append(pk[i] ? pocketEl(pk[i], act) : h('span', { class: 'pocket none' })); return e; };
    let book = null, turning = false;
    const spread = () => (wide() ? [2 * Math.ceil(page / 2) - 1, 2 * Math.ceil(page / 2)] : [page]);
    function turn(to) {
      const last = pages() - 1; to = Math.max(0, Math.min(last, to)); if (turning) return; const before = spread(), old = page; page = to; const after = spread(); ls.set('page:' + id, page); if (before.join() === after.join()) { page = to; return pager(); }
      const dir = to > old ? 1 : -1; if (calm() || !book) return drawBook();
      turning = true; const flat = book.querySelector('.open'), oldP = [...flat.children].filter((x) => x.classList.contains('page')), newP = after.map(pageEl);
      const leaf = h('div', { class: `leaf ${dir > 0 ? 'fwd' : 'back'} ${newP.length > 1 ? 'two' : 'one'}` });
      if (newP.length > 1) {
        const [front, back] = dir > 0 ? [oldP[1], newP[0]] : [oldP[0], newP[1]], stay = dir > 0 ? [oldP[0], newP[1]] : [newP[0], oldP[1]];
        flat.replaceChildren(stay[0], rings(), stay[1]); leaf.append(h('div', { class: 'side' }, front), h('div', { class: 'side other' }, back)); flat.append(leaf);
      } else { flat.replaceChildren(dir > 0 ? newP[0] : oldP[0]); leaf.append(dir > 0 ? oldP[0] : newP[0]); flat.append(leaf); }
      const land = (e) => { if (e && e.target !== leaf) return; clearTimeout(late); if (!turning || !leaf.isConnected) return; turning = false; if (screen === my && view === 'book') drawBook(); }, late = setTimeout(land, 900); leaf.addEventListener('animationend', land); pager();
    }
    const rings = () => h('div', { class: 'rings' }, h('i'), h('i'), h('i'));
    const bar = h('div', { class: 'pager' });
    function pager() {
      const n = pages(), slide = h('input', { type: 'range', min: 0, max: Math.max(0, n - 1), value: page, 'aria-label': T.page(page + 1, n), oninput: (e) => { lab.textContent = T.page(+e.target.value + 1, n); }, onchange: (e) => turn(+e.target.value) }), lab = h('span', {}, T.page(page + 1, n)), step = wide() ? 2 : 1;
      const map = h('div', { class: 'map', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => { const some = pk.slice(i * perPage(), (i + 1) * perPage()), g = some.filter((p) => Core.inPocket(have, p)).length; return h('i', { style: `--f:${g / some.length}`, class: spread().includes(i) ? 'here' : '' }); }));
      bar.replaceChildren(h('button', { type: 'button', class: 'round', 'aria-label': T.prev, disabled: spread()[0] <= 0, onclick: () => turn(page - step) }, '‹'), h('div', { class: 'where' }, lab, map, slide), h('button', { type: 'button', class: 'round', 'aria-label': T.next, disabled: spread()[spread().length - 1] >= n - 1, onclick: () => turn(page + step) }, '›'));
    }
    function drawBook() {
      turning = false;      page = Math.max(0, Math.min(pages() - 1, page)); const sp = spread(), two = sp.length > 1;
      book = h('div', { class: `book p${perPage()} ${two ? 'two' : 'one'}`, style: `--h:${hue(id)}` }, h('div', { class: 'open' }, two ? [pageEl(sp[0]), rings(), pageEl(sp[1])] : pageEl(sp[0])));
      let x0 = null, y0 = 0, swiped = false; book.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); } swiped = false; }, true); book.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; }); book.addEventListener('pointerup', (e) => { if (x0 === null) return; const dx = e.clientX - x0; swiped = Math.abs(dx) > 12; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(e.clientY - y0)) turn(page + (dx < 0 ? 1 : -1) * (two ? 2 : 1)); x0 = null; }); book.addEventListener('pointercancel', () => { x0 = null; });
      box.replaceChildren(book, bar); pager(); size();
    }
    function size() { if (!book?.isConnected) return; const sp = wide() ? 2 : 1, cols = perPage() === 4 ? 2 : perPage() === 9 ? 3 : 4, rows = perPage() === 4 ? 2 : perPage() === 16 ? 4 : 3, top = box.getBoundingClientRect().top + scrollY, room = Math.max(340, innerHeight - (sp > 1 ? Math.min(top, 330) + 92 : 250)), ratio = (cols * 245) / (rows * 337); let w = Math.min((box.clientWidth - (sp > 1 ? 80 : 28)) / sp, sp > 1 ? 720 : 560); if (sp > 1) w = Math.min(w, Math.max(300, room * ratio)); else w = Math.min(w, Math.max(250, room * ratio)); book.style.setProperty('--pw', Math.floor(w) + 'px'); }
    function drawList() {
      turning = false;      const some = pk.filter((p) => { const n = Core.inPocket(have, p); return only === 'all' || (only === 'missing' ? !n : only === 'owned' ? n : p.ver ? n > 1 : Core.countAny(have, p.card, p.all) > 1); });
      box.replaceChildren(some.length ? h('div', { class: 'flat' }, some.map((p) => h('div', { class: 'cell' }, pocketEl(p, act), h('b', {}, `${p.card.l} ${p.card.n}`), h('small', {}, [p.ver && p.all.length > 1 ? verName(p.ver) + ' · ' : '', showPrice(Core.shown(have, p, cur(), rate))])))) : h('p', { class: 'nothing' }, only === 'missing' ? T.nothingMiss : T.nothing));
    }
    function draw() { pk = Core.pockets(cards, level, order); drawTools(); numbers(false); view === 'book' ? drawBook() : drawList(); }
    draw(); if (!ls.get('tip', false)) { ls.set('tip', true); toast(T.tip); }
    if (my.flyTo) my.flyTo();
    my.change = async (keys, remote) => {
      const ids = new Set(keys.filter((k) => k.startsWith('c:')).map((k) => k.slice(2))); if (keys.some((k) => k === 's:cur' || k === 's:pockets' || k.startsWith('x:'))) { cards = (await setCards(id)).cards; return draw(); }
      const hit = pk.filter((p) => (p.ver ? ids.has(p.id) : p.all.some((v) => ids.has(`${p.card.id}|${v.key}`)))); numbers(true); if (view === 'book') pager();
      if (!hit.length) return;
      // A card scanned on the phone: turn to its page, so you see it slide in on the PC
      if (remote === true && view === 'book' && !turning && !document.querySelector('dialog[open]')) { const at = Math.floor(pk.indexOf(hit[hit.length - 1]) / perPage()); if (Core.inPocket(have, hit[hit.length - 1]) && !spread().includes(at)) { page = at; drawBook(); toast(T.newHere); } }
      for (const p of hit) for (const old of box.querySelectorAll(`[data-id="${CSS.escape(p.id)}"]`)) { const isIn = (x) => x.matches('.in') || !!x.querySelector('.in'), was = isIn(old), e = pocketEl(p, act), now = isIn(e); if (view === 'list' && only !== 'all' && was !== now && !fast()) { old.classList.add(now ? 'gone' : 'gone'); setTimeout(() => old.closest('.cell')?.remove(), 350); continue; } if (now && !was) e.classList.add('slide'); else if (was && !now) e.classList.add('leave'); swap(old, e); }
    };
    my.key = (e) => { if (view !== 'book' || document.querySelector('dialog[open]') || /INPUT|SELECT/.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowRight') turn(page + (wide() ? 2 : 1)); if (e.key === 'ArrowLeft') turn(page - (wide() ? 2 : 1)); };
    let w = wide(); my.resize = () => { if (view !== 'book') return; if (wide() !== w) { w = wide(); drawBook(); } else size(); };
  }
  // "1-9, 12, 25r, 151h" -> what to put in
  function fromNumbers(text, cards) {
    const by = new Map(cards.map((c) => [Core.bare(c.l), c])), put = {}, bad = []; let n = 0;
    const one = (num, mark) => { const c = by.get(Core.bare(num)); if (!c) return false; const all = Core.versions(c), v = !mark ? all[0] : all.find((x) => (mark === 'r' ? x.type === 'reverse' && !x.foil : mark === 'h' ? x.type === 'holo' : mark === 'p' ? x.foil === 'pokeball' : x.foil === 'masterball') && !x.stamp.length); if (!v) return false; const k = `${c.id}|${v.key}`; if (!have(k) && !(k in put)) { put[k] = 1; n++; } return true; };
    for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
      const range = part.match(/^([A-Za-z]*)(\d+)-\1?(\d+)([rhpm]?)$/i);
      if (range && +range[3] - +range[2] < 500 && +range[3] >= +range[2]) { let any = false; for (let i = +range[2]; i <= +range[3]; i++) any = one(range[1] + i, range[4].toLowerCase()) || any; if (!any) bad.push(part); }
      else if (!one(part, '')) { const m = part.match(/^(.+)([rhpm])$/i); if (!m || !one(m[1], m[2].toLowerCase())) bad.push(part); }
    }
    const back = before(Object.keys(put)); return { put: Object.assign({}, ...Object.keys(put).map((k) => laid(k, 1))), back, bad, n };
  }
  function party(text) {
    toast('★ ' + text); if (calm()) return; const box = h('div', { class: 'party' }, Array.from({ length: 60 }, (_, i) => h('i', { style: `--x:${Math.random() * 100}vw;--r:${Math.random() * 720 - 360}deg;--t:${1.6 + Math.random() * 1.6}s;--w:${Math.random() * 0.5}s;background:${['#d6f24b', '#ff7d5c', '#7fd8c3', '#ffd96a', '#fff'][i % 5]}` }))); document.body.append(box); setTimeout(() => box.remove(), 4000);
  }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast(T.copied); } catch { const t = h('textarea', { readonly: true, rows: 8 }); t.value = text; modal('ask', t); t.select(); } }

  // ---- search ----
  function findScreen() {
    const out = h('div', { class: 'flat found' }), q = h('input', { type: 'search', placeholder: T.searchP, 'aria-label': T.find, value: findScreen.q || '', autocomplete: 'off', oninput: () => { clearTimeout(q.t); q.t = setTimeout(run, 350); } }); let no = 0;
    async function run() {
      const w = (findScreen.q = q.value).trim(), my = ++no; if (w.length < 2) return out.replaceChildren(h('p', { class: 'nothing' }, T.searchHint));
      const m = w.match(/^(?:(.*?)\s+)?#?([A-Za-z]{0,4}\d+)(?:\/[A-Za-z]{0,4}\d+)?$/), code = m && !m[1] && /^[A-Za-z]/.test(m[2]) && !/^(TG|GG|SV|RC|SWSH|SM|XY|BW|DP|HGSS)\d/i.test(m[2]), name = m && !code ? (m[1] || '').trim() : w, num = m && !code ? m[2] : '';
      const ja = ls.get('ja', false), jn = ja && name ? JA.ask(name) : null; if (ja && name && !jn) return out.replaceChildren(h('p', { class: 'nothing' }, T.noCards));
      try {
        let r = await Store.json(`https://api.tcgdex.net/v2/${ja ? 'ja' : 'en'}/cards?${name ? 'name=' + encodeURIComponent(ja ? jn.jp : name) : ''}${num ? `${name ? '&' : ''}localId=${encodeURIComponent(Core.bare(num).match(/^([A-Z]*)/)[0] ? num.toUpperCase() : Core.bare(num))}` : ''}`); if (my !== no) return;
        if (ja) r = r.filter((c) => !JA.skip(Core.setIdOf(c.id)) && (!jn || JA.fits(c, jn.rest))).map(JA.card).map((c) => ({ ...c, name: Photos.name(c.id, c.name) }));
        r = r.filter((c) => byId.has(Core.setIdOf(c.id)) && (!num || Core.bare(c.localId) === Core.bare(num))); const date = (c) => byId.get(Core.setIdOf(c.id)).date; const total = +(w.match(/\/[A-Za-z]*(\d+)$/) || [])[1] || 0, low = name.toLowerCase();
        // The set with that many cards first, then the exact name, then names that start with it as a whole word, and the newest first
        const rank = (c) => { const n = c.name.toLowerCase(); return (total && byId.get(Core.setIdOf(c.id)).official !== total ? 10 : 0) + (!low || n === low ? 0 : n.startsWith(low + ' ') || n.startsWith(low + '-') ? 1 : n.split(/[ -]/).includes(low) ? 2 : 3); };
        r.sort((a, b) => rank(a) - rank(b) || date(b).localeCompare(date(a)));
        out.replaceChildren(...(r.length ? r.slice(0, 120).map(found) : [h('p', { class: 'nothing' }, T.noCards)]));
      } catch { if (my === no) out.replaceChildren(h('p', { class: 'nothing' }, navigator.onLine ? T.failed : T.offline)); }
    }
    // Quick add takes the version you already have, or the plain one; tapping the card shows them all
    const one = async (c, d) => { const mine = own(`${c.id}|`); if (mine.length) return bump(`${c.id}|${mine[0][0]}`, d); if (d < 0) return; try { bump(`${c.id}|${Core.versions(await oneCard(c.id))[0].key}`, d); } catch { toast(T.failed); } };
    const found = (c) => {
      const s = byId.get(Core.setIdOf(c.id)), card = { id: c.id, n: c.name, l: c.localId, img: c.image || '', v: [] }, mine = own(`${c.id}|`).reduce((n, x) => n + x[1], 0), names = [h('b', {}, c.name), h('small', {}, `${s.name} · ${c.localId}`)];
      const open = async (e) => { const b = e.currentTarget; b.classList.add('busy'); try { sheet(await oneCard(c.id)); } catch { toast(T.failed); } b.classList.remove('busy'); }, cls = 'cell' + (mine ? ' mine' : '');
      const e = !fast() ? h('button', { type: 'button', class: cls, 'data-c': c.id, onclick: open }, face(card), names, mine ? h('i', { class: 'times' }, '×' + mine) : null)
        : h('div', { class: cls, 'data-c': c.id, 'data-same': mine ? 'some' : 'none' }, h('div', { class: 'pk' }, h('button', { type: 'button', class: 'facebtn', 'data-f': 'card', 'aria-label': `${c.name}, ${s.name} ${c.localId}`, onclick: open }, face(card)), fastBar(`${c.name}, ${s.name} ${c.localId}`, mine, (d) => one(c, d))), names);
      e.card = c; return e;
    };
    const tabs = h('div', { class: 'findopts' }), seg = () => put(tabs, langSeg(ls.get('ja', false), (v) => { ls.set('ja', v); seg(); run(); }), fastTick(run)); seg();
    frame('find', 'find', h('div', { class: 'head' }, h('h1', {}, T.find), tabs, q), out); run(); if (wide()) q.focus(); screen = { change: (keys) => { for (const id of new Set(keys.filter((x) => x.startsWith('c:')).map((x) => x.slice(2).split('|')[0]))) { const e = out.querySelector(`[data-c="${CSS.escape(id)}"]`); if (e) swap(e, found(e.card)); } } };
  }

  // ---- scanner ----
  function scanScreen(target) {
    let set = byId.has(target) || target === 'ja' ? target : '', stream = null, stop = false, last = { id: '', n: 0, empty: 0 }, busyCard = '', auto = ls.get('auto', false), kind = 'normal';
    const video = h('video', { playsInline: true, muted: true, autoplay: true, playsinline: true }), msg = h('p', { class: 'say', 'aria-live': 'polite' }, T.aim), hole = h('div', { class: 'hole' }), cam = h('div', { class: 'cam', hidden: true }, video, hole, msg), result = h('div', { class: 'result' }), done = h('div', { class: 'scanned' });
    const file = h('input', { type: 'file', accept: 'image/*', class: 'hidden', 'aria-label': T.photo, onchange: async () => { if (!file.files[0]) return; result.replaceChildren(h('p', { class: 'nothing' }, T.looking)); try { await Scan.start(isJa()); const r = await Scan.photo(file.files[0], only()); r?.list.length && r.d < Scan.limit * 1.6 ? show(r.list, r.d) : result.replaceChildren(h('p', { class: 'nothing' }, T.notSure)); } catch { result.replaceChildren(h('p', { class: 'nothing' }, T.scanMissing)); } file.value = ''; } });
    const ask = h('div', { class: 'camask' }, h('div', { class: 'hole still' }, h('i')), h('h1', {}, T.camAsk), h('p', {}, T.camAskP), h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: () => on() }, T.camOn), h('button', { type: 'button', onclick: () => file.click() }, T.photo)));
    const pick = h('select', { 'aria-label': T.pickSet, onchange: () => { set = pick.value; ready(); last = { id: '', n: 0, empty: 0 }; } }, h('option', { value: '' }, T.allEn), h('option', { value: 'ja', selected: set === 'ja' }, T.allJa), shelf().length ? h('optgroup', { label: T.onShelf }, shelf().map((id) => h('option', { value: id, selected: id === set }, byId.get(id).name + (JA.is(id) ? ' (JP)' : '')))) : null, [...new Set(sets.map((s) => s.serie))].reverse().sort((a, b) => a.startsWith('Japanese') - b.startsWith('Japanese')).map((serie) => h('optgroup', { label: serie }, sets.filter((s) => s.serie === serie).map((s) => h('option', { value: s.id, selected: s.id === set && !shelf().includes(set) }, s.name)))));
    const torch = h('button', { type: 'button', hidden: true, 'aria-pressed': false, onclick: () => { const v = torch.ariaPressed !== 'true'; torch.ariaPressed = v; stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: v }] }).catch(() => 0); } }, T.torch);
    frame('scan', 'scan', h('div', { class: 'scanbar' }, h('label', {}, h('span', {}, T.set), pick), h('label', { class: 'check', title: T.autoP }, h('input', { type: 'checkbox', checked: auto, onchange: (e) => { auto = e.target.checked; ls.set('auto', auto); } }), T.autoAdd), torch, h('button', { type: 'button', onclick: () => file.click() }, T.photo), file), h('div', { class: 'scanwrap' }, h('div', {}, cam, ask, h('p', { class: 'hint' }, T.switchTo)), h('div', { class: 'gotten' }, result, done)));
    const my = (screen = { leave: () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); } });
    async function on() {
      try {
        ask.querySelector('button').disabled = true;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); if (screen !== my) return stream.getTracks().forEach((t) => t.stop());
        video.srcObject = stream; await video.play(); ask.hidden = true; cam.hidden = false; const track = stream.getVideoTracks()[0]; if (track.getCapabilities?.().torch) torch.hidden = false; track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => 0);
      } catch (e) { ask.querySelector('button').disabled = false; ask.querySelector('p').textContent = e.name === 'NotAllowedError' ? T.camNo : T.camNone; return; }
      msg.textContent = T.scanGet; if (!(await ready())) return; loop();
    }
    const isJa = () => set === 'ja' || JA.is(set), only = () => (set === 'ja' ? '' : set);
    async function ready() { msg.textContent = T.scanGet; const want = isJa(); try { await Scan.start(want); } catch { if (want === isJa()) msg.textContent = T.scanMissing; return false; } if (want !== isJa()) return ready(); msg.textContent = T.aim; return true; }
    async function loop() {
      while (!stop) {
        if (document.hidden || !video.videoWidth || document.querySelector('dialog[open]')) { await new Promise((r) => setTimeout(r, 300)); continue; }
        // Where the frame on the screen lies in the picture of the camera (the video is cropped to fill)
        const a = cam.getBoundingClientRect(), b = hole.getBoundingClientRect(), k = Math.max(a.width / video.videoWidth, a.height / video.videoHeight), ox = (video.videoWidth * k - a.width) / 2, oy = (video.videoHeight * k - a.height) / 2;
        const g = Scan.grab(video, { cx: (b.left - a.left + b.width / 2 + ox) / k, cy: (b.top - a.top + b.height / 2 + oy) / k, w: b.width / k }), t = performance.now(), r = await Scan.look(g.img, g.frame, only()); if (stop) return; if (!r.list) { await new Promise((f) => setTimeout(f, 300)); continue; }
        const first = r.list[0], ok = first && r.d < Scan.limit; hole.classList.toggle('hit', !!ok);
        if (ok) { last.empty = 0; if (first.id === last.id) last.n++; else last = { id: first.id, n: 1, empty: 0 }; if (last.n >= (r.d < Scan.limit * 0.6 ? 2 : 3) && busyCard !== first.id) { busyCard = first.id; navigator.vibrate?.(30); show(r.list, r.d, true); } }
        else if (++last.empty > 2) { last.id = ''; last.n = 0; busyCard = ''; if (first && r.d < Scan.limit * 1.6) msg.textContent = T.notSure; else msg.textContent = T.aim; }
        await new Promise((r2) => setTimeout(r2, Math.max(60, 220 - (performance.now() - t))));
      }
    }
    // The best card, with the look-alikes under it
    async function show(list, d, fromCam) {
      const near = list.filter((x) => x.d < d * 1.6 + 0.4).slice(0, 5); let c; try { c = await oneCard(near[0].id); } catch { return result.replaceChildren(h('p', { class: 'nothing' }, T.failed)); } if (screen !== my) return; msg.textContent = c.n;
      if (fromCam && auto && near.length === 1) { const v = pickVer(c); add(c, v); return; }
      draw(c, near.slice(1));
    }
    const pickVer = (c) => { const all = Core.versions(c).filter((v) => !v.grand); return all.find((v) => v.type === kind && !v.foil) || all[0]; };
    function draw(c, others) {
      const all = Core.versions(c), s = byId.get(Core.setIdOf(c.id)); let v = pickVer(c); const pics = h('div', { class: 'pic' }), chips = h('div', { class: 'chips' }), again = () => { pics.replaceChildren(face(c, v)); chips.replaceChildren(...all.map((x) => { const n = Core.count(have, c, x); return h('button', { type: 'button', 'aria-pressed': x.key === v.key, onclick: () => { v = x; if (!x.foil && !x.grand) kind = x.type; again(); } }, verName(x), h('small', {}, showPrice(x) + (n ? ` · ${T.haveAlready(n)}` : ''))); })); };
      again(); const alt = h('div', { class: 'alts' });
      result.replaceChildren(h('div', { class: 'hitcard' }, h('button', { type: 'button', class: 'x', 'aria-label': T.close, onclick: () => result.replaceChildren() }, '×'), pics, h('div', {}, h('h2', {}, c.n), h('p', {}, `${s?.name || ''} · ${c.l}${s?.official ? '/' + s.official : ''}`), chips, h('button', { type: 'button', class: 'main big', onclick: () => { add(c, v); wide() ? again() : result.replaceChildren(); } }, T.addIt))), alt);
      if (others.length) Promise.all(others.map((o) => oneCard(o.id).catch(() => null))).then((cs) => { cs = cs.filter(Boolean); if (cs.length && alt.isConnected) alt.replaceChildren(h('h3', {}, T.orIs), h('div', { class: 'strip' }, cs.map((x) => h('button', { type: 'button', class: 'mini', onclick: () => draw(x, [c, ...cs.filter((y) => y !== x)]) }, face(x), h('b', {}, x.n), h('small', {}, `${byId.get(Core.setIdOf(x.id))?.name || ''} ${x.l}`))))); });
    }
    function add(c, v) {
      const k = `${c.id}|${v.key}`, v0 = into(); setN(k, have(k) + 1); navigator.vibrate?.([15, 40, 15]); toast(many() ? T.putInV(c.n, vname(v0)) : T.putIn(c.n)); if (!done.children.length) done.append(h('h3', {}, T.scanned));
      const row = h('div', { class: 'line' }, h('button', { type: 'button', class: 'tiny', onclick: () => sheet(c) }, face(c, v)), h('span', {}, h('b', {}, c.n), h('small', {}, `${verName(v)} · ${showPrice(v)}`)), h('button', { type: 'button', onclick: () => { const now = lie(k); if (now[v0]) { now[v0]--; Store.set(Core.lay(ids(), k, now)); } row.remove(); } }, T.undo)); done.children[0].after(row); while (done.children.length > 31) done.lastChild.remove();
      if (auto) result.replaceChildren();
    }
    Scan.start(isJa()).catch(() => 0);
    navigator.permissions?.query({ name: 'camera' }).then((p) => { if (p.state === 'granted' && screen === my && !stream) on(); }).catch(() => 0);
  }

  // ---- you ----
  let installer = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; screen?.install?.(); }); addEventListener('appinstalled', () => { installer = null; screen?.install?.(); });
  const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`; const s = h('svg', { viewBox: `0 0 ${n + 6} ${n + 6}`, class: 'qr', 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': 'QR' }); s.append(h('path', { d })); return s; }
  const foot = () => h('footer', {}, h('img', { src: 'pickle.svg', width: 34, height: 30, alt: '' }), h('p', {}, h('a', { href: 'https://misterpicklestudios.github.io/PicklePortfolio/' }, T.by), ' · ', h('a', { href: CHASE }, T.sister)), h('small', {}, T.legal));
  const save = (name, type, text) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  function youScreen() {
    const sync = h('section', { class: 'panel' }), app = h('section', { class: 'panel' });
    const drawSync = () => {
      const s = Store.state, signed = Store.google;
      put(sync, h('h2', {}, T.sync), h('p', { class: 'state', 'data-s': s }, h('i'), { live: T.syncOn(Store.devices), busy: T.syncBusy, off: T.syncOff, none: T.syncNone }[s]),
        signed ? h('p', {}, '✓ ' + T.googleOn) : Store.googleReady ? [h('button', { type: 'button', class: 'main big', onclick: () => Store.goGoogle().catch(() => toast(T.googleFail)) }, T.google), h('p', { class: 'note' }, T.googleP + ' ' + T.googleBrand)] : null,
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: showCode }, T.linkB), h('button', { type: 'button', onclick: enterCode }, T.haveCode)));
    };
    const drawApp = () => { const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), droid = /Android/.test(navigator.userAgent); put(app, h('h2', {}, T.install), isApp() ? h('p', {}, '✓ ' + T.installed) : [h('p', {}, T.installP), installer ? h('button', { type: 'button', class: 'main big', onclick: async () => { const i = installer; installer = null; i.prompt(); await i.userChoice; drawApp(); } }, T.installB) : h('p', { class: 'note' }, ios ? T.installIos : droid ? T.installAndroid : T.installPc)]); };
    const sel = (label, value, options, on) => h('label', { class: 'field' }, h('span', {}, label), h('select', { onchange: (e) => on(e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) }, l))));
    const file = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden', 'aria-label': T.restore, onchange: async () => { try { const d = JSON.parse(await file.files[0].text()); if (d.app !== 'binderful' || !Array.isArray(d.items)) throw 0; const put = {}; for (const [k, v] of d.items) if (Core.goodEntry([k, v, 1])) put[k] = v; Store.set(put); toast(T.restored(Object.keys(put).length)); } catch { toast(T.badFile); } file.value = ''; } });
    frame('you', 'you', h('h1', {}, T.you), h('div', { class: 'panels' }, sync, app,
      h('section', { class: 'panel' }, h('h2', {}, T.prefs), sel(T.lang, lang, [['en', 'English'], ['nl', 'Nederlands']], (v) => { lang = v; T = TEXT[v]; ls.set('lang', v); document.documentElement.lang = v; route(); }), sel(T.cur, cur(), [['EUR', T.eur], ['USD', T.usd]], (v) => Store.set({ 's:cur': v })), sel(T.pockets, perPage(), [[4, '4 (2 × 2)'], [9, '9 (3 × 3)'], [12, '12 (4 × 3)'], [16, '16 (4 × 4)']], (v) => Store.set({ 's:pockets': +v }))),
      h('section', { class: 'panel' }, h('h2', {}, T.stand), h('p', {}, T.standP), h('button', { type: 'button', class: 'main', onclick: askStand }, T.standO)),
      h('section', { class: 'panel' }, h('h2', {}, T.data), h('div', { class: 'row' }, h('button', { type: 'button', onclick: csv }, T.csv), h('button', { type: 'button', onclick: () => save('binderful-backup.json', 'application/json', JSON.stringify({ app: 'binderful', items: [...Store.all('c:').map(([k, v]) => ['c:' + k, v]), ...Store.all('b:').map(([k, v]) => ['b:' + k, v]), ...['w:', 'v:', 'p:', 'q:', 'x:', 's:'].flatMap((p) => Store.all(p).map(([k, v]) => [p + k, v]))] })) }, T.backup), h('button', { type: 'button', onclick: () => file.click() }, T.restore), file),
        h('div', { class: 'row' }, Store.account ? h('button', { type: 'button', onclick: async () => { if (await confirm((Store.waiting ? T.outWait + ' ' : '') + T.outQ, T.out)) try { await Store.leave('/api/logout'); route(); } catch { toast(T.offline); } } }, T.out) : null, h('button', { type: 'button', class: 'danger', onclick: async () => { if (await confirm(T.delQ, T.delB, true)) try { Store.account ? await Store.leave('/api/delete') : await Store.wipe(); go('#/'); route(); } catch { toast(T.offline); } } }, T.del)))), foot());
    screen = { status: drawSync, install: drawApp, change: () => 0 }; drawSync(); drawApp();
  }
  async function csv() {
    toast(T.loading); const rows = [['set', 'number', 'name', 'version', 'quantity', 'price each', 'currency', 'rarity', 'vault']];
    for (const id of new Set(Store.all('c:').map(([k]) => Core.setIdOf(k.split('|')[0])))) try { const { cards } = await Store.setOf(id); for (const c of cards) for (const v of Core.versions(c)) { const p = priceOf(v), k = `${c.id}|${v.key}`; if (Store.get('c:' + k)) for (const [vid, n] of Object.entries(lie(k))) if (n) rows.push([(byId.get(id)?.name || id) + (JA.is(id) ? ' (Japanese)' : ''), c.l, c.n + (c.j ? ` ${c.j}` : ''), verName(v), n, p ? p.amount.toFixed(2) : '', p ? cur() : '', c.r, vname(vid)]); } } catch { return toast(T.failed); }
    save('binderful.csv', 'text/csv', '\ufeff' + Core.toCsv(rows));
  }
  async function showCode() {
    let r; try { r = await Store.link(); } catch { return toast(T.offline); } const n = Store.devices, d = modal('ask link', h('h2', {}, T.linkT), h('p', {}, T.linkP), qr(`${location.origin}/#join=${r.code}`), h('b', { class: 'code' }, r.code.replace(/(.{4})/, '$1 ')));
    const t = setInterval(() => { if (!d.isConnected) clearInterval(t); else if (Store.devices > Math.max(1, n)) { clearInterval(t); d.close(); toast('✓ ' + T.syncOn(Store.devices)); } }, 500);
  }
  // Cardstand, the app that sells: it gets a code that works once, and reads the cards from then on
  async function toStand() { try { const r = await Store.link(); for (let i = 0; Store.waiting && i < 40; i++) await new Promise((f) => setTimeout(f, 150)); location.href = `${STAND}#from=${r.code}`; } catch { toast(T.offline); } }
  function askStand() {
    const box = h('div', { class: 'sellfrom' }), draw = () => put(box, h('h3', {}, T.sellFrom), many() ? ['main', ...vaults().map((v) => v[0])].map((id) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: Core.selling(vaults(), mainV()).includes(id), onchange: (e) => sellIt(id, e.target.checked) }), h('span', {}, vname(id), h('small', {}, T.cardsN(Store.all('c:').reduce((n, [k]) => n + lie(k)[id], 0)))))) : h('p', { class: 'note' }, T.sellAll), h('button', { type: 'button', onclick: () => vaultForm() }, '+ ' + T.newV));
    const d = modal('ask', h('h2', {}, T.stand), h('p', {}, T.standP), box, h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: (e) => { e.currentTarget.disabled = true; toStand(); } }, T.standB), h('button', { type: 'button', onclick: () => d.close() }, T.cancel))); const off = Store.on((k) => { if (k.some((x) => /^(v:|s:main|p:|c:)/.test(x))) draw(); }); d.addEventListener('close', off); draw();
  }
  function sellIt(id, on) { const s0 = Core.selling(vaults(), mainV()).includes('main'); Store.set(id === 'main' ? { 's:main': [mainV()[0], +on] } : { ['v:' + id]: [vname(id), +on], 's:main': [mainV()[0], +s0] }); }
  function enterCode(code) {
    const inp = h('input', { type: 'text', autocapitalize: 'characters', autocomplete: 'off', placeholder: 'ABCD EFGH', 'aria-label': T.haveCode, value: typeof code === 'string' ? code : '' }), d = modal('ask', h('h2', {}, T.linkT), h('form', { onsubmit: async (e) => { e.preventDefault(); try { await Store.join(inp.value); d.close(); toast(T.joined); } catch (x) { toast(x.status ? T.badCode : T.offline); } } }, inp, h('button', { class: 'main' }, T.joinB))); inp.focus();
  }

  // ---- start ----
  // One screen glides into the next where the browser can do that. Only for going somewhere yourself: what opens on top of a screen may not be closed by it
  function glide() { if (!document.startViewTransition || calm() || document.hidden) return route(); const t = document.startViewTransition(route); t.finished.catch(() => 0); t.ready.catch(() => 0); }
  function route() {
    screen?.leave?.(); screen = null; $app.classList.remove('picking'); list0 = null; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const [, a, b] = location.hash.split('/');
    if (a === 'set' && b) binderScreen(decodeURIComponent(b)); else if (a === 'sets') setsScreen(); else if (a === 'vault') vaultScreen(); else if (a === 'scan') scanScreen(b && decodeURIComponent(b)); else if (a === 'find') findScreen(); else if (a === 'you') youScreen(); else shelfScreen(); scrollTo(0, 0);
  }
  async function arrive() {
    if (location.hash === '#cardstand') { history.replaceState(null, '', '/#/you'); route(); askStand(); return true; }
    const j = location.hash.match(/^#join=([\w]{8})$/), g = location.hash.match(/^#login=([\w-]{10,100})$/); if (!j && !g) return false; history.replaceState(null, '', '/#/you'); route();
    // A code from a link is only filled in: joining someone's collection takes a tap of your own
    if (j) enterCode(j[1]); else Store.backFromGoogle(g[1]).then(() => { toast('✓ ' + T.signedIn); }, () => toast(T.googleFail)); return true;
  }
  let first = true;
  // A card that moves between vaults is a change of that card for whoever looks at one of them
  Store.on((keys, remote) => {
    const v = keys.some((k) => k.startsWith('v:') || k === 's:main'); if (v) list0 = null; if (first) return;
    if (v) { drawBar(); if (keys.some((k) => k.startsWith('v:')) && !document.querySelector('dialog[open]:not(.vform)') && ['shelf', 'vault'].includes(tabAt) && !$app.classList.contains('picking')) return setTimeout(route); }
    screen?.change?.([...new Set(keys.map((k) => (/^[pq]:/.test(k) ? (k[0] === 'p' ? 'c:' : 'b:') + k.slice(9) : k)))], remote);
  });
  addEventListener('hashchange', async () => { if (!(await arrive())) glide(); }); addEventListener('keydown', (e) => screen?.key?.(e)); addEventListener('resize', () => screen?.resize?.());
  addEventListener('click', (e) => document.querySelectorAll('details.more[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }));
  (async () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => 0);
    await Store.open(); frame('shelf', '', h('div', { class: 'wait' }, h('span', { class: 'shuffle' }, h('i'), h('i'), h('i'))));
    const load = async () => { [sets, rate] = await Promise.all([Store.sets(), Store.rate(), Photos.load()]); byId = new Map(sets.map((s) => [s.id, s])); };
    try { await load(); } catch { $app.querySelector('main').replaceChildren(h('div', { class: 'wait' }, h('p', {}, navigator.onLine ? T.failed : T.offline), h('button', { type: 'button', class: 'main', onclick: () => location.reload() }, T.again))); Store.check(); return; }
    first = false; if (!(await arrive())) { route(); Store.check(); } else if (!/login/.test(location.hash)) Store.check();
  })();
})();
