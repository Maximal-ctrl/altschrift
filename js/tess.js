// Fraktur-Druckerkennung mit Tesseract (LSTM, Modell "deu_latf" = Deutsch in Fraktur/latf).
const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
// Fraktur-Modell (tessdata_fast, Apache 2.0) liegt in der App selbst – unabhängig vom CDN
const LANG_PATH = new URL('../models/tess', import.meta.url).href;

let workerP = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (globalThis.Tesseract) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Tesseract konnte nicht geladen werden'));
    document.head.appendChild(s);
  });
}

async function getWorker(log, progress) {
  workerP ??= (async () => {
    log?.('Lade Tesseract-OCR und Fraktur-Modell (einmalig ca. 7 MB) …');
    await loadScript(TESS_URL);
    let lastStatus = '';
    let fail;
    const failed = new Promise((_, rej) => { fail = rej; });
    const w = await Promise.race([failed, globalThis.Tesseract.createWorker('deu_latf', 1, {
      langPath: LANG_PATH, gzip: true,
      errorHandler: e => fail(new Error('Tesseract: ' + (e?.message || e))),
      logger: m => {
        if (m.status !== lastStatus) { lastStatus = m.status; log?.(`Tesseract: ${translate(m.status)}`); }
        if (typeof m.progress === 'number') progress?.(m.progress);
      },
    })]);
    await w.setParameters({ preserve_interword_spaces: '1' });
    return w;
  })();
  try { return await workerP; } catch (e) { workerP = null; throw e; }
}

const translate = s => ({
  'loading tesseract core': 'lade Kern', 'initializing tesseract': 'initialisiere',
  'loading language traineddata': 'lade Sprachmodell', 'initializing api': 'starte Schnittstelle',
  'recognizing text': 'erkenne Text', 'loaded language traineddata': 'Sprachmodell geladen',
}[s] || s);

// Liefert Zeilen mit Box, Text und Konfidenz
export async function recognizePage(canvas, { log, progress } = {}) {
  const w = await getWorker(log, progress);
  const { data } = await w.recognize(canvas, {}, { blocks: true });
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    const t = clean(l.text);
    if (!t.trim()) continue;
    lines.push({
      box: { x: l.bbox.x0, y: l.bbox.y0, w: l.bbox.x1 - l.bbox.x0, h: l.bbox.y1 - l.bbox.y0 },
      text: t, conf: (l.confidence ?? 0) / 100,
      words: (l.words || []).map(wd => ({ text: wd.text, conf: wd.confidence / 100 })),
    });
  }
  return { lines, conf: (data.confidence ?? 0) / 100 };
}

export async function recognizeLine(canvas, box, opts) {
  const c = document.createElement('canvas');
  c.width = box.w; c.height = box.h;
  c.getContext('2d').drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  const w = await getWorker(opts?.log, opts?.progress);
  await w.setParameters({ tessedit_pageseg_mode: '7' });
  const { data } = await w.recognize(c);
  await w.setParameters({ tessedit_pageseg_mode: '3' });
  return { text: clean(data.text), conf: (data.confidence ?? 0) / 100 };
}

// Langes ſ wie im Netz als s ausgeben (die Transkription nutzt das heutige s)
function clean(t) { return (t || '').replace(/ſ/g, 's').replace(/\s+$/, '').trim(); }
