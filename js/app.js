// Altschrift-KI – Hauptsteuerung
import * as P from './preprocess.js';
import * as HTR from './htr.js';
import * as L from './learn.js';
import * as TESS from './tess.js';
import * as CL from './claude.js';
import { modernize } from './modernize.js';
import { resolve as resolveFeast } from './kalender.js';
import { renderGrid, quiz, longS } from './alphabet.js';
import * as BL from './blla.js';
import { ABOUT_HTML } from './about.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const opt = {
  get autoLearn() { return localStorage.getItem('ak_autolearn') !== '0'; },
  get lexicon() { return localStorage.getItem('ak_lexicon') !== '0'; },
  get hybrid() { return localStorage.getItem('ak_hybrid') === '1'; },
  get lr() { return parseFloat(localStorage.getItem('ak_lr') || '0.003'); },
};

const state = { canvas: null, lines: [], marking: false, busy: false, lossPts: [] };
window.__ak = state; // für automatische Tests

// ---------------- KI-Protokoll ----------------
const t0 = performance.now();
function log(msg, kind = '') {
  const li = document.createElement('li');
  li.className = kind;
  li.innerHTML = `<span class="t">${((performance.now() - t0) / 1000).toFixed(1)}s</span>`;
  li.appendChild(document.createTextNode(msg));
  const ol = $('#log');
  ol.appendChild(li);
  while (ol.children.length > 400) ol.firstChild.remove();
  ol.scrollTop = ol.scrollHeight;
}
const step = m => log(m, 'step');
function progress(p) { $('#progBar').style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`; }
function status(text, kind = '') { $('#statusText').textContent = text; $('#statusDot').className = 'dot ' + kind; }
function toast(m) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = m;
  document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
}
const tick = () => new Promise(r => setTimeout(r, 0));

// ---------------- Start ----------------
async function init() {
  bindUI();
  renderGrid($('#abcGrid'), 'kurrent', $('#abcTips'));
  $('#aboutContent').innerHTML = ABOUT_HTML;
  updateSample();
  const q = quiz({}, $('#quizWord'), $('#quizResult'), $('#quizScore'));
  q.next();
  $('#quizNext').onclick = q.next;
  $('#quizCheck').onclick = () => { q.check($('#quizInput').value); };
  $('#quizInput').onkeydown = e => { if (e.key === 'Enter') { q.check($('#quizInput').value); setTimeout(() => { q.next(); $('#quizInput').value = ''; }, 1600); } };

  step('KI startet …');
  status('lade Netz …');
  try {
    await HTR.loadModel(log);
    await HTR.loadLM(log);
    window.__htr = HTR;
    const v = HTR.model.meta.val || {};
    const names = { kurrent: 'Kurrent (synthetisch)', fraktur: 'Fraktur (synthetisch)', swiss: 'echte Kurrent-Protokolle 1848–1903', bozen_val: 'echte Ratsprotokolle Bozen 1470–1805', mkn: 'echte Herrnhuter Gemein-Nachrichten 1765–1806', senat: 'echte Tübinger Senatsprotokolle 1799–1847', dresden: 'echtes Dresdner Hofdiarium 1653–73', regesta: 'echtes Formularbuch Friedrich III. (1480er)', kurrent19: 'echte Briefe und Tagebücher 1829–1880 (DTA)' };
    const parts = Object.entries(v).map(([k, c]) => `${names[k] || k}: ${(100 - c * 100).toFixed(1)} %`);
    if (parts.length) log(`Geprüfte Zeichen-Genauigkeit des Grundmodells – ${parts.join(' · ')}.`);
  } catch (e) {
    log('Lokales Netz nicht verfügbar: ' + e.message + ' – Tesseract/Claude bleiben nutzbar.', 'err');
  }
  await L.initMemory(log);
  renderMemory();
  status(HTR.model.ready ? `bereit · ${L.memory.examples.length} Lernbeispiele` : 'eingeschränkt', HTR.model.ready ? 'ready' : 'err');
  step('Bereit. Lade ein Bild mit alter Schrift hoch.');
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------------- UI-Verdrahtung ----------------
function bindUI() {
  $$('.tabs:not(.small) .tab').forEach(b => b.onclick = () => {
    $$('.tabs:not(.small) .tab').forEach(x => x.classList.toggle('active', x === b));
    $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
    if (b.dataset.tab === 'memory') renderMemory();
  });
  $$('#outTabs .tab').forEach(b => b.onclick = () => {
    $$('#outTabs .tab').forEach(x => x.classList.toggle('active', x === b));
    $$('.out').forEach(o => o.hidden = o.id !== 'out-' + b.dataset.out);
    if (b.dataset.out === 'modern') updateModern();
  });
  $('#pickBtn').onclick = () => $('#fileInput').click();
  $('#camBtn').onclick = () => $('#cameraInput').click();
  $('#fileInput').onchange = e => e.target.files[0] && openImage(e.target.files[0]);
  $('#cameraInput').onchange = e => e.target.files[0] && openImage(e.target.files[0]);
  $('#demoBtn').onclick = demo;
  $('#demoFrakBtn').onclick = demoFraktur;
  const drop = $('#drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) openImage(f); };
  window.addEventListener('paste', e => {
    const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
    if (it) openImage(it.getAsFile());
  });
  $('#runBtn').onclick = run;
  $('#clearBtn').onclick = () => { state.doc = null; $('#pager').hidden = true; state.canvas = null; state.lines = []; $('#viewer').hidden = true; $('#dropInner').hidden = false; $('#toolbar').hidden = true; renderLines(); };
  $('#markBtn').onclick = () => { setMarking(state.marking === 'line' ? false : 'line'); if (state.marking) log('Zeile markieren: Rechteck mit der Maus/dem Finger aufziehen.'); };
  $('#prevPage').onclick = () => gotoPage(state.doc.cur - 1);
  $('#nextPage').onclick = () => gotoPage(state.doc.cur + 1);
  $('#allPages').onclick = () => readAllPages();
  $('#cropBtn').onclick = () => { setMarking(state.marking === 'crop' ? false : 'crop'); if (state.marking) log('Ausschnitt wählen: Rechteck um den Textbereich ziehen (Ränder, Stempel, Fotos weglassen).'); };
  $('#resetCropBtn').onclick = () => { if (state.full) { setPage(state.full); log('Wieder ganze Seite.'); } };
  bindMarking();
  $('#optBinView').onchange = drawPage;
  $('#learnAllBtn').onclick = async () => { for (const l of state.lines) if (!l.learned && l.input) await learnLine(l, { quiet: true }); await afterLearn(null); };
  $('#txtDiplo').oninput = () => { if (!$('#out-modern').hidden) updateModern(); };
  $('#optAbbr').onchange = updateModern; $('#optDates').onchange = updateModern;
  $('#copyBtn').onclick = () => { navigator.clipboard.writeText(currentOut()); toast('Kopiert'); };
  $('#dlTxtBtn').onclick = () => download('transkription.txt', currentOut(), 'text/plain');
  $('#dlPageBtn').onclick = () => {
    if (!state.canvas || !state.lines.length) return toast('Erst eine Seite lesen.');
    download('transkription.page.xml', pageXML(), 'application/xml');
  };
  $('#transBtn').onclick = doTranslate;

  // Lernspeicher
  $('#trainBtn').onclick = async () => {
    state.lossPts = []; drawLoss();
    status('lernt …', 'busy');
    const r = await L.train({ steps: Math.max(100, Math.min(400, L.memory.examples.length * 10)), lr: opt.lr, log, onStep: s => { state.lossPts.push(s.loss); if (s.step % 5 === 0) drawLoss(); } });
    drawLoss();
    if (!r) toast('Noch keine Lernbeispiele – korrigiere zuerst ein paar Zeilen.');
    else $('#trainInfo').textContent = `Letztes Training: ${r.steps} Schritte, Fehlerquote ${(r.before * 100).toFixed(1)} % → ${(r.after * 100).toFixed(1)} % auf ${r.n} Beispielen.`;
    await rereadOpenLines();
    renderMemory(); readyStatus();
  };
  $('#resetHeadBtn').onclick = async () => { if (confirm('Netz auf den Werkszustand zurücksetzen? (Beispiele bleiben erhalten)')) { await L.resetHead(); log('Netz auf Werkszustand zurückgesetzt.', 'warn'); renderMemory(); } };
  $('#exportBtn').onclick = () => download(`altschrift-ki-lernspeicher-${new Date().toISOString().slice(0, 10)}.json`, L.exportJSON(), 'application/json');
  $('#kalBtn').onclick = () => {
    const y = +$('#kalYear').value, l = $('#kalLabel').value.trim();
    const r = l && y >= 1400 && y <= 2100 ? resolveFeast(l, y) : [];
    $('#kalOut').textContent = r.length ? r.join(' · ') : 'Nicht erkannt – Festname und Jahr (1400–2100) eingeben, z. B. „Oculi“ und „1789“.';
  };
  $('#gtInput').onchange = async e => { await importGT([...e.target.files]); e.target.value = ''; };
  $('#importInput').onchange = async e => { const f = e.target.files[0]; if (!f) return; await L.importJSON(await f.text(), log); renderMemory(); toast('Importiert – starte „Nachtrainieren“, um das Netz anzupassen.'); };
  $('#wipeBtn').onclick = async () => { if (confirm('Wirklich ALLES Gelernte löschen?')) { await L.wipe(); renderMemory(); log('Lernspeicher gelöscht.', 'warn'); } };
  $('#saveWordsBtn').onclick = async () => { await L.setUserWords($('#userWords').value.split('\n').map(s => s.trim()).filter(Boolean)); toast('Wörterbuch übernommen'); renderMemory(); };

  // Schrifttafel
  $$('[data-abc]').forEach(b => b.onclick = () => {
    $$('[data-abc]').forEach(x => { x.classList.toggle('active', x === b); x.classList.toggle('ghost', x !== b); });
    renderGrid($('#abcGrid'), b.dataset.abc, $('#abcTips'));
    $('#abcSampleOut').className = 'abc-sample ' + b.dataset.abc;
  });
  $('#abcSample').oninput = updateSample;

  // Einstellungen
  $('#settingsBtn').onclick = () => {
    $('#apiKey').value = localStorage.getItem('ak_key') || '';
    $('#apiModel').value = CL.settings.model;
    $('#optHybrid').checked = opt.hybrid; $('#optAutoLearn').checked = opt.autoLearn; $('#optLexicon').checked = opt.lexicon;
    $('#optLR').value = opt.lr;
    $('#settings').showModal();
  };
  $('#saveSettings').onclick = () => {
    localStorage.setItem('ak_key', $('#apiKey').value.trim());
    localStorage.setItem('ak_model', $('#apiModel').value);
    localStorage.setItem('ak_hybrid', $('#optHybrid').checked ? '1' : '0');
    localStorage.setItem('ak_autolearn', $('#optAutoLearn').checked ? '1' : '0');
    localStorage.setItem('ak_lexicon', $('#optLexicon').checked ? '1' : '0');
    localStorage.setItem('ak_lr', $('#optLR').value);
    toast('Einstellungen gespeichert');
  };
}

function updateSample() { $('#abcSampleOut').textContent = longS($('#abcSample').value); }
function readyStatus() { status(`bereit · ${L.memory.examples.length} Lernbeispiele`, 'ready'); }

// ---------------- Bild laden ----------------
async function openImage(file) {
  state.doc = null; $('#pager').hidden = true;
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) return openPDF(file);
  step(`Bild geladen: ${file.name || 'Zwischenablage'} (${Math.round(file.size / 1024)} KB)`);
  const img = await P.loadImage(file);
  setPage(P.imageToCanvas(img));
}

// ---------------- PDF mit mehreren Seiten ----------------
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
async function openPDF(file) {
  step(`PDF geladen: ${file.name} (${Math.round(file.size / 1024)} KB) – lade PDF-Leser …`);
  const pdfjs = await import(PDFJS + 'pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  state.doc = { pdf, n: pdf.numPages, cur: 0, cache: new Map(), name: file.name };
  log(`PDF hat ${pdf.numPages} Seite(n).`);
  $('#pager').hidden = pdf.numPages < 2;
  await gotoPage(1);
}
async function renderPDFPage(i) {
  const pg = await state.doc.pdf.getPage(i);
  const v0 = pg.getViewport({ scale: 1 });
  const scale = Math.min(4, 2400 / Math.max(v0.width, v0.height));
  const v = pg.getViewport({ scale });
  const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: ctx, viewport: v }).promise;
  return c;
}
function savePage() {
  const d = state.doc; if (!d || !d.cur) return;
  d.cache.set(d.cur, { full: state.full, canvas: state.canvas, mask: state.mask, lines: state.lines, crop: !$('#resetCropBtn').hidden });
}
async function gotoPage(i) {
  const d = state.doc; if (!d || i < 1 || i > d.n || state.busy) return;
  savePage();
  d.cur = i;
  $('#pageNo').textContent = `Seite ${i} / ${d.n}`;
  $('#prevPage').disabled = i <= 1; $('#nextPage').disabled = i >= d.n;
  const c = d.cache.get(i);
  if (c) {
    setPage(c.full); if (c.crop) { setPage(c.canvas, true); state.full = c.full; }
    state.canvas = c.canvas; state.mask = c.mask; state.lines = c.lines; drawPage(); renderLines(); fillOutput();
  } else {
    log(`Seite ${i} wird aufbereitet …`);
    setPage(await renderPDFPage(i));
    fillOutput();
  }
}
async function readAllPages() {
  const d = state.doc; if (!d) return;
  for (let i = 1; i <= d.n; i++) {
    await gotoPage(i);
    if (!state.lines.length) await run();
  }
  toast(`Alle ${d.n} Seiten gelesen.`);
}

function setMarking(mode) {
  state.marking = mode;
  $('#overlay').classList.toggle('marking', !!mode);
  $('#markBtn').classList.toggle('active', mode === 'line');
  $('#cropBtn').classList.toggle('active', mode === 'crop');
}

function setPage(canvas, isCrop = false) {
  if (!isCrop) state.full = canvas;
  $('#resetCropBtn').hidden = !isCrop;
  state.original = canvas;
  state.canvas = canvas; state.mask = null; state.lines = [];
  log(`Bildgröße ${canvas.width}×${canvas.height} px.`);
  $('#dropInner').hidden = true; $('#viewer').hidden = false; $('#toolbar').hidden = false;
  drawPage(); renderLines();
  toast('Bild bereit – klicke „▶ Erkennen“');
}

function drawPage() {
  const c = $('#pageCanvas');
  if (!state.canvas) return;
  const src = $('#optBinView').checked && state.mask ? P.maskToCanvas(state.mask, state.canvas.width, state.canvas.height) : state.canvas;
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  drawBoxes();
}

function drawBoxes() {
  const ov = $('#overlay');
  ov.innerHTML = '';
  if (!state.canvas) return;
  const W = state.canvas.width, H = state.canvas.height;
  state.lines.forEach((l, i) => {
    const d = document.createElement('div');
    d.className = 'lbox' + (l.scanning ? ' scan' : '') + (l.selected ? ' sel' : '');
    Object.assign(d.style, { left: `${l.box.x / W * 100}%`, top: `${l.box.y / H * 100}%`, width: `${l.box.w / W * 100}%`, height: `${l.box.h / H * 100}%` });
    d.innerHTML = `<span class="n">${i + 1}</span>`;
    d.onclick = e => { if (state.marking) return; e.stopPropagation(); selectLine(l); };
    l.boxEl = d;
    ov.appendChild(d);
  });
}

function selectLine(l) {
  state.lines.forEach(x => { x.selected = x === l; x.boxEl?.classList.toggle('sel', x === l); x.el?.classList.toggle('sel', x === l); });
  l.el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  l.inputEl?.focus();
}

function bindMarking() {
  const ov = $('#overlay');
  let start = null, rect = null;
  const pos = e => { const r = ov.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return { x: (p.clientX - r.left) / r.width, y: (p.clientY - r.top) / r.height }; };
  const down = e => { if (!state.marking) return; e.preventDefault(); start = pos(e); rect = document.createElement('div'); rect.className = 'lbox sel'; ov.appendChild(rect); };
  const move = e => {
    if (!start) return; const p = pos(e);
    Object.assign(rect.style, { left: `${Math.min(p.x, start.x) * 100}%`, top: `${Math.min(p.y, start.y) * 100}%`, width: `${Math.abs(p.x - start.x) * 100}%`, height: `${Math.abs(p.y - start.y) * 100}%` });
  };
  const up = async e => {
    if (!start) return;
    const p = pos(e.changedTouches ? { touches: e.changedTouches } : e);
    const W = state.canvas.width, H = state.canvas.height;
    const box = { x: Math.round(Math.min(p.x, start.x) * W), y: Math.round(Math.min(p.y, start.y) * H), w: Math.round(Math.abs(p.x - start.x) * W), h: Math.round(Math.abs(p.y - start.y) * H) };
    start = null; rect.remove();
    if (box.w < 10 || box.h < 8) return;
    if (state.marking === 'crop') {
      const c = document.createElement('canvas'); c.width = box.w; c.height = box.h;
      c.getContext('2d').drawImage(state.canvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
      setMarking(false);
      log(`Ausschnitt gewählt (${box.w}×${box.h} px) – nur dieser Bereich wird gelesen.`, 'step');
      setPage(c, true);
      return;
    }
    const l = { box, manual: true };
    state.lines.push(l);
    state.lines.sort((a, b) => a.box.y - b.box.y);
    drawBoxes(); renderLines();
    log(`Zeile manuell markiert (${box.w}×${box.h} px).`);
    await readLine(l, $('#engineSel').value === 'tess' ? 'tess' : 'htr');
  };
  ov.addEventListener('mousedown', down); ov.addEventListener('touchstart', down, { passive: false });
  window.addEventListener('mousemove', move); window.addEventListener('touchmove', move, { passive: true });
  window.addEventListener('mouseup', up); window.addEventListener('touchend', up);
}

// ---------------- Erkennung ----------------
async function run() {
  if (!state.canvas || state.busy) return;
  state.busy = true; $('#runBtn').disabled = true; status('liest …', 'busy');
  const engine = $('#engineSel').value;
  try {
    await prepare();
    if (engine === 'claude') await runClaude();
    else if (engine === 'tess') await runTess();
    else {
      if (!HTR.model.ready) { log('Lokales Netz fehlt – nutze Tesseract.', 'warn'); await runTess(); }
      else {
        await runHTR();
        if (engine === 'auto') {
          const pf = state.lines.reduce((a, l) => a + (l.result?.frakturProb ?? 0), 0) / Math.max(1, state.lines.length);
          log(`Schriftanalyse: ${(pf * 100).toFixed(0)} % Fraktur-Druck, ${(100 - pf * 100).toFixed(0)} % Handschrift (Kurrent/Sütterlin).`, 'step');
          if (pf > 0.65) { log('→ Druckschrift erkannt: Tesseract-Fraktur übernimmt die Seite.', 'step'); await runTess(); }
        }
        if (opt.hybrid && CL.settings.key) await hybridCheck();
      }
    }
    fillOutput();
    step(`Fertig. ${state.lines.length} Zeilen gelesen. Korrigiere Fehler und drücke ✓ – die KI lernt daraus.`);
  } catch (e) {
    console.error(e); log('Fehler: ' + e.message, 'err');
  } finally {
    state.busy = false; $('#runBtn').disabled = false; progress(1); readyStatus();
  }
}

async function prepare() {
  step('Schritt 1: Bild in Graustufen umwandeln …');
  let canvas = state.original;
  let gray = P.toGray(canvas, $('#optInvert').checked);
  await tick();
  step('Schritt 2: Tinte vom Papier trennen (Sauvola-Binarisierung) …');
  let mask = P.sauvola(gray);
  const ink = mask.reduce((a, b) => a + b, 0) / mask.length;
  log(`Tintenanteil: ${(ink * 100).toFixed(1)} %.`);
  if ($('#optDeskew').checked) {
    await tick();
    step('Schritt 3: Schräglage messen …');
    const ang = P.estimateSkew(mask, gray.w, gray.h);
    log(`Schräglage: ${ang.toFixed(2)}°` + (Math.abs(ang) >= 0.1 ? ' → wird ausgeglichen.' : ' → gerade.'));
    if (Math.abs(ang) >= 0.1) {
      canvas = P.rotateCanvas(canvas, ang);
      gray = P.toGray(canvas, $('#optInvert').checked);
      mask = P.sauvola(gray);
    }
  }
  state.canvas = canvas; state.mask = mask;
  await tick();
  step('Schritt 4: Zeilen finden (Projektionsprofil) …');
  const keepManual = state.lines.filter(l => l.manual);
  P.SEG.ry = $('#optTight').checked ? 0.35 : 0.5;  // gemessen: Bozen 1470–1805 42 % → 32 % Fehler, Herrnhut besser mit 0.5
  let seg = null;
  if ($('#optBlla').checked) {
    step('Schritt 4: Zeilen finden (gelernter Zeilenfinder) …');
    seg = await BL.findLines(canvas, log);
    if (seg && !seg.lines.length) seg = null;
    if (seg) seg.lineHeight = seg.spacing;
  }
  if (!seg) { seg = P.segmentPage(gray, mask, parseFloat($('#optSens').value), log); state.mask = seg.mask; }
  const { lines, lineHeight } = seg;
  log(`${lines.length} Zeilen gefunden, typischer Zeilenabstand ${lineHeight} px.`);
  if (!$('#optTight').checked && !lines[0]?.bl) {
    let ov = 0;
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j];
      const vy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), vx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      if (vy > 0.4 * Math.min(a.h, b.h) && vx > 0.3 * Math.min(a.w, b.w)) ov++;
    }
    if (ov >= Math.max(3, lines.length * 0.3)) log('Tipp: Die Zeilen stehen eng oder laufen schräg. Unter „Bildvorbereitung“ → „Zeilen eng/schräg“ einschalten und neu erkennen.', 'warn');
  }
  state.lines = [...lines.map(box => ({ box })), ...keepManual].sort((a, b) => a.box.y - b.box.y);
  drawPage(); renderLines();
}

async function runHTR() {
  step(`Schritt 5: Neuronales Netz liest ${state.lines.length} Zeilen …`);
  for (let i = 0; i < state.lines.length; i++) {
    await readLine(state.lines[i], 'htr', i);
    progress((i + 1) / state.lines.length);
  }
  const conf = state.lines.reduce((a, l) => a + (l.result?.conf || 0), 0) / Math.max(1, state.lines.length);
  log(`Durchschnittliche Sicherheit: ${(conf * 100).toFixed(0)} %.`);
}

async function readLine(l, engine, i = state.lines.indexOf(l)) {
  l.scanning = true; l.boxEl?.classList.add('scan');
  try {
    l.image = P.cropDataURL(state.canvas, l.box, 96);
    if (engine === 'tess') {
      const r = await TESS.recognizeLine(state.canvas, l.box, { log });
      const ruled = L.applyRules(r.text);
      l.result = { text: ruled.text, raw: r.text, conf: r.conf, chars: null, alts: [], engine: 'tess', corrections: ruled.changes };
      // Merkmale trotzdem berechnen, damit die Korrektur das Netz trainiert
      if (HTR.model.ready) { const f = await HTR.encode(P.lineTensor(state.canvas, l.box, HTR.model.H)); l.result.feats = f.feats; l.result.T = f.T; }
    } else {
      const tensor = P.lineTensor(state.canvas, l.box, HTR.model.H);
      const r = await HTR.recognize(tensor, { lexicon: L.memory.lexicon, confusion: L.memory.confusion, useLexicon: opt.lexicon });
      const ruled = L.applyRules(r.text);
      r.corrections = [...r.corrections, ...ruled.changes];
      r.text = ruled.text; r.engine = 'htr';
      l.result = r;
      const extra = r.corrections.length ? ` · gelerntes Wissen: ${r.corrections.map(c => `${c.from}→${c.to}`).join(', ')}` : '';
      log(`Zeile ${i + 1}: „${r.text}“ (${(r.conf * 100).toFixed(0)} %)${extra}`);
    }
    l.input = l.result.text;
  } finally {
    l.scanning = false; l.boxEl?.classList.remove('scan');
  }
  renderLine(l);
}

async function runTess() {
  step('Tesseract (Fraktur-Modell deu_latf) liest die ganze Seite …');
  const r = await TESS.recognizePage(state.canvas, { log, progress });
  log(`Tesseract: ${r.lines.length} Zeilen, mittlere Sicherheit ${(r.conf * 100).toFixed(0)} %.`);
  const manual = state.lines.filter(l => l.manual);
  state.lines = r.lines.map(t => {
    const ruled = L.applyRules(t.text);
    if (ruled.changes.length) log(`Gelernte Regel angewendet: ${ruled.changes.map(c => `${c.from}→${c.to}`).join(', ')}`, 'learn');
    return { box: t.box, result: { text: ruled.text, raw: t.text, conf: t.conf, words: t.words, alts: [], engine: 'tess', corrections: ruled.changes }, input: ruled.text };
  });
  for (const l of manual) state.lines.push(l);
  state.lines.sort((a, b) => a.box.y - b.box.y);
  for (const l of state.lines) {
    l.image = P.cropDataURL(state.canvas, l.box, 96);
    if (HTR.model.ready && l.result) { const f = await HTR.encode(P.lineTensor(state.canvas, l.box, HTR.model.H)); l.result.feats = f.feats; l.result.T = f.T; }
  }
  drawBoxes(); renderLines();
}

async function runClaude() {
  step(`Claude (${CL.settings.model}) liest das Bild – mit ${L.memory.examples.length} gelernten Beispielen als Erfahrung …`);
  const c = document.createElement('canvas');
  const s = Math.min(1, 1800 / Math.max(state.canvas.width, state.canvas.height));
  c.width = state.canvas.width * s; c.height = state.canvas.height * s;
  c.getContext('2d').drawImage(state.canvas, 0, 0, c.width, c.height);
  const r = await CL.transcribeImage(c.toDataURL('image/jpeg', 0.9));
  log(`Claude: Schrift „${r.script}“, ${r.lines?.length || 0} Zeilen. ${r.notes || ''}`);
  const lines = r.lines || [];
  if (lines.length === state.lines.length) {
    log('Zeilenzahl passt zur Segmentierung – Zeilenbilder werden zugeordnet (lernbar).');
    state.lines.forEach((l, i) => { l.image = P.cropDataURL(state.canvas, l.box, 96); l.result = { text: lines[i].text, conf: lines[i].confidence ?? 0.8, engine: 'claude', alts: [], corrections: [] }; l.input = lines[i].text; });
    for (const l of state.lines) if (HTR.model.ready) { const f = await HTR.encode(P.lineTensor(state.canvas, l.box, HTR.model.H)); l.result.feats = f.feats; l.result.T = f.T; }
  } else {
    log(`Zeilenzahl weicht ab (${lines.length} vs. ${state.lines.length}) – Text ohne Zeilenbilder.`, 'warn');
    state.lines = lines.map(t => ({ box: null, result: { text: t.text, conf: t.confidence ?? 0.8, engine: 'claude', alts: [], corrections: [] }, input: t.text }));
  }
  drawBoxes(); renderLines();
}

async function hybridCheck() {
  const weak = state.lines.filter(l => l.result && l.result.conf < 0.75);
  if (!weak.length) return;
  step(`Hybrid: Claude prüft ${weak.length} unsichere Zeilen …`);
  for (const l of weak) {
    try {
      const t = await CL.checkLine(l.image, l.result.text);
      if (t && t !== l.result.text) { log(`Claude verbessert: „${l.result.text}“ → „${t}“`); l.result.alts.unshift({ text: l.result.text }); l.result.text = t; l.input = t; renderLine(l); }
    } catch (e) { log('Claude: ' + e.message, 'err'); break; }
  }
}

// Nach dem Lernen: noch nicht bestätigte Zeilen mit dem neuen Wissen erneut lesen
async function rereadOpenLines() {
  let changed = 0;
  for (const l of state.lines) {
    if (l.learned || !l.result?.feats || l.result.engine !== 'htr' || l.dirty) continue;
    const { feats, T } = l.result;
    const r = HTR.decodeFeats(feats, T, { lexicon: L.memory.lexicon, confusion: L.memory.confusion, useLexicon: opt.lexicon });
    const ruled = L.applyRules(r.text);
    if (ruled.text !== l.result.text) {
      changed++;
      log(`Neu gelesen: „${l.result.text}“ → „${ruled.text}“`, 'learn');
      Object.assign(l.result, { text: ruled.text, raw: r.raw, chars: r.chars, alts: r.alts, conf: r.conf, corrections: [...r.corrections, ...ruled.changes] });
      l.input = ruled.text;
      renderLine(l);
    }
  }
  if (changed) { log(`Die KI hat mit dem neuen Wissen ${changed} weitere Zeile(n) anders gelesen.`, 'learn'); fillOutput(); }
}

// ---------------- Zeilen-Karten ----------------
function renderLines() {
  const box = $('#lines');
  box.innerHTML = '';
  if (!state.lines.length) { box.innerHTML = '<p class="empty">Noch nichts erkannt.</p>'; $('#lineActions').hidden = true; $('#lineInfo').textContent = ''; return; }
  state.lines.forEach(l => { l.el = null; renderLine(l); });
  $('#lineActions').hidden = false;
}

function renderLine(l) {
  const i = state.lines.indexOf(l);
  if (i < 0) return;
  const el = l.el || document.createElement('div');
  el.className = 'line' + (l.learned ? ' learned' : '') + (l.selected ? ' sel' : '') + (isNoise(l) ? ' noise' : '');
  if (isNoise(l)) el.title = 'Vermutlich keine Schrift (Linie, Rand, Fleck) – wird nicht in die Abschrift übernommen. Text eintragen, um sie doch zu übernehmen.';
  const r = l.result;
  el.innerHTML = '';
  if (l.image) { const img = new Image(); img.src = l.image; img.alt = `Zeile ${i + 1}`; img.onclick = () => selectLine(l); el.appendChild(img); }
  if (r?.chars && r.engine === 'htr') {
    const c = document.createElement('div'); c.className = 'conf';
    for (const ch of r.chars) { const s = document.createElement('span'); s.textContent = ch.ch; s.title = `${(ch.conf * 100).toFixed(0)} % sicher`; if (ch.conf < 0.5) s.className = 'c2'; else if (ch.conf < 0.8) s.className = 'c1'; c.appendChild(s); }
    el.appendChild(c);
  }
  const ed = document.createElement('div'); ed.className = 'edit';
  const inp = document.createElement('input');
  inp.value = l.input ?? r?.text ?? ''; inp.placeholder = r ? '' : 'Text dieser Zeile …';
  inp.oninput = () => { l.input = inp.value; l.dirty = true; prev.textContent = longS(inp.value); fillOutput(); };
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); learnLine(l); } };
  inp.onfocus = () => selectLine(l);
  l.inputEl = inp;
  const btn = document.createElement('button'); btn.className = 'btn' + (l.learned ? '' : ' primary'); btn.textContent = l.learned ? '✓ gelernt' : '✓ Lernen';
  btn.title = 'Diese Lesung ist richtig – die KI lernt daraus'; btn.onclick = () => learnLine(l);
  const del = document.createElement('button'); del.className = 'btn ghost'; del.textContent = '✕'; del.title = 'Zeile entfernen';
  del.onclick = () => { state.lines.splice(state.lines.indexOf(l), 1); drawBoxes(); renderLines(); fillOutput(); };
  ed.append(inp, btn, del);
  el.appendChild(ed);
  const prev = document.createElement('div'); prev.className = 'kurrent-preview ' + (r?.frakturProb > 0.65 || r?.engine === 'tess' ? 'fraktur' : 'kurrent');
  prev.title = 'So sähe deine Lesung in alter Schrift aus – vergleiche mit dem Bild';
  prev.textContent = longS(inp.value);
  el.appendChild(prev);
  if (r?.alts?.length > 1) {
    const a = document.createElement('div'); a.className = 'alts'; a.append('Andere Lesarten: ');
    for (const alt of r.alts.slice(1, 4)) { if (!alt.text || alt.text === inp.value) continue; const b = document.createElement('button'); b.textContent = alt.text; b.onclick = () => { inp.value = alt.text; inp.oninput(); }; a.appendChild(b); }
    el.appendChild(a);
  }
  if (r) {
    const m = document.createElement('div'); m.className = 'meta';
    const eng = { htr: '✍ lokales Netz', tess: '🖨 Tesseract', claude: '☁ Claude' }[r.engine] || r.engine;
    m.innerHTML = `<span>#${i + 1}</span><span>${eng}</span><span>Sicherheit ${(r.conf * 100).toFixed(0)} %</span>` +
      (r.frakturProb != null ? `<span>${r.frakturProb > 0.65 ? 'Druck/Fraktur' : 'Handschrift'} (${((r.frakturProb > 0.65 ? r.frakturProb : 1 - r.frakturProb) * 100).toFixed(0)} %)</span>` : '') +
      (r.corrections?.length ? `<span title="aus dem Lernspeicher">🧠 ${r.corrections.map(c => `${c.from}→${c.to}`).join(', ')}</span>` : '');
    el.appendChild(m);
  }
  if (!l.el) {
    l.el = el;
    const box = $('#lines');
    const next = state.lines.slice(i + 1).find(x => x.el?.parentNode === box);
    box.insertBefore(el, next?.el || null);
    if (box.querySelector('.empty')) box.querySelector('.empty').remove();
  }
  $('#lineInfo').textContent = `(${state.lines.length})`;
}

