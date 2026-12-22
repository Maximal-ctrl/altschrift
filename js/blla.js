// Gelernter Zeilenfinder: Kraken „blla“ (Apache-2.0, B. Kiessling), als ONNX exportiert von Tydning.
// Das Netz sagt für jedes Pixel voraus, ob dort eine Grundlinie verläuft. Daraus werden Zeilen-Grundlinien
// (Polylinien) gebaut; jede Zeile wird später entlang ihrer Grundlinie begradigt ausgeschnitten.
// Gemessen auf 16 ungesehenen Seiten (Bozen 1470–1805, Bayern 1806–1894): Seitenfehler 42 % → 30 %.

export const BLLA = { on: true, thr: 0.3, up: 0.9, dn: 0.4, mgap: 4.0, mdy: 0.45, minw: 0.9 };
let session = null, failed = false;

export async function loadBlla(log) {
  if (session || failed) return !!session;
  try {
    const ort = globalThis.ort;
    session = await ort.InferenceSession.create('models/blla.onnx', { executionProviders: ['wasm'] });
    log?.('Zeilenfinder (Kraken blla) geladen.');
  } catch (e) {
    failed = true;
    log?.('Gelernter Zeilenfinder nicht verfügbar – nutze klassische Zeilenfindung.', 'warn');
  }
  return !!session;
}

function gauss1(src, w, h) {
  const k = [0.0044, 0.054, 0.242, 0.399, 0.242, 0.054, 0.0044];
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let i = -3; i <= 3; i++) { const xx = x + i; if (xx >= 0 && xx < w) { s += k[i + 3] * src[y * w + xx]; n += k[i + 3]; } }
    tmp[y * w + x] = s / n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let i = -3; i <= 3; i++) { const yy = y + i; if (yy >= 0 && yy < h) { s += k[i + 3] * tmp[yy * w + x]; n += k[i + 3]; } }
    out[y * w + x] = s / n;
  }
  return out;
}

// Zusammenhängende Grundlinien-Flecken → Polylinien (mittlere Höhe je Spalte)
function components(bin, w, h) {
  const lab = new Int32Array(w * h);
  const out = [];
  const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (!bin[i] || lab[i]) continue;
    const id = out.length + 1;
    const cols = new Map();
    lab[i] = id; stack.push(i);
    let x0 = w, x1 = 0;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      const c = cols.get(x) || [0, 0]; c[0] += y; c[1]++; cols.set(x, c);
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx;
        if (bin[q] && !lab[q]) { lab[q] = id; stack.push(q); }
      }
    }
    if (x1 - x0 < 4) { out.push(null); continue; }
    const pts = [];
    for (let x = x0; x <= x1; x += 2) { const c = cols.get(x); if (c) pts.push([x, c[0] / c[1]]); }
    out.push(pts);
  }
  return out.filter(Boolean);
}

const len = l => l[l.length - 1][0] - l[0][0];
function interpY(l, x) {
  if (x <= l[0][0]) return l[0][1];
  for (let i = 1; i < l.length; i++) if (x <= l[i][0]) {
    const [xa, ya] = l[i - 1], [xb, yb] = l[i];
    return ya + (yb - ya) * (x - xa) / Math.max(1e-6, xb - xa);
  }
  return l[l.length - 1][1];
}
const medY = l => { const ys = l.map(p => p[1]).sort((a, b) => a - b); return ys[ys.length >> 1]; };

function spacing(lines) {
  const ds = [];
  for (const a of lines) {
    let best = Infinity; const ya = medY(a);
    for (const b of lines) {
      if (a === b) continue;
      const ov = Math.min(a[a.length - 1][0], b[b.length - 1][0]) - Math.max(a[0][0], b[0][0]);
      if (ov <= 0) continue;
      const d = medY(b) - ya;
      if (d > 0 && d < best) best = d;
    }
    if (isFinite(best)) ds.push(best);
  }
  ds.sort((a, b) => a - b);
  return ds.length ? ds[ds.length >> 1] : 60;
}

// Bruchstücke derselben Zeile verbinden, doppelte Linien entfernen
function mergeLines(lines, sp) {
  lines = lines.slice().sort((a, b) => a[0][0] - b[0][0]);
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < lines.length; i++) for (let j = 0; j < lines.length; j++) {
      if (i === j) continue;
      const a = lines[i], b = lines[j];
      const gap = b[0][0] - a[a.length - 1][0];
      const ov = Math.min(a[a.length - 1][0], b[b.length - 1][0]) - Math.max(a[0][0], b[0][0]);
      if (gap > -0.5 * sp && gap < BLLA.mgap * sp && Math.abs(a[a.length - 1][1] - b[0][1]) < BLLA.mdy * sp) {
        lines[i] = a.concat(b.filter(p => p[0] > a[a.length - 1][0]));
        lines.splice(j, 1); changed = true; break outer;
      }
      if (ov > 0.5 * Math.min(len(a), len(b))) {
        const xm = (Math.max(a[0][0], b[0][0]) + Math.min(a[a.length - 1][0], b[b.length - 1][0])) / 2;
        if (Math.abs(interpY(a, xm) - interpY(b, xm)) < 0.2 * sp) {
          lines[i] = len(a) >= len(b) ? a : b;
          lines.splice(j, 1); changed = true; break outer;
        }
      }
    }
  }
  return lines;
}

export async function findLines(canvas, log) {
  if (!(await loadBlla(log))) return null;
  const ort = globalThis.ort;
  const H = 1800, W0 = canvas.width, H0 = canvas.height;
  const W = Math.max(32, Math.round(W0 * H / H0));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const x = new Float32Array(3 * W * H);
  for (let i = 0, j = 0; i < W * H; i++, j += 4) {   // wie Kraken: RGB 0..1, invertiert
    x[i] = 1 - d[j] / 255; x[W * H + i] = 1 - d[j + 1] / 255; x[2 * W * H + i] = 1 - d[j + 2] / 255;
  }
  const t0 = performance.now();
  const out = await session.run({ input: new ort.Tensor('float32', x, [1, 3, H, W]) });
  const o = out.output, [, , oh, ow] = o.dims;
  log?.(`Zeilenfinder-Netz: ${((performance.now() - t0) / 1000).toFixed(1)} s.`);
  const bl = gauss1(o.data.subarray(2 * oh * ow, 3 * oh * ow), ow, oh);
  const bin = new Uint8Array(ow * oh);
  for (let i = 0; i < bin.length; i++) bin[i] = bl[i] > BLLA.thr ? 1 : 0;
  const sx = W0 / ow, sy = H0 / oh;
  let lines = components(bin, ow, oh).map(l => l.map(([px, py]) => [px * sx + sx / 2, py * sy + sy / 2]));
  if (!lines.length) return { lines: [], spacing: 0 };
  const sp = spacing(lines);
  lines = mergeLines(lines, sp).filter(l => len(l) > BLLA.minw * sp);
  lines.sort((a, b) => medY(a) - medY(b));
  const up = Math.round(BLLA.up * sp), dn = Math.round(BLLA.dn * sp), pad = Math.round(up * 0.3);
  const boxes = lines.map(l => {
    const ys = l.map(p => p[1]);
    const x0 = Math.max(0, Math.round(l[0][0] - pad)), x1 = Math.min(W0, Math.round(l[l.length - 1][0] + pad));
    const y0 = Math.max(0, Math.round(Math.min(...ys) - up)), y1 = Math.min(H0, Math.round(Math.max(...ys) + dn));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, yc: medY(l), bl: l, up, dn };
  });
  return { lines: boxes, spacing: Math.round(sp) };
}
