// CTC (Connectionist Temporal Classification): Dekodierung, Bewertung und Gradient.
// Damit kann das Netz direkt im Browser aus korrigierten Zeilen lernen.

const NEG = -1e30;
const lse = (a, b) => (a === NEG ? b : b === NEG ? a : a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b)));

export function logSoftmax(logits, T, C) {
  const out = new Float32Array(T * C);
  for (let t = 0; t < T; t++) {
    let m = -Infinity;
    for (let k = 0; k < C; k++) m = Math.max(m, logits[t * C + k]);
    let s = 0;
    for (let k = 0; k < C; k++) s += Math.exp(logits[t * C + k] - m);
    const l = m + Math.log(s);
    for (let k = 0; k < C; k++) out[t * C + k] = logits[t * C + k] - l;
  }
  return out;
}

// Bestpfad-Dekodierung mit Konfidenz pro Zeichen
export function greedy(logp, T, C, classes) {
  const chars = [];
  let prev = 0;
  for (let t = 0; t < T; t++) {
    let bk = 0, bv = -Infinity;
    for (let k = 0; k < C; k++) if (logp[t * C + k] > bv) { bv = logp[t * C + k]; bk = k; }
    if (bk !== 0 && bk !== prev) chars.push({ ch: classes[bk], k: bk, conf: Math.exp(bv), t0: t, t1: t });
    else if (bk !== 0 && bk === prev && chars.length) {
      const c = chars[chars.length - 1];
      c.conf = Math.max(c.conf, Math.exp(bv)); c.t1 = t;
    }
    prev = bk;
  }
  return { text: chars.map(c => c.ch).join(''), chars };
}

// Präfix-Strahlsuche: liefert n-beste Lesarten.
// Mit Sprachmodell (lm): jedes angehängte Zeichen erhält alpha·log P_LM(Zeichen | Vorgänger) + beta.
export function beamSearch(logp, T, C, classes, beam = 10, nbest = 4, lm = null, alpha = 0.4, beta = 1.2) {
  let beams = new Map([['', { b: 0, nb: NEG, last: 0, l: 0 }]]);
  for (let t = 0; t < T; t++) {
    const row = t * C;
    // nur die wahrscheinlichsten Klassen pro Frame betrachten
    const cand = [];
    for (let k = 1; k < C; k++) if (logp[row + k] > -8) cand.push(k);
    const next = new Map();
    const add = (key, b, nb, last, l) => {
      const e = next.get(key);
      if (e) { e.b = lse(e.b, b); e.nb = lse(e.nb, nb); }
      else next.set(key, { b, nb, last, l });
    };
    for (const [pre, s] of beams) {
      const tot = lse(s.b, s.nb);
      add(pre, tot + logp[row], NEG, s.last, s.l); // Blank
      if (s.last) add(pre, NEG, s.nb + logp[row + s.last], s.last, s.l); // Wiederholung
      for (const k of cand) {
        const np = pre + classes[k];
        const l = lm ? s.l + alpha * lm.logp(pre, classes[k]) + beta : 0;
        if (k === s.last) add(np, NEG, s.b + logp[row + k], k, l);
        else add(np, NEG, tot + logp[row + k], k, l);
      }
    }
    beams = new Map([...next.entries()].sort((a, b) => lse(b[1].b, b[1].nb) + b[1].l - lse(a[1].b, a[1].nb) - a[1].l).slice(0, beam));
  }
  return [...beams.entries()].slice(0, nbest).map(([text, s]) => ({ text, score: lse(s.b, s.nb) + s.l, ctc: lse(s.b, s.nb) }));
}

// log P(Text | Bild) – für die Bewertung von Wörterbuch-Kandidaten
export function ctcScore(logp, T, C, labels) {
  return forward(logp, T, C, labels).logP;
}

function forward(logp, T, C, labels) {
  const L = labels.length, S = 2 * L + 1;
  const ext = new Int32Array(S);
  for (let s = 0; s < S; s++) ext[s] = s % 2 ? labels[(s - 1) / 2] : 0;
  const alpha = new Float64Array(T * S).fill(NEG);
  alpha[0] = logp[ext[0]];
  if (S > 1) alpha[1] = logp[ext[1]];
  for (let t = 1; t < T; t++) {
    for (let s = 0; s < S; s++) {
      let a = alpha[(t - 1) * S + s];
      if (s > 0) a = lse(a, alpha[(t - 1) * S + s - 1]);
      if (s > 1 && ext[s] !== 0 && ext[s] !== ext[s - 2]) a = lse(a, alpha[(t - 1) * S + s - 2]);
      alpha[t * S + s] = a === NEG ? NEG : a + logp[t * C + ext[s]];
    }
  }
  const logP = S > 1 ? lse(alpha[(T - 1) * S + S - 1], alpha[(T - 1) * S + S - 2]) : alpha[(T - 1) * S];
  return { alpha, ext, S, logP };
}

// Verlust und Gradient d(-log P)/d(logits)
export function ctcLossGrad(logp, T, C, labels) {
  const { alpha, ext, S, logP } = forward(logp, T, C, labels);
  if (!isFinite(logP) || logP < -1e29) return null;
  const beta = new Float64Array(T * S).fill(NEG);
  beta[(T - 1) * S + S - 1] = logp[(T - 1) * C + ext[S - 1]];
  if (S > 1) beta[(T - 1) * S + S - 2] = logp[(T - 1) * C + ext[S - 2]];
  for (let t = T - 2; t >= 0; t--) {
    for (let s = 0; s < S; s++) {
      let b = beta[(t + 1) * S + s];
      if (s < S - 1) b = lse(b, beta[(t + 1) * S + s + 1]);
      if (s < S - 2 && ext[s] !== 0 && ext[s] !== ext[s + 2]) b = lse(b, beta[(t + 1) * S + s + 2]);
      beta[t * S + s] = b === NEG ? NEG : b + logp[t * C + ext[s]];
    }
  }
  const grad = new Float32Array(T * C);
  const occ = new Float64Array(C);
  for (let t = 0; t < T; t++) {
    occ.fill(NEG);
    for (let s = 0; s < S; s++) {
      const v = alpha[t * S + s] + beta[t * S + s];
      if (v > NEG / 2) occ[ext[s]] = lse(occ[ext[s]], v);
    }
    for (let k = 0; k < C; k++) {
      const lp = logp[t * C + k];
      const post = occ[k] === NEG ? 0 : Math.exp(occ[k] - lp - logP);
      grad[t * C + k] = Math.exp(lp) - post;
    }
  }
  return { loss: -logP, grad };
}

export function levenshtein(a, b) {
  const d = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) d[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let p = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = t;
    }
  }
  return d[b.length];
}

// Ausrichtung zweier Texte -> Liste von [gelesen, richtig] Paaren (Ersetzungen)
export function alignPairs(a, b) {
  const n = a.length, m = b.length;
  const D = Array.from({ length: n + 1 }, (_, i) => { const r = new Int32Array(m + 1); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const pairs = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] !== b[j - 1]) pairs.push([a[i - 1], b[j - 1]]);
      i--; j--;
    } else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { pairs.push([a[i - 1], '']); i--; }
    else { pairs.push(['', b[j - 1]]); j--; }
  }
  return pairs.reverse();
}

export function cer(pred, truth) {
  return truth.length ? levenshtein(pred, truth) / truth.length : (pred.length ? 1 : 0);
}
