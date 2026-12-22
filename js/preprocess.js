// Bildvorverarbeitung: Graustufen, Sauvola-Binarisierung, Schräglage, Zeilensegmentierung.

export const MAX_SIDE = 2600;

export async function loadImage(src) {
  const img = new Image();
  img.decoding = 'async';
  if (src instanceof Blob) src = URL.createObjectURL(src);
  img.src = src;
  await img.decode();
  return img;
}

export function imageToCanvas(img) {
  const s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s);
  c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export function toGray(canvas, invert = false) {
  const { width: w, height: h } = canvas;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    // Tinte ist oft braun: Blaukanal betont sie stärker
    let v = (0.3 * d[j] + 0.45 * d[j + 1] + 0.25 * d[j + 2]) / 255;
    if (d[j + 3] < 10) v = 1;
    g[i] = invert ? 1 - v : v;
  }
  return { g, w, h };
}

// Sauvola-Schwellwert mit Integralbildern (O(n))
export function sauvola({ g, w, h }, win = 0, k = 0.2, minContrast = 0.07) {
  win = win || Math.max(15, Math.round(Math.min(w, h) / 40)) | 1;
  const r = win >> 1;
  const I = new Float64Array((w + 1) * (h + 1));
  const I2 = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0, s2 = 0;
    for (let x = 0; x < w; x++) {
      const v = g[y * w + x];
      s += v; s2 += v * v;
      const o = (y + 1) * (w + 1) + x + 1;
      I[o] = I[o - w - 1] + s;
      I2[o] = I2[o - w - 1] + s2;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const n = (y1 - y0) * (x1 - x0);
      const a = y1 * (w + 1) + x1, b = y0 * (w + 1) + x1, c = y1 * (w + 1) + x0, d = y0 * (w + 1) + x0;
      const m = (I[a] - I[b] - I[c] + I[d]) / n;
      const v = Math.max(0, (I2[a] - I2[b] - I2[c] + I2[d]) / n - m * m);
      const t = m * (1 + k * (Math.sqrt(v) / 0.5 - 1));
      out[y * w + x] = g[y * w + x] < t && g[y * w + x] < 0.85 && g[y * w + x] < m - minContrast ? 1 : 0;
    }
  }
  return out;
}

// Schräglage über Varianz des horizontalen Profils schätzen
export function estimateSkew(mask, w, h) {
  const step = Math.max(1, Math.round(Math.max(w, h) / 900));
  const pts = [];
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (mask[y * w + x]) pts.push(x, y);
  if (pts.length < 50) return 0;
  let best = 0, bestScore = -1;
  for (let a = -6; a <= 6.001; a += 0.25) {
    const t = Math.tan(a * Math.PI / 180);
    const bins = new Float32Array(Math.ceil(h / step) + 200);
    for (let i = 0; i < pts.length; i += 2) {
      const yy = Math.round((pts[i + 1] - pts[i] * t) / step) + 100;
      if (yy >= 0 && yy < bins.length) bins[yy]++;
    }
    let s = 0; for (const v of bins) s += v * v;
    if (s > bestScore) { bestScore = s; best = a; }
  }
  return best;
}

export function rotateCanvas(canvas, deg) {
  if (Math.abs(deg) < 0.1) return canvas;
  const c = document.createElement('canvas');
  c.width = canvas.width; c.height = canvas.height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(-deg * Math.PI / 180);
  ctx.drawImage(canvas, -c.width / 2, -c.height / 2);
  return c;
}

function smooth(a, r) {
  const o = new Float32Array(a.length);
  let s = 0;
  for (let i = 0; i < a.length + r; i++) {
    if (i < a.length) s += a[i];
    if (i - 2 * r - 1 >= 0) s -= a[i - 2 * r - 1];
    const c = i - r;
    if (c >= 0 && c < a.length) o[c] = s / (2 * r + 1);
  }
  return o;
}

// Entfernt große Flecken/Ränder (z. B. dunkle Scanränder) aus der Maske
function cleanMask(mask, w, h) {
  const m = mask.slice();
  // Spalten/Zeilen, die fast vollständig schwarz sind (Ränder), löschen
  for (let x = 0; x < w; x++) {
    let s = 0; for (let y = 0; y < h; y++) s += m[y * w + x];
    if (s > 0.6 * h) for (let y = 0; y < h; y++) m[y * w + x] = 0;
  }
  for (let y = 0; y < h; y++) {
    let s = 0; for (let x = 0; x < w; x++) s += m[y * w + x];
    if (s > 0.7 * w) for (let x = 0; x < w; x++) m[y * w + x] = 0;
  }
  return m;
}

