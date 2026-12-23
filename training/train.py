"""Trainiert das CRNN – synthetische Zeilen (endlos frisch erzeugt) gemischt mit echten,
von Menschen transkribierten Handschriftzeilen und Nutzer-Korrekturen aus der Web-App.

Phase 1 (nur synthetisch):   python train.py --steps 36000
Phase 2 (echt + synthetisch): python train.py --init checkpoints/best.pt --real swiss,bozen_train --steps 20000 --lr 5e-4
Nutzer-Korrekturen:          zusätzlich --corrections altschrift-ki-lernspeicher.json
Alle Eingaben werden genau wie im Browser normiert (synth.norm_gray == lineTensor()).
"""
import argparse
import base64
import glob
import io
import json
import math
import os
import random
import time

import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageFilter
from torch.utils.data import DataLoader, IterableDataset

from model import CRNN
from synth import CHARSET, H, Synth, normalize, norm_gray, to_input

HERE = os.path.dirname(os.path.abspath(__file__))
CKPT = os.path.join(HERE, "checkpoints")
REAL = os.path.join(HERE, "real")
CLASSES = ["<blank>"] + list(CHARSET)
IDX = {c: i for i, c in enumerate(CLASSES)}


def encode(label):
    return [IDX[c] for c in label if c in IDX]


def npz_files(name):
    """real/NAME.npz oder die Teile real/NAME.part0.npz, .part1.npz … (siehe shard_real.py)."""
    whole = os.path.join(REAL, name + ".npz")
    if os.path.exists(whole):
        return [whole]
    parts = sorted(glob.glob(os.path.join(REAL, name + ".part*.npz")),
                   key=lambda p: int(p.rsplit(".part", 1)[1][:-4]))
    if not parts:
        raise FileNotFoundError(f"keine Daten für '{name}' in {REAL}")
    return parts


def load_npz(name):
    out = []
    for path in npz_files(name):
        d = np.load(path)
        flat, widths, texts = d["flat"], d["widths"], d["texts"]
        off = 0
        for w, t in zip(widths, texts):
            if w <= 1600:  # Schutz vor entarteten, extrem breiten Zeilen (Speicher)
                out.append((flat[off:off + H * w].reshape(H, w), str(t)))
            off += H * w
    return out


def load_corrections(spec):
    """Lernspeicher-Exporte der Web-App: Datei(en), kommagetrennt, oder ein Ordner mit *.json."""
    paths = []
    for p in filter(None, (spec or "").split(",")):
        paths += sorted(glob.glob(os.path.join(p, "*.json"))) if os.path.isdir(p) else [p] if os.path.exists(p) else []
    out = []
    for path in paths:
        out += _load_correction_file(path)
    return out


def _load_correction_file(path):
    data = json.load(open(path, encoding="utf-8"))
    out = []
    for item in data.get("lines", []):
        png = base64.b64decode(item["image"].split(",", 1)[-1])
        img = Image.open(io.BytesIO(png)).convert("L")
        w = max(int(round(img.width * H / img.height / 4)) * 4, 8)
        g = np.asarray(img.resize((w, H), Image.BILINEAR), dtype=np.float32) / 255.0
        out.append((norm_gray(g), normalize(item["text"])))
    return out


def augment_real(img, rnd):
    """Leichte Variation echter Zeilen: Breite, Kontrast, Rauschen."""
    w = max(8, int(img.shape[1] * rnd.uniform(0.85, 1.35) / 4) * 4)  # breiter: enge Schrift liest das Netz gestreckt besser
    im = Image.fromarray(img).resize((w, H), Image.BILINEAR)
    if rnd.random() < 0.5:  # Schräglage (Kursivität) variieren
        sh = rnd.uniform(-0.3, 0.3)
        pad = int(abs(sh) * H) + 1
        big = Image.new("L", (w + 2 * pad, H), 0)
        big.paste(im, (pad, 0))
        im = big.transform(big.size, Image.AFFINE, (1, sh, -sh * H / 2, 0, 1, 0), Image.BILINEAR)
        im = im.resize((w, H), Image.BILINEAR)
    if rnd.random() < 0.3:  # Strichdicke: dünner/dicker
        im = im.filter(ImageFilter.MaxFilter(3) if rnd.random() < 0.5 else ImageFilter.MinFilter(3))
    if rnd.random() < 0.3:  # leichte vertikale Verschiebung
        dy = rnd.randint(-3, 3)
        im = im.transform(im.size, Image.AFFINE, (1, 0, 0, 0, 1, dy), Image.BILINEAR)
    a = np.asarray(im, dtype=np.float32)
    a = a * rnd.uniform(0.85, 1.1) + rnd.uniform(-12, 12) + np.random.randn(*a.shape) * rnd.uniform(0, 8)
    return np.clip(a, 0, 255).astype(np.uint8)


class Lines(IterableDataset):
    def __init__(self, seed, real=None, real_ratio=0.0):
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
                img = augment_real(img, rnd)
            else:
                raw, label, _ = s.sample()
                img = to_input(raw)
            ids = encode(label)
            if 0 < len(ids) and img.shape[1] // 4 >= len(ids) + 2:
                yield img, ids


def collate(batch):
    W = max(b[0].shape[1] for b in batch)
    W = int(math.ceil(W / 4) * 4)
    x = torch.zeros(len(batch), 1, H, W)
    targets, tlen, ilen = [], [], []
    for i, (img, ids) in enumerate(batch):
        a = torch.from_numpy(img.astype(np.float32) / 255.0)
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


def cer_counts(a, b):
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        p, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[len(b)], len(b)


