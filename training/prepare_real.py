"""Bereitet echte, von Menschen transkribierte Handschriftzeilen (PAGE-XML) auf.

Quellen (CC BY 4.0, Zenodo):
  * ICFHR 2016 / READ "Ratsprotokolle Bozen" (1470–1805, frühe Kurrent)   doi:10.5281/zenodo.1297399
  * Minutes of the Swiss Federal Council (1848–1903, Kurrent)              doi:10.5281/zenodo.4746342
  * mkn-kurrent-gt: Gemein-Nachrichten der Herrnhuter Brüdergemeine (1765–1806, Kurrent),
    github.com/bertsky/mkn-kurrent-gt (Bilder: SLUB Dresden, Public Domain Mark)
Ausgabe: real/<name>.npz mit Zeilenbildern (bereits wie in der Web-App normiert) und Texten.

Aufruf: python prepare_real.py <ordner_mit_xml_und_bildern> <name>
"""
import glob
import os
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

from synth import CHARSET, H, norm_gray

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "real")

# Historische Sonderzeichen auf den Zeichensatz des Netzes abbilden
MAP = {
    "ſ": "s", "ÿ": "y", "ẏ": "y", "ꝛ": "r", "ů": "u", "ű": "ü", "ē": "e", "ā": "a", "ō": "o", "ū": "u", "ī": "i",
    "ñ": "n", "m̄": "m", "ñ": "n", "„": '"', "“": '"', "”": '"', "‚": "'", "‘": "'", "’": "'", "–": "-", "—": "-",
    "⸗": "-", "=": "-", "¬": "-", "·": ".", "÷": "-", "ʒ": "z", "ꝙ": "q", "ꝓ": "p", "ꝑ": "p", "ꝰ": "us", "ꝯ": "con",
    "é": "e", "è": "e", "à": "a", "â": "a", "ê": "e", "ô": "o", "û": "u", "î": "i", "ç": "c", "ë": "e", "ï": "i",
    "Ÿ": "Y", "ß": "ß", "ẞ": "ß", "§": "S", "¶": "", "†": "+", "[": "(", "]": ")", "{": "(", "}": ")", "_": "-",
    "‧": ".", "Ʒ": "Z", "*": "", "⁄": "/", "ᵒ": "o", "‐": "-", "Ꝯ": "Con", "#": "\0", "℔": "lb", "℥": "oz", "½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3",
}


def norm_text(t):
    t = unicodedata.normalize("NFC", t or "")
    out = []
    for ch in t:
        ch = MAP.get(ch, ch)
        for c in ch:
            if c in CHARSET:
                out.append(c)
            else:
                base = unicodedata.normalize("NFD", c)[0]
                if base in CHARSET:
                    out.append(base)
                elif unicodedata.category(c).startswith("M"):
                    continue  # kombinierende Zeichen (Kürzungsstriche) weglassen
                else:
                    out.append("\0")  # unbekannt
    s = re.sub(r"\s+", " ", "".join(out)).strip()
    return s