// Zeilen finden: Projektionsprofil, Täler zwischen Textkernen
export function findLines(mask, w, h, sens = 0.2, preclean = false) {
  const m = preclean ? mask : cleanMask(mask, w, h);
  // horizontale Ausdehnung der Schrift bestimmen
  const colInk = new Float32Array(w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) colInk[x] += m[y * w + x];
  const colS = smooth(colInk, Math.round(w / 100) + 1);
  const cmax = Math.max(...colS);
  let xl = 0, xr = w - 1;
  while (xl < w - 1 && colS[xl] < cmax * 0.02) xl++;
  while (xr > xl && colS[xr] < cmax * 0.02) xr--;

  const prof = new Float32Array(h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = xl; x <= xr; x++) s += m[y * w + x]; prof[y] = s; }
  // typische Zeilenhöhe per Autokorrelation schätzen
  const p = smooth(prof, 2);
  const mean = p.reduce((a, b) => a + b, 0) / h;
  const maxLag = Math.min(Math.floor(h / 2), 400);
  const ac = new Float32Array(maxLag + 1);
  for (let lag = 8; lag <= maxLag; lag++) {
    let v = 0;
    for (let y = 0; y + lag < h; y++) v += (p[y] - mean) * (p[y + lag] - mean);
    ac[lag] = v / (h - lag);
  }
  // erstes deutliches Maximum nehmen (nicht ein Vielfaches des Zeilenabstands)
  let gmax = 0;
  for (let lag = 12; lag <= maxLag; lag++) gmax = Math.max(gmax, ac[lag]);
  let bestLag = 40;
  for (let lag = 12; lag < maxLag; lag++) {
    if (ac[lag] >= ac[lag - 1] && ac[lag] >= ac[lag + 1] && ac[lag] > 0.5 * gmax) { bestLag = lag; break; }
  }
  const ps = smooth(prof, Math.max(2, Math.round(bestLag / 6)));
  const pmax = Math.max(...ps);
  const thr = pmax * sens * 0.5;
  // Kerne = zusammenhängende Bereiche oberhalb der Schwelle
  let cores = [];
  let inC = false, s0 = 0;
  for (let y = 0; y <= h; y++) {
    const on = y < h && ps[y] > thr;
    if (on && !inC) { inC = true; s0 = y; }
    if (!on && inC) { inC = false; cores.push([s0, y]); }
  }
  // zu kleine Kerne verwerfen, zu dicht liegende verschmelzen
  cores = cores.filter(([a, b]) => b - a > bestLag * 0.15);
  const merged = [];
  for (const c of cores) {
    const last = merged[merged.length - 1];
    if (last && c[0] - last[1] < bestLag * 0.18) last[1] = c[1];
    else merged.push([...c]);
  }
  // zu hohe Kerne (zwei Zeilen) am tiefsten Tal teilen
  const finalCores = [];
  for (const [a, b] of merged) {
    if (b - a > bestLag * 1.6) {
      let parts = Math.round((b - a) / bestLag);
      let start = a;
      for (let k = 1; k < parts; k++) {
        const center = a + Math.round((b - a) * k / parts);
        let mi = center, mv = Infinity;
        for (let y = center - bestLag / 3; y < center + bestLag / 3; y++) if (ps[y | 0] < mv) { mv = ps[y | 0]; mi = y | 0; }
        finalCores.push([start, mi]); start = mi;
      }
      finalCores.push([start, b]);
    } else finalCores.push([a, b]);
  }
  // Zeilengrenzen: Mitte zwischen Kernen, Ober-/Unterlängen einschließen
  const lines = [];
  for (let i = 0; i < finalCores.length; i++) {
    const [a, b] = finalCores[i];
    const ch = b - a;
    const up = i > 0 ? Math.max(a - Math.round((a - finalCores[i - 1][1]) * 0.6), finalCores[i - 1][1]) : Math.max(0, a - ch);
    const dn = i < finalCores.length - 1 ? Math.min(b + Math.round((finalCores[i + 1][0] - b) * 0.6), finalCores[i + 1][0]) : Math.min(h, b + ch);
    // horizontale Grenzen dieser Zeile
    let x0 = w, x1 = 0;
    for (let y = a; y < b; y++) for (let x = xl; x <= xr; x++) if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    if (x1 - x0 < ch) continue;
    // leere Ränder oben/unten abschneiden
    let top = up, bot = dn;
    const rowInk = y => { let s = 0; for (let x = x0; x <= x1; x++) s += m[y * w + x]; return s; };
    const minInk = Math.max(1, (x1 - x0) * 0.002);
    while (top < a && rowInk(top) < minInk) top++;
    while (bot > b && rowInk(bot - 1) < minInk) bot--;
    const vpad = Math.round(ch * 0.12);
    top = Math.max(up, top - vpad); bot = Math.min(dn, bot + vpad);
    const pad = Math.round(ch * 0.4);
    lines.push({ x: Math.max(0, x0 - pad), y: top, w: Math.min(w, x1 + pad) - Math.max(0, x0 - pad), h: bot - top, core: [a, b] });
  }
  return { lines, lineHeight: bestLag };
}

