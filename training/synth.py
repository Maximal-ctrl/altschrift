"""Synthetische Trainingszeilen in Kurrent- und Fraktur-Optik.

Rendert zufällige deutsche Textzeilen mit freien (OFL) Schriften und
verzerrt sie (Neigung, Wellen, Tintenstärke, Papier, Unschärfe, Rauschen),
damit das Netz robust gegenüber echten Scans wird.
Label = moderne Schreibweise (ſ -> s), Bild = historische Glyphen.
"""
import glob
import os
import random
import re

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
H = 40  # Zeilenhöhe des Netzes

CHARSET = (
    " abcdefghijklmnopqrstuvwxyz"
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    "äöüÄÖÜß0123456789"
    ".,;:!?-'\"()/&"
)

FONTS = [
    # (Datei, Stil, Gewicht beim Ziehen)
    ("Ottilie-Kurrent.ttf", "kurrent", 0.34),
    ("GreifswalderDeutscheSchrift.ttf", "kurrent", 0.14),
    ("WiegelKurrent.ttf", "kurrent", 0.12),
    ("VolkRedis.ttf", "kurrent", 0.10),          # Sütterlin-Schulschrift
    ("GruenewaldVA.ttf", "kurrent", 0.04),       # lateinische Schreibschrift (Namen, Orte, Fremdwörter)
    ("UnifrakturMaguntia.ttf", "fraktur", 0.10),
    ("UnifrakturCook.ttf", "fraktur", 0.07),
    ("GrenzeGotisch.ttf", "fraktur", 0.05),
    ("PirataOne.ttf", "fraktur", 0.04),
]

_NORMALIZE = {
    "„": '"', "“": '"', "”": '"', "»": '"', "«": '"', "‚": "'", "‘": "'", "’": "'",
    "–": "-", "—": "-", "ſ": "s", "é": "e", "è": "e", "à": "a", "ê": "e", "ç": "c",
    "\t": " ", "_": " ", "*": " ", "[": "(", "]": ")", "‹": "'", "›": "'", "…": "...",
}


def normalize(text):
    out = []
    for ch in text:
        ch = _NORMALIZE.get(ch, ch)
        out.append(ch if ch in CHARSET else ("" if ord(ch) > 127 else " ") if len(ch) == 1 else ch)
    return re.sub(r"\s+", " ", "".join(out)).strip()


def load_corpus():
    lines = []
    for path in sorted(glob.glob(os.path.join(HERE, "corpus", "*.txt"))):
        txt = open(path, encoding="utf-8", errors="ignore").read()
        a = txt.find("*** START")
        b = txt.find("*** END")
        if a >= 0:
            txt = txt[txt.find("\n", a) + 1: b if b > 0 else None]
        for para in re.split(r"\n\s*\n", txt):
            p = normalize(para.replace("\n", " "))
            if len(p) > 3 and sum(c.isalpha() for c in p) > 0.6 * len(p):
                lines.append(p)
    words = " ".join(lines).split(" ")
    return words


def long_s(text):
    """Setzt das lange ſ nach der Grundregel: rundes s nur am Wortende."""
    out = []
    for i, ch in enumerate(text):
        if ch == "s":
            nxt = text[i + 1] if i + 1 < len(text) else " "
            out.append("s" if not nxt.isalpha() else "ſ")
        else:
            out.append(ch)
    return "".join(out)


def norm_gray(g):
    """Wie lineTensor() in js/preprocess.js: Perzentil-Kontrast, Tinte=1, Papier≈0.12. g: Graustufen 0..1."""
    s = np.sort(g.ravel())
    ink, paper = s[int(len(s) * 0.03)], s[int(len(s) * 0.7)]
    span = max(0.08, paper - ink)
    return (np.clip(0.12 + 0.83 * (paper - g) / span, 0, 1) * 255).astype(np.uint8)


def to_input(img_u8):
    """Synthetisches Zeilenbild (dunkle Tinte auf hellem Papier) -> Netzeingabe (uint8, Tinte hoch)."""
    return norm_gray(img_u8.astype(np.float32) / 255.0)