def trim_band(img):
    """Schneidet Zeilenbilder, die viel von Nachbarzeilen enthalten, auf das Tintenband der Zeile zu
    (wie die engen Zeilenrahmen der Web-App)."""
    a = np.asarray(img.convert("L"), dtype=np.float32) / 255.0
    lo, hi = np.percentile(a, 5), np.percentile(a, 95)
    ink = np.clip((hi - a) / max(1e-3, hi - lo), 0, 1)
    prof = ink.mean(axis=1)
    k = max(1, a.shape[0] // 12)
    sm = np.convolve(prof, np.ones(k) / k, mode="same")
    # Zeile = Band mit der größten Tintenmasse (über eine Fensterbreite von ~1/3 der Höhe)
    win = max(3, a.shape[0] // 3)
    mass = np.convolve(sm, np.ones(win), mode="same")
    c = int(np.argmax(mass))
    peak = sm[max(0, c - win // 2):c + win // 2 + 1].max()
    y0 = c
    while y0 > 0 and sm[y0 - 1] > 0.22 * peak:
        y0 -= 1
    y1 = c
    while y1 < len(sm) - 1 and sm[y1 + 1] > 0.22 * peak:
        y1 += 1
    band = y1 - y0 + 1
    pad = int(band * 0.3)
    y0, y1 = max(0, y0 - pad), min(a.shape[0], y1 + 1 + pad)
    if 0.3 * a.shape[0] <= y1 - y0 < 0.85 * a.shape[0] and img.width / (y1 - y0) < 25:
        return img.crop((0, y0, img.width, y1))
    return img


def normalize_line(img):
    """Identisch zu lineTensor() in js/preprocess.js: Graustufen, Perzentil-Kontrast, Tinte=1."""
    a = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    g = 0.3 * a[..., 0] + 0.45 * a[..., 1] + 0.25 * a[..., 2]
    w = max(8, int(round(img.width * H / img.height / 4)) * 4)
    g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, H), Image.BILINEAR), dtype=np.float32) / 255.0
    return norm_gray(g)


def ns(tag):
    return tag.split("}")[-1]


def parse_alto(root):
    """ALTO-XML (z. B. eScriptorium-Export): Zeilenpolygon aus Shape/Polygon, sonst Rechteck; Text aus String/@CONTENT."""
    fn = next((e.text for e in root.iter() if ns(e.tag) == "fileName"), None)
    lines = []
    for tl in root.iter():
        if ns(tl.tag) != "TextLine":
            continue
        poly = next((e for e in tl.iter() if ns(e.tag) == "Polygon" and e.get("POINTS")), None)
        if poly is not None and tl.find("*") is not None and ns(next(iter(tl)).tag) == "Shape":
            v = list(map(float, poly.get("POINTS").replace(",", " ").split()))
            pts = [(int(v[i]), int(v[i + 1])) for i in range(0, len(v) - 1, 2)]
        else:
            x, y, w, h = (int(float(tl.get(k, 0))) for k in ("HPOS", "VPOS", "WIDTH", "HEIGHT"))
            pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        words = [e.get("CONTENT", "") for e in tl if ns(e.tag) == "String"]
        text = " ".join(w for w in words if w)
        if len(pts) >= 3 and text:
            lines.append((pts, text))
    return fn, lines


def parse_page(xml_path):
    root = ET.parse(xml_path).getroot()
    if ns(root.tag).lower() == "alto":
        return parse_alto(root)
    page = next(e for e in root.iter() if ns(e.tag) == "Page")
    img_name = page.get("imageFilename")
    lines = []
    for tl in root.iter():
        if ns(tl.tag) != "TextLine":
            continue
        coords = next((c for c in tl if ns(c.tag) == "Coords"), None)
        if coords is None:
            continue
        if coords.get("points"):
            pts = [tuple(map(int, map(float, p.split(",")))) for p in coords.get("points").split()]
        else:
            pts = [(int(p.get("x")), int(p.get("y"))) for p in coords if ns(p.tag) == "Point"]
        text = None
        for te in tl:
            if ns(te.tag) == "TextEquiv":
                for u in te:
                    if ns(u.tag) == "Unicode":
                        text = u.text
        if pts and text:
            lines.append((pts, text))
    return img_name, lines


def find_image(xml_path, name):
    d = os.path.dirname(xml_path)
    for cand in [os.path.join(d, name), os.path.join(os.path.dirname(d), name), os.path.join(d, "..", "images", name)]:
        if os.path.exists(cand):
            return cand
    same = os.path.splitext(xml_path)[0] + ".jpg"  # z. B. Herrnhuter GT: Bild neben der XML
    if os.path.exists(same):
        return same
    base = os.path.splitext(os.path.basename(name))[0]
    hits = glob.glob(os.path.join(os.path.dirname(d), "**", base + ".*"), recursive=True)
    hits = [h for h in hits if not h.endswith(".xml")]
    return hits[0] if hits else None


def main(src, name):
    os.makedirs(OUT, exist_ok=True)
    xmls = sorted(glob.glob(os.path.join(src, "**", "*.xml"), recursive=True))
    imgs, texts, skipped = [], [], 0
    for i, xp in enumerate(xmls):
        try:
            img_name, lines = parse_page(xp)
        except Exception:
            continue
        if not lines:
            continue
        ip = find_image(xp, img_name or "")
        if not ip:
            skipped += len(lines)
            continue
        page = Image.open(ip)
        page.load()
        if page.mode in ("RGBA", "LA", "P"):  # transparente Ränder (ausgeschnittene Zeilen) auf Weiß legen
            page = page.convert("RGBA")
            bg = Image.new("RGBA", page.size, (255, 255, 255, 255))
            page = Image.alpha_composite(bg, page).convert("RGB")
        for pts, text in lines:
            t = norm_text(text)
            if not t or "\0" in t or len(t) < 2:
                skipped += 1
                continue
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]
            x0, x1, y0, y1 = max(0, min(xs)), min(page.width, max(xs)), max(0, min(ys)), min(page.height, max(ys))
            if x1 - x0 < 20 or y1 - y0 < 8:
                skipped += 1
                continue
            pad = int((y1 - y0) * 0.08)
            crop = page.crop((x0, max(0, y0 - pad), x1, min(page.height, y1 + pad)))
            arr = normalize_line(trim_band(crop))
            if arr.shape[1] // 4 < len(t) + 2 or arr.shape[1] > 1400:
                skipped += 1
                continue
            imgs.append(arr)
            texts.append(t)
        if i % 50 == 0:
            print(f"{i}/{len(xmls)} Seiten, {len(imgs)} Zeilen", flush=True)
    widths = np.array([a.shape[1] for a in imgs])
    flat = np.concatenate([a.ravel() for a in imgs]) if imgs else np.zeros(0, np.uint8)
    np.savez_compressed(os.path.join(OUT, f"{name}.npz"), flat=flat, widths=widths, texts=np.array(texts))
    print(f"fertig: {len(imgs)} Zeilen, {skipped} übersprungen -> real/{name}.npz")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