// Zeile ausschneiden, Kontrast normieren, auf Netzhöhe skalieren -> Float32 (Tinte=1)
function smoothPath(pts, bin) {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const out = [];
  for (let i = 0; i < p.length;) {
    const x0 = p[i][0]; const ys = [];
    let sx = 0, n = 0;
    while (i < p.length && p[i][0] < x0 + bin) { ys.push(p[i][1]); sx += p[i][0]; n++; i++; }
    ys.sort((a, b) => a - b);
    out.push([sx / n, ys[ys.length >> 1]]);
  }
  return out;
}

function pathY(path, x) {
  if (x <= path[0][0]) return path[0][1];
  for (let i = 1; i < path.length; i++) if (x <= path[i][0]) {
    const [xa, ya] = path[i - 1], [xb, yb] = path[i];
    return ya + (yb - ya) * (x - xa) / Math.max(1e-6, xb - xa);
  }
  return path[path.length - 1][1];
}

// Schräge/gebogene Zeile entlang ihrer Mittellinie gerade ziehen und auf das Tintenband zuschneiden
export function straighten(canvas, box) {
  if (!box.path) return null;
  const Hs = box.up + box.dn, W = box.w;
  const c = document.createElement('canvas'); c.width = W; c.height = Hs;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, Hs);
  const step = 3;
  for (let x = 0; x < W; x += step) {
    const sx = box.x + x, yc = Math.round(pathY(box.path, sx + step / 2));
    ctx.drawImage(canvas, sx, yc - box.up, Math.min(step, W - x), Hs, x, 0, Math.min(step, W - x), Hs);
  }
  // Tintenband (wie bei den Trainingszeilen) bestimmen
  const d = ctx.getImageData(0, 0, W, Hs).data;
  const g = new Float32Array(W * Hs);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (0.3 * d[j] + 0.45 * d[j + 1] + 0.25 * d[j + 2]) / 255;
  const srt = Float32Array.from(g).sort();
  const lo = srt[Math.floor(srt.length * 0.05)], hi = srt[Math.floor(srt.length * 0.95)];
  // wie bei geraden Zeilen: von außen leere Pixelzeilen entfernen (Tinte = deutlich dunkler als Papier)
  const rowInk = y => { let n = 0; for (let x = 0; x < W; x++) if ((hi - g[y * W + x]) / Math.max(1e-3, hi - lo) > 0.55) n++; return n; };
  const minRow = Math.max(1, W * 0.004);
  let y0 = 0, y1 = Hs;
  while (y0 < box.up - 4 && rowInk(y0) < minRow) y0++;
  while (y1 > box.up + 4 && rowInk(y1 - 1) < minRow) y1--;
  y0 = Math.max(0, y0 - 1); y1 = Math.min(Hs, y1 + 1);
  const o = document.createElement('canvas'); o.width = W; o.height = Math.max(4, y1 - y0);
  o.getContext('2d').drawImage(c, 0, y0, W, o.height, 0, 0, W, o.height);
  return o;
}

// Zeile entlang ihrer Grundlinie (blla) begradigt ausschneiden: je Bildspalte ein Streifen [y − up, y + dn]
export function baselineCanvas(canvas, box) {
  const { bl, up, dn } = box, hh = up + dn;
  const c = document.createElement('canvas');
  c.width = box.w; c.height = hh;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  for (let k = 0; k < box.w; k++) {
    const x = box.x + k;
    const y0 = Math.round(pathY(bl, x) - up);
    const a = Math.max(0, y0), b = Math.min(canvas.height, y0 + hh);
    if (b > a) ctx.drawImage(canvas, x, a, 1, b - a, k, a - y0, 1, b - a);
  }
  return c;
}

