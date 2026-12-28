// Compares camera pictures with all cards, away from the page so that the video stays smooth.
importScripts('see.js');
let index = null; const rows = {};
onmessage = (e) => {
  const m = e.data;
  try {
    if (m.list) { index = See.unpack(new Uint8Array(m.list)); index.ids.forEach((id, i) => (rows[id.slice(0, id.lastIndexOf('-'))] ||= []).push(i)); postMessage({ ready: true, n: index.ids.length, limit: index.meta.limit }); }
    else if (m.img && index) { const only = m.set && rows[m.set] ? rows[m.set] : null, r = See.find(index, m.img, m.frame, only); postMessage({ seen: m.no, list: r.list, d: r.d }); }
  } catch (x) { postMessage({ error: String(x), seen: m.no }); }
};
