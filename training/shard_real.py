"""Teilt große real/*.npz in Stücke < 50 MB (GitHub-Grenze) – train.py liest beides.

python shard_real.py            # alle Dateien in real/ prüfen und ggf. teilen
"""
import glob
import os

import numpy as np

H = 40
LIMIT = 45 * 2**20
REAL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "real")

for path in sorted(glob.glob(os.path.join(REAL, "*.npz"))):
    if ".part" in path or os.path.getsize(path) <= LIMIT:
        continue
    name = os.path.basename(path)[:-4]
    d = np.load(path)
    flat, widths, texts = d["flat"], d["widths"], d["texts"]
    n = int(os.path.getsize(path) // LIMIT) + 1
    offs = np.concatenate([[0], np.cumsum(widths.astype(np.int64) * H)])
    bounds = np.linspace(0, len(widths), n + 1).astype(int)
    for k in range(n):
        a, b = bounds[k], bounds[k + 1]
        np.savez_compressed(os.path.join(REAL, f"{name}.part{k}.npz"),
                            flat=flat[offs[a]:offs[b]], widths=widths[a:b], texts=texts[a:b])
    os.remove(path)
    print(f"{name}: {len(widths)} Zeilen -> {n} Teile")
