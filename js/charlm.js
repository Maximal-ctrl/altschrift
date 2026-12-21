// Zeichen-Sprachmodell (n-Gramm, Witten-Bell) – bewertet, wie „deutsch“ eine Zeichenfolge aussieht.
// Wird in der Strahlsuche mit dem Netz kombiniert (Shallow Fusion). Erzeugt mit training/charlm.py.

export class CharLM {
  constructor(data) {
    this.n = data.n; this.V = data.V; this.bos = data.bos;
    this.ctx = data.ctx; // Kontext -> [Gesamt, Typen, Zeichen, Anzahlen]
    this.cache = new Map();
    this.pad = this.bos.repeat(this.n - 1);
  }
  logp(prefix, ch) {
    const ctx = (this.pad + prefix).slice(-(this.n - 1));
    const key = ctx + '\u0001' + ch;
    let r = this.cache.get(key);
    if (r !== undefined) return r;
    let p = 1 / this.V;
    for (let k = 0; k < this.n; k++) {
      const c = k ? ctx.slice(ctx.length - k) : '';
      const e = this.ctx[c];
      if (!e) break;
      const [tot, typ, chars, counts] = e;
      const i = chars.indexOf(ch);
      const lam = tot / (tot + typ);
      p = lam * (i >= 0 ? counts[i] : 0) / tot + (1 - lam) * p;
    }
    r = Math.log(p);
    if (this.cache.size > 200000) this.cache.clear();
    this.cache.set(key, r);
    return r;
  }
}

export async function loadCharLM(url = 'models/charlm.json') {
  const res = await fetch(url);
  if (!res.ok) return null;
  return new CharLM(await res.json());
}
