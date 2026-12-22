// Ganze echte Seiten durch die App lesen und mit der menschlichen Transkription vergleichen.
// Aufruf: node tests/pagecer.mjs [muster]   (Server auf :8765, Seiten in tests/data/*.jpg + *.xml)
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const dir = process.env.PAGEDIR ? process.env.PAGEDIR.replace(/\/?$/, '/') : new URL('./data/', import.meta.url).pathname;
const pat = process.argv[2] || '';
const pages = fs.readdirSync(dir).filter(f => /\.(jpg|png)$/.test(f) && f.includes(pat)).sort();

const MAP = { 'ſ': 's', 'ꝛ': 'r', 'ÿ': 'y', '¬': '-', '⸗': '-', '=': '-', '„': '"', '“': '"', '”': '"' };
const norm = t => [...(t || '').normalize('NFC')].map(c => MAP[c] ?? c).join('').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

function gtText(xml) {
  const out = [];
  for (const m of xml.matchAll(/<(?:pc:)?TextLine\b[\s\S]*?<\/(?:pc:)?TextLine>/g)) {
    const us = [...m[0].matchAll(/<(?:pc:)?Unicode>([^<]*)<\/(?:pc:)?Unicode>/g)];
    if (us.length) out.push(us[us.length - 1][1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
  }
  return out;
}

function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
await p.goto('http://localhost:8765/');
await p.waitForFunction(() => document.querySelector('#log')?.textContent.includes('Bereit.'), null, { timeout: 60000 });
if (process.env.TIGHT) await p.evaluate(() => { document.querySelector('#optTight').checked = true; });
if (process.env.SEG) await p.evaluate(async o => { const P = await import('/js/preprocess.js'); Object.assign(P.SEG, o); }, JSON.parse(process.env.SEG));
if (process.env.DENS) await p.evaluate(async () => { (await import('/js/htr.js')).ADAPT.debug = true; });
if (process.env.ADAPT) await p.evaluate(async o => { const H = await import('/js/htr.js'); Object.assign(H.ADAPT, o); }, JSON.parse(process.env.ADAPT));
if (process.env.NOLM) await p.evaluate(async () => { const H = await import('/js/htr.js'); H.model.useLM = false; });
if (process.env.NOLEX) await p.evaluate(() => localStorage.setItem('ak_lexicon', '0'));
let E = 0, N = 0;
for (const f of pages) {
  const truth = norm(gtText(fs.readFileSync(dir + f.replace(/\.(jpg|png)$/, '.xml'), 'utf8')).join(' '));
  await p.setInputFiles('#fileInput', dir + f);
  await p.waitForTimeout(800);
  await p.selectOption('#engineSel', 'htr');
  await p.click('#runBtn');
  await p.waitForFunction(() => !document.querySelector('#runBtn').disabled, null, { timeout: 300000 });
  const hyp = norm(await p.evaluate(() => document.querySelector('#txtDiplo').value || ''));
  const e = lev(hyp, truth);
  E += e; N += truth.length;
  const conf = await p.evaluate(() => [...document.querySelectorAll('#log li')].map(l => l.textContent).filter(t => t.includes('Durchschnittliche Sicherheit')).pop());
  console.log(conf);
  if (process.env.DENS) console.log('dens', JSON.stringify(await p.evaluate(async () => { const H = await import('/js/htr.js'); const h = H.ADAPT.hist || []; H.ADAPT.hist = []; return h; })));
  console.log(`${f.padEnd(14)} Zeichenfehler ${(100 * e / truth.length).toFixed(1)} %  (${truth.length} Zeichen)`);
  if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + '/' + f + '.png', fullPage: true });
  if (process.env.SHOW) console.log('  KI:  ' + hyp.slice(0, 300) + '\n  Echt: ' + truth.slice(0, 300));
}
console.log(`GESAMT Zeichenfehler ${(100 * E / N).toFixed(1)} %`);
await b.close();
