// Lern-Engine: speichert Korrekturen und trainiert daraus das Netz im Browser nach.
//  1) Neuronales Nachtraining: Ausgabekopf des CRNN per CTC-Gradient (Adam) mit
//     Anker-Regularisierung, damit Altes nicht vergessen wird.
//  2) Wortregeln: "gelesen -> richtig" für wiederkehrende Fehler.
//  3) Verwechslungsstatistik pro Buchstabe (steuert Wörterbuchsuche).
//  4) Persönliches Wörterbuch (Namen, Orte, Berufe …).
import * as db from './db.js';
import { model, encode, headLogits, encodeLabel, setHead, f32ToB64 } from './htr.js';
import { logSoftmax, ctcLossGrad, greedy, alignPairs, cer } from './ctc.js';
import { tensorFromDataURL } from './preprocess.js';

export const memory = {
  examples: [],         // {id, image, text, predicted, engine, date}
  rules: {},            // falsch -> {to, n}
  confusion: {},        // "e>n" -> Anzahl
  userWords: [],
  lexicon: new Map(),   // Wort -> Häufigkeit (Basis + gelernt)
  stats: { trainSteps: 0, corrections: 0, charsFixed: 0, history: [] },
};

const featCache = new Map(); // id -> {feats, T, labels}
let baseLexicon = new Map();

export async function initMemory(log) {
  memory.examples = (await db.exAll()) || [];
  memory.rules = (await db.kvGet('rules')) || {};
  memory.confusion = (await db.kvGet('confusion')) || {};
  memory.userWords = (await db.kvGet('userWords')) || [];
  memory.stats = Object.assign(memory.stats, (await db.kvGet('stats')) || {});
  try {
    const lx = await (await fetch('models/lexicon.json')).json();
    baseLexicon = new Map(lx.words.map(([w, f]) => [w, f]));
    log?.(`Grundwortschatz geladen: ${baseLexicon.size.toLocaleString('de')} Wörter.`);
  } catch { log?.('Kein Grundwortschatz gefunden – nur gelernte Wörter.', 'warn'); }
  rebuildLexicon();
  const head = await db.kvGet('head');
  if (head && head.version === model.meta?.version && model.ready) {
    setHead(b64f32(head.W), b64f32(head.b));
    log?.(`Gelernter Netzkopf geladen (${memory.stats.trainSteps} Trainingsschritte aus ${memory.examples.length} Beispielen).`, 'learn');
  } else if (head) {
    log?.('Neues Grundmodell erkannt – gelernter Kopf wird aus den gespeicherten Beispielen neu trainiert.', 'warn');
    if (memory.examples.length) setTimeout(() => train({ epochs: 6, log }), 500);
  }
}

const b64f32 = b64 => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Float32Array(u.buffer); };

export function rebuildLexicon() {
  const lx = new Map(baseLexicon);
  const addText = (t, w8) => {
    for (const w of t.split(/[^A-Za-zÄÖÜäöüß]+/)) if (w.length > 1) lx.set(w, (lx.get(w) || 0) + w8);
  };
  for (const e of memory.examples) addText(e.text, 50);
  for (const w of memory.userWords) addText(w, 500);
  memory.lexicon = lx;
}

// ---------- Korrektur verbuchen ----------
export async function addCorrection({ image, text, predicted, engine, feats, T }, log) {
  text = text.trim();
  if (!text) return null;
  const id = 'ex' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ex = { id, image, text, predicted: predicted || '', engine, date: new Date().toISOString() };
  memory.examples.push(ex);
  await db.exPut(ex);
  if (feats) featCache.set(id, { feats, T, labels: encodeLabel(text) });

  // Wortregeln & Verwechslungen aus dem Vergleich gelesen <-> richtig
  let learnedRules = 0, fixed = 0;
  if (predicted && predicted !== text) {
    const pw = predicted.split(/\s+/), tw = text.split(/\s+/);
    if (pw.length === tw.length) {
      pw.forEach((w, i) => {
        const a = strip(w), b = strip(tw[i]);
        if (a && b && a !== b) {
          const r = memory.rules[a] || { to: b, n: 0 };
          if (r.to === b) r.n++; else { r.to = b; r.n = 1; }
          memory.rules[a] = r; learnedRules++;
        }
      });
    }
    for (const [x, y] of alignPairs(predicted, text)) {
      const key = (x || '∅') + '>' + (y || '∅');
      memory.confusion[key] = (memory.confusion[key] || 0) + 1;
      fixed++;
    }
  }
  memory.stats.corrections++;
  memory.stats.charsFixed += fixed;
  rebuildLexicon();
  await persistMeta();
  log?.(`Gelernt: „${text}“` + (fixed ? ` (${fixed} Zeichen korrigiert${learnedRules ? `, ${learnedRules} Wortregel(n)` : ''})` : ' (bestätigt)'), 'learn');
  return ex;
}

