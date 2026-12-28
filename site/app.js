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
  const saveMine = () => { store.set('list', mine); later(1200); };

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
    const r = await fetch(path.startsWith('http') || path.startsWith('/') ? path : API + path, { signal: AbortSignal.timeout?.(15000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }
  const HALF_DAY = 432e5;
  const cardCache = store.get('cards2', {});
  const pending = new Map();
  let running = 0; const queue = [];
  const slot = () => new Promise((ok) => { const go = () => { running++; ok(); }; running < 6 ? go() : queue.push(go); });
  const free = () => { running--; queue.shift()?.(); };

  // Our own server keeps card data half a day; ids asked at the same moment share one request
  let batch = null, serverCards = true;
  function fromServer(id) {
    if (!serverCards) return Promise.resolve(null);
    if (!batch) {
      const b = batch = { ids: [] };
      b.answer = new Promise((ok) => setTimeout(ok, 15)).then(async () => {
        batch = null;
        const all = {};
        for (let i = 0; i < b.ids.length; i += 40) Object.assign(all, (await getJSON('/api/cards?ids=' + b.ids.slice(i, i + 40).map(encodeURIComponent).join(',')))?.cards);
        return all;
      }).catch(() => { serverCards = false; setTimeout(() => { serverCards = true; }, 60000); return {}; });
    }
    batch.ids.push(id);
    return batch.answer.then((all) => all[id] || null);
  }

  function getCard(id) {
    const hit = cardCache[id];
    if (hit && Date.now() - hit.at < HALF_DAY) return Promise.resolve(hit.card);
    if (pending.has(id)) return pending.get(id);
    const job = (async () => {
      const own = fromServer(id); // asked before waiting for a turn, so all cards travel in one request
      await slot();
      try {
        const kept = await own;
        if (kept) { cardCache[id] = kept; store.set('cards', cardCache); return kept.card; }
        const c = await getJSON(JA.url(id, 'cards'));
        if (!c) return null;
        const card = Lib.trimCard(JA.is(id) ? JA.card(c) : c);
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
    const all = (await getJSON('/api/sets').catch(() => null)) || (await getJSON('sets')) || [];
    sets = all.filter((s) => Lib.isReal(s.id + '-1')).map((s, order) => ({ id: s.id, name: s.name, order, total: s.cardCount?.official }));
    const ja = (await getJSON('/api/sets?of=ja').catch(() => null)) || JA.sets((await getJSON('https://api.tcgdex.net/v2/ja/sets').catch(() => null)) || []);
    sets.push(...ja.map((s, i) => ({ id: s.id, name: s.name, jp: s.jp, order: i, total: s.cardCount?.official ?? s.official })));
    sets.byId = new Map(sets.map((s) => [s.id, s]));
    return sets;
  }

  const japanese = () => store.get('ja', false);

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
    const ja = japanese() && !setId || JA.is(setId || ''), all = ja ? S.filter((s) => JA.is(s.id)) : S.filter((s) => !JA.is(s.id));
    const cards = async (id) => { const c = (await getJSON(JA.url(id, 'sets')))?.cards || []; return JA.is(id) ? c.map(JA.card) : c; };
    if (ja) {
      const jn = q.words.length ? JA.ask(q.words.join(' ')) : null, inSet = (c, w) => (' ' + simple(S.byId.get(Lib.setIdOf(c.id))?.name || '')).includes(' ' + w);
      if (setId) list = (await cards(setId)).filter((c) => !q.words.length || simple(c.name).includes(simple(q.words.join(' '))) || (c.jp || '').includes(text.trim()));
      else {
        // What is left after the name of the Pokémon is a kind of card ("ex") or the name of a set
        if (jn || (!q.words.length && q.number)) list = ((await getJSON('https://api.tcgdex.net/v2/ja/cards?' + (jn ? 'name=' + encodeURIComponent(jn.jp) : 'localId=' + encodeURIComponent(q.number)))) || []).filter((c) => !JA.skip(Lib.setIdOf(c.id))).map(JA.card).filter((c) => !jn || jn.rest.every((w) => JA.fits(c, [w]) || inSet(c, w)));
        if (!list.length) { const hit = all.filter((s) => simple(s.name) === simple(text) || JA.bare(s.id).toLowerCase() === text.trim().toLowerCase()); for (const s of hit) list.push(...(await cards(s.id))); if (hit.length) q.number = ''; }
      }
    } else if (setId) {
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
        const hit = all.filter((s) => simple(s.name) === simple(text));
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
    return setId ? list : list.filter((c) => S.byId.has(Lib.setIdOf(c.id)) || !ja).sort((a, b) => order(b) - order(a));
  }

  // ---- links to the price sites ----
  const cardNumber = (c) => c.set.total && /^\d+$/.test(c.localId) ? `${c.localId}/${String(c.set.total).padStart(c.localId.length, '0')}` : c.localId;
  const links = {
    pricecharting: (c) => 'https://www.pricecharting.com/search-products?' + new URLSearchParams({ type: 'prices', q: JA.is(c.id) ? `${c.name} ${Lib.bare(c.localId)} japanese` : `${c.name} ${Lib.bare(c.localId)} ${c.set.name}` }),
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
    const blank = () => h('span', { class: 'blank' }, h('b', {}, card.name), card.jp ? h('span', { lang: 'ja' }, card.jp) : '', h('span', {}, T.photoless));
    const box = h('span', { class: 'photo' }), img = h('img', { alt: card.name, width: 245, height: 337, loading: eager ? 'eager' : 'lazy', decoding: 'async' });
    // No photo of its own: the same card, or its English print, from the photo list
    const other = () => Photos.ready.then(() => { const url = Photos.at(card.id, size === 'high'); img.onerror = () => box.replaceChildren(blank()); if (!url) return box.replaceChildren(blank()); img.src = url; if (!img.parentNode) box.replaceChildren(img); });
    if (card.image) { img.onerror = other; img.src = `${card.image}/${size}.webp`; box.append(img); } else { box.append(blank()); other(); }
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
        const k = Lib.itemKey(item), box = h('input', { type: 'checkbox', value: k, checked: !!shared.bought[k] });
        li.classList.toggle('bought', box.checked);
        box.addEventListener('change', async () => {
          const on = box.checked, set = (v) => { box.checked = v; v ? shared.bought[k] = 1 : delete shared.bought[k]; li.classList.toggle('bought', v); shared.count(); };
          set(on); box.disabled = true; if (!(await shared.save(k, on))) set(!on); box.disabled = false;
        });
        li.append(h('label', { class: 'check', hidden: !!shared.hide, title: shared.live ? T.boughtAll : T.boughtHint }, box, T.bought));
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
    const facts = h('dl', {}, card.jp ? [h('dt', {}, T.jpName), h('dd', { lang: 'ja' }, card.jp)] : null, h('dt', {}, T.set), h('dd', {}, card.set.name), h('dt', {}, T.number), h('dd', {}, cardNumber(card)),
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

  // ---- saving online ----
  // Everything is stored on this device first; the server follows. `base` is the last version both agreed on.
  const EMPTY = { name: '', items: [] };
  let status = '', timer, sending = null, wait = 5000;
  const link = () => store.get('sync', {});
  const setLink = (v) => store.set('sync', v);
  function setStatus(s) { status = s; document.querySelectorAll('.sync').forEach((e) => { e.dataset.s = s; e.textContent = { ok: T.stOk, busy: T.stBusy, later: T.stLater, off: T.stOff }[s] || ''; }); }
  function later(ms) { if (link().off) return setStatus('off'); if (!mine.items.length && !link().rev) return; setStatus('busy'); clearTimeout(timer); timer = setTimeout(push, ms); }
  async function call(method, path, key, body) {
    const r = await fetch(path, { method, headers: { ...(key ? { 'x-key': key } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(12000) });
    if (!(r.headers.get('content-type') || '').includes('json')) throw new Error('no server');
    return { status: r.status, body: await r.json() };
  }
  // An open window may be editing a card, so changes from elsewhere wait until it is closed
  const windowClosed = () => new Promise((ok) => { const look = () => document.querySelector('dialog[open]:not(.calm)') ? setTimeout(look, 400) : ok(); look(); });
  async function takeIn(remote) {
    await windowClosed();
    const s = link(), now = Lib.merge(s.base || EMPTY, mine, remote.list), changed = !Lib.sameList(now, mine);
    setLink({ ...s, rev: remote.rev, base: Lib.cleanList(remote.list) });
    if (!changed) return;
    mine = now; store.set('list', mine);
    if (!location.hash && view === 'mine') render(); else refreshMarks();
  }
  function push() {
    clearTimeout(timer);
    return sending ||= (async () => {
      await null; // `sending` has to be set before this can finish
      try {
        for (let round = 0; round < 6; round++) {
          let s = link();
          if (s.off) return setStatus('off');
          if (!mine.items.length && !s.rev) return setStatus('');
          if (!s.key) { const key = Lib.newKey(); s = { key, id: await Lib.publicId(key), rev: 0, base: EMPTY }; setLink(s); }
          if (s.rev && Lib.sameList(mine, s.base) && s.lang === lang) { wait = 5000; return setStatus('ok'); }
          setStatus('busy');
          const sent = structuredClone(mine), l = lang, r = await call('PUT', '/api/mine', s.key, { rev: s.rev, lang: l, list: sent });
          if (link().key !== s.key) continue; // another list was opened meanwhile
          if (r.status === 200) setLink({ ...s, rev: r.body.rev, base: sent, lang: l });
          else if (r.status === 409) await takeIn(r.body);
          else throw new Error('http ' + r.status);
        }
        throw new Error('busy');
      } catch {
        setStatus('later'); wait = Math.min(wait * 2, 300000); timer = setTimeout(push, wait);
      } finally { sending = null; }
    })();
  }
  async function pull() {
    const s = link();
    if (!s.rev || s.off || sending) return;
    try {
      const r = await call('GET', '/api/mine', s.key);
      if (link().key !== s.key) return;
      if (r.status === 200) { if (r.body.rev !== s.rev) await takeIn(r.body); push(); }
      else if (r.status === 404) { setLink({ ...s, rev: 0, base: EMPTY }); push(); } else throw 0;
    } catch { setStatus('later'); }
  }
  addEventListener('online', () => { wait = 5000; push(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (status === 'busy') push(); } else pull(); });

  async function openCode(key) {
    const r = await call('GET', '/api/mine', key);
    if (r.status !== 200) return null;
    return async () => {
      mine = Lib.merge(EMPTY, mine, r.body.list); store.set('list', mine);
      setLink({ key, id: await Lib.publicId(key), rev: r.body.rev, base: Lib.cleanList(r.body.list), lang: r.body.lang });
      push(); view = 'mine'; if (location.hash) location.hash = ''; else render(); toast(T.linkedMsg);
    };
  }
  function qr(text) {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path'); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`); svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('class', 'qr'); path.setAttribute('d', d); svg.append(path); return svg;
  }
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast(text); } };
  function codeForm(close) {
    const input = h('input', { type: 'text', id: 'code', placeholder: T.codePh, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false }), msg = h('p', { class: 'hint', role: 'status' });
    return h('form', { class: 'field', onsubmit: async (e) => {
      e.preventDefault(); const key = Lib.readKey(input.value); if (!key) { msg.textContent = T.badCode; return; }
      msg.textContent = T.wait;
      try { const use = await openCode(key); if (!use) { msg.textContent = T.noCode; return; } close(); await use(); } catch { msg.textContent = T.offline; }
    } }, h('label', { for: 'code' }, T.haveT), h('div', { class: 'row' }, input, h('button', { type: 'submit' }, T.link)), msg);
  }
  function codeDialog() { const d = modal(T.haveT, h('div', { class: 'sharebox' }, h('h2', {}, T.have), codeForm(() => d.close()))); }
  async function deviceDialog() {
    await push();
    const s = link();
    if (s.off || !s.rev) {
      const d = modal(T.devT, h('div', { class: 'sharebox' }, h('h2', {}, T.devT), googlePart(() => d.close()), h('p', {}, s.off ? T.stOff : T.stLater), h('button', { type: 'button', class: 'main', onclick: async () => { d.close(); if (s.off) setLink({}); await push(); deviceDialog(); } }, s.off ? T.again : T.retry), codeForm(() => d.close())));
      return;
    }
    let sure = false;
    const del = h('button', { type: 'button', class: 'plain', onclick: async () => {
      if (!sure) { sure = true; del.textContent = T.delSure; return; }
      try { const r = await call('DELETE', '/api/mine', s.key); if (r.status !== 200) throw 0; store.set('google', false); setLink({ off: true }); setStatus('off'); d.close(); toast(T.deleted); } catch { toast(T.offline); }
    } }, T.del_);
    const d = modal(T.devT, h('div', { class: 'sharebox' }, h('h2', {}, T.devT), googlePart(() => d.close()), h('p', {}, T.devScan), qr(baseUrl() + '#k=' + s.key),
      h('div', {}, h('b', {}, T.devCode), h('p', { class: 'code' }, Lib.showKey(s.key)), h('button', { type: 'button', onclick: () => copy(Lib.showKey(s.key), T.codeCopied) }, T.copyCode)),
      h('p', { class: 'hint' }, T.devWarn), codeForm(() => d.close()), del));
  }
  async function askToUse(key) {
    try {
      const use = await openCode(key); if (!use) { toast(T.noCode); return; }
      if (link().key === key) return;
      const d = modal(T.askT, h('div', { class: 'sharebox' }, h('h2', {}, T.askT), h('p', {}, T.ask), h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', onclick: () => { d.close(); use(); } }, T.yes), h('button', { type: 'button', onclick: () => d.close() }, T.cancel))));
    } catch { toast(T.offline); }
  }

  // ---- Google: your list hangs on your account, so a new phone finds it again ----
  let googleOn = false;
  const LOGIN = 'https://clever-hour.misterpicklestudios.workers.dev/v1/login/google', hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  async function goGoogle() {
    const v = hex(crypto.getRandomValues(new Uint8Array(24))); store.set('verifier', v);
    location.href = `${LOGIN}?challenge=${hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))}&to=chaselist`;
  }
  async function backFromGoogle(ticket) {
    const verifier = store.get('verifier', ''); store.set('verifier', '');
    try {
      const s = link(), own = s.key || Lib.newKey(), r = await call('POST', '/api/google', '', { ticket, verifier, key: own });
      if (r.status !== 200) throw 0;
      const { key } = r.body; store.set('google', true);
      if (key !== s.key) { const use = await openCode(key); if (use) { await use(); toast(T.gHello); return; } setLink({ key, id: await Lib.publicId(key), rev: 0, base: EMPTY }); }
      await push(); render(); toast(T.gHello);
    } catch { toast(T.gFail); }
  }
  const googleButton = (cls) => googleOn && !store.get('google', false) ? h('button', { type: 'button', class: cls, onclick: () => goGoogle().catch(() => toast(T.gFail)) }, T.gIn) : null;
  function googlePart(close) {
    if (!store.get('google', false)) return googleOn ? h('div', {}, googleButton('main'), h('p', { class: 'hint' }, T.gWhy)) : null;
    let sure = false; const out = h('button', { type: 'button', class: 'plain', onclick: async () => {
      if (!sure) { sure = true; out.textContent = T.gOutSure; return; }
      await push(); if (mine.items.length && status !== 'ok') { toast(T.offline); return; }
      store.set('google', false); setLink({}); mine = { ...EMPTY }; store.set('list', mine); setStatus(''); close(); view = 'mine'; render();
    } }, T.gOut);
    return h('div', {}, h('p', {}, h('b', {}, '\u2713 ' + T.gOn)), out);
  }

  // ---- share ----
  const baseUrl = () => location.href.split('#')[0];
  async function shareDialog() {
    let url = '';
    const out = h('input', { type: 'text', readOnly: true, 'aria-label': 'Link', onfocus: () => out.select() });
    const name = h('input', { type: 'text', id: 'who', maxlength: 40, placeholder: T.namePh, value: mine.name });
    const go = h('a', { target: '_blank', rel: 'noopener' }, T.preview);
    const info = h('p', { class: 'hint' });
    const make = async () => {
      const s = link(), live = s.rev && !s.off, l = lang === 'en' ? '' : '&l=' + lang;
      url = baseUrl() + (live ? '#l=' + s.id : '#w=' + await Lib.encodeList(mine)) + l; out.value = url; go.href = url; info.textContent = live ? T.shareInfo : T.shareOld;
    };
    await Promise.race([push(), new Promise((ok) => setTimeout(ok, 5000))]);
    name.addEventListener('input', () => { mine.name = name.value; saveMine(); if (url.includes('#w=')) make(); });
    await make();
    modal(T.shareT, h('div', { class: 'sharebox' }, h('h2', {}, T.shareT),
      h('div', { class: 'field' }, h('label', { for: 'who' }, T.yourName), name, h('p', { class: 'hint' }, T.nameHint)),
      out,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'main', onclick: async () => { push(); try { await navigator.clipboard.writeText(url); toast(T.linkCopied); } catch { out.focus(); out.select(); if (document.execCommand('copy')) toast(T.linkCopied); } } }, T.copyLink),
        navigator.share ? h('button', { type: 'button', onclick: () => { push(); navigator.share({ title: T.sharedT(mine.name.trim()), url }).catch(() => {}); } }, T.shareVia) : null),
      info, go)).classList.add('calm');
  }

  // ---- screens ----
  let view = 'mine', refreshMarks = () => {}, lastSearch = { text: '', set: '' }, turn = 0;

  function header(active) {
    const n = mine.items.length, inShared = /^#[wl]=/.test(location.hash);
    const go = (v) => (e) => { if (!inShared) { e.preventDefault(); show(v); } else if (v === 'search') { view = 'search'; wanted = 'search'; } };
    const tab = (v, text, count) => h('a', { href: '#', class: active === v ? 'here' : null, 'aria-current': active === v ? 'page' : null, onclick: go(v) }, text, count ? h('span', { class: 'n' }, String(count)) : null);
    return h('header', {}, h('div', { class: 'in' }, h('a', { class: 'brand', href: '#', 'aria-label': APP_NAME, onclick: go('mine') }, h('img', { src: 'icon.svg', alt: '', width: '40', height: '40' }), h('span', {}, APP_NAME)),
      h('nav', {}, tab('search', T.add), tab('mine', T.mine, n)),
      h('button', { type: 'button', class: 'lang', lang: lang === 'nl' ? 'en' : 'nl', onclick: () => { lang = lang === 'nl' ? 'en' : 'nl'; T = TEXT[lang]; store.set('lang', lang); render(); if (link().rev) later(1200); } }, lang === 'nl' ? 'English' : 'Nederlands')));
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
      h('section', { class: 'hero' }, h('div', { class: 'say' }, h('h1', {}, T.heroT), h('p', {}, T.heroP), form, h('p', { class: 'hint' }, T.searchHint), h('div', { class: 'row' }, googleButton(''), h('button', { type: 'button', class: 'plain', onclick: codeDialog }, T.have))), fan),
      h('section', { class: 'sheet' }, h('div', { class: 'head' }, h('div', {}, h('h2', {}, T.ideasT), h('p', {}, T.ideasP)), tabs), row),
      h('section', { class: 'steps' }, h('h2', {}, T.stepsT), h('ol', {}, T.steps.map(([a, b]) => h('li', {}, h('h3', {}, a), h('p', {}, b)))))), footer());
  }

  function mineScreen() {
    const n = mine.items.length;
    if (!n) return homeScreen();
    const tiles = mine.items.map((i) => tile(i)), total = h('p', { class: 'total' });
    fillTotal(total, mine.items.slice(), tiles);
    $app.replaceChildren(header('mine'), h('main', {},
      h('div', { class: 'top' }, h('div', {}, h('h1', {}, T.mine), total, h('p', { class: 'sync', role: 'status' })), h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => show('search') }, T.add), googleButton(''), h('button', { type: 'button', onclick: deviceDialog }, T.devices), h('button', { type: 'button', class: 'main', onclick: shareDialog }, T.share))),
      h('div', { class: 'binder' }, h('ul', { class: 'grid' }, tiles))), footer());
    setStatus(status);
  }

  function searchScreen() {
    const { form, input } = searchForm(() => { clearTimeout(t); run(); }, true);
    const pick = h('select', { 'aria-label': T.browse }, h('option', { value: '' }, T.allSets));
    const info = h('p', { class: 'hint', role: 'status' }, T.searchHint), grid = h('ul', { class: 'grid results' }), more = h('div', { class: 'more' });
    const fillSets = () => getSets().then((S) => { pick.replaceChildren(h('option', { value: '' }, T.allSets), ...S.filter((s) => JA.is(s.id) === japanese()).reverse().map((s) => h('option', { value: s.id }, s.name))); pick.value = lastSearch.set; if (pick.selectedIndex < 0) pick.value = ''; }).catch(() => {});
    fillSets();
    const langs = h('div', { class: 'langs', role: 'group', 'aria-label': T.cardLang }, [[false, T.enCards], [true, T.jaCards]].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === japanese()), onclick: (e) => { if (v === japanese()) return; store.set('ja', v); e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); lastSearch.set = ''; pick.value = ''; fillSets(); run(); } }, l)));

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
      form, h('div', { class: 'row under' }, langs, h('label', { class: 'browse' }, T.browse, pick)), info, h('div', { class: 'binder' }, grid), more), footer());
    if (lastSearch.text || lastSearch.set) getSets().catch(() => {}).then(run); else input.focus();
  }

  function sharedScreen(list, live) {
    const shared = { bought: live ? {} : store.get('bought', {}), live: !!live }, n = list.items.length;
    const own = live && link().id === live;
    const fill = (keys) => { shared.bought = Object.fromEntries(keys.map((k) => [k, 1])); shared.count(); $app.querySelectorAll('.check input').forEach((b) => { b.checked = !!shared.bought[b.value]; b.closest('.tile').classList.toggle('bought', b.checked); }); };
    shared.hide = own; shared.save = async (k, on) => {
      if (!live) { store.set('bought', shared.bought); return true; }
      try { const r = await call('POST', `/api/list/${live}/bought`, null, { item: k, on }); if (r.status !== 200) throw 0; fill(r.body.bought); return true; } catch { toast(T.failTick); return false; }
    };
    if (live && !own) shared.bought = Object.fromEntries(list.bought.map((k) => [k, 1]));
    const bar = h('div', { class: 'progress' }, h('span', { class: 'fill' }), h('span', { class: 'txt' }));
    shared.count = () => { const b = list.items.filter((i) => shared.bought[i.id + '|' + i.version]).length; bar.querySelector('.fill').style.width = b / n * 100 + '%'; bar.querySelector('.txt').textContent = `${b} / ${n} ${T.progress}`; };
    const tiles = list.items.map((i) => tile(i, shared)), total = h('p', { class: 'total' });
    fillTotal(total, list.items, tiles); shared.count();
    document.title = T.sharedT(list.name.trim());
    const guide = h('div', { class: 'guide' }, h('div', { class: 'sample', 'aria-hidden': 'true' }, h('i', {}), h('b', {}), h('b', {}), h('span', {}, '199/165'), h('em', {}, T.where)), h('div', {}, h('h2', {}, T.howT), h('ul', {}, T.how.map((x) => h('li', {}, x)))));
    $app.replaceChildren(header(''), h('main', {},
      h('div', { class: 'top' }, h('div', {}, h('h1', {}, T.sharedT(list.name.trim())), h('p', { class: 'lead' }, T.sharedIntro), total), own ? h('div', { class: 'secret' }, h('p', {}, T.surprise), h('button', { type: 'button', onclick: (e) => { shared.hide = false; e.currentTarget.parentElement.replaceWith(bar); $app.querySelectorAll('.check').forEach((c) => { c.hidden = false; }); fill(list.bought); } }, T.spoil)) : bar),
      h('div', { class: 'binder' }, h('ul', { class: 'grid' }, tiles)), guide,
      h('div', { class: 'more' }, h('button', { type: 'button', onclick: () => {
        list.items.forEach((i) => { if (!mine.items.some((m) => m.id === i.id && m.version === i.version)) mine.items.push(structuredClone(i)); });
        saveMine(); countBadge(); toast(T.copied);
      } }, T.copyList), h('a', { class: 'btn', href: '#' }, T.own))), footer());
  }

  let drawn = 0;
  async function render() {
    document.documentElement.lang = lang;
    document.title = APP_NAME;
    refreshMarks = () => {};
    const live = location.hash.match(/^#l=([0-9A-Z]{12})/), my = ++drawn;
    if (live) {
      $app.replaceChildren(header(''), h('main', {}, h('p', { class: 'lead' }, T.wait)), footer());
      let r; try { r = await call('GET', '/api/list/' + live[1]); } catch { r = null; }
      if (my !== drawn) return;
      if (r?.status === 200) sharedScreen({ ...Lib.cleanList(r.body), bought: r.body.bought }, live[1]);
      else $app.replaceChildren(header(''), h('main', {}, h('div', { class: 'empty' }, h('h1', {}, r?.status === 404 ? T.gone : T.offline), h('div', { class: 'row' }, r?.status === 404 ? null : h('button', { type: 'button', class: 'main', onclick: render }, T.retry), h('a', { class: 'btn', href: '#' }, T.own)))), footer());
      return;
    }
    const m = location.hash.match(/^#w=([^&]*)/);
    if (m) {
      try { const l = await Lib.decodeList(m[1]); if (!l.items.length) throw 0; sharedScreen(l); }
      catch { $app.replaceChildren(header(), h('main', {}, h('div', { class: 'empty' }, h('h1', {}, T.badLink), h('a', { class: 'btn', href: '#' }, T.own))), footer()); }
    } else if (view === 'search') searchScreen(); else mineScreen();
  }
  addEventListener('hashchange', () => { if (arrive()) return; view = wanted || 'mine'; wanted = ''; document.querySelector('dialog[open]')?.close(); render(); scrollTo(0, 0); });
  addEventListener('storage', (e) => { if (e.key === 'chaselist.list') { mine = Lib.cleanList(store.get('list', mine)); if (!location.hash && view === 'mine' && !document.querySelector('dialog[open]')) render(); } });
  // #k= brings a list from another device, #m= brings it from the old address; neither stays in the address bar
  function arrive() {
    const k = location.hash.match(/^#k=([^&]+)/), m = location.hash.match(/^#m=([^&]+)/), g = location.hash.match(/^#login=([\w-]{10,100})$/);
    if (!k && !m && !g) return false;
    history.replaceState(null, '', baseUrl()); view = 'mine'; render();
    if (g) backFromGoogle(g[1]);
    else if (k) { const key = Lib.readKey(k[1]); key ? askToUse(key) : toast(T.badCode); }
    else Lib.decodeList(m[1]).then((l) => { mine = Lib.merge(EMPTY, mine, l); saveMine(); render(); toast(T.moved); }).catch(() => {});
    return true;
  }
  Photos.load(); if (!arrive()) render();
  if (link().rev) pull(); else later(0);
  fetch('/api/google').then((r) => r.json()).then((r) => { googleOn = r.ready === true; if (googleOn && !store.get('google', false) && !location.hash && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input')) render(); }).catch(() => {});
  navigator.storage?.persist?.().catch?.(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
