"""Exportiert ein Checkpoint für die Web-App.

  models/encoder.onnx  – Bild (1x1x40xW) -> Merkmale (1xTx256)
  models/head.json     – Klassen, Gewichte des Ausgabekopfs (lernbar im Browser),
                         Schriftart-Klassifikator (Kurrent vs. Fraktur)

Aufruf: python export.py [checkpoints/best.pt]
"""
import base64
import json
import os
import sys

import numpy as np
import torch

from model import CRNN
from synth import H, Synth, to_input
from train import CLASSES

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "models")


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a, dtype=np.float32).tobytes()).decode()


def style_classifier(model, n=300):
    """Logistische Regression auf gemittelten Encoder-Merkmalen."""
    s = Synth(99)
    X, y = [], []
    with torch.no_grad():
        for style, lab in (("kurrent", 0), ("fraktur", 1)):
            for _ in range(n):
                img, _, _ = s.sample(force_style=style)
                x = torch.from_numpy(to_input(img).astype(np.float32) / 255.0)[None, None]
                f = model.encoder(x)[0].mean(0).numpy()
                X.append(f)
                y.append(lab)
    X, y = np.array(X), np.array(y, dtype=np.float32)
    mu, sd = X.mean(0), X.std(0) + 1e-6
    Xn = (X - mu) / sd
    w, b = np.zeros(X.shape[1]), 0.0
    for _ in range(3000):
        p = 1 / (1 + np.exp(-np.clip(Xn @ w + b, -30, 30)))
        g = p - y
        w -= 0.3 * (Xn.T @ g / len(y) + 1e-2 * w)
        b -= 0.3 * g.mean()
    # Normierung in die Gewichte falten
    w, b = w / sd, b - float((w * mu / sd).sum())
    acc = (((X @ w + b) > 0) == (y > 0.5)).mean()
    print(f"Schriftart-Klassifikator: Trainingsgenauigkeit {acc:.1%}")
    return w, b, float(acc)


def anchor_set(model, n=48):
    """Kleine Wiederholungsmenge (Rehearsal): Merkmale + Text synthetischer Zeilen.
    Der Browser trainiert damit gegen das Vergessen, wenn er aus Korrekturen lernt."""
    s = Synth(2024)
    out = []
    with torch.no_grad():
        for i in range(n):
            img, label, style = s.sample(force_style="kurrent" if i % 3 else "fraktur")
            x = torch.from_numpy(to_input(img).astype(np.float32) / 255.0)[None, None]
            f = model.encoder(x)[0].numpy()
            q = np.clip(np.round(f * 127), -127, 127).astype(np.int8)
            out.append({"text": label, "style": style, "T": int(f.shape[0]), "q": base64.b64encode(q.tobytes()).decode()})
        # Echte Handschriftzeilen, damit das Nachlernen im Browser echte Schrift nicht verlernt
        rng = np.random.default_rng(7)
        for name, k in [("mkn", 10), ("swiss", 8), ("bozen_val", 6)]:
            fp = os.path.join(HERE, "real", f"{name}.npz")
            if not os.path.exists(fp):
                continue
            d = np.load(fp, allow_pickle=True)
            w = d["widths"]; off = np.concatenate([[0], np.cumsum(w * H)])
            for i in rng.choice(len(w), k, replace=False):
                if w[i] > 900:
                    continue
                a = d["flat"][off[i]:off[i + 1]].reshape(H, w[i])
                x = torch.from_numpy(a.astype(np.float32) / 255.0)[None, None]
                f = model.encoder(x)[0].numpy()
                q = np.clip(np.round(f * 127), -127, 127).astype(np.int8)
                out.append({"text": str(d["texts"][i]), "style": "kurrent", "T": int(f.shape[0]), "q": base64.b64encode(q.tobytes()).decode()})
    return out


def main():
    torch.set_num_threads(1)
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "checkpoints", "best.pt")
    ck = torch.load(path, map_location="cpu", weights_only=False)
    model = CRNN(len(CLASSES), H)
    model.load_state_dict(ck["model"])
    model.eval()
    os.makedirs(OUT, exist_ok=True)

    dummy = torch.rand(1, 1, H, 200)
    torch.onnx.export(
        model.encoder, dummy, os.path.join(OUT, "encoder.onnx"),
        input_names=["image"], output_names=["features"],
        dynamic_axes={"image": {3: "width"}, "features": {1: "frames"}},
        opset_version=17, dynamo=False,
    )
    print('ONNX exportiert, trainiere Schriftart-Klassifikator …', flush=True)
    sw, sb, sacc = style_classifier(model)
    head = {
        "version": f"step{ck['step']}",
        "classes": CLASSES,
        "dim": model.head.in_features,
        "height": H,
        "stride": 4,
        "W": b64(model.head.weight.detach().numpy()),
        "b": b64(model.head.bias.detach().numpy()),
        "styleW": b64(sw),
        "styleB": float(sb),
        "val": ck.get("val", {}),
        "styleAcc": sacc,
    }
    json.dump(head, open(os.path.join(OUT, "head.json"), "w"))
    json.dump({"version": head["version"], "dim": head["dim"], "lines": anchor_set(model)},
              open(os.path.join(OUT, "anchor.json"), "w"), ensure_ascii=False)
    print("exportiert:", head["version"], head["val"])

    # Gegenprobe mit onnxruntime, falls installiert
    try:
        import onnxruntime as ort
        sess = ort.InferenceSession(os.path.join(OUT, "encoder.onnx"))
        x = torch.rand(1, 1, H, 333)
        a = sess.run(None, {"image": x.numpy()})[0]
        b = model.encoder(x).detach().numpy()
        print("ONNX-Abweichung:", float(np.abs(a - b).max()))
    except ImportError:
        pass


if __name__ == "__main__":
    main()
