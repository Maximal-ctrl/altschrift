// Ende-zu-Ende-Test: lädt die App, erzeugt das Kurrent-Beispiel, erkennt, korrigiert, lernt.
// Aufruf: node tests/e2e.mjs [url]   (vorher: python3 -m http.server 8765)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');

const URL = process.argv[2] || 'http://localhost:8765/';
const TRUTH = ['Lieber Vater und Mutter!', 'Ich habe Euren Brief erhalten', 'und mich sehr darüber gefreut.', 'Hier ist alles gesund und wohl,', 'das Wetter ist schön und warm.', 'Herzliche Grüße an Alle', 'Euer dankbarer Sohn Wilhelm'];
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;

function lev(a, b) { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; }

const browser = await chromium.launch({ proxy });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL);
await page.waitForFunction(() => /bereit|eingeschränkt/.test(document.querySelector('#statusText').textContent), null, { timeout: 120000 });
console.log('Status:', await page.textContent('#statusText'));
await page.click('#demoBtn');
await page.selectOption('#engineSel', 'htr');
await page.click('#runBtn');
await page.waitForFunction(() => [...document.querySelectorAll('#log li')].some(l => l.textContent.includes('Fertig.')), null, { timeout: 120000 });
const read = await page.$$eval('.line .edit input', els => els.map(e => e.value));
let tot = 0, n = 0;
read.forEach((r, i) => { const t = TRUTH[i] ?? ''; tot += lev(r, t); n += t.length; console.log(`  ${i + 1}: ${r}  |  ${t}`); });
console.log(`Zeilen: ${read.length}/${TRUTH.length}, CER vorher: ${(tot / Math.max(1, n) * 100).toFixed(1)} %`);

// Erste zwei Zeilen korrigieren und lernen lassen
for (let i = 0; i < Math.min(2, read.length); i++) {
  const inp = page.locator('.line .edit input').nth(i);
  await inp.fill(TRUTH[i]);
  await inp.press('Enter');
  await page.waitForFunction(k => [...document.querySelectorAll('#log li')].filter(l => /nachtrainiert|verworfen|kein Nachtraining/.test(l.textContent)).length > k, i, { timeout: 120000 });
}
const after = await page.$$eval('.line .edit input', els => els.map(e => e.value));
tot = 0; n = 0;
after.forEach((r, i) => { const t = TRUTH[i] ?? ''; tot += lev(r, t); n += t.length; });
console.log(`CER nach 2 Korrekturen: ${(tot / Math.max(1, n) * 100).toFixed(1)} %`);
const logs = await page.$$eval('#log li', els => els.map(e => e.textContent).filter(t => /Gelernt|nachtrainiert|Neu gelesen|verworfen/.test(t)));
console.log(logs.join('\n'));
await page.click('[data-out="modern"]');
console.log('Modern:', (await page.inputValue('#txtModern')).split('\n')[0]);
await page.screenshot({ path: process.env.SHOT || 'tests/screenshot.png', fullPage: false });
await page.click('[data-tab="memory"]');
await page.waitForTimeout(300);
await page.screenshot({ path: (process.env.SHOT || 'tests/screenshot.png').replace('.png', '-memory.png') });
console.log('Fehler im Browser:', errors.length ? errors : 'keine');
await browser.close();
