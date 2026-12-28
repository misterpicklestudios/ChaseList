// Recognises a card from a photo. The same code makes the list of all cards (scan/build.mjs) and reads the camera.
(function (root) {
  'use strict';
  const W = 16, H = 22, N = W * H, DIM = N * 3, K = 64;

  // Reads a card out of a picture: (cx, cy) is its middle, w its width in pixels, rot in radians. Result: light and colour, freed from the lamp above it.
  function look(img, cx, cy, w, rot, out) {
    const { data, width, height } = img, h = w * 1.375, c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    const px = (x, y, ch) => {
      x = x < 0 ? 0 : x > width - 1.001 ? width - 1.001 : x; y = y < 0 ? 0 : y > height - 1.001 ? height - 1.001 : y;
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * width + x0) * 4 + ch, d = width * 4;
      return (data[i] * (1 - fx) + data[i + 4] * fx) * (1 - fy) + (data[i + d] * (1 - fx) + data[i + d + 4] * fx) * fy;
    };
    let i = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const u = ((x + 0.5) / W - 0.5) * w, v = ((y + 0.5) / H - 0.5) * h, X = cx + u * c - v * s - 0.5, Y = cy + u * s + v * c - 0.5;
      const r = px(X, Y, 0), g = px(X, Y, 1), b = px(X, Y, 2), l = 0.3 * r + 0.59 * g + 0.11 * b;
      out[i] = l; out[i + N] = (r - l) * 0.9; out[i + 2 * N] = (b - l) * 0.75;
    }
    // Take away a slope of light over the card, then make every card equally bright and contrasty
    for (let p = 0; p < 3; p++) {
      const o = p * N; let m = 0, a = 0, q = 0, aa = 0, qq = 0;
      for (let k = 0; k < N; k++) m += out[o + k]; m /= N;
      for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) { const u = x - (W - 1) / 2, v = y - (H - 1) / 2; a += out[o + k] * u; q += out[o + k] * v; aa += u * u; qq += v * v; }
      a /= aa; q /= qq;
      for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) out[o + k] -= m + a * (x - (W - 1) / 2) + q * (y - (H - 1) / 2);
    }
    let sd = 0; for (let k = 0; k < N; k++) sd += out[k] * out[k];
    sd = Math.sqrt(sd / N); const f = 1 / Math.max(sd, 6);
    for (let k = 0; k < DIM; k++) out[k] *= f;
    return sd;
  }
  // A smaller copy, so that one sample stands for a whole patch of the photo
  function shrink(img, f) {
    const width = Math.floor(img.width / f), height = Math.floor(img.height / f), data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const k = ((y * f + j) * img.width + x * f + i) * 4; r += img.data[k]; g += img.data[k + 1]; b += img.data[k + 2]; }
      const o = (y * width + x) * 4, n = f * f; data[o] = r / n; data[o + 1] = g / n; data[o + 2] = b / n; data[o + 3] = 255;
    }
    return { width, height, data };
  }
  const fit = (img, w) => { const f = Math.max(1, Math.floor(w / (W * 2.2))); return f > 1 ? { img: shrink(img, f), f } : { img, f: 1 }; };

  // proj: Float32Array(K * DIM). print = K numbers in which noise of a photo is small and the difference between cards is big
  function print(vec, proj, out) {
    for (let k = 0, i = 0; k < K; k++) { let s = 0; for (let d = 0; d < DIM; d++, i++) s += vec[d] * proj[i]; out[k] = s; }
    return out;
  }

  // The list as one file: "BNDR", version, count, then head (JSON with ids), matrix and prints as bytes
  function pack(ids, proj, prints, meta) {
    let pm = 0, qm = 0; for (const x of proj) pm = Math.max(pm, Math.abs(x)); for (const x of prints) qm = Math.max(qm, Math.abs(x));
    const sets = {}; ids.forEach((id, i) => { const at = id.lastIndexOf('-'); (sets[id.slice(0, at)] ||= []).push(id.slice(at + 1)); });
    const head = new TextEncoder().encode(JSON.stringify({ ...meta, pm, qm, n: ids.length, sets })), out = new Uint8Array(8 + head.length + proj.length * 2 + prints.length);
    new DataView(out.buffer).setUint32(0, 0x424e4452); new DataView(out.buffer).setUint32(4, head.length); out.set(head, 8);
    const p16 = Int16Array.from(proj, (x) => Math.round((x / pm) * 32767)), p8 = Int8Array.from(prints, (x) => Math.round((x / qm) * 127));
    out.set(new Uint8Array(p16.buffer), 8 + head.length); out.set(new Uint8Array(p8.buffer), 8 + head.length + p16.byteLength);
    return out;
  }
  function unpack(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset); if (v.getUint32(0) !== 0x424e4452) throw new Error('not a card list');
    const hl = v.getUint32(4), head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl))), a = 8 + hl, b = a + K * DIM * 2;
    const p16 = new Int16Array(bytes.slice(a, b).buffer), prints = new Int8Array(bytes.slice(b).buffer), proj = Float32Array.from(p16, (x) => (x / 32767) * head.pm);
    const ids = []; for (const [s, l] of Object.entries(head.sets)) for (const x of l) ids.push(s + '-' + x);
    return { ids, proj, prints, scale: head.qm / 127, meta: head };
  }

  // Finds the cards that look most like what is in the frame. frame = { cx, cy, w } in pixels. only = Set of allowed places in the list
  function find(index, photo, frame, only) {
    const { img, f } = fit(photo, frame.w), cx = frame.cx / f, cy = frame.cy / f, w = frame.w / f, n = index.ids.length, vec = new Float32Array(DIM), q = new Float32Array(K), prints = index.prints;
    const rows = only ? [...only] : null, count = rows ? rows.length : n, best = new Map();
    let seen = 0;
    const trial = (dx, dy, s, rot, keep) => {
      const sd = look(img, cx + dx * w, cy + dy * w, w * s, rot, vec); if (sd < 9) return { d: Infinity }; // an empty table
      seen++; print(vec, index.proj, q); for (let k = 0; k < K; k++) q[k] /= index.scale;
      let top = Infinity, at = -1;
      for (let j = 0; j < count; j++) {
        const i = rows ? rows[j] : j; let d = 0, o = i * K;
        for (let k = 0; k < 16; k++) { const e = q[k] - prints[o + k]; d += e * e; }
        const cut = keep ? Math.max(top * 1.7, 1) : top; if (d > cut) continue;
        for (let k = 16; k < K; k++) { const e = q[k] - prints[o + k]; d += e * e; }
        if (d < top) { top = d; at = i; }
        if (keep && d < cut) { const b = best.get(i); if (b === undefined || d < b) best.set(i, d); }
      }
      return { d: top, at, dx, dy, s, rot };
    };
    // First a coarse look at where the card lies, then closer around the best places
    let poses = [];
    for (const s of [0.88, 0.95, 1.02, 1.1]) for (const dy of [-0.09, 0, 0.09]) for (const dx of [-0.07, 0, 0.07]) poses.push(trial(dx, dy, s, 0));
    poses = poses.filter((p) => p.at !== undefined).sort((a, b) => a.d - b.d).slice(0, 6);
    // Not three times almost the same place for the same card: another card may win once it lies right
    const distinct = (all, n) => { const out = [], per = new Map(); for (const p of all) { const c = per.get(p.at) || 0; if (c < (n > 2 ? 2 : 1)) { per.set(p.at, c + 1); out.push(p); if (out.length === n) break; } } return out; };
    let step = 0.035, turn = 0.045;
    for (let round = 0; round < 4; round++) {
      const more = [];
      for (const p of poses) for (const [a, b, c, r] of [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1]]) more.push(trial(p.dx + a * step, p.dy + b * step, p.s + c * step, p.rot + r * turn));
      poses = poses.concat(more.filter((p) => p.at !== undefined)).sort((a, b) => a.d - b.d); poses = distinct(poses, [4, 2, 1, 1][round]); step /= 1.8; turn /= 1.8;
    }
    if (!poses.length) return { list: [], sure: false, d: Infinity };
    const p = poses[0]; trial(p.dx, p.dy, p.s, p.rot, true);
    const u = index.scale * index.scale / K, list = [...best].sort((a, b) => a[1] - b[1]).slice(0, 12).map(([i, d]) => ({ id: index.ids[i], d: d * u }));
    const d = list.length ? list[0].d : Infinity;
    return { list, d, pose: p, seen };
  }

  const See = { W, H, DIM, K, look, shrink, fit, print, pack, unpack, find };
  if (typeof module !== 'undefined') module.exports = See; else root.See = See;
})(globalThis);
