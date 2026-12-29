// Small helpers that the app and the shop page share.
const Kit = (() => {
  'use strict';
  const ls = Store.ls; let lang = ls.get('lang', (navigator.language || '').startsWith('nl') ? 'nl' : 'en'); if (!TEXT[lang]) lang = 'en'; document.documentElement.lang = lang;
  function h(tag, props, ...kids) {
    const e = tag === 'svg' || tag === 'path' ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || (v === false && !k.startsWith('aria-'))) continue; if (k.startsWith('aria-')) e.setAttribute(k, String(v)); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (['value', 'checked'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
    e.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false)); return e;
  }
  const put = (e, ...kids) => { e.replaceChildren(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false)); return e; };
  const T = () => TEXT[lang], money = (n) => new Intl.NumberFormat(lang === 'nl' ? 'nl-BE' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(n);
  const nice = (s) => s.split(/[-_ ]/).map((w) => w && w[0].toUpperCase() + w.slice(1)).join(' ');
  const verName = (v, l = lang) => { const t = TEXT[l]; return [t[v.type] || nice(v.type), v.foil && (t.foils[v.foil] || nice(v.foil)), v.subtype && (t.subs[v.subtype] || nice(v.subtype)), ...v.stamp.map((s) => t.subs[s] || nice(s))].filter(Boolean).join(' · '); };
  function face(c, big, done) { const e = h('span', { class: 'face' }), none = () => put(e, h('span', { class: 'blank' }, h('b', {}, c.n), h('small', {}, c.l))), list = Photos.options(c.id, c.img); if (!list.length) { none(); return e; } const i = Photos.show(h('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }), list, big, (o) => { if (!o) none(); else i.classList.add('ok'); done?.(o); }); e.append(i); return e; }
  let timer; function toast(text, act, label) { const t = document.getElementById('toast'); clearTimeout(timer); put(t, h('span', {}, text), act && h('button', { type: 'button', onclick: () => { t.className = ''; act(); } }, label || T().undo)); t.className = 'on'; timer = setTimeout(() => { t.className = ''; }, act ? 7000 : 3500); }
  function modal(cls, ...kids) { const born = performance.now(), d = h('dialog', { class: cls, onclose: () => d.remove(), onclick: (e) => { if (e.target === d && performance.now() - born > 350) d.close(); } }, h('button', { type: 'button', class: 'x', 'aria-label': T().close, onclick: () => d.close() }, '×'), kids); document.body.append(d); d.showModal(); return d; }
  const confirm = (title, text, yes, no, danger) => new Promise((ok) => { let r = false; const d = modal('ask', h('h2', {}, title), text && h('p', {}, text), h('div', { class: 'row' }, h('button', { type: 'button', class: danger ? 'danger' : 'main', onclick: () => { r = true; d.close(); } }, yes), h('button', { type: 'button', onclick: () => d.close() }, no || T().cancel))); d.addEventListener('close', () => ok(r)); });
  async function copy(text, said) { try { await navigator.clipboard.writeText(text); toast(said || T().copied); } catch { const t = h('textarea', { readonly: true, rows: 8 }); t.value = text; modal('ask', t); t.select(); } }
  const save = (name, text) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const sel = (label, value, options, on, cls) => h('label', { class: 'field ' + (cls || '') }, h('span', {}, label), h('select', { onchange: (e) => on(e.target.value, e.target) }, options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) }, l))));
  const amount = (s) => { const n = parseFloat(String(s).replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : 0; };
  // A card with its set, from the set data or, for a promo in the wrong place, on its own
  async function oneCard(id) { const k = await Store.kept('cd:' + id); if (k && Date.now() - k.t < 864e5) return k.v; const c = Core.trim(((x) => (JA.is(id) ? JA.card(x) : x))(await Store.json(JA.url(id, 'cards')))); c.n = Photos.name(id, c.n); Store.keep('cd:' + id, c); return c; }
  return { ls, h, put, money, verName, face, toast, modal, confirm, copy, save, sel, amount, oneCard, get T() { return T(); }, get lang() { return lang; }, set lang(l) { lang = l; ls.set('lang', l); document.documentElement.lang = l; } };
})();