export function lineTensor(canvas, box, H = 40) {
  if (box.bl) { const c0 = baselineCanvas(canvas, box); return lineTensor(c0, { x: 0, y: 0, w: c0.width, h: c0.height }, H); }
  const st = straighten(canvas, box);
  if (st) return lineTensor(st, { x: 0, y: 0, w: st.width, h: st.height }, H);
  if (box.foreign) { const c0 = cleanCrop(canvas, box); return lineTensor(c0, { x: 0, y: 0, w: c0.width, h: c0.height }, H); }
  const sc = H / box.h;
  const W = Math.max(8, Math.round(box.w * sc / 4) * 4);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (0.3 * d[j] + 0.45 * d[j + 1] + 0.25 * d[j + 2]) / 255;
  const sorted = Float32Array.from(g).sort();
  const ink = sorted[Math.floor(sorted.length * 0.03)];
  const paper = sorted[Math.floor(sorted.length * 0.7)];
  const span = Math.max(0.08, paper - ink);
  const x = new Float32Array(W * H);
  for (let i = 0; i < g.length; i++) {
    const v = (paper - g[i]) / span; // 0 = Papier, 1 = Tinte
    x[i] = Math.min(1, Math.max(0, 0.12 + 0.83 * v));
  }
  return { data: x, width: W, height: H, preview: c };
}

export function cropDataURL(canvas, box, maxH = 64) {
  if (box.bl) { const c0 = baselineCanvas(canvas, box); return cropDataURL(c0, { x: 0, y: 0, w: c0.width, h: c0.height }, maxH); }
  const st = straighten(canvas, box);
  if (st) return cropDataURL(st, { x: 0, y: 0, w: st.width, h: st.height }, maxH);
  if (box.foreign) { const c0 = cleanCrop(canvas, box); return cropDataURL(c0, { x: 0, y: 0, w: c0.width, h: c0.height }, maxH); }
  const s = Math.min(1, maxH / box.h);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(box.w * s)); c.height = Math.max(1, Math.round(box.h * s));
  c.getContext('2d').drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

// Tensor aus gespeichertem Zeilenbild (Lernbeispiel) wiederherstellen
export async function tensorFromDataURL(url, H = 40) {
  const img = await loadImage(url);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  return lineTensor(c, { x: 0, y: 0, w: c.width, h: c.height }, H);
}

export function maskToCanvas(mask, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const id = ctx.createImageData(w, h);
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i] ? 0 : 255;
    id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return c;
}


// ---------------- Seitenlayout für echte Scans ----------------
// 1) dunklen Scan-Hintergrund/Buchfalz entfernen, 2) Störkomponenten filtern,
// 3) Textblöcke per RLSA finden (Haupttext, Randnotizen), 4) Zeilen je Block.

export function removeBackground({ g, w, h }, mask) {
  // Papierhelligkeit aus der Bildmitte schätzen
  const sample = [];
  for (let y = Math.floor(h * 0.25); y < h * 0.75; y += 7) for (let x = Math.floor(w * 0.25); x < w * 0.75; x += 7) sample.push(g[y * w + x]);
  sample.sort((a, b) => a - b);
  const paper = sample[Math.floor(sample.length * 0.6)] || 0.8;
  const thr = paper * 0.55;
  // Flutfüllung dunkler Pixel vom Rand aus (auf 4er-Raster)
  const S = 4, gw = Math.ceil(w / S), gh = Math.ceil(h / S);
  const dark = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    let s = 0, n = 0;
    for (let yy = y * S; yy < Math.min(h, y * S + S); yy++) for (let xx = x * S; xx < Math.min(w, x * S + S); xx++) { s += g[yy * w + xx]; n++; }
    dark[y * gw + x] = s / n < thr ? 1 : 0;
  }
  const bg = new Uint8Array(gw * gh);
  const stack = [];
  for (let x = 0; x < gw; x++) { stack.push(x, (gh - 1) * gw + x); }
  for (let y = 0; y < gh; y++) { stack.push(y * gw, y * gw + gw - 1); }
  while (stack.length) {
    const i = stack.pop();
    if (bg[i] || !dark[i]) continue;
    bg[i] = 1;
    const x = i % gw, y = (i / gw) | 0;
    if (x > 0) stack.push(i - 1); if (x < gw - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - gw); if (y < gh - 1) stack.push(i + gw);
  }
  // Hintergrund etwas erweitern (Übergangskante)
  const bg2 = bg.slice();
  for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
    const i = y * gw + x;
    if (!bg[i] && (bg[i - 1] || bg[i + 1] || bg[i - gw] || bg[i + gw])) bg2[i] = 1;
  }
  const out = mask.slice();
  let removed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (bg2[((y / S) | 0) * gw + ((x / S) | 0)]) { if (out[y * w + x]) removed++; out[y * w + x] = 0; }
  }
  return { mask: out, removedFrac: removed / Math.max(1, mask.reduce((a, b) => a + b, 0)), paper };
}

