// Fraktur-Test: Automatik soll Druckschrift erkennen und Tesseract nutzen.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', e => console.log('FEHLER', e.message));
await page.goto('http://localhost:8765/');
await page.waitForFunction(() => /bereit/.test(document.querySelector('#statusText').textContent), null, { timeout: 120000 });
await page.click('#demoFrakBtn');
await page.selectOption('#engineSel', process.env.ENGINE || 'auto');
await page.click('#runBtn');
await page.waitForFunction(() => [...document.querySelectorAll('#log li')].some(l => /Fertig\.|Fehler/.test(l.textContent)), null, { timeout: 300000 });
console.log((await page.$$eval('#log li', e => e.map(x => x.textContent))).filter(t => /Schrift|Tesseract|Fehler|gefunden/.test(t)).join('\n'));
console.log((await page.$$eval('.line .edit input', els => els.map(e => e.value))).join('\n'));
await browser.close();