async function learnLine(l, { quiet = false } = {}) {
  const text = (l.input ?? '').trim();
  if (!text) return;
  if (!l.image && l.box) l.image = P.cropDataURL(state.canvas, l.box, 96);
  if (!l.image) { toast('Zeile ohne Bild – nur Wortregeln werden gelernt.'); }
  const predicted = l.result?.raw ?? l.result?.text ?? '';
  let feats = l.result?.feats, T = l.result?.T;
  if (!feats && l.box && HTR.model.ready) { const f = await HTR.encode(P.lineTensor(state.canvas, l.box, HTR.model.H)); feats = f.feats; T = f.T; }
  if (l.image) await L.addCorrection({ image: l.image, text, predicted: l.result?.text ?? predicted, engine: l.result?.engine || 'manual', feats, T }, log);
  l.learned = true; l.dirty = false;
  renderLine(l);
  const idx = state.lines.indexOf(l);
  const nxt = state.lines.slice(idx + 1).find(x => !x.learned);
  if (nxt && !quiet) selectLine(nxt);
  if (!quiet) await afterLearn(l);
}

async function afterLearn(l) {
  if (opt.autoLearn && HTR.model.ready && !L.isTraining()) {
    status('lernt …', 'busy');
    const exId = L.memory.examples[L.memory.examples.length - 1]?.id;
    const n = L.memory.examples.length;
    await L.train({ steps: Math.max(24, Math.min(200, n * 6)), focusId: l ? exId : null, lr: opt.lr, log });
    await rereadOpenLines();
  }
  renderMemory(); readyStatus(); fillOutput();
}