// Zusammenhangskomponenten (8er-Nachbarschaft), Union-Find
export function components(mask, w, h) {
  const lab = new Int32Array(w * h);
  const parent = [0];
  const find = a => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  let next = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!mask[i]) continue;
    const nb = [];
    if (x > 0 && lab[i - 1]) nb.push(lab[i - 1]);
    if (y > 0) {
      if (lab[i - w]) nb.push(lab[i - w]);
      if (x > 0 && lab[i - w - 1]) nb.push(lab[i - w - 1]);
      if (x < w - 1 && lab[i - w + 1]) nb.push(lab[i - w + 1]);
    }
    if (!nb.length) { lab[i] = next; parent.push(next); next++; }
    else {
      let m = find(nb[0]);
      for (const n of nb) { const r = find(n); if (r < m) m = r; }
      for (const n of nb) { const r = find(n); if (r !== m) parent[r] = m; }
      lab[i] = m;
    }
  }
  const stats = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!lab[i]) continue;
    const r = find(lab[i]); lab[i] = r;
    let s = stats.get(r);
    if (!s) { s = { x0: x, y0: y, x1: x, y1: y, area: 0 }; stats.set(r, s); }
    if (x < s.x0) s.x0 = x; if (x > s.x1) s.x1 = x; if (y < s.y0) s.y0 = y; if (y > s.y1) s.y1 = y;
    s.area++;
  }
  return { lab, stats };
}

// Stellschrauben der Zeilenfindung (per tests/seg.mjs abgestimmt)
export const SEG = { mhf: 1.0, rx: 2.5, ry: 0.5, thr: 0.22, tolY: 0.45, gapX: 2.0, straighten: false, maskNeighbors: false, maskDist: 1.2 };

export function segmentPage(gray, mask0, sens = 0.2, log) {
  const { w, h } = gray;
  const bgr = removeBackground(gray, mask0);
  if (bgr.removedFrac > 0.05) log?.(`Scan-Rand/Hintergrund entfernt (${(bgr.removedFrac * 100).toFixed(0)} % der dunklen Pixel).`);
  const { lab, stats } = components(bgr.mask, w, h);
  const comps = [...stats.entries()];
  // Buchstabenhöhe: flächengewichteter Median der Komponentenhöhen (große Wortteile zählen mehr als Staub)
  const hs = comps.filter(([, s]) => s.area > 6).map(([, s]) => [s.y1 - s.y0 + 1, s.area]).sort((a, b) => a[0] - b[0]);
  const totA = hs.reduce((a, c) => a + c[1], 0);
  let acc = 0, wmed = 20;
  for (const [hh, ar] of hs) { acc += ar; if (acc >= totA / 2) { wmed = hh; break; } }
  const mh = Math.max(8, Math.round(wmed * 0.55));
  // Störungen entfernen: riesige Komponenten (Linien, Ränder), Staub
  const keep = new Set();
  let dropped = 0;
  for (const [k, s] of comps) {
    const cw = s.x1 - s.x0 + 1, ch = s.y1 - s.y0 + 1;
    const big = cw > w * 0.6 || ch > Math.max(h * 0.25, mh * 12);
    const dust = s.area < Math.max(4, mh * mh * 0.01);
    const filled = s.area > 0.85 * cw * ch && cw * ch > mh * mh * 4;
    const rule = ch < mh * 0.45 && cw > mh * 5; // Linien, Buchkanten, Unterstreichungen
    const thin = cw < mh * 0.45 && ch > mh * 6;  // senkrechte Linien, Falz
    if (big || dust || filled || rule || thin) dropped++; else keep.add(k);
  }
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) if (lab[i] && keep.has(lab[i])) m[i] = 1;
  log?.(`${keep.size} Schriftbestandteile, ${dropped} Störungen entfernt, Buchstabenhöhe ≈ ${mh} px.`);
  const r = ridgeLines(m, w, h, mh);
  // Zeilen aus schmalen, senkrechten Bruchstücken (Buchkante, Falz) verwerfen
  const kept = [...keep].map(k => stats.get(k));
  const before = r.lines.length;
  r.lines = r.lines.filter(b => {
    let aw = 0, a = 0;
    for (const c of kept) {
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
      if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) { aw += (c.x1 - c.x0 + 1) * c.area; a += c.area; }
    }
    return a > 0 && aw / a >= mh * 0.9;
  });
  log?.(`${r.lines.length} Zeilen-Mittellinien verfolgt` + (before > r.lines.length ? ` (${before - r.lines.length} Störzeilen verworfen).` : '.'));
  // Boxen eng an die Tinte ziehen (wie die Trainingszeilen), leere Ränder weg
  for (const b of r.lines) {
    const rowInk = y => { let s = 0; for (let x = b.x; x < b.x + b.w; x++) s += m[y * w + x]; return s; };
    const colInk = x => { let s = 0; for (let y = b.y; y < b.y + b.h; y++) s += m[y * w + x]; return s; };
    let y0 = b.y, y1 = b.y + b.h, x0 = b.x, x1 = b.x + b.w;
    const minRow = Math.max(1, b.w * 0.004);
    if (!b.path) {
      while (y0 < b.yc - mh * 0.3 && rowInk(y0) < minRow) y0++;
      while (y1 > b.yc + mh * 0.3 && rowInk(y1 - 1) < minRow) y1--;
    }
    while (x0 < x1 - mh && colInk(x0) === 0) x0++;
    while (x1 > x0 + mh && colInk(x1 - 1) === 0) x1--;
    const py = b.path ? 0 : Math.round(mh * 0.12), px = Math.round(mh * 0.3);
    b.y = Math.max(0, y0 - py); b.h = Math.min(h, y1 + py) - b.y;
    b.x = Math.max(0, x0 - px); b.w = Math.min(w, x1 + px) - b.x;
  }
  if (SEG.maskNeighbors) maskNeighbors(r.lines, lab, keep, stats, w, mh);
  return { lines: r.lines, lineHeight: r.lineHeight, mask: m };
}

