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
export function sauvola({ g, w, h }, win = 0, k = 0.2) {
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
      out[y * w + x] = g[y * w + x] < t && g[y * w + x] < 0.85 ? 1 : 0;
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
export function findLines(mask, w, h, sens = 0.2) {
  const m = cleanMask(mask, w, h);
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
export function lineTensor(canvas, box, H = 40) {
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
