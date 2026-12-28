(function () {
  'use strict';
  const API = 'https://api.tcgdex.net/v2/en/';
  const $app = document.getElementById('app'), $toast = document.getElementById('toast');

  // ---- storage ----
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('chaselist.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('chaselist.' + k, JSON.stringify(v)); } catch { /* full or blocked */ } },
  };
  // English first; a shared link opens in the language of whoever made it
  let lang = store.get('lang', (location.hash.match(/&l=(\w+)/) || [])[1] || 'en');
  if (!TEXT[lang]) lang = 'en';
  let T = TEXT[lang];
  let mine = Lib.cleanList(store.get('list', { name: '', items: [] }));
  const saveMine = () => store.set('list', mine);

  // ---- small page helper; text is always inserted as text, never as HTML ----
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
  }
  const money = (n, cur) => new Intl.NumberFormat(lang === 'nl' ? 'nl-BE' : 'en-IE', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).format(n);
  const day = (d) => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString(lang === 'nl' ? 'nl-BE' : 'en-GB', { day: 'numeric', month: 'short' }); };
  const versionName = (key) => key.split('.').map((p) => T.v[p] || p.replace(/-/g, ' ')).join(', ');

  let toastTimer;
  function toast(text, action, run) {
    clearTimeout(toastTimer);
    $toast.replaceChildren(text, action ? h('button', { type: 'button', onclick: () => { $toast.className = ''; run(); } }, action) : '');
    $toast.className = 'on';
    // A dialog sits above the page, so the message has to move into it
    (document.querySelector('dialog[open]') || document.body).append($toast);
    toastTimer = setTimeout(() => { $toast.className = ''; }, action ? 6000 : 2600);
  }

  // ---- card data ----
  async function getJSON(path) {
    const r = await fetch(path.startsWith('http') ? path : API + path, { signal: AbortSignal.timeout?.(15000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }
  const HALF_DAY = 432e5;
  const cardCache = store.get('cards', {});
  const pending = new Map();
  let running = 0; const queue = [];
  const slot = () => new Promise((ok) => { const go = () => { running++; ok(); }; running < 6 ? go() : queue.push(go); });
  const free = () => { running--; queue.shift()?.(); };

  function getCard(id) {
    const hit = cardCache[id];
    if (hit && Date.now() - hit.at < HALF_DAY) return Promise.resolve(hit.card);
    if (pending.has(id)) return pending.get(id);
    const job = (async () => {
      await slot();
      try {
        const c = await getJSON('cards/' + encodeURIComponent(id));
        if (!c) return null;
        const card = { id: c.id, name: c.name, localId: c.localId, image: c.image, rarity: c.rarity, set: { name: c.set?.name, total: c.set?.cardCount?.official }, variants: c.variants, pricing: c.pricing,
          variants_detailed: (c.variants_detailed || []).map(({ type, subtype, size, stamp, pricing }) => ({ type, subtype, size, stamp, pricing })) };
        cardCache[id] = { at: Date.now(), card };
        const ids = Object.keys(cardCache);
        if (ids.length > 250) ids.sort((a, b) => cardCache[a].at - cardCache[b].at).slice(0, 50).forEach((k) => delete cardCache[k]);
        store.set('cards', cardCache);
        return card;
      } catch (e) {
        if (hit) return hit.card; // older prices are better than none; their date is shown
        throw e;
      } finally { free(); pending.delete(id); }
    })();
    pending.set(id, job);
    return job;
  }

  let sets = null;
  async function getSets() {
    if (sets) return sets;
    const all = (await getJSON('sets')) || [];
    sets = all.filter((s) => Lib.isReal(s.id + '-1')).map((s, order) => ({ id: s.id, name: s.name, order, total: s.cardCount?.official }));
    sets.byId = new Map(sets.map((s) => [s.id, s]));
    return sets;
  }

  let rate = store.get('rate', null);
  async function getRate() {
    if (rate && Date.now() - rate.at < HALF_DAY) return;
    try {
      const r = await getJSON('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR');
      if (r?.rates?.EUR > 0) { rate = { at: Date.now(), eur: r.rates.EUR }; store.set('rate', rate); }
    } catch { /* then only dollars are shown */ }
  }
  const inEuro = (p) => !p ? null : p.currency === 'EUR' ? p.amount : rate ? p.amount * rate.eur : null;

  const simple = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  async function search(text, setId) {
    const S = await getSets();
    const q = Lib.parseQuery(text);
    let list = [];
    if (setId) {
      const set = await getJSON('sets/' + encodeURIComponent(setId));
      list = (set?.cards || []).filter((c) => simple(c.name).includes(simple(q.words.join(' '))));
    } else if (q.words.length) {
      // "eevee evolving skies": the last words may be the name of a set
      for (let cut = q.words.length; cut > 0 && !list.length; cut--) {
        const inSet = simple(q.words.slice(cut).join(' '));
        const r = (await getJSON('cards?name=' + encodeURIComponent(q.words.slice(0, cut).join(' ')))) || [];
        list = r.filter((c) => !inSet || simple(S.byId.get(Lib.setIdOf(c.id))?.name || '').includes(inSet));
      }
      if (!list.length) {
        const hit = S.filter((s) => simple(s.name) === simple(text));
        for (const s of hit) list.push(...((await getJSON('sets/' + encodeURIComponent(s.id)))?.cards || []));
        if (hit.length) q.number = '';
      }
    } else if (q.number) {
      list = (await getJSON('cards?localId=' + encodeURIComponent(q.number))) || [];
    }
    list = list.filter((c) => Lib.isReal(c.id));
    if (q.number) {
      const n = Lib.bare(q.number);
      list = list.filter((c) => {
        const s = S.byId.get(Lib.setIdOf(c.id));
        return (Lib.bare(c.localId) === n && (!q.total || Lib.bare(s?.total ?? '') === Lib.bare(q.total) || /[a-z]/i.test(q.total))) || (!q.total && simple(s?.name || '').split(' ').includes(q.number.toLowerCase()));
      });
    }
    const order = (c) => S.byId.get(Lib.setIdOf(c.id))?.order ?? 0;
    return setId ? list : list.sort((a, b) => order(b) - order(a));
  }

  // ---- links to the price sites ----
  const cardNumber = (c) => c.set.total && /^\d+$/.test(c.localId) ? `${c.localId}/${String(c.set.total).padStart(c.localId.length, '0')}` : c.localId;
  const links = {
    pricecharting: (c) => 'https://www.pricecharting.com/search-products?' + new URLSearchParams({ type: 'prices', q: `${c.name} ${Lib.bare(c.localId)} ${c.set.name}` }),
    cardmarket: (c, p) => p ? 'https://www.cardmarket.com/en/Pokemon/Products?idProduct=' + p.id : 'https://www.cardmarket.com/en/Pokemon/Products/Search?' + new URLSearchParams({ searchString: `${c.name} ${c.localId}` }),
    tcgplayer: (c, p) => p?.id ? 'https://www.tcgplayer.com/product/' + p.id : 'https://www.tcgplayer.com/search/pokemon/product?' + new URLSearchParams({ q: `${c.name} ${c.localId}` }),
  };
  const SITES = [['pricecharting', 'PriceCharting'], ['cardmarket', 'Cardmarket'], ['tcgplayer', 'TCGplayer']];

  // ---- pieces ----
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function tilt(el) {
    el.classList.add('tilt');
    el.addEventListener('pointermove', (e) => {
      if (calm.matches || e.pointerType === 'touch') return;
      const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      el.style.setProperty('--ry', ((x - .5) * 22).toFixed(1) + 'deg'); el.style.setProperty('--rx', ((.5 - y) * 18).toFixed(1) + 'deg'); el.style.setProperty('--sx', (x * 100).toFixed(0) + '%'); el.style.setProperty('--sy', (y * 100).toFixed(0) + '%');
    });
    el.addEventListener('pointerleave', () => ['--rx', '--ry', '--sx', '--sy'].forEach((k) => el.style.removeProperty(k)));
    return el;
  }
  // The back of a card that is still loading; it turns over when the photo is there
  function flip(id, onclick) {
    const front = h('span', { class: 'front' }), el = h(onclick ? 'button' : 'span', { class: 'flip', type: onclick ? 'button' : null }, h('span', { class: 'back' }), front);
    el.ready = getCard(id).then(async (c) => {
      if (!c) { el.remove(); return null; }
      const pic = photo(c, 'high', true); front.append(tilt(pic)); if (onclick) { el.setAttribute('aria-label', c.name); el.addEventListener('click', () => onclick(c)); }
      const im = pic.querySelector('img'); if (im && !im.complete) await new Promise((ok) => { im.addEventListener('load', ok); im.addEventListener('error', ok); });
      el.classList.add('up'); return c;
    }).catch(() => null);
    return el;
  }
  function range(card, item) {
    const p = Lib.prices(card, item.version), all = [inEuro(item.pc), inEuro(p.cardmarket), inEuro(p.tcgplayer)].filter(Boolean);
    if (all.length < 2) return null;
    const lo = Math.min(...all), hi = Math.max(...all), show = (n) => n < 20 ? money(n, 'EUR') : money(Math.round(n), 'EUR').replace(/[.,]00$/, '');
    return h('p', { class: 'range' }, T.range + ' ', h('strong', {}, show(lo) === show(hi) ? show(lo) : `${show(lo)} ${T.to} ${show(hi)}`), hi / lo > 1.8 ? h('span', {}, T.differ) : null);
  }
  function photo(card, size, eager) {
    const blank = () => h('span', { class: 'blank' }, h('b', {}, card.name), h('span', {}, T.photoless));
    if (!card.image) return h('span', { class: 'photo' }, blank());
    const box = h('span', { class: 'photo' });
    box.append(h('img', { src: `${card.image}/${size}.webp`, alt: card.name, width: 245, height: 337, loading: eager ? 'eager' : 'lazy', decoding: 'async', onerror: () => box.replaceChildren(blank()) }));
    return box;
  }

  function priceStack(card, item, full) {
    const p = Lib.prices(card, item.version);
    p.pricecharting = item.pc || null;
    return h('div', { class: 'stack' + (full ? ' full' : '') }, SITES.map(([key, name]) => {
      const x = p[key];
      const eur = x && x.currency === 'USD' ? inEuro(x) : null;
      const sub = [];
      if (full && x) {
        if (x.low) sub.push(`${T.from} ${money(x.low, x.currency)}`);
        if (x.avg30) sub.push(`${T.avg30} ${money(x.avg30, x.currency)}`);
        if (key === 'pricecharting' && x.date) sub.push(`${T.noted} ${day(x.date)}`);
        else if (x.updated) sub.push(`${T.updated} ${day(x.updated)}`);
      }
      return h('a', { class: 'tag ' + key, href: links[key](card, x), target: '_blank', rel: 'noopener noreferrer', title: T.openAt(name) },
        h('span', { class: 'site' }, name),
        h('span', { class: 'amount' + (x ? '' : ' none') }, x ? money(x.amount, x.currency) : key === 'pricecharting' ? T.look : T.noPrice),
        eur && h('span', { class: 'eur' }, '≈ ' + money(eur, 'EUR')),
        sub.length ? h('span', { class: 'sub' }, sub.join(', ')) : null);
    }), full && p.cardmarket?.mixed ? h('p', { class: 'hint' }, T.mixed) : null);
  }

  function tile(item, shared) {
    const li = h('li', { class: 'tile' }, h('span', { class: 'photo wait' }), h('div', { class: 'stack' }, SITES.map(([k]) => h('span', { class: 'tag wait ' + k }))));
    const fill = async () => {
      let card;
      try { card = await getCard(item.id); await getRate(); } catch { card = undefined; }
      if (!card) {
        li.replaceChildren(h('div', { class: 'photo' }, h('span', { class: 'blank' }, h('b', {}, item.id), h('span', {}, card === null ? T.none : T.offline))),
          card === undefined ? h('button', { type: 'button', onclick: fill }, T.retry) : '',
          shared ? '' : h('button', { type: 'button', onclick: () => removeItem(item) }, T.remove));
        return null;
      }
      const many = Lib.versions(card).length > 1;
      li.replaceChildren(
        h('button', { type: 'button', class: 'open', onclick: () => detail(card, item, shared) },
          tilt(photo(card, 'low')), h('span', { class: 'name' }, card.name),
          h('span', { class: 'meta' }, `${card.set.name}, ${cardNumber(card)}`),
          many || item.version.includes('.') ? h('span', { class: 'meta ver' }, versionName(Lib.prices(card, item.version).key)) : null),
        item.note ? h('p', { class: 'note' }, item.note) : '',
        priceStack(card, item));
      if (shared) {
        const k = item.id + '|' + item.version, box = h('input', { type: 'checkbox', checked: !!shared.bought[k] });
        li.classList.toggle('bought', box.checked);
        box.addEventListener('change', () => { box.checked ? shared.bought[k] = 1 : delete shared.bought[k]; store.set('bought', shared.bought); li.classList.toggle('bought', box.checked); shared.count(); });
        li.append(h('label', { class: 'check', title: T.boughtHint }, box, T.bought));
      }
      return card;
    };
    li.ready = fill();
    return li;
  }

  async function fillTotal(el, items, tiles) {
    const cards = await Promise.all(tiles.map((t) => t.ready));
    let sum = 0, missing = 0;
    cards.forEach((c, i) => {
      const p = c && Lib.prices(c, items[i].version);
      const e = p && (inEuro(p.cardmarket) ?? inEuro(p.tcgplayer));
      e ? sum += e : missing++;
    });
    if (sum) el.replaceChildren(T.total(items.length) + ' ', h('strong', {}, money(sum, 'EUR')), h('small', {}, T.totalSub + (missing ? '; ' + T.partly(missing) : '')));
  }

  // ---- change my list ----
  const onMine = (id) => mine.items.find((i) => i.id === id);
  function removeItem(item) {
    const at = mine.items.findIndex((i) => i.id === item.id && i.version === item.version);
    if (at < 0) return;
    const [gone] = mine.items.splice(at, 1);
    saveMine(); render();
    toast(T.removed, T.undo, () => { mine.items.splice(at, 0, gone); saveMine(); render(); });
  }

  // ---- card dialog ----
  function modal(label, ...kids) {
    const d = h('dialog', { 'aria-label': label });
    d.append(h('button', { type: 'button', class: 'x', 'aria-label': T.close, onclick: () => d.close() }, '×'), ...kids);
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { document.body.append($toast); d.remove(); });
    document.body.append(d); d.showModal();
    return d;
  }

  function detail(card, item, shared) {
    const vs = Lib.versions(card);
    const saved = shared ? null : onMine(card.id), before = mine.items.length;
    const draft = { id: card.id, version: vs.some((v) => v.key === item?.version) ? item.version : vs[0].key, note: item?.note || '', pc: item?.pc };
    const stack = h('div', {});
    const draw = () => stack.replaceChildren(...[range(card, draft), priceStack(card, draft, true)].filter(Boolean));
    draw();
    getRate().then(draw);
    const keep = () => { if (saved) { Object.assign(saved, Lib.cleanList({ items: [draft] }).items[0]); if (!draft.pc) delete saved.pc; saveMine(); } };
    const facts = h('dl', {}, h('dt', {}, T.set), h('dd', {}, card.set.name), h('dt', {}, T.number), h('dd', {}, cardNumber(card)),
      shared ? [h('dt', {}, T.version), h('dd', {}, versionName(draft.version))] : null);
    const side = h('div', { class: 'side' }, h('h2', {}, card.name), facts);

    if (shared) { if (draft.note) side.append(h('p', { class: 'note' }, draft.note)); side.append(stack); }
    else {
      if (vs.length > 1) side.append(h('fieldset', { class: 'versions' }, h('legend', {}, T.version), vs.map((v) =>
        h('label', {}, h('input', { type: 'radio', name: 'version', value: v.key, checked: v.key === draft.version, onchange: () => { draft.version = v.key; keep(); draw(); } }), versionName(v.key)))));
      side.append(stack);
      const amount = h('input', { type: 'text', inputmode: 'decimal', id: 'pc', value: draft.pc ? String(draft.pc.amount).replace('.', lang === 'nl' ? ',' : '.') : '', autocomplete: 'off' });
      const cur = h('select', { 'aria-label': '$ / €' }, h('option', { value: 'USD' }, '$'), h('option', { value: 'EUR' }, '€'));
      cur.value = draft.pc?.currency || 'USD';
      const setPc = () => {
        let s = amount.value.replace(/[^\d.,]/g, '');
        // The last comma or point with 1-2 digits after it marks the cents
        const m = s.match(/[.,](\d{1,2})$/);
        s = (m ? s.slice(0, m.index) : s).replace(/[.,]/g, '') + (m ? '.' + m[1] : '');
        const n = Number(s), now = new Date();
        draft.pc = n > 0 ? { amount: n, currency: cur.value, date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` } : undefined;
        keep(); draw();
      };
      amount.addEventListener('input', setPc); cur.addEventListener('change', setPc);
      const note = h('input', { type: 'text', id: 'note', maxlength: 140, placeholder: T.notePh, value: draft.note, oninput: () => { draft.note = note.value; keep(); } });
      side.append(
        h('div', { class: 'field' }, h('label', { for: 'pc' }, T.pcAsk), h('div', { class: 'pc' }, cur, amount), h('p', { class: 'hint' }, T.pcHint)),
        h('div', { class: 'field' }, h('label', { for: 'note' }, T.note), note));
    }
    const d = modal(card.name, h('div', { class: 'detail' }, tilt(photo(card, 'high', true)), side));
    if (!shared) {
      side.append(saved
        ? h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: () => d.close() }, T.save), h('button', { type: 'button', onclick: () => { d.close(); removeItem(saved); } }, T.remove))
        : h('button', { type: 'button', class: 'main', onclick: () => { mine.items.push(Lib.cleanList({ items: [draft] }).items[0]); saveMine(); d.close(); toast(T.added); } }, T.addCard));
      d.addEventListener('close', () => { if (view === 'mine' && mine.items.length !== before) render(); else if (view === 'mine' && mine.items.length) render(); else refreshMarks(); });
    }
  }

  // ---- share ----
  const baseUrl = () => location.href.split('#')[0];
  async function shareDialog() {
    let url = '';
    const out = h('input', { type: 'text', readOnly: true, 'aria-label': 'Link', onfocus: () => out.select() });
    const name = h('input', { type: 'text', id: 'who', maxlength: 40, placeholder: T.namePh, value: mine.name });
    const go = h('a', { target: '_blank', rel: 'noopener' }, T.preview);
    const make = async () => { url = baseUrl() + '#w=' + await Lib.encodeList(mine) + (lang === 'en' ? '' : '&l=' + lang); out.value = url; go.href = url; };
    name.addEventListener('input', () => { mine.name = name.value; saveMine(); make(); });
    await make();
    modal(T.shareT, h('div', { class: 'sharebox' }, h('h2', {}, T.shareT),
      h('div', { class: 'field' }, h('label', { for: 'who' }, T.yourName), name, h('p', { class: 'hint' }, T.nameHint)),
      out,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'main', onclick: async () => { await make(); try { await navigator.clipboard.writeText(url); toast(T.linkCopied); } catch { out.focus(); out.select(); if (document.execCommand('copy')) toast(T.linkCopied); } } }, T.copyLink),
        navigator.share ? h('button', { type: 'button', onclick: async () => { await make(); navigator.share({ title: T.sharedT(mine.name.trim()), url }).catch(() => {}); } }, T.shareVia) : null),
      h('p', { class: 'hint' }, T.shareInfo), go));
  }

  // ---- screens ----
  let view = 'mine', refreshMarks = () => {}, lastSearch = { text: '', set: '' }, turn = 0;

  function header(active) {
    const n = mine.items.length, inShared = location.hash.startsWith('#w=');
    const go = (v) => (e) => { if (!inShared) { e.preventDefault(); show(v); } else if (v === 'search') { view = 'search'; wanted = 'search'; } };
    const tab = (v, text, count) => h('a', { href: '#', class: active === v ? 'here' : null, 'aria-current': active === v ? 'page' : null, onclick: go(v) }, text, count ? h('span', { class: 'n' }, String(count)) : null);
    return h('header', {}, h('div', { class: 'in' }, h('a', { class: 'brand', href: '#', 'aria-label': APP_NAME, onclick: go('mine') }, h('img', { src: 'icon.svg', alt: '', width: '40', height: '40' }), h('span', {}, APP_NAME)),
      h('nav', {}, tab('search', T.add), tab('mine', T.mine, n)),
      h('button', { type: 'button', class: 'lang', lang: lang === 'nl' ? 'en' : 'nl', onclick: () => { lang = lang === 'nl' ? 'en' : 'nl'; T = TEXT[lang]; store.set('lang', lang); render(); } }, lang === 'nl' ? 'English' : 'Nederlands')));
  }
  function footer() {
    const face = h('span', { class: 'pickle' }); fetch('pickle.svg').then((r) => r.ok ? r.text() : '').then((s) => { face.innerHTML = s; face.firstElementChild?.setAttribute('aria-hidden', 'true'); }).catch(() => {});
    return h('footer', {}, h('div', { class: 'in' }, face, h('div', {}, h('p', { class: 'made' }, T.made + ' ', h('a', { href: 'https://misterpicklestudios.github.io/PicklePortfolio/' }, 'Mister Pickle Studios')), h('p', {}, T.foot))));
  }
  const show = (v) => { view = v; render(); scrollTo(0, 0); };
  let wanted = '';
  function quickAdd(id) {
    if (onMine(id)) return;
    mine.items.push(Lib.cleanList({ items: [{ id, version: '' }] }).items[0]); saveMine(); refreshMarks(); toast(T.added);
  }
  function countBadge() {
    const tab = $app.querySelector('nav a:last-child'); if (!tab) return;
    tab.querySelector('.n')?.remove(); if (mine.items.length) tab.append(h('span', { class: 'n' }, String(mine.items.length)));
  }
  function searchForm(onrun, live) {
    const input = h('input', { type: 'search', placeholder: T.searchPh, 'aria-label': T.searchPh, value: lastSearch.text, autocomplete: 'off', enterkeyhint: 'search', spellcheck: false });
    const form = h('form', { class: 'search', role: 'search', onsubmit: (e) => { e.preventDefault(); onrun(); if (live) input.blur(); } }, input, h('button', { type: 'submit', class: 'main' }, T.go));
    return { form, input };
  }

  // ---- front page, while the list is empty ----
  function homeScreen() {
    const { form, input } = searchForm(() => { lastSearch = { text: input.value, set: '' }; show('search'); });
    const open = (c) => detail(c, onMine(c.id));
    const fan = h('div', { class: 'fan' }, FAN.map((id) => { const f = flip(id, open); f.ready.then(async (c) => { if (!c) return; await getRate(); const p = Lib.prices(c, '').cardmarket; if (p) f.querySelector('.front').append(h('span', { class: 'sticker' }, money(Math.round(p.amount), 'EUR').replace(/[.,]00$/, ''))); }); return f; }));
    const row = h('ul', { class: 'ideas' }), tabs = h('div', { class: 'tabs' });
    const pick = (i) => {
      tabs.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', i === j));
      row.replaceChildren(...IDEAS[i].map((id) => {
        const li = h('li', { 'data-id': id }), f = flip(id, open), name = h('span', { class: 'name' }, '\u00a0'), price = h('span', { class: 'sticker' });
        const add = h('button', { type: 'button', class: 'quick', onclick: () => quickAdd(id) }, h('span', { class: 'mark' }));
        li.append(f, name, add);
        f.ready.then((c) => { if (!c) { li.remove(); return; } name.textContent = c.name; const p = Lib.prices(c, '').cardmarket; if (p) { price.textContent = money(p.amount, 'EUR'); f.querySelector('.front').append(price); } });
        return li;
      }));
      refreshMarks();
    };
    refreshMarks = () => { countBadge(); row.querySelectorAll('li').forEach((li) => { const on = !!onMine(li.dataset.id); li.classList.toggle('on', on); li.querySelector('.mark').textContent = on ? T.onList : '+ ' + T.quick; li.querySelector('.quick').disabled = on; }); };
    T.tabs.forEach((t, i) => tabs.append(h('button', { type: 'button', onclick: () => pick(i) }, t)));
    pick(1);
    $app.replaceChildren(header('mine'), h('main', { class: 'home' },
      h('section', { class: 'hero' }, h('div', { class: 'say' }, h('h1', {}, T.heroT), h('p', {}, T.heroP), form, h('p', { class: 'hint' }, T.searchHint)), fan),
      h('section', { class: 'sheet' }, h('div', { class: 'head' }, h('div', {}, h('h2', {}, T.ideasT), h('p', {}, T.ideasP)), tabs), row),
      h('section', { class: 'steps' }, h('h2', {}, T.stepsT), h('ol', {}, T.steps.map(([a, b]) => h('li', {}, h('h3', {}, a), h('p', {}, b)))))), footer());
  }

  function mineScreen() {
    const n = mine.items.length;
    if (!n) return homeScreen();
    const tiles = mine.items.map((i) => tile(i)), total = h('p', { class: 'total' });
    fillTotal(total, mine.items.slice(), tiles);
    $app.replaceChildren(header('mine'), h('main', {},
      h('div', { class: 'top' }, h('div', {}, h('h1', {}, T.mine), total), h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => show('search') }, T.add), h('button', { type: 'button', class: 'main', onclick: shareDialog }, T.share))),
      h('div', { class: 'binder' }, h('ul', { class: 'grid' }, tiles))), footer());
  }

  function searchScreen() {
    const { form, input } = searchForm(() => { clearTimeout(t); run(); }, true);
    const pick = h('select', { 'aria-label': T.browse }, h('option', { value: '' }, T.allSets));
    const info = h('p', { class: 'hint', role: 'status' }, T.searchHint), grid = h('ul', { class: 'grid results' }), more = h('div', { class: 'more' });
    getSets().then((S) => { pick.append(...S.slice().reverse().map((s) => h('option', { value: s.id }, s.name))); pick.value = lastSearch.set; }).catch(() => {});

    refreshMarks = () => grid.querySelectorAll('[data-id]').forEach((b) => {
      const on = !!onMine(b.dataset.id); b.classList.toggle('on', on);
      const q = b.nextElementSibling; q.disabled = on; q.firstElementChild.textContent = on ? T.onList : '+ ' + T.quick;
    });
    const marks = refreshMarks; refreshMarks = () => { marks(); countBadge(); };
    const run = async () => {
      const my = ++turn;
      lastSearch = { text: input.value, set: pick.value };
      if (input.value.trim().length < 2 && !pick.value) { info.textContent = T.searchHint; grid.replaceChildren(); more.replaceChildren(); return; }
      info.textContent = T.searching;
      let list;
      try { list = await search(input.value, pick.value); } catch { if (my === turn) { grid.replaceChildren(); more.replaceChildren(); info.replaceChildren(T.offline + ' ', h('button', { type: 'button', onclick: run }, T.retry)); } return; }
      if (my !== turn) return;
      info.textContent = list.length ? T.found(list.length) : T.none;
      grid.replaceChildren();
      const next = () => {
        list.splice(0, 48).forEach((c) => {
          const s = sets.byId.get(Lib.setIdOf(c.id));
          grid.append(h('li', { class: 'tile' }, h('button', { type: 'button', class: 'open', 'data-id': c.id, onclick: async (e) => {
            const b = e.currentTarget; b.disabled = true;
            try { const full = await getCard(c.id); full ? detail(full, onMine(c.id)) : toast(T.none); } catch { toast(T.offline); } finally { b.disabled = false; }
          } }, tilt(photo(c, 'low')), h('span', { class: 'name' }, c.name), h('span', { class: 'meta' }, `${s?.name || ''}, ${c.localId}`)), h('button', { type: 'button', class: 'quick', onclick: () => quickAdd(c.id) }, h('span', { class: 'mark' }))));
        });
        refreshMarks();
        more.replaceChildren(list.length ? h('button', { type: 'button', onclick: next }, T.more) : '');
      };
      next();
    };
    let t; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 350); });
    pick.addEventListener('change', run);
    $app.replaceChildren(header('search'), h('main', {}, h('h1', {}, T.findT),
      form, h('label', { class: 'browse' }, T.browse, pick), info, h('div', { class: 'binder' }, grid), more), footer());
    if (lastSearch.text || lastSearch.set) getSets().catch(() => {}).then(run); else input.focus();
  }

  function sharedScreen(list) {
    const shared = { bought: store.get('bought', {}) }, n = list.items.length;
    const bar = h('div', { class: 'progress' }, h('span', { class: 'fill' }), h('span', { class: 'txt' }));
    shared.count = () => { const b = list.items.filter((i) => shared.bought[i.id + '|' + i.version]).length; bar.querySelector('.fill').style.width = b / n * 100 + '%'; bar.querySelector('.txt').textContent = `${b} / ${n} ${T.progress}`; };
    const tiles = list.items.map((i) => tile(i, shared)), total = h('p', { class: 'total' });
    fillTotal(total, list.items, tiles); shared.count();
    document.title = T.sharedT(list.name.trim());
    const guide = h('div', { class: 'guide' }, h('div', { class: 'sample', 'aria-hidden': 'true' }, h('i', {}), h('b', {}), h('b', {}), h('span', {}, '199/165'), h('em', {}, T.where)), h('div', {}, h('h2', {}, T.howT), h('ul', {}, T.how.map((x) => h('li', {}, x)))));
    $app.replaceChildren(header(''), h('main', {},
      h('div', { class: 'top' }, h('div', {}, h('h1', {}, T.sharedT(list.name.trim())), h('p', { class: 'lead' }, T.sharedIntro), total), bar),
      h('div', { class: 'binder' }, h('ul', { class: 'grid' }, tiles)), guide,
      h('div', { class: 'more' }, h('button', { type: 'button', onclick: () => {
        list.items.forEach((i) => { if (!mine.items.some((m) => m.id === i.id && m.version === i.version)) mine.items.push(structuredClone(i)); });
        saveMine(); countBadge(); toast(T.copied);
      } }, T.copyList), h('a', { class: 'btn', href: '#' }, T.own))), footer());
  }

  async function render() {
    document.documentElement.lang = lang;
    document.title = APP_NAME;
    refreshMarks = () => {};
    const m = location.hash.match(/^#w=([^&]*)/);
    if (m) {
      try { const l = await Lib.decodeList(m[1]); if (!l.items.length) throw 0; sharedScreen(l); }
      catch { $app.replaceChildren(header(), h('main', {}, h('div', { class: 'empty' }, h('h1', {}, T.badLink), h('a', { class: 'btn', href: '#' }, T.own))), footer()); }
    } else if (view === 'search') searchScreen(); else mineScreen();
  }
  addEventListener('hashchange', () => { view = wanted || 'mine'; wanted = ''; document.querySelector('dialog[open]')?.close(); render(); scrollTo(0, 0); });
  addEventListener('storage', (e) => { if (e.key === 'chaselist.list') { mine = Lib.cleanList(store.get('list', mine)); if (!location.hash && view === 'mine' && !document.querySelector('dialog[open]')) render(); } });
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