// ---------------- Ausgabe ----------------
// Störzeile: keine Buchstaben/Ziffern (Linien, Ränder, Flecken), sofern nicht vom Menschen bestätigt
function isNoise(l) {
  if (l.input != null || l.learned) return false;
  const t = l.result?.text ?? '';
  const letters = (t.match(/[A-Za-zÄÖÜäöüß]/g) || []).length;
  return !/[A-Za-zÄÖÜäöüß0-9]/.test(t) || (letters === 0 && (l.result?.conf ?? 1) < 0.5)
    || (letters <= 2 && !/[0-9]/.test(t) && t.replace(/\s/g, '').length <= 3 && (l.result?.conf ?? 1) < 0.75);
}
function pageText(lines) { return lines.filter(l => !isNoise(l)).map(l => l.input ?? l.result?.text ?? '').join('\n'); }
function fillOutput() {
  const d = state.doc;
  if (d && d.n > 1) {
    savePage();
    const parts = [];
    for (let i = 1; i <= d.n; i++) { const c = d.cache.get(i); if (c?.lines.length) parts.push(`— Seite ${i} —\n` + pageText(c.lines)); }
    $('#txtDiplo').value = parts.join('\n\n');
  } else $('#txtDiplo').value = pageText(state.lines);
  if (!$('#out-modern').hidden) updateModern();
}
function updateModern() {
  const r = modernize($('#txtDiplo').value, { abbr: $('#optAbbr').checked, dates: $('#optDates').checked });
  $('#txtModern').value = r.text;
  $('#modernNotes').innerHTML = r.notes.length ? '<b>Erklärungen:</b><ul>' + r.notes.slice(0, 40).map(n => `<li>${esc(n)}</li>`).join('') + '</ul>' : '';
}
function currentOut() {
  const tab = $$('#outTabs .tab').find(t => t.classList.contains('active')).dataset.out;
  return { diplo: $('#txtDiplo').value, modern: $('#txtModern').value, trans: $('#txtTrans').value }[tab];
}
async function doTranslate() {
  const text = $('#txtDiplo').value.trim();
  if (!text) return toast('Erst Text erkennen.');
  $('#transBtn').disabled = true;
  step(`Claude übersetzt nach ${$('#transLang').value} …`);
  try { $('#txtTrans').value = await CL.translate(text, $('#transLang').value); log('Übersetzung fertig.'); }
  catch (e) { log('Übersetzung: ' + e.message, 'err'); toast(e.message); }
  finally { $('#transBtn').disabled = false; }
}