def make_val(real_val):
    s = Synth(424242)
    np.random.seed(424242)
    val = {"kurrent": [], "fraktur": []}
    for style in ("kurrent", "fraktur"):
        for _ in range(150):
            raw, label, _ = s.sample(force_style=style)
            val[style].append((to_input(raw), label))
    val.update(real_val)
    return val


@torch.no_grad()
def evaluate(model, val):
    model.eval()
    res = {}
    for name, items in val.items():
        e = n = 0
        for img, label in items:
            x = torch.from_numpy(img.astype(np.float32) / 255.0)[None, None]
            de, dn = cer_counts(greedy(model(x)[0]), label)
            e += de
            n += dn
        res[name] = e / max(n, 1)
    model.train()
    return res


def load_real(names):
    """Echte Zeilen laden; 10 % je Quelle (bzw. *_val) bleiben als Prüfzeilen zurück – immer dieselben."""
    real, real_val = [], {}
    for name in filter(None, names.split(",")):
        items = load_npz(name)
        rnd = random.Random(7)
        rnd.shuffle(items)
        if name.endswith("_train"):
            real += items
        else:  # 10 % als echte Prüfzeilen zurückhalten
            k = max(50, len(items) // 10)
            real_val[name] = items[:k]
            real += items[k:]
        print(f"echte Zeilen '{name}': {len(items)}", flush=True)
    for name in filter(None, names.split(",")):
        vname = name.replace("_train", "_val")
        if name.endswith("_train") and glob.glob(os.path.join(REAL, vname + "*.npz")):
            real_val[vname] = load_npz(vname)[:300]
    # Keine Prüfzeile darf (z. B. in anderem Zuschnitt) im Training vorkommen
    vt = {t for items in real_val.values() for _, t in items}
    n0 = len(real)
    real = [it for it in real if it[1] not in vt]
    if n0 - len(real):
        print(f"{n0 - len(real)} Trainingszeilen entfernt (gleicher Text wie eine Prüfzeile)", flush=True)
    return real, real_val


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=36000)
    ap.add_argument("--batch", type=int, default=24)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--workers", type=int, default=1)
    ap.add_argument("--threads", type=int, default=3)
    ap.add_argument("--resume", action="store_true", help="Training inkl. Optimierer fortsetzen")
    ap.add_argument("--init", default="", help="nur Gewichte laden, neuer Lernraten-Plan")
    ap.add_argument("--real", default="", help="kommagetrennte Namen aus training/real/*.npz")
    ap.add_argument("--real-ratio", type=float, default=0.6)
    ap.add_argument("--corrections", default="")
    ap.add_argument("--tag", default="", help="Präfix der Checkpoint-Dateien")
    ap.add_argument("--size", default=None, choices=["s", "l"], help="Netzgröße (s = klein, l = größer; Standard: wie --init, sonst s)")
    args = ap.parse_args()
    if args.size is None:
        args.size = torch.load(args.init, map_location="cpu", weights_only=False).get("size", "s") if args.init else "s"
        print("Netzgröße:", args.size)

    torch.set_num_threads(args.threads)
    os.makedirs(CKPT, exist_ok=True)
    model = CRNN(len(CLASSES), H, args.size)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    step, best = 0, 9.9
    last = os.path.join(CKPT, f"{args.tag}last.pt")
    if args.init:
        src = torch.load(args.init, map_location="cpu", weights_only=False)["model"]
        own = model.state_dict()
        fit = {k: v for k, v in src.items() if k in own and own[k].shape == v.shape}
        model.load_state_dict(fit, strict=False)
        print(f"Gewichte geladen aus {args.init} ({len(fit)}/{len(own)} Tensoren passen)", flush=True)
    if args.resume and os.path.exists(last):
        ck = torch.load(last, map_location="cpu", weights_only=False)
        model.load_state_dict(ck["model"])
        opt.load_state_dict(ck["opt"])
        step, best = ck["step"], ck.get("best", 9.9)
        print(f"fortgesetzt bei Schritt {step}", flush=True)
    warm = 300 if args.init else 1000
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: min(1.0, (s + 1) / warm) * (0.05 + 0.95 * 0.5 * (1 + math.cos(math.pi * min(s, args.steps) / args.steps)))
    )
    for _ in range(step):
        sched.step()

    real, real_val = load_real(args.real)
    corr = load_corrections(args.corrections)
    if corr:
        print(f"{len(corr)} Nutzer-Korrekturen werden beigemischt", flush=True)
        real += corr * 3
    dl = DataLoader(Lines(7, real, args.real_ratio if real else 0.0), batch_size=args.batch,
                    num_workers=args.workers, collate_fn=collate)
    ctc = nn.CTCLoss(blank=0, zero_infinity=True)
    val = make_val(real_val)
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
            real_keys = [k for k in r if k not in ("kurrent", "fraktur")]
            score = np.mean([r[k] for k in real_keys]) if real_keys else (r["kurrent"] + r["fraktur"]) / 2
            print(f"== VAL schritt {step}: " + "  ".join(f"{k} {v:.2%}" for k, v in r.items()), flush=True)
            ck = {"model": model.state_dict(), "opt": opt.state_dict(), "step": step, "best": min(best, score),
                  "classes": CLASSES, "val": r, "size": args.size}
            torch.save(ck, last)
            if score < best:
                best = score
                torch.save(ck, os.path.join(CKPT, f"{args.tag}best.pt"))
                print("   -> neues bestes Modell gespeichert", flush=True)
        if step >= args.steps:
            break


if __name__ == "__main__":
    main()
