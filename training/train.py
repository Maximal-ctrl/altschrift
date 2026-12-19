"""Trainiert das CRNN auf endlos frisch erzeugten synthetischen Zeilen.

Aufruf:  python train.py --steps 60000 [--resume]
Optional: --corrections korrekturen.json  (Export aus der Web-App) mischt
echte, von Nutzern korrigierte Zeilen ins Training (Weiterentwicklung).
"""
import argparse
import base64
import io
import json
import math
import os
import random
import time

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, IterableDataset

from model import CRNN
from synth import CHARSET, H, Synth, normalize

HERE = os.path.dirname(os.path.abspath(__file__))
CKPT = os.path.join(HERE, "checkpoints")
CLASSES = ["<blank>"] + list(CHARSET)
IDX = {c: i for i, c in enumerate(CLASSES)}


def encode(label):
    return [IDX[c] for c in label if c in IDX]


def load_corrections(path):
    if not path or not os.path.exists(path):
        return []
    data = json.load(open(path, encoding="utf-8"))
    out = []
    for item in data.get("lines", []):
        png = base64.b64decode(item["image"].split(",", 1)[-1])
        img = Image.open(io.BytesIO(png)).convert("L")
        w = max(int(img.width * H / img.height), 8)
        out.append((np.asarray(img.resize((w, H), Image.BILINEAR)), normalize(item["text"])))
    return out


class Lines(IterableDataset):
    def __init__(self, seed, real=None, real_ratio=0.3):
        self.seed, self.real, self.real_ratio = seed, real or [], real_ratio

    def __iter__(self):
        info = torch.utils.data.get_worker_info()
        wid = info.id if info else 0
        seed = self.seed * 1000 + wid + int(time.time())
        np.random.seed(seed % 2**32)
        rnd = random.Random(seed)
        s = Synth(seed)
        while True:
            if self.real and rnd.random() < self.real_ratio:
                img, label = rnd.choice(self.real)
            else:
                img, label, _ = s.sample()
            ids = encode(label)
            if 0 < len(ids) and img.shape[1] // 4 >= 2 * len(ids) + 1:
                yield img, ids


def collate(batch):
    W = max(b[0].shape[1] for b in batch)
    W = int(math.ceil(W / 4) * 4)
    x = torch.zeros(len(batch), 1, H, W)
    targets, tlen, ilen = [], [], []
    for i, (img, ids) in enumerate(batch):
        a = 1.0 - torch.from_numpy(img.astype(np.float32) / 255.0)
        x[i, 0, :, : a.shape[1]] = a
        targets += ids
        tlen.append(len(ids))
        ilen.append(a.shape[1] // 4)
    return x, torch.tensor(targets), torch.tensor(ilen), torch.tensor(tlen)


def greedy(logits):
    best = logits.argmax(-1).tolist()
    out, prev = [], 0
    for k in best:
        if k != prev and k != 0:
            out.append(CLASSES[k])
        prev = k
    return "".join(out)


def cer(a, b):
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        p, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[len(b)] / max(len(b), 1)


def make_val(n=300):
    s = Synth(424242)
    np.random.seed(424242)
    val = {"kurrent": [], "fraktur": []}
    for style in val:
        for _ in range(n // 2):
            img, label, _ = s.sample(force_style=style)
            val[style].append((img, label))
    return val


@torch.no_grad()
def evaluate(model, val):
    model.eval()
    res = {}
    for style, items in val.items():
        tot = 0
        for img, label in items:
            x = 1.0 - torch.from_numpy(img.astype(np.float32) / 255.0)[None, None]
            tot += cer(greedy(model(x)[0]), label)
        res[style] = tot / len(items)
    model.train()
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=60000)
    ap.add_argument("--batch", type=int, default=24)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--corrections", default="")
    args = ap.parse_args()

    torch.set_num_threads(args.threads)
    os.makedirs(CKPT, exist_ok=True)
    model = CRNN(len(CLASSES), H)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    step, best = 0, 9.9
    last = os.path.join(CKPT, "last.pt")
    if args.resume and os.path.exists(last):
        ck = torch.load(last, map_location="cpu")
        model.load_state_dict(ck["model"])
        opt.load_state_dict(ck["opt"])
        step, best = ck["step"], ck.get("best", 9.9)
        print(f"fortgesetzt bei Schritt {step}", flush=True)
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: min(1.0, (s + 1) / 1000) * (0.05 + 0.95 * 0.5 * (1 + math.cos(math.pi * min(s, args.steps) / args.steps)))
    )
    for _ in range(step):
        sched.step()

    real = load_corrections(args.corrections)
    if real:
        print(f"{len(real)} echte korrigierte Zeilen werden beigemischt", flush=True)
    dl = DataLoader(Lines(7, real), batch_size=args.batch, num_workers=args.workers, collate_fn=collate)
    ctc = nn.CTCLoss(blank=0, zero_infinity=True)
    val = make_val()
    t0, run = time.time(), 0.0
    model.train()
    for x, tg, il, tl in dl:
        logp = model(x).log_softmax(-1).permute(1, 0, 2)  # T x B x C
        loss = ctc(logp, tg, il, tl)
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 5.0)
        opt.step()
        sched.step()
        step += 1
        run = 0.98 * run + 0.02 * loss.item() if step > 1 else loss.item()
        if step % 100 == 0:
            print(f"schritt {step} loss {run:.3f} lr {sched.get_last_lr()[0]:.2e} {(time.time()-t0)/100:.2f}s/schritt", flush=True)
            t0 = time.time()
        if step % 2000 == 0 or step >= args.steps:
            r = evaluate(model, val)
            avg = (r["kurrent"] + r["fraktur"]) / 2
            print(f"== VAL schritt {step}: CER Kurrent {r['kurrent']:.3%}  Fraktur {r['fraktur']:.3%}", flush=True)
            ck = {"model": model.state_dict(), "opt": opt.state_dict(), "step": step, "best": min(best, avg),
                  "classes": CLASSES, "val": r}
            torch.save(ck, last)
            if avg < best:
                best = avg
                torch.save(ck, os.path.join(CKPT, "best.pt"))
                print("   -> neues bestes Modell gespeichert", flush=True)
        if step >= args.steps:
            break


if __name__ == "__main__":
    main()
