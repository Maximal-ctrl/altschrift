"""Vergleicht Checkpoints auf den zurückgehaltenen Prüfzeilen (gleiche Auswahl wie train.py).

python evaluate.py checkpoints/model.pt checkpoints/neu_best.pt
Gibt je Checkpoint die Zeichenfehler aus; die letzte Zeile nennt den besten.
"""
import sys

import numpy as np
import torch

from model import CRNN
from synth import H
from train import CLASSES, evaluate, load_real, make_val

REAL = "swiss,bozen_train,mkn,senat,dresden,regesta,kurrent19"


def score(r):
    keys = [k for k in r if k not in ("kurrent", "fraktur")]
    return float(np.mean([r[k] for k in keys])) if keys else (r["kurrent"] + r["fraktur"]) / 2


def main():
    torch.set_num_threads(3)
    _, real_val = load_real(REAL)
    val = make_val(real_val)
    best = None
    for path in sys.argv[1:]:
        model = CRNN(len(CLASSES), H)
        model.load_state_dict(torch.load(path, map_location="cpu", weights_only=False)["model"])
        r = evaluate(model, val)
        s = score(r)
        print(f"{path}: Mittel echt {s:.2%}  " + "  ".join(f"{k} {v:.2%}" for k, v in r.items()), flush=True)
        if best is None or s < best[1]:
            best = (path, s)
    print(f"BESTER {best[0]}")


if __name__ == "__main__":
    main()