// Jeden Schriftbestandteil der nächstgelegenen Zeilen-Mittellinie zuordnen; was in eine Zeilenbox hineinragt,
// aber klar zu einer Nachbarzeile gehört (Ober-/Unterlängen), wird beim Ausschneiden weiß übermalt.
function maskNeighbors(lines, lab, keep, stats, w, mh) {
  const owner = new Map();
  for (const k of keep) {
    const s = stats.get(k);
    const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
    let best = -1, bd = Infinity;
    lines.forEach((b, i) => {
      if (cx < b.x - mh || cx > b.x + b.w + mh) return;
      const yc = b.knots?.length ? pathY(b.knots, cx) : b.yc;
      const d = Math.abs(cy - yc);
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) owner.set(k, best);
  }
  lines.forEach((b, i) => {
    const fm = new Uint8Array(b.w * b.h);
    let n = 0;
    for (const [k, o] of owner) {
      if (o === i) continue;
      const s = stats.get(k);
      if (s.x1 < b.x || s.x0 >= b.x + b.w || s.y1 < b.y || s.y0 >= b.y + b.h) continue;
      const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
      const yc = b.knots?.length ? pathY(b.knots, cx) : b.yc;
      if (Math.abs(cy - yc) < mh * SEG.maskDist) continue; // nah an dieser Zeile: lieber behalten
      for (let y = Math.max(b.y, s.y0); y <= Math.min(b.y + b.h - 1, s.y1); y++)
        for (let x = Math.max(b.x, s.x0); x <= Math.min(b.x + b.w - 1, s.x1); x++)
          if (lab[y * w + x] === k) { fm[(y - b.y) * b.w + (x - b.x)] = 1; n++; }
    }
    if (n) b.foreign = fm;
  });
}

// Zeilenausschnitt in Originalauflösung, Nachbar-Tinte weiß
function cleanCrop(canvas, box) {
  const c = document.createElement('canvas');
  c.width = box.w; c.height = box.h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  const id = ctx.getImageData(0, 0, box.w, box.h);
  const fm = box.foreign;
  for (let i = 0; i < fm.length; i++) if (fm[i]) { const j = i * 4; id.data[j] = id.data[j + 1] = id.data[j + 2] = 255; }
  ctx.putImageData(id, 0, 0);
  return c;
}

function boxBlurH(src, w, h, r) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let s = 0; const o = y * w;
    for (let x = -r; x < w + r; x++) {
      if (x + r < w && x + r >= 0) s += src[o + x + r];
      if (x - r - 1 >= 0 && x - r - 1 < w) s -= src[o + x - r - 1];
      if (x >= 0 && x < w) out[o + x] = s / (2 * r + 1);
    }
  }
  return out;
}
function boxBlurV(src, w, h, r) {
  const out = new Float32Array(src.length);
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h + r; y++) {
      if (y + r < h && y + r >= 0) s += src[(y + r) * w + x];
      if (y - r - 1 >= 0 && y - r - 1 < h) s -= src[(y - r - 1) * w + x];
      if (y >= 0 && y < h) out[y * w + x] = s / (2 * r + 1);
    }
  }
  return out;
}

