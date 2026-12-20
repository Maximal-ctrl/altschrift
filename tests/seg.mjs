// Misst die Zeilenfindung an echten Seiten mit PAGE-XML (tests/data/*.jpg + *.xml).
// Aufruf: node tests/seg.mjs   (Server auf :8765 muss laufen)
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const dir = new URL('./data/', import.meta.url).pathname;
const pages = fs.readdirSync(dir).filter(f => f.endsWith('.jpg')).sort();

function gtLines(xml) {
  const W = +xml.match(/imageWidth="(\d+)"/)[1];
  const out = [];
  const re = /<(?:pc:)?TextLine\b[\s\S]*?<(?:pc:)?Coords points="([^"]+)"/g;
  let m;
  while ((m = re.exec(xml))) {
    const pts = m[1].trim().split(/\s+/).map(p => p.split(',').map(Number));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    out.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  return { W, lines: out };
}

const b = await chromium.launch();
const p = await b.newPage();
await p.goto('http://localhost:8765/');
let tot = { gt: 0, det: 0, ok: 0, merged: 0, missed: 0 };
for (const f of pages) {
  const xml = fs.readFileSync(dir + f.replace('.jpg', '.xml'), 'utf8');
  const gt = gtLines(xml);
  const r = await p.evaluate(async ([src, opts]) => {
    const P = await import('/js/preprocess.js');
    Object.assign(P.SEG, opts);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const c = P.imageToCanvas(img);
    const gray = P.toGray(c, false);
    const mask = P.sauvola(gray);
    const seg = P.segmentPage(gray, mask, 0.2);
    return { mh: seg.lineHeight, w: c.width, lines: seg.lines.map(l => ({ x: l.x, y: l.y, w: l.w, h: l.h })) };
  }, ['/tests/data/' + f, JSON.parse(process.env.SEG || '{}')]);
  const s = r.w / gt.W;
  const G = gt.lines.map(g => ({ x0: g.x0 * s, x1: g.x1 * s, y0: g.y0 * s, y1: g.y1 * s }));
  // Kernband einer GT-Zeile: mittlere 40 % der Höhe
  let ok = 0, missed = 0, merged = 0;
  const hits = new Map();
  for (const g of G) {
    const cy0 = g.y0 + (g.y1 - g.y0) * 0.3, cy1 = g.y1 - (g.y1 - g.y0) * 0.3;
    const cover = r.lines.filter(d => d.y <= cy0 && d.y + d.h >= cy1 && Math.min(d.x + d.w, g.x1) - Math.max(d.x, g.x0) > 0.5 * (g.x1 - g.x0));
    if (cover.length) { ok++; for (const d of cover) hits.set(d, (hits.get(d) || 0) + 1); } else missed++;
  }
  for (const v of hits.values()) if (v > 1) merged += v - 1;
  if (!process.env.QUIET) console.log(`${f.padEnd(14)} LH ${r.mh} GT ${String(G.length).padStart(3)}  gefunden ${String(r.lines.length).padStart(3)}  abgedeckt ${ok}  verfehlt ${missed}  verschmolzen ${merged}`);
  tot.gt += G.length; tot.det += r.lines.length; tot.ok += ok; tot.missed += missed; tot.merged += merged;
}
console.log(`SUMME GT ${tot.gt} gefunden ${tot.det} abgedeckt ${tot.ok} (${(100 * tot.ok / tot.gt).toFixed(0)} %) verschmolzen ${tot.merged}  Überschuss ${tot.det - tot.gt}`);
await b.close();
