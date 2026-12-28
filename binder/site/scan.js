// The camera and the photo picker around the card finder.
const Scan = (() => {
  'use strict';
  // One list of cards for English and one for Japanese, each with its own worker
  const lists = {}; let worker = null, info = null, no = 0; const asks = new Map(); let asked = '';
  // The list of all cards comes once and is kept; a newer one follows quietly
  async function start(ja) {
    const L = (lists[ja ? 'ja' : 'en'] ||= {}), file = ja ? 'cards-ja.bin' : 'cards.bin', name = ja ? 'scanlist-ja' : 'scanlist'; asked = file; await (L.wait ||= (async () => {
      const kept = await Store.kept(name), old = kept?.v; let bytes = old;
      const load = async () => { const r = await fetch('/' + file, { cache: 'no-cache' }); if (!r.ok || !/octet|binary|bin/.test(r.headers.get('content-type') || 'binary')) throw new Error('none'); const b = await r.arrayBuffer(); if (new DataView(b).getUint32(0) !== 0x424e4452) throw new Error('none'); Store.keep(name, b); return b; };
      if (!old) bytes = await load(); else if (Date.now() - kept.t > 6048e5) load().catch(() => 0);
      const worker = (L.worker = new Worker('seeworker.js?v=' + Core.VERSION));
      await new Promise((ok, fail) => {
        worker.onmessage = (e) => { const m = e.data; if (m.ready) ok((L.info = m)); else if (m.error && !m.seen) fail(new Error(m.error)); else { asks.get(m.seen)?.(m); asks.delete(m.seen); } };
        worker.onerror = fail; worker.postMessage({ list: bytes });
      });
    })().catch((e) => { L.wait = null; throw e; }));
    if (asked === file) { worker = L.worker; info = L.info; } return L.info; // the last one asked for is the one in use
  }
  const look = (img, frame, set) => new Promise((ok) => { asks.set(++no, ok); worker.postMessage({ img: { data: img.data, width: img.width, height: img.height }, frame, set, no }, [img.data.buffer]); });

  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  // box = where the card should be, in pixels of the source. Some room around it is taken along.
  function grab(source, box) {
    const pad = 0.2, w = box.w * (1 + 2 * pad), h = box.w * 1.375 + box.w * 2 * pad, k = 300 / box.w;
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); ctx.fillStyle = '#777'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, box.cx - w / 2, box.cy - h / 2, w, h, 0, 0, canvas.width, canvas.height);
    return { img: ctx.getImageData(0, 0, canvas.width, canvas.height), frame: { cx: canvas.width / 2, cy: canvas.height / 2, w: 300 } };
  }
  // A photo has no frame: try the card at a few sizes and places
  async function photo(file, set) {
    const pic = await createImageBitmap(file); let best = null;
    const W = pic.width, H = pic.height, full = Math.min(W, H / 1.375);
    for (const s of [0.98, 0.82, 0.68, 0.56, 0.45]) {
      const w = full * s, sx = Math.max(0, W - w) / 2, sy = Math.max(0, H - w * 1.375) / 2;
      for (const [x, y] of s > 0.9 ? [[0, 0]] : [[0, 0], [0, -0.5], [0, 0.5], [-0.5, 0], [0.5, 0]]) {
        const g = grab(pic, { cx: W / 2 + x * sx, cy: H / 2 + y * sy, w }), r = await look(g.img, g.frame, set); if (!r.list) continue;
        if (!best || r.d < best.d) best = r; if (best.d < info.limit * 0.45) return best;
      }
    }
    return best;
  }
  return { start, look, grab, photo, get limit() { return info?.limit || 0; } };
})();