class Synth:
    def __init__(self, seed=None):
        self.rng = random.Random(seed)
        self.words = load_corpus()
        self.fonts = []
        for fn, style, w in FONTS:
            path = os.path.join(ROOT, "fonts", fn)
            cmap = TTFont(path).getBestCmap()
            self.fonts.append((path, style, w, set(map(chr, cmap))))
        self._font_cache = {}

    def text(self):
        r = self.rng
        mode = r.random()
        if mode < 0.08:  # Datumsangaben / Zahlen
            months = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember".split()
            return r.choice([
                f"den {r.randint(1, 31)}. {r.choice(months)} {r.randint(1700, 1945)}",
                f"{r.randint(1, 31)}.{r.randint(1, 12)}.{r.randint(1800, 1945)}",
                f"Nr. {r.randint(1, 999)}", f"am {r.randint(1, 31)}ten {r.choice(months)}",
            ])
        n = r.randint(1, 7)
        i = r.randint(0, len(self.words) - n - 1)
        t = " ".join(self.words[i:i + n])
        if len(t) > 42:
            t = t[:42].rsplit(" ", 1)[0] or t[:42]
        return t.strip() or "und"

    def _font(self, path, size):
        key = (path, size)
        if key not in self._font_cache:
            self._font_cache[key] = ImageFont.truetype(path, size)
        return self._font_cache[key]

    def sample(self, force_style=None):
        r = self.rng
        while True:
            fonts = [f for f in self.fonts if force_style is None or f[1] == force_style]
            path, style, _, chars = r.choices(fonts, weights=[f[2] for f in fonts])[0]
            label = self.text()
            render = long_s(label) if r.random() < 0.9 else label
            render = "".join(c if c in chars else ("s" if c == "ſ" else c) for c in render)
            if all(c in chars or c == " " for c in render):
                break
        img = self.render(render, path, style)
        return img, label, style

    def render(self, text, path, style):
        r = self.rng
        size = r.randint(44, 64)
        font = self._font(path, size)
        stroke = r.choice([0, 0, 0, 1]) if style == "kurrent" else 0
        thin = "Wiegel" in path  # Haarstrich-Schrift: braucht Mindeststrichstärke
        if thin:
            stroke = r.choice([1, 1, 2])
        l, t, rr, b = font.getbbox(text, stroke_width=stroke)
        w, h = rr - l + 40, b - t + 40
        ink = r.randint(0, 90)
        if style == "kurrent" and r.random() < 0.5:
            im = self._render_jitter(text, path, size, ink, stroke)
        else:
            im = Image.new("L", (w, h), 255)
            d = ImageDraw.Draw(im)
            d.text((20 - l, 20 - t), text, font=font, fill=ink, stroke_width=stroke, stroke_fill=ink)
        arr = np.asarray(im).astype(np.float32) / 255.0

        # Neigung (Kurrent ist meist rechtsgeneigt, Sütterlin eher steil)
        shear = r.uniform(-0.35, 0.25) if style == "kurrent" else r.uniform(-0.12, 0.12)
        arr = self._shear(arr, shear)
        # leichte Wellen der Grundlinie + Gummiband-Verzerrung
        if r.random() < 0.7:
            arr = self._wave(arr)
        if r.random() < 0.5:
            arr = self._elastic(arr)
        # Strichstärke variieren
        pil = Image.fromarray((arr * 255).astype(np.uint8))
        k = r.random()
        if k < 0.2:
            pil = pil.filter(ImageFilter.MinFilter(3))  # dicker
        elif k < 0.35 and not thin:
            pil = pil.filter(ImageFilter.MaxFilter(3))  # dünner
        pil = pil.rotate(r.uniform(-2.5, 2.5), resample=Image.BILINEAR, expand=True, fillcolor=255)
        arr = np.asarray(pil).astype(np.float32) / 255.0
        arr = self._crop(arr)
        arr = self._paper(arr)
        return self._to_height(arr)

    def _render_jitter(self, text, path, size, ink, stroke):
        """Zeichenweise mit leicht schwankender Größe, Grundlinie und Abstand – wie echte Handschrift."""
        r = self.rng
        sizes = [max(20, int(size * r.uniform(0.93, 1.07))) for _ in text]
        W = int(sum(self._font(path, sz).getlength(c) for c, sz in zip(text, sizes)) + 60 + 3 * len(text))
        Hh = int(size * 2.2)
        im = Image.new("L", (W, Hh), 255)
        d = ImageDraw.Draw(im)
        x = 20.0
        base = int(size * 1.4)
        for c, sz in zip(text, sizes):
            f = self._font(path, sz)
            d.text((x, base + r.uniform(-1.5, 1.5)), c, font=f, fill=ink, anchor="ls", stroke_width=stroke, stroke_fill=ink)
            x += f.getlength(c) + r.uniform(-1.2, 1.8)
        return im

    def _elastic(self, a):
        """Glatte, zufällige Verformung (elastische Verzerrung)."""
        r = self.rng
        h, w = a.shape
        gh, gw = max(2, h // 24), max(2, w // 24)
        amp = r.uniform(1.0, 3.0)
        dx = np.asarray(Image.fromarray(np.random.randn(gh, gw).astype(np.float32)).resize((w, h), Image.BICUBIC)) * amp
        dy = np.asarray(Image.fromarray(np.random.randn(gh, gw).astype(np.float32)).resize((w, h), Image.BICUBIC)) * amp
        yy, xx = np.mgrid[0:h, 0:w]
        sx = np.clip(np.round(xx + dx).astype(int), 0, w - 1)
        sy = np.clip(np.round(yy + dy).astype(int), 0, h - 1)
        return a[sy, sx]

    def _shear(self, a, s):
        h, w = a.shape
        pad = int(abs(s) * h) + 2
        out = np.ones((h, w + pad), np.float32)
        for y in range(h):
            off = int(round((h - y) * s)) + (pad if s < 0 else 0)
            off = min(max(off, 0), pad)
            out[y, off:off + w] = a[y]
        return out

    def _wave(self, a):
        r = self.rng
        h, w = a.shape
        amp = r.uniform(0.5, 3.0)
        per = r.uniform(80, 400)
        ph = r.uniform(0, 6.28)
        out = np.ones_like(a)
        for x in range(w):
            dy = int(round(amp * np.sin(x / per * 6.28 + ph)))
            if dy > 0:
                out[dy:, x] = a[:-dy, x]
            elif dy < 0:
                out[:dy, x] = a[-dy:, x]
            else:
                out[:, x] = a[:, x]
        return out

    def _crop(self, a):
        mask = a < 0.6
        ys, xs = np.where(mask)
        if len(ys) == 0:
            return a
        r = self.rng
        y0 = max(ys.min() - r.randint(1, 8), 0)
        y1 = min(ys.max() + r.randint(1, 8), a.shape[0])
        x0 = max(xs.min() - r.randint(2, 14), 0)
        x1 = min(xs.max() + r.randint(2, 14), a.shape[1])
        return a[y0:y1, x0:x1]

    def _paper(self, a):
        r = self.rng
        h, w = a.shape
        bg = r.uniform(0.62, 0.98)
        grad = np.linspace(r.uniform(-0.08, 0.08), r.uniform(-0.08, 0.08), w)[None, :]
        noise = np.asarray(
            Image.fromarray((np.random.rand(max(h // 4, 1), max(w // 4, 1)) * 255).astype(np.uint8))
            .resize((w, h), Image.BILINEAR)
        ).astype(np.float32) / 255.0
        paper = np.clip(bg + grad + (noise - 0.5) * r.uniform(0, 0.15), 0, 1)
        out = paper * a  # Tinte dunkelt Papier ab
        if r.random() < 0.15:  # durchscheinende Rückseite / Flecken
            ghost = np.roll(np.fliplr(a), r.randint(-20, 20), axis=1)
            out = out * (1 - (1 - ghost) * r.uniform(0.05, 0.2))
        if r.random() < 0.15:  # Linienpapier
            y = r.randint(int(h * 0.6), h - 1)
            out[y:y + 1, :] *= r.uniform(0.6, 0.9)
        out += np.random.randn(h, w).astype(np.float32) * r.uniform(0, 0.06)
        out = np.clip(out, 0, 1)
        if r.random() < 0.5:
            pil = Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r.uniform(0.3, 1.3)))
            out = np.asarray(pil).astype(np.float32) / 255.0
        return out

    def _to_height(self, a):
        h, w = a.shape
        nw = max(int(round(w * H / h * self.rng.uniform(0.85, 1.15))), 8)
        pil = Image.fromarray((a * 255).astype(np.uint8)).resize((nw, H), Image.BILINEAR)
        return np.asarray(pil)


if __name__ == "__main__":
    s = Synth(1)
    print("Wörter im Korpus:", len(s.words))
    rows = []
    for i in range(12):
        img, label, style = s.sample()
        print(style, "|", label)
        rows.append(img)
    W = max(r.shape[1] for r in rows)
    sheet = np.full((H * len(rows), W), 255, np.uint8)
    for i, r in enumerate(rows):
        sheet[i * H:(i + 1) * H, : r.shape[1]] = r
    Image.fromarray(sheet).save(os.path.join(HERE, "sample_sheet.png"))