const strip = w => w.replace(/^[("'„]+|[.,;:!?)"'“-]+$/g, '');

export function applyRules(text) {
  const changes = [];
  const out = text.split(/(\s+)/).map(tok => {
    const core = strip(tok);
    const r = core && memory.rules[core];
    if (r && r.n >= 1) { changes.push({ from: core, to: r.to }); return tok.replace(core, r.to); }
    return tok;
  }).join('');
  return { text: out, changes };
}

async function persistMeta() {
  await db.kvSet('rules', memory.rules);
  await db.kvSet('confusion', memory.confusion);
  await db.kvSet('stats', memory.stats);
}

export async function setUserWords(words) {
  memory.userWords = words;
  await db.kvSet('userWords', words);
  rebuildLexicon();
}

export async function deleteExample(id) {
  memory.examples = memory.examples.filter(e => e.id !== id);
  featCache.delete(id);
  await db.exDel(id);
  rebuildLexicon();
}

export async function deleteRule(k) { delete memory.rules[k]; await persistMeta(); }

// ---------- Neuronales Nachtraining ----------
async function featuresFor(ex) {
  let f = featCache.get(ex.id);
  if (!f) {
    const tensor = await tensorFromDataURL(ex.image, model.H);
    const { feats, T } = await encode(tensor);
    f = { feats, T, labels: encodeLabel(ex.text) };
    featCache.set(ex.id, f);
  }
  return f;
}

let training = false;
export const isTraining = () => training;

// Wiederholungsdaten (Rehearsal) gegen "katastrophales Vergessen"
let anchorP = null;
let factoryAnchor = null;
function loadAnchor() {
  anchorP ??= fetch('models/anchor.json').then(r => r.json()).then(a => {
    if (a.version !== model.meta.version) console.warn('Ankerdaten passen nicht zur Modellversion');
    return a.lines.map(l => {
      const bin = atob(l.q); const q = new Int8Array(bin.length);
      for (let i = 0; i < bin.length; i++) q[i] = (bin.charCodeAt(i) << 24) >> 24;
      const feats = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) feats[i] = q[i] / 127;
      return { feats, T: l.T, labels: encodeLabel(l.text), ex: { text: l.text } };
    });
  }).catch(() => []);
  return anchorP;
}

// Gradient einer Zeile auf gW/gB aufaddieren, gibt Verlust je Zeichen zurück
function accumulate(feats, T, labels, W, b, gW, gB, weight) {
  const { C, D } = model;
  const lp = logSoftmax(headLogits(feats, T, W, b), T, C);
  const r = ctcLossGrad(lp, T, C, labels);
  if (!r) return null;
  const g = r.grad, scale = weight / Math.max(1, labels.length);
  for (let t = 0; t < T; t++) {
    const fo = t * D;
    for (let k = 0; k < C; k++) {
      const gv = g[t * C + k] * scale;
      if (Math.abs(gv) < 1e-6) continue;
      gB[k] += gv;
      const wo = k * D;
      for (let d = 0; d < D; d++) gW[wo + d] += gv * feats[fo + d];
    }
  }
  return r.loss / Math.max(1, labels.length);
}

export async function train({ epochs = 3, steps: targetSteps = 0, focusId = null, lr = 0.003, onStep, log } = {}) {
  if (training || !model.ready) return null;
  if (!memory.examples.length) return null;
  training = true;
  try {
    const { C } = model;
    const W = model.W.slice(), b = model.b.slice();
    const mW = new Float32Array(W.length), vW = new Float32Array(W.length);
    const mB = new Float32Array(C), vB = new Float32Array(C);
    const lambda = 5e-3; // Anker zum Werkszustand gegen Vergessen
    const data = [];
    for (const ex of memory.examples) {
      const f = await featuresFor(ex);
      if (f.labels.length && f.T >= f.labels.length) data.push({ ex, ...f });
    }
    if (!data.length) return null;
    const anchor = (await loadAnchor()).filter(a => a.labels.length && a.T >= a.labels.length);
    const before = evaluate(data, W, b);
    const anchorBefore = anchor.length ? evaluate(anchor, W, b) : 0;
    factoryAnchor ??= anchor.length ? evaluate(anchor, model.W0, model.b0) : 0;
    if (before < 0.004) {
      log?.('Alle gemerkten Zeilen werden schon fehlerfrei gelesen – kein Nachtraining nötig (Beispiel bleibt gespeichert).', 'learn');
      return { before, after: before, anchorBefore, anchorAfter: anchorBefore, steps: 0, n: data.length };
    }
    let step = 0;
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    const gW = new Float32Array(W.length), gB = new Float32Array(C);
    // Schrittzahl: bei echter, fremder Handschrift braucht es viele Durchgänge (offline gemessen:
    // 30 Zeilen x ~200 Schritte senken die Fehler auf neuen Zeilen derselben Hand um ~20 %)
    const total = targetSteps || epochs * data.length;
    for (let ep = 0; step < total && ep < 1000; ep++) {
      const order = data.map((_, i) => i).sort(() => Math.random() - 0.5);
      if (focusId && ep === 0) { const fi = data.findIndex(d => d.ex.id === focusId); if (fi >= 0) order.unshift(fi, fi); }
      for (const i of order) {
        if (step >= total) break;
        gW.fill(0); gB.fill(0);
        const { feats, T, labels } = data[i];
        const loss = accumulate(feats, T, labels, W, b, gW, gB, 1);
        if (loss == null) continue;
        // Wiederholung: zwei zufällige Ankerzeilen mittrainieren
        for (let k = 0; k < 2 && anchor.length; k++) {
          const a = anchor[(Math.random() * anchor.length) | 0];
          accumulate(a.feats, a.T, a.labels, W, b, gW, gB, 0.5);
        }
        step++;
        const c1 = 1 - Math.pow(b1, step), c2 = 1 - Math.pow(b2, step);
        for (let j = 0; j < W.length; j++) {
          const gr = gW[j] + lambda * (W[j] - model.W0[j]);
          mW[j] = b1 * mW[j] + (1 - b1) * gr; vW[j] = b2 * vW[j] + (1 - b2) * gr * gr;
          W[j] -= lr * (mW[j] / c1) / (Math.sqrt(vW[j] / c2) + eps);
        }
        for (let k = 0; k < C; k++) {
          const gr = gB[k] + lambda * (b[k] - model.b0[k]);
          mB[k] = b1 * mB[k] + (1 - b1) * gr; vB[k] = b2 * vB[k] + (1 - b2) * gr * gr;
          b[k] -= lr * (mB[k] / c1) / (Math.sqrt(vB[k] / c2) + eps);
        }
        onStep?.({ step, epoch: ep, loss });
        if (step % 3 === 0) await new Promise(r => setTimeout(r, 0));
      }
    }
    const after = evaluate(data, W, b);
    const anchorAfter = anchor.length ? evaluate(anchor, W, b) : 0;
    const pct = v => (v * 100).toFixed(1) + ' %';
    // Nur übernehmen, wenn eigene Beispiele besser werden und Allgemeinwissen kaum leidet
    if (after <= before + 1e-9 && anchorAfter <= Math.max(anchorBefore, factoryAnchor) + 0.015 && anchorAfter <= factoryAnchor + 0.04) {
      setHead(W, b);
      await db.kvSet('head', { version: model.meta.version, W: f32ToB64(W), b: f32ToB64(b) });
      memory.stats.trainSteps += step;
      memory.stats.history.push({ date: Date.now(), before, after, anchorBefore, anchorAfter, n: data.length });
      memory.stats.history = memory.stats.history.slice(-50);
      await persistMeta();
      log?.(`Netz nachtrainiert: ${step} Schritte, ${data.length} eigene + ${anchor.length} Wiederholungszeilen. Fehler auf deinen Zeilen ${pct(before)} → ${pct(after)}, Allgemeinwissen ${pct(anchorBefore)} → ${pct(anchorAfter)}.`, 'learn');
    } else {
      log?.(`Training verworfen (eigene ${pct(before)} → ${pct(after)}, Allgemein ${pct(anchorBefore)} → ${pct(anchorAfter)}) – altes Wissen bleibt.`, 'warn');
    }
    return { before, after, anchorBefore, anchorAfter, steps: step, n: data.length };
  } finally { training = false; }
}

function evaluate(data, W, b) {
  let tot = 0;
  for (const { feats, T, ex } of data) {
    const lp = logSoftmax(headLogits(feats, T, W, b), T, model.C);
    tot += cer(greedy(lp, T, model.C, model.classes).text, ex.text);
  }
  return tot / data.length;
}

export async function resetHead() {
  setHead(model.W0.slice(), model.b0.slice());
  await db.kvDel('head');
  memory.stats.trainSteps = 0;
  await persistMeta();
}

export async function wipe() {
  await db.clearAll();
  featCache.clear();
  memory.examples = []; memory.rules = {}; memory.confusion = {}; memory.userWords = [];
  memory.stats = { trainSteps: 0, corrections: 0, charsFixed: 0, history: [] };
  setHead(model.W0.slice(), model.b0.slice());
  rebuildLexicon();
}

// ---------- Export / Import (kompatibel mit training/train.py --corrections) ----------
export function exportJSON() {
  return JSON.stringify({
    format: 'altschrift-ki/1', exported: new Date().toISOString(), modelVersion: model.meta?.version,
    lines: memory.examples.map(e => ({ image: e.image, text: e.text, predicted: e.predicted, engine: e.engine, date: e.date })),
    rules: memory.rules, confusion: memory.confusion, userWords: memory.userWords,
  });
}

export async function importJSON(str, log) {
  const d = JSON.parse(str);
  let n = 0;
  const known = new Set(memory.examples.map(e => e.image + '|' + e.text));
  for (const l of d.lines || []) {
    if (known.has(l.image + '|' + l.text)) continue;
    const ex = { id: 'ex' + Date.now().toString(36) + (n++), image: l.image, text: l.text, predicted: l.predicted || '', engine: l.engine || 'import', date: l.date || new Date().toISOString() };
    memory.examples.push(ex); await db.exPut(ex);
  }
  for (const [k, v] of Object.entries(d.rules || {})) if (!memory.rules[k]) memory.rules[k] = v;
  for (const [k, v] of Object.entries(d.confusion || {})) memory.confusion[k] = (memory.confusion[k] || 0) + v;
  if (d.userWords) memory.userWords = [...new Set([...memory.userWords, ...d.userWords])];
  await db.kvSet('userWords', memory.userWords);
  await persistMeta();
  rebuildLexicon();
  log?.(`${n} Lernbeispiele importiert.`, 'learn');
  return n;
}

// Wenige Beispiele für Claude als "Erfahrung" mitgeben
export function knowledgeForPrompt(maxRules = 40, maxEx = 25) {
  const rules = Object.entries(memory.rules).sort((a, b) => b[1].n - a[1].n).slice(0, maxRules)
    .map(([a, r]) => `"${a}" → "${r.to}"`);
  const conf = Object.entries(memory.confusion).filter(([k]) => !k.includes('∅')).sort((a, b) => b[1] - a[1]).slice(0, 15)
    .map(([k, n]) => { const [x, y] = k.split('>'); return `"${x}" gelesen, richtig war "${y}" (${n}×)`; });
  const ex = memory.examples.slice(-maxEx).map(e => e.text);
  return { rules, conf, ex, words: memory.userWords.slice(0, 200) };
}
