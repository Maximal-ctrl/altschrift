// Test mit echter Seite: Zeilenfindung + Erkennung. Aufruf: node tests/page.mjs bild.jpg [wahrheit.txt]
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [img, truthFile] = process.argv.slice(2);
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', e => console.log('FEHLER', e.message));
await page.goto(process.env.APP || 'http://localhost:8765/');
await page.waitForFunction(() => document.querySelector('#log')?.textContent.includes('Bereit.'), null, { timeout: 120000 });
await page.setInputFiles('#fileInput', img);
await page.waitForFunction(() => document.querySelector('#log').textContent.includes('Bildgröße'), null, { timeout: 60000 });
await page.selectOption('#engineSel', process.env.ENGINE || 'htr');
if (process.env.BIN) await page.check('#optBinView', { force: true }).catch(() => page.evaluate(() => { document.querySelector('details.adv').open = true; }));
await page.click('#runBtn');
await page.waitForFunction(() => [...document.querySelectorAll('#log li')].some(l => l.textContent.includes('Fertig.')), null, { timeout: 300000 });
const read = await page.$$eval('.line .edit input', els => els.map(e => e.value));
const log = await page.$$eval('#log li', els => els.map(e => e.textContent).filter(t => /Zeilen gefunden|Schräglage|Schriftanalyse|Sicherheit|Störungen|Mittellinien|entfernt/.test(t)));
console.log(log.join('\n'));
console.log(read.slice(0, 12).map((r, i) => `${i + 1}: ${r}`).join('\n'));
if (truthFile && fs.existsSync(truthFile)) console.log('--- Wahrheit ---\n' + fs.readFileSync(truthFile, 'utf8').split('\n').slice(0, 12).join('\n'));
if (process.env.BIN) { await page.evaluate(() => { document.querySelector('details.adv').open = true; const c = document.querySelector('#optBinView'); c.checked = true; c.dispatchEvent(new Event('change')); }); }
await page.evaluate(() => { document.querySelector('#viewer').style.maxHeight = 'none'; });
await page.locator('#viewer').screenshot({ path: process.env.SHOT || '/tmp/page.png' });
await browser.close();
