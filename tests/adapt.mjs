// Lernt die KI aus Korrekturen? Echte Seite lesen, die ersten K Zeilen mit der echten Transkription
// korrigieren (wie ein Mensch), danach Fehler auf den übrigen Zeilen vorher/nachher vergleichen.
// Aufruf: node tests/adapt.mjs tests/data/Seite0360.jpg [K]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [img, Karg] = process.argv.slice(2);
const K = +(Karg || 6);
const MAP = { 'ſ': 's', 'ꝛ': 'r', 'ÿ': 'y', 'ȳ': 'y', '¬': '-', '⸗': '-', '=': '-', '„': '"', '“': '"', '”': '"' };
const norm = t => [...(t || '').normalize('NFC')].map(c => MAP[c] ?? c).join('').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/\s+/g, ' ').trim();
const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };

const xml = fs.readFileSync(img.replace(/\.jpg$/i, '.xml'), 'utf8');
const W = +xml.match(/imageWidth="(\d+)"/)[1];
const GT = [];
for (const m of xml.matchAll(/<(?:pc:)?TextLine\b[\s\S]*?<\/(?:pc:)?TextLine>/g)) {
  const c = m[0].match(/<(?:pc:)?Coords points="([^"]+)"/); const us = [...m[0].matchAll(/<(?:pc:)?Unicode>([^<]*)</g)];
  if (!c || !us.length) continue;
  const pts = c[1].trim().split(/\s+/).map(p => p.split(',').map(Number));
  GT.push({ y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])), x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), text: norm(us[us.length - 1][1].replace(/&amp;/g, '&')) });
}

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1300, height: 900 } });
await page.goto('http://localhost:8765/');
await page.waitForFunction(() => document.body.innerText.includes('bereit'), null, { timeout: 60000 });
await page.evaluate(() => indexedDB.deleteDatabase('altschrift-ki'));
await page.setInputFiles('#fileInput', img);
await page.waitForTimeout(800);
await page.selectOption('#engineSel', 'htr');
await page.click('#runBtn');
await page.waitForFunction(() => !document.querySelector('#runBtn').disabled, null, { timeout: 300000 });
const boxes = await page.evaluate(() => ({ w: window.__ak.canvas.width, b: window.__ak.lines.map(l => l.box) }));
const s = boxes.w / W;
// Zuordnung Zeile -> GT über vertikale Überlappung des Kernbands
const match = boxes.b.map(bx => {
  let best = -1, bo = 0;
  GT.forEach((g, k) => {
    const gy0 = g.y0 * s + (g.y1 - g.y0) * s * 0.3, gy1 = g.y1 * s - (g.y1 - g.y0) * s * 0.3;
    const ov = Math.max(0, Math.min(bx.y + bx.h, gy1) - Math.max(bx.y, gy0)) * Math.max(0, Math.min(bx.x + bx.w, g.x1 * s) - Math.max(bx.x, g.x0 * s));
    if (ov > bo) { bo = ov; best = k; }
  });
  return best;
});
const used = new Set(); const pairs = [];
match.forEach((k, i) => { if (k >= 0 && !used.has(k)) { used.add(k); pairs.push([i, GT[k].text]); } });
const vals = async () => page.$$eval('.line .edit input', els => els.map(e => e.value));
const cer = (v, list) => { let e = 0, n = 0; for (const [i, t] of list) { e += lev(norm(v[i]), t); n += t.length; } return 100 * e / Math.max(1, n); };
const teach = pairs.slice(0, K), rest = pairs.slice(K);
let v = await vals();
console.log(`${boxes.b.length} Zeilen, ${pairs.length} zugeordnet. Fehler auf den übrigen ${rest.length} Zeilen vorher: ${cer(v, rest).toFixed(1)} %`);
for (let j = 0; j < teach.length; j++) {
  const [i, t] = teach[j];
  const inp = page.locator('.line .edit input').nth(i);
  await inp.fill(t);
  await inp.press('Enter');
  await page.waitForFunction(k => [...document.querySelectorAll('#log li')].filter(l => /nachtrainiert|verworfen|kein Nachtraining/.test(l.textContent)).length > k, j, { timeout: 300000 });
  v = await vals();
  console.log(`  nach ${j + 1} Korrektur(en): übrige Zeilen ${cer(v, rest).toFixed(1)} %`);
}
const logs = await page.$$eval('#log li', els => els.map(e => e.textContent).filter(t => /nachtrainiert|verworfen/.test(t)));
console.log(logs.slice(-3).join('\n'));
await b.close();
