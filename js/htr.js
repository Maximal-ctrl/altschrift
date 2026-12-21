// Lokales neuronales Netz (CRNN) für Kurrent/Sütterlin/Fraktur – läuft komplett im Browser.
import { logSoftmax, greedy, beamSearch, ctcScore } from './ctc.js';
import { loadCharLM } from './charlm.js';

const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

export const model = {
  ready: false, session: null, meta: null,
  classes: [], C: 0, D: 0, H: 40,
  W0: null, b0: null,     // Werkszustand des Ausgabekopfs
  W: null, b: null,       // aktuell gelernter Kopf
  styleW: null, styleB: 0,
  lm: null,               // Zeichen-Sprachmodell (optional)
  useLM: true,
};

const f32 = b64 => {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Float32Array(u.buffer);
};
export const f32ToB64 = arr => {
  const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function loadModel(log) {
  const ort = globalThis.ort;
  if (!ort) throw new Error('onnxruntime-web nicht geladen (offline?)');
  ort.env.wasm.wasmPaths = ORT_BASE;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  log?.('Lade Netz-Beschreibung (head.json) …');
  const meta = await (await fetch('models/head.json')).json();
  log?.(`Lade neuronales Netz (encoder.onnx, Version ${meta.version}) …`);
  const buf = await (await fetch('models/encoder.onnx')).arrayBuffer();
  model.session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
  Object.assign(model, {
    meta, classes: meta.classes, C: meta.classes.length, D: meta.dim, H: meta.height,
    W0: f32(meta.W), b0: f32(meta.b), styleW: f32(meta.styleW), styleB: meta.styleB,
  });
  model.W = model.W0.slice();
  model.b = model.b0.slice();
  model.ready = true;
  log?.(`Netz bereit: ${(buf.byteLength / 1e6).toFixed(1)} MB, ${model.C - 1} Zeichen, Merkmalsdimension ${model.D}.`);
  return model;
}

export function setHead(W, b) { model.W = W; model.b = b; }

export async function loadLM(log) {
  try {
    model.lm = await loadCharLM();
    if (model.lm) log?.(`Sprachmodell bereit: ${model.lm.n}-Gramme aus ${Object.keys(model.lm.ctx).length.toLocaleString('de-DE')} Kontexten.`);
  } catch (e) { log?.('Sprachmodell nicht geladen: ' + e.message); }
}

// Bild -> Merkmalsfolge (T x D)
export async function encode(tensor) {
  const ort = globalThis.ort;
  const x = new ort.Tensor('float32', tensor.data, [1, 1, tensor.height, tensor.width]);
  const out = await model.session.run({ image: x });
  const f = out.features;
  return { feats: f.data, T: f.dims[1] };
}

export function headLogits(feats, T, W = model.W, b = model.b) {
  const { C, D } = model;
  const z = new Float32Array(T * C);
  for (let t = 0; t < T; t++) {
    const fo = t * D;
    for (let k = 0; k < C; k++) {
      let s = b[k];
      const wo = k * D;
      for (let d = 0; d < D; d++) s += W[wo + d] * feats[fo + d];
      z[t * C + k] = s;
    }
  }
  return z;
}

// Schriftart schätzen (Kurrent vs. Fraktur) aus mittleren Merkmalen
export function styleProb(feats, T) {
  const { D, styleW, styleB } = model;
  let s = styleB;
  for (let d = 0; d < D; d++) {
    let m = 0;
    for (let t = 0; t < T; t++) m += feats[t * D + d];
    s += styleW[d] * m / T;
  }
  return 1 / (1 + Math.exp(-s)); // Wahrscheinlichkeit für Fraktur
}

export function encodeLabel(text) {
  const idx = new Map(model.classes.map((c, i) => [c, i]));
  return [...text].map(c => idx.get(c) ?? idx.get(normChar(c))).filter(i => i > 0);
}
const NORM = { 'ſ': 's', '„': '"', '“': '"', '”': '"', '‚': "'", '‘': "'", '’': "'", '–': '-', '—': '-', '=': '-' };
const normChar = c => NORM[c] ?? c;

// Komplette Zeilenerkennung inkl. Alternativen und Wörterbuchabgleich
export async function recognize(tensor, opts = {}) {
  const { feats, T } = await encode(tensor);
  return decodeFeats(feats, T, opts);
}

// Merkmale -> Text (auch zum erneuten Lesen nach dem Lernen, ohne Bild neu zu rechnen)
export function decodeFeats(feats, T, { lexicon, confusion, useLexicon = true } = {}) {
  const logits = headLogits(feats, T);
  const logp = logSoftmax(logits, T, model.C);
  const g = greedy(logp, T, model.C, model.classes);
  const alts = beamSearch(logp, T, model.C, model.classes, 12, 4, model.useLM ? model.lm : null);
  let text = (alts[0]?.text ?? g.text).trim();
  const corrections = [];
  if (useLexicon && lexicon && lexicon.size) {
    const r = lexiconDecode(text, logp, T, lexicon, confusion);
    text = r.text; corrections.push(...r.changes);
  }
  const conf = g.chars.length ? g.chars.reduce((a, c) => a + c.conf, 0) / g.chars.length : 0;
  return { text, raw: g.text, chars: g.chars, alts, conf, feats, T, frakturProb: styleProb(feats, T), corrections };
}

// Wörterbuchgestützte Nachbesserung: unsichere Wörter durch Wörterbuchkandidaten ersetzen,
// wenn das Netz den Kandidaten (fast) genauso gut "sieht" (CTC-Wahrscheinlichkeit).
const OOV_PENALTY = -3.5;
function lexiconDecode(text, logp, T, lexicon, confusion) {
  const words = text.split(' ');
  const base = ctcScore(logp, T, model.C, encodeLabel(text));
  const changes = [];
  let cur = base;
  for (let i = 0; i < words.length; i++) {
    const m = words[i].match(/^([("'„]*)([A-Za-zÄÖÜäöüß]+)([.,;:!?)"'-]*)$/);
    if (!m) continue;
    const [, pre, w, post] = m;
    if (w.length < 3 || lexicon.has(w) || lexicon.has(w.toLowerCase())) continue;
    const cands = candidates(w, lexicon, confusion);
    // Unbekanntes Wort: Strafe, damit ein gut passendes Wörterbuch-Wort gewinnen kann
    let best = null, bestScore = cur + OOV_PENALTY;
    for (const c of cands) {
      const trial = [...words]; trial[i] = pre + c.word + post;
      const s = ctcScore(logp, T, model.C, encodeLabel(trial.join(' '))) + Math.log(c.prior);
      if (s > bestScore) { bestScore = s; best = c.word; }
    }
    if (best) {
      const sNew = bestScore - Math.log(cands.find(c => c.word === best).prior);
      changes.push({ from: w, to: best, gain: bestScore - cur - OOV_PENALTY });
      words[i] = pre + best + post; cur = sNew;
    }
  }
  return { text: words.join(' '), changes };
}

// Kandidaten mit Editierdistanz 1-2; Gewichtung über gelernte Verwechslungen
function candidates(w, lexicon, confusion) {
  const out = [];
  const lw = w.length;
  for (const [word, freq] of lexicon) {
    if (Math.abs(word.length - lw) > 2) continue;
    if (word[0].toLowerCase() !== w[0].toLowerCase() && lw > 4 && levBounded(word.slice(1), w.slice(1), 1) > 1) continue;
    const d = levBounded(word, w, 2);
    if (d > 2 || d === 0) continue;
    let prior = Math.min(1, 0.12 * Math.log(1 + freq)) * (d === 1 ? 1 : 0.12);
    if (confusion) prior *= confusionBoost(w, word, confusion);
    out.push({ word, prior: Math.max(prior, 1e-4) });
  }
  return out.sort((a, b) => b.prior - a.prior).slice(0, 25);
}

function confusionBoost(read, truth, confusion) {
  let boost = 1;
  const n = Math.min(read.length, truth.length);
  for (let i = 0; i < n; i++) if (read[i] !== truth[i]) {
    const c = confusion[read[i] + '>' + truth[i]];
    if (c) boost *= 1 + Math.min(5, c);
  }
  return boost;
}

function levBounded(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) d[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let p = d[0]; d[0] = i; let rowMin = d[0];
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = t; if (d[j] < rowMin) rowMin = d[j];
    }
    if (rowMin > max) return max + 1;
  }
  return d[b.length];
}
