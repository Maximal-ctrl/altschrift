"""Zeichen-n-Gramm-Sprachmodell (Witten-Bell) für die Strahlsuche.

Trainiert auf den Transkriptionen der echten Trainingszeilen (historische Schreibweisen, ×3)
und dem Textkorpus. Prüfzeilen bleiben außen vor.

python charlm.py eval checkpoints/model.pt     # misst den Gewinn auf den Prüfzeilen (greedy vs. Strahl+LM)
python charlm.py export                        # -> models/charlm.json für die Web-App
"""
import collections
import json
import math
import os
import sys

import numpy as np
import torch

from synth import H, load_corpus, normalize
from train import CLASSES, cer_counts, load_real

HERE = os.path.dirname(os.path.abspath(__file__))
REAL = "swiss,bozen_train,mkn,senat,dresden,regesta,kurrent19"
N = 6
BOS = "\x02"


class CharLM:
    def __init__(self, n=N):
        self.n = n
        self.counts = collections.defaultdict(collections.Counter)  # Kontext -> Zeichen -> Anzahl

    def train(self, texts, weight=1):
        for t in texts:
            s = BOS * (self.n - 1) + t
            for i in range(self.n - 1, len(s)):
                for k in range(0, self.n):  # Kontexte der Länge 0..n-1
                    self.counts[s[i - k:i]][s[i]] += weight

    def prune(self, min_count=2):
        for ctx in list(self.counts):
            if len(ctx) >= 2 and sum(self.counts[ctx].values()) < min_count:
                del self.counts[ctx]

    def finalize(self):
        self.tot = {c: sum(v.values()) for c, v in self.counts.items()}
        self.types = {c: len(v) for c, v in self.counts.items()}
        self.V = len(self.counts[""]) + 1
        self.cache = {}

    def logp(self, ctx, ch):
        ctx = (BOS * (self.n - 1) + ctx)[-(self.n - 1):]
        key = (ctx, ch)
        r = self.cache.get(key)
        if r is None:
            p = 1.0 / self.V
            for k in range(0, self.n):  # von kurz nach lang interpolieren (Witten-Bell)
                c = ctx[len(ctx) - k:] if k else ""
                if c not in self.counts:
                    break
                tot, typ = self.tot[c], self.types[c]
                lam = tot / (tot + typ)
                p = lam * self.counts[c][ch] / tot + (1 - lam) * p
            r = self.cache[key] = math.log(p)
        return r

    def to_json(self):
        # kompakt: Kontext -> [Gesamt, Typen, "Zeichen…", [Anzahlen…]]
        out = {}
        for c, v in self.counts.items():
            chars = "".join(v.keys())
            out[c] = [self.tot[c], self.types[c], chars, list(v.values())]
        return {"n": self.n, "V": self.V, "bos": BOS, "ctx": out}


def test_texts():
    """Zeilen der Testseiten (tests/data) – bleiben draußen, damit die Messung ehrlich ist."""
    import glob
    from prepare_real import parse_page
    out = set()
    for x in glob.glob(os.path.join(os.path.dirname(HERE), "tests", "data", "*.xml")):
        try:
            out |= {normalize(t) for _, t in parse_page(x)[1]}
        except Exception:
            pass
    return out


def build_lm():
    real, _ = load_real(REAL)
    skip = test_texts()
    lm = CharLM()
    texts = [t for _, t in real if t not in skip]
    print(f"Sprachmodell: {len(texts)} echte Zeilen ({len(real) - len(texts)} Testseiten-Zeilen ausgelassen)", flush=True)
    lm.train(texts, weight=3)
    words = load_corpus()
    lines, cur = [], []
    for w in words:  # Korpus in zeilenlange Stücke (~45 Zeichen) teilen
        cur.append(w)
        if sum(len(x) + 1 for x in cur) > 45:
            lines.append(" ".join(cur))
            cur = []
    lm.train(lines, weight=1)
    lm.prune(int(os.environ.get("LM_PRUNE", "8")))
    lm.finalize()
    return lm


NEG = -1e30


def lse(a, b):
    if a == NEG:
        return b
    if b == NEG:
        return a
    return max(a, b) + math.log1p(math.exp(-abs(a - b)))


def beam_lm(logp, lm, alpha, beta, beam=12):
    """Präfix-Strahlsuche wie js/ctc.js, plus LM-Fusion beim Anhängen eines Zeichens."""
    beams = {"": [0.0, NEG, 0, 0.0]}  # prefix -> [b, nb, last, lm_score]
    T, C = logp.shape
    for t in range(T):
        row = logp[t]
        cand = [k for k in range(1, C) if row[k] > -8]
        nxt = {}

        def add(key, b, nb, last, lms):
            e = nxt.get(key)
            if e:
                e[0] = lse(e[0], b)
                e[1] = lse(e[1], nb)
            else:
                nxt[key] = [b, nb, last, lms]

        for pre, (b, nb, last, lms) in beams.items():
            tot = lse(b, nb)
            add(pre, tot + row[0], NEG, last, lms)
            if last:
                add(pre, NEG, nb + row[last], last, lms)
            for k in cand:
                ch = CLASSES[k]
                np_ = pre + ch
                l2 = lms + alpha * lm.logp(pre, ch) + beta
                if k == last:
                    add(np_, NEG, b + row[k], k, l2)
                else:
                    add(np_, NEG, tot + row[k], k, l2)
        beams = dict(sorted(nxt.items(), key=lambda kv: -(lse(kv[1][0], kv[1][1]) + kv[1][3]))[:beam])
    return max(beams.items(), key=lambda kv: lse(kv[1][0], kv[1][1]) + kv[1][3])[0]


def greedy(logp):
    best = logp.argmax(-1)
    out, prev = [], 0
    for k in best:
        if k and k != prev:
            out.append(CLASSES[k])
        prev = k
    return "".join(out)


def evaluate(ckpt, per_set=250):
    from model import CRNN
    torch.set_num_threads(1)
    model = CRNN(len(CLASSES), H)
    model.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=False)["model"])
    model.eval()
    lm = build_lm()
    _, real_val = load_real(REAL)
    data = []
    with torch.no_grad():
        for name, items in real_val.items():
            for img, label in items[:per_set]:
                x = torch.from_numpy(img.astype(np.float32) / 255.0)[None, None]
                data.append((name, model(x)[0].log_softmax(-1).numpy(), label))
    settings = [tuple(map(float, x.split(":"))) for x in os.environ.get("LM_SETTINGS", "0.4:1.2").split(",")]
    for alpha, beta in settings:
        errs = collections.defaultdict(lambda: [0, 0])
        for name, lp, label in data:
            hyp = greedy(lp) if alpha == 0 else beam_lm(lp, lm, alpha, beta)
            e, n = cer_counts(hyp, label)
            errs[name][0] += e
            errs[name][1] += n
        print(f"alpha {alpha} beta {beta}: " + "  ".join(f"{k} {e / n:.2%}" for k, (e, n) in errs.items())
              + f"  | Mittel {np.mean([e / n for e, n in errs.values()]):.2%}", flush=True)


def export():
    lm = build_lm()
    path = os.path.join(os.path.dirname(HERE), "models", "charlm.json")
    json.dump(lm.to_json(), open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(lm.counts)} Kontexte -> {path} ({os.path.getsize(path) / 1e6:.1f} MB)")


if __name__ == "__main__":
    if sys.argv[1] == "eval":
        evaluate(sys.argv[2])
    else:
        export()