// ---------------- Lernspeicher-Ansicht ----------------
function renderMemory() {
  const m = L.memory;
  const last = m.stats.history[m.stats.history.length - 1];
  $('#stats').innerHTML = [
    [m.examples.length, 'Lernbeispiele'], [Object.keys(m.rules).length, 'Wortregeln'], [m.stats.charsFixed, 'korrigierte Zeichen'],
    [m.stats.trainSteps, 'Trainingsschritte'], [m.lexicon.size.toLocaleString('de'), 'Wörter im Wortschatz'],
    [last ? `${(100 - last.after * 100).toFixed(0)} %` : '–', 'Genauigkeit auf deinen Beispielen'],
  ].map(([v, t]) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`).join('');
  $('#rules').innerHTML = Object.entries(m.rules).sort((a, b) => b[1].n - a[1].n).map(([k, r]) =>
    `<span class="rule"><s>${esc(k)}</s>→<b>${esc(r.to)}</b><small>${r.n}×</small><button data-rule="${esc(k)}" title="Regel löschen">✕</button></span>`).join('') || '<p class="empty">Noch keine Regeln.</p>';
  $$('[data-rule]').forEach(b => b.onclick = async () => { await L.deleteRule(b.dataset.rule); renderMemory(); });
  $('#confusions').innerHTML = Object.entries(m.confusion).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => {
    const [a, b] = k.split('>');
    return `<span class="rule"><s>${esc(a)}</s>→<b>${esc(b)}</b><small>${n}×</small></span>`;
  }).join('') || '<p class="empty">Noch keine Verwechslungen.</p>';
  $('#userWords').value = m.userWords.join('\n');
  const ex = $('#examples');
  ex.innerHTML = m.examples.length ? '' : '<p class="empty">Noch keine Beispiele. Korrigiere Zeilen im Reiter „Erkennen“.</p>';
  for (const e of [...m.examples].reverse().slice(0, 200)) {
    const d = document.createElement('div'); d.className = 'example';
    d.innerHTML = `<img src="${e.image}" alt=""><button class="btn ghost" title="Beispiel löschen">✕</button><div class="txt">${esc(e.text)}${e.predicted && e.predicted !== e.text ? ` <small style="color:var(--bad)">(gelesen: ${esc(e.predicted)})</small>` : ''}</div>`;
    d.querySelector('button').onclick = async () => { await L.deleteExample(e.id); renderMemory(); };
    ex.appendChild(d);
  }
  drawLoss();
}

function drawLoss() {
  const c = $('#lossChart'), ctx = c.getContext('2d');
  const W = c.width = c.clientWidth * devicePixelRatio || 600, H = c.height = 180 * devicePixelRatio;
  ctx.clearRect(0, 0, W, H);
  const pts = state.lossPts.length ? state.lossPts : L.memory.stats.history.map(h => h.after);
  const label = state.lossPts.length ? 'Lernkurve (CTC-Verlust je Zeichen)' : 'Fehlerquote nach jedem Training';
  ctx.fillStyle = getComputedStyle(document.body).color; ctx.font = `${12 * devicePixelRatio}px system-ui`;
  ctx.fillText(label, 8 * devicePixelRatio, 16 * devicePixelRatio);
  if (pts.length < 2) return;
  const sm = pts.map((_, i) => { const a = pts.slice(Math.max(0, i - 4), i + 1); return a.reduce((x, y) => x + y, 0) / a.length; });
  const mx = Math.max(...sm) || 1;
  ctx.strokeStyle = '#b5652d'; ctx.lineWidth = 2 * devicePixelRatio; ctx.beginPath();
  sm.forEach((v, i) => { const x = 8 + i / (sm.length - 1) * (W - 16), y = H - 10 - v / mx * (H - 40); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
}

// ---------------- Beispielbild (synthetisch, in Kurrent) ----------------
async function demo() {
  await document.fonts.load('48px Kurrent');
  const text = ['Lieber Vater und Mutter!', 'Ich habe Euren Brief erhalten', 'und mich sehr darüber gefreut.', 'Hier ist alles gesund und wohl,', 'das Wetter ist schön und warm.', 'Herzliche Grüße an Alle', 'Euer dankbarer Sohn Wilhelm'];
  const c = document.createElement('canvas'); c.width = 1400; c.height = 120 + text.length * 105;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, c.width, c.height); g.addColorStop(0, '#efe2c4'); g.addColorStop(1, '#e3d1a8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(120,90,50,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
  ctx.fillStyle = '#2a2018'; ctx.font = '58px Kurrent';
  text.forEach((t, i) => { ctx.save(); ctx.translate(70 + Math.random() * 20, 120 + i * 105); ctx.rotate((Math.random() - 0.5) * 0.012); ctx.fillText(longS(t), 0, 0); ctx.restore(); });
  log('Beispielbild erzeugt (Brief in Kurrent).');
  setPage(c);
}

async function demoFraktur() {
  await document.fonts.load('44px Fraktur');
  const text = ['Es war einmal ein König, der hatte', 'eine Tochter, die war so schön, daß', 'die Sonne selbst, die doch so vieles', 'gesehen hat, sich verwunderte, so oft', 'sie ihr ins Gesicht schien. Nahe bei', 'dem Schlosse des Königs lag ein großer', 'dunkler Wald, und in dem Walde unter', 'einer alten Linde war ein Brunnen.'];
  const c = document.createElement('canvas'); c.width = 1200; c.height = 140 + text.length * 70;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1e7d0'; ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 6000; i++) { ctx.fillStyle = `rgba(110,80,40,${Math.random() * 0.05})`; ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
  ctx.fillStyle = '#1d1712'; ctx.font = '44px Fraktur';
  text.forEach((t, i) => ctx.fillText(longS(t), 80, 110 + i * 70));
  log('Beispielbild erzeugt (Märchen in Fraktur, Brüder Grimm).');
  setPage(c);
}

// ---------------- Helfer ----------------
// Vorhandene Transkriptionen (Bild + PAGE-XML, z. B. aus Transkribus/eScriptorium) als Lernstoff übernehmen
async function importGT(files) {
  if (!HTR.model.ready) return toast('Netz noch nicht geladen.');
  const base = f => f.name.replace(/\.[^.]+$/, '').toLowerCase();
  const xmls = files.filter(f => /\.xml$/i.test(f.name)), imgs = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|tiff?|webp|bmp)$/i.test(f.name));
  if (!xmls.length || !imgs.length) return toast('Bitte Bild(er) und passende PAGE-XML-Datei(en) zusammen auswählen.');
  let n = 0;
  status('lernt …', 'busy');
  for (const xf of xmls) {
    const img = imgs.length === 1 && xmls.length === 1 ? imgs[0] : imgs.find(i => base(i) === base(xf));
    if (!img) { log(`Kein Bild zu ${xf.name} gefunden (gleicher Dateiname nötig).`, 'warn'); continue; }
    const doc = new DOMParser().parseFromString(await xf.text(), 'application/xml');
    const page = doc.getElementsByTagNameNS('*', 'Page')[0];
    if (!page) { log(`${xf.name}: kein PAGE-XML.`, 'warn'); continue; }
    const canvas = P.imageToCanvas(await P.loadImage(img));
    const sc = canvas.width / (+page.getAttribute('imageWidth') || canvas.width);
    const tls = [...doc.getElementsByTagNameNS('*', 'TextLine')];
    log(`Übernehme ${tls.length} Zeilen aus ${xf.name} …`, 'step');
    for (const tl of tls) {
      const co = [...tl.children].find(c => c.localName === 'Coords');
      const te = [...tl.children].filter(c => c.localName === 'TextEquiv').pop();
      const text = te ? [...te.getElementsByTagNameNS('*', 'Unicode')][0]?.textContent?.replace(/ſ/g, 's').trim() : '';
      if (!co || !text) continue;
      const pts = co.getAttribute('points').trim().split(/\s+/).map(p => p.split(',').map(Number));
      const xs = pts.map(p => p[0] * sc), ys = pts.map(p => p[1] * sc);
      const box = { x: Math.max(0, Math.round(Math.min(...xs))), y: Math.max(0, Math.round(Math.min(...ys))) };
      box.w = Math.min(canvas.width - box.x, Math.round(Math.max(...xs)) - box.x); box.h = Math.min(canvas.height - box.y, Math.round(Math.max(...ys)) - box.y);
      if (box.w < 10 || box.h < 6) continue;
      const r = await HTR.recognize(P.lineTensor(canvas, box, HTR.model.H), { useLexicon: false });
      await L.addCorrection({ image: P.cropDataURL(canvas, box, 96), text, predicted: r.text, engine: 'import', feats: r.feats, T: r.T });
      n++;
    }
  }
  log(`${n} Zeilen als Lernstoff übernommen – gründliches Training läuft …`, 'learn');
  if (n) await L.train({ steps: Math.max(100, Math.min(400, L.memory.examples.length * 8)), lr: opt.lr, log });
  await rereadOpenLines();
  renderMemory(); readyStatus(); fillOutput();
}

// PAGE-XML 2019 (Standard für Transkribus, eScriptorium, OCR-D) – Koordinaten im angezeigten Bild
function pageXML() {
  const now = new Date().toISOString();
  const lines = state.lines.filter(l => !isNoise(l) && l.box);
  const xl = lines.map((l, i) => {
    const { x, y, w, h } = l.box;
    const pts = `${x},${y} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`;
    const base = `${x},${Math.round(y + h * 0.75)} ${x + w},${Math.round(y + h * 0.75)}`;
    const conf = l.learned ? 1 : (l.result?.conf ?? 0.5);
    return `      <TextLine id="l${i + 1}">\n        <Coords points="${pts}"/>\n        <Baseline points="${base}"/>\n        <TextEquiv conf="${conf.toFixed(3)}"><Unicode>${esc(l.input ?? l.result?.text ?? '')}</Unicode></TextEquiv>\n      </TextLine>`;
  }).join('\n');
  const W = state.canvas.width, H = state.canvas.height;
  return `<?xml version="1.0" encoding="UTF-8"?>
<PcGts xmlns="http://schema.primaresearch.org/PAGE/gts/pagecontent/2019-07-15">
  <Metadata><Creator>Altschrift-KI</Creator><Created>${now}</Created><LastChange>${now}</LastChange></Metadata>
  <Page imageFilename="seite.png" imageWidth="${W}" imageHeight="${H}">
    <TextRegion id="r1">
      <Coords points="0,0 ${W},0 ${W},${H} 0,${H}"/>
${xl}
    </TextRegion>
  </Page>
</PcGts>
`;
}

function download(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

init();