// Zeilen als "Grate" einer stark horizontal geglätteten Tintendichte verfolgen.
// Robust gegen Schräglage, gewellte Zeilen, Randnotizen und Schleifen, die in Nachbarzeilen ragen.
export function ridgeLines(m, w, h, mh) {
  const mhS = mh * SEG.mhf / 0.55;  // Glättungs-Skala (größer als die Buchstabenhöhe: verbindet Ober-/Unterlängen)
  const d = Math.max(1, Math.round(mh / 6));
  const W = Math.ceil(w / d), Hh = Math.ceil(h / d);
  let D = new Float32Array(W * Hh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) D[((y / d) | 0) * W + ((x / d) | 0)] += 1 / (d * d);
  const mhd = mh / d, mhsd = mhS / d;
  const rx = Math.max(2, Math.round(mhsd * SEG.rx)), ry = Math.max(1, Math.round(mhsd * SEG.ry));
  for (let k = 0; k < 2; k++) { D = boxBlurH(D, W, Hh, rx); D = boxBlurV(D, W, Hh, ry); }
  const vals = Array.from(D).filter(v => v > 0).sort((a, b) => a - b);
  const thr = (vals[Math.floor(vals.length * 0.9)] || 0.1) * SEG.thr;
  const ridges = [];
  let active = [];
  const tolY = Math.max(1.5, mhd * SEG.tolY), gapX = Math.max(3, Math.round(mhd * SEG.gapX));
  for (let x = 0; x < W; x++) {
    const maxima = [];
    for (let y = 1; y < Hh - 1; y++) {
      const v = D[y * W + x];
      if (v > thr && v >= D[(y - 1) * W + x] && v > D[(y + 1) * W + x]) maxima.push(y);
    }
    const used = new Set();
    for (const rg of active) {
      let best = -1, bd = tolY + 1;
      for (const y of maxima) { const dd = Math.abs(y - rg.y); if (dd < bd && !used.has(y)) { bd = dd; best = y; } }
      if (best >= 0 && bd <= tolY) { used.add(best); rg.pts.push([x, best]); rg.y = 0.7 * rg.y + 0.3 * best; rg.last = x; }
    }
    for (const y of maxima) if (!used.has(y)) { const rg = { y, last: x, pts: [[x, y]] }; active.push(rg); ridges.push(rg); }
    active = active.filter(rg => x - rg.last <= gapX);
  }
  const minLen = mhd * 3;
  let good = ridges.filter(rg => rg.pts.length >= minLen);
  // Linien-Infos in Originalkoordinaten
  let L = good.map(rg => {
    const xs = rg.pts.map(p => p[0]), ys = rg.pts.map(p => p[1]).sort((a, b) => a - b);
    const k = Math.min(rg.pts.length, Math.max(2, Math.round(mhd * 2)));
    const ya = rg.pts.slice(0, k).reduce((a, p) => a + p[1], 0) / k, yb = rg.pts.slice(-k).reduce((a, p) => a + p[1], 0) / k;
    return { x0: xs[0] * d, x1: (xs[xs.length - 1] + 1) * d, yMed: ys[ys.length >> 1] * d, yMin: ys[0] * d, yMax: ys[ys.length - 1] * d, n: rg.pts.length, ya: ya * d, yb: yb * d, path: rg.pts.map(([x, y]) => [x * d + d / 2, y * d + d / 2]) };
  });
  // Doppelte (übereinanderliegende, sehr nahe) Grate zusammenfassen
  L.sort((a, b) => b.n - a.n);
  const kept = [];
  for (const l of L) {
    const dup = kept.find(k => Math.abs(k.yMed - l.yMed) < mh * 0.6 && Math.min(k.x1, l.x1) - Math.max(k.x0, l.x0) > -mh);
    if (dup) { if (l.x0 < dup.x0) { dup.x0 = l.x0; dup.ya = l.ya; } if (l.x1 > dup.x1) { dup.x1 = l.x1; dup.yb = l.yb; } dup.yMin = Math.min(dup.yMin, l.yMin); dup.yMax = Math.max(dup.yMax, l.yMax); dup.n += l.n; dup.path = dup.path.concat(l.path); }
    else kept.push({ ...l });
  }
  // Bruchstücke derselben (evtl. schrägen) Zeile verketten: Ende von A passt in Höhe zum Anfang von B
  const sp0 = (() => {
    const g = [];
    for (const l of kept) {
      let b = Infinity;
      for (const o of kept) { if (o === l || Math.min(o.x1, l.x1) - Math.max(o.x0, l.x0) < mh) continue; const dy = o.yMed - l.yMed; if (dy > mh * 0.6 && dy < b) b = dy; }
      if (isFinite(b)) g.push(b);
    }
    g.sort((a, b) => a - b);
    return g.length ? g[g.length >> 1] : mh * 2.5;
  })();
  for (let changed = true; changed;) {
    changed = false;
    kept.sort((a, b) => a.x0 - b.x0);
    outer: for (const a of kept) for (const b of kept) {
      if (a === b) continue;
      const gap = b.x0 - a.x1;
      if (gap < -mh * 2 || gap > Math.max(mh * 6, sp0 * 2.5) || b.x1 <= a.x1) continue;
      if (Math.abs(a.yb - b.ya) > sp0 * 0.33) continue;
      // keine andere Zeile dazwischen, die näher passt
      a.x1 = b.x1; a.yb = b.yb; a.yMin = Math.min(a.yMin, b.yMin); a.yMax = Math.max(a.yMax, b.yMax);
      a.yMed = (a.yMed * a.n + b.yMed * b.n) / (a.n + b.n); a.n += b.n; a.path = a.path.concat(b.path);
      kept.splice(kept.indexOf(b), 1); changed = true; break outer;
    }
  }
  // Zeilenabstand: Abstand zum nächsten überlappenden Grat darüber/darunter
  const gaps = [];
  for (const l of kept) {
    let above = Infinity, below = Infinity;
    for (const o of kept) {
      if (o === l || Math.min(o.x1, l.x1) - Math.max(o.x0, l.x0) < mh) continue;
      const dy = o.yMed - l.yMed;
      if (dy > 0 && dy < below) below = dy;
      if (dy < 0 && -dy < above) above = -dy;
    }
    l.above = above; l.below = below;
    if (isFinite(below)) gaps.push(below);
  }
  gaps.sort((a, b) => a - b);
  const spacing = gaps.length ? gaps[gaps.length >> 1] : mh * 2.5;
  const lines = kept.map(l => {
    const up = Math.min(isFinite(l.above) ? l.above : spacing, spacing * 1.3) * 0.62;
    const dn = Math.min(isFinite(l.below) ? l.below : spacing, spacing * 1.3) * 0.55;
    const y0 = Math.max(0, Math.round(l.yMin - up)), y1 = Math.min(h, Math.round(l.yMax + dn));
    const x0 = Math.max(0, Math.round(l.x0 - mh * 0.5)), x1 = Math.min(w, Math.round(l.x1 + mh * 0.5));
    // Geglättete Mittellinie (Stützpunkte); bei schrägen/gebogenen Zeilen wird das Zeilenbild später begradigt
    const knots = smoothPath(l.path, mh * 2);
    const ky = knots.map(k => k[1]);
    const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, yc: l.yMed, knots };
    if (SEG.straighten && knots.length >= 2 && Math.max(...ky) - Math.min(...ky) > mh * 0.8) {
      const upS = Math.min(spacing * 0.62, up * 1.0), dnS = Math.min(spacing * 0.55, dn * 1.0);
      box.path = knots; box.up = Math.round(Math.max(mh * 1.9, upS)); box.dn = Math.round(Math.max(mh * 1.5, dnS));
      box.y = Math.max(0, Math.round(Math.min(...ky) - box.up)); box.h = Math.min(h, Math.round(Math.max(...ky) + box.dn)) - box.y;
    }
    return box;
  }).filter(b => {
    if (b.w < mh * 3 || b.h < mh * 0.8) return false;
    // Rauschen (Buchkante, Flecken): kaum zusammenhängende waagerechte Schrift
    let ink = 0, runs = 0;
    const yc0 = Math.max(b.y, Math.round(b.yc - mh * 0.3)), yc1 = Math.min(b.y + b.h, Math.round(b.yc + mh * 0.3));
    for (let y = yc0; y < yc1; y++) {
      let prev = 0;
      for (let x = b.x; x < b.x + b.w; x++) { const v = m[y * w + x]; ink += v; if (v && !prev) runs++; prev = v; }
    }
    const meanRun = ink / Math.max(1, runs);
    const dens = ink / Math.max(1, (yc1 - yc0) * b.w);
    return dens > 0.02 && dens < 0.6 && meanRun > 1.2;
  });
  lines.sort((a, b) => a.yc - b.yc || a.x - b.x);
  return { lines, lineHeight: Math.round(spacing) };
}

function rlsa(m, w, h, gx, gy) {
  const a = new Uint8Array(m);
  for (let y = 0; y < h; y++) {
    let last = -1;
    for (let x = 0; x < w; x++) if (m[y * w + x]) { if (last >= 0 && x - last <= gx) for (let k = last + 1; k < x; k++) a[y * w + k] = 1; last = x; }
  }
  const b = new Uint8Array(a);
  for (let x = 0; x < w; x++) {
    let last = -1;
    for (let y = 0; y < h; y++) if (a[y * w + x]) { if (last >= 0 && y - last <= gy) for (let k = last + 1; k < y; k++) b[k * w + x] = 1; last = y; }
  }
  // Glätten: nur Pixel behalten, die auch horizontal verbunden sind (AND wie im Original-RLSA)
  for (let i = 0; i < b.length; i++) b[i] = b[i] & a[i] ? 1 : (b[i] && a[i] ? 1 : b[i] & (i % w > 0 ? a[i - 1] : 0));
  return b;
}
