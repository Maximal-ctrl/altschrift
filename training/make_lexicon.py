"""Erzeugt models/lexicon.json (häufigste Wörter des Korpus) für die Wörterbuch-Dekodierung."""
import collections, json, os, re
from synth import load_corpus
HERE = os.path.dirname(os.path.abspath(__file__))
words = load_corpus()
cnt = collections.Counter(w.strip('.,;:!?"\'()-/&') for w in words)
# Historische Schreibweisen aus echten Transkriptionen (Kurrent 1470–1903) stärker gewichten
import glob
import numpy as np
from charlm import test_texts, normalize
skip = test_texts()  # Zeilen der Testseiten auslassen (ehrliche Messung)
for f in glob.glob(os.path.join(HERE, "real", "*.npz")):
    for t in np.load(f, allow_pickle=True)["texts"]:
        if normalize(str(t)) in skip:
            continue
        for w in str(t).split():
            cnt[w.strip('.,;:!?"\'()-/&')] += 3
items = [(w, c) for w, c in cnt.most_common() if len(w) > 1 and re.fullmatch(r"[A-Za-zÄÖÜäöüß]+", w) and c >= 2][:50000]
json.dump({"words": items}, open(os.path.join(os.path.dirname(HERE), "models", "lexicon.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(items), items[:10])
