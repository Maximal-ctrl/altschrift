"""Trainingszeilen im Zuschnitt der App: entlang der Grundlinie begradigt (wie js/blla.js + baselineCanvas).

python prepare_bl.py <Ordner mit PAGE/ALTO-XML + Bildern> <name>   ->  real/<name>.npz

Je Seite wird der typische Zeilenabstand aus den Grundlinien geschätzt; jede Zeile wird als Streifen
[y − up·Abstand, y + dn·Abstand] entlang ihrer Grundlinie ausgeschnitten. up/dn und die Höhe der Grundlinie
werden leicht zufällig variiert, damit das Netz die Ungenauigkeit des Zeilenfinders verträgt.
"""
import glob
import os
import random
import sys
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

from prepare_real import OUT, find_image, norm_text, normalize_line

UP, DN = 0.9, 0.4


def local(tag):
    return tag.rsplit("}", 1)[-1]


def parse(xml_path):
    root = ET.parse(xml_path).getroot()
    img_name, lines = None, []
    for el in root.iter():
        t = local(el.tag)
        if t == "Page" and el.get("imageFilename"):
            img_name = el.get("imageFilename")
        elif t == "sourceImageInformation":
            for c in el:
                if local(c.tag) == "fileName" and c.text:
                    img_name = c.text.strip()
        elif t == "TextLine":
            bl, text = None, None
            if el.get("BASELINE"):  # ALTO
                v = list(map(float, el.get("BASELINE").replace(",", " ").split()))
                bl = list(zip(v[0::2], v[1::2])) if len(v) >= 4 else None
                text = " ".join(s.get("CONTENT", "") for s in el.iter() if local(s.tag) == "String")
            else:  # PAGE
                for c in el:
                    if local(c.tag) == "Baseline" and c.get("points"):
                        bl = [tuple(map(float, p.split(","))) for p in c.get("points").split()]
                    if local(c.tag) == "TextEquiv":
                        for u in c.iter():
                            if local(u.tag) == "Unicode":
                                text = u.text or ""
            if bl and text and len(bl) >= 2:
                bl = sorted(bl)
                lines.append((np.array(bl, np.float32), text))
    return img_name, lines


def spacing(lines):
    ds = []
    for i, (a, _) in enumerate(lines):
        ya, best = np.median(a[:, 1]), None
        for j, (b, _) in enumerate(lines):
            if i == j:
                continue
            if min(a[-1, 0], b[-1, 0]) - max(a[0, 0], b[0, 0]) <= 0:
                continue
            d = np.median(b[:, 1]) - ya
            if d > 0 and (best is None or d < best):
                best = d
        if best:
            ds.append(best)
    return float(np.median(ds)) if ds else None


def crop(gray, bl, up, dn, shift):
    pad = int(up * 0.3)
    x0, x1 = int(bl[0, 0]) - pad, int(bl[-1, 0]) + pad
    xs = np.arange(max(0, x0), min(gray.shape[1], x1))
    if len(xs) < 20:
        return None
    yb = np.interp(xs, bl[:, 0], bl[:, 1]) + shift
    hh = int(up + dn)
    out = np.full((hh, len(xs)), 255, np.uint8)
    for k, (x, y) in enumerate(zip(xs, yb)):
        y0 = int(round(y - up))
        a, b = max(0, y0), min(gray.shape[0], y0 + hh)
        if b > a:
            out[a - y0:b - y0, k] = gray[a:b, x]
    return Image.fromarray(out)


def main(src, name, reps=1):
    rnd = random.Random(11)
    xmls = sorted(glob.glob(os.path.join(src, "**", "*.xml"), recursive=True))
    imgs, texts, skipped = [], [], 0
    for i, xp in enumerate(xmls):
        try:
            img_name, lines = parse(xp)
        except Exception:
            continue
        if len(lines) < 2:
            continue
        sp = spacing(lines)
        if not sp or sp < 8:
            continue
        ip = find_image(xp, img_name or "")
        if not ip:
            skipped += len(lines)
            continue
        page = Image.open(ip)
        if page.mode in ("RGBA", "LA", "P"):
            page = page.convert("RGBA")
            page = Image.alpha_composite(Image.new("RGBA", page.size, (255, 255, 255, 255)), page)
        gray = np.asarray(page.convert("L"))
        for bl, text in lines:
            t = norm_text(text)
            if not t or "\0" in t or len(t) < 2:
                skipped += 1
                continue
            for _ in range(reps):
                up = sp * UP * rnd.uniform(0.85, 1.12)
                dn = sp * DN * rnd.uniform(0.8, 1.25)
                c = crop(gray, bl, up, dn, rnd.uniform(-0.06, 0.06) * sp)
                if c is None:
                    skipped += 1
                    continue
                arr = normalize_line(c)
                if arr.shape[1] // 4 < len(t) + 2 or arr.shape[1] > 1600:
                    skipped += 1
                    continue
                imgs.append(arr)
                texts.append(t)
        if i % 50 == 0:
            print(f"{i}/{len(xmls)} Seiten, {len(imgs)} Zeilen", flush=True)
    widths = np.array([a.shape[1] for a in imgs])
    flat = np.concatenate([a.ravel() for a in imgs]) if imgs else np.zeros(0, np.uint8)
    np.savez_compressed(os.path.join(OUT, name + ".npz"), flat=flat, widths=widths, texts=np.array(texts))
    print(f"fertig: {len(imgs)} Zeilen, {skipped} übersprungen -> real/{name}.npz")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1)
