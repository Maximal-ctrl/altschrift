"""CRNN (Faltungsnetz + bidirektionales LSTM) mit CTC-Ausgabe.

Aufteilung bewusst in zwei Teile:
  * encoder: Bild -> Merkmalsfolge (T x FEAT). Wird als ONNX exportiert.
  * head:    lineare Schicht FEAT -> Klassen. Wird als JSON exportiert und
             im Browser per CTC-Gradient mit Nutzer-Korrekturen nachtrainiert.
"""
import torch
import torch.nn as nn

FEAT = 256
SIZES = {
    "s": dict(ch=(16, 48, 80, 128), hid=128, layers=2),   # Grundmodell (≈ 5 MB ONNX)
    "l": dict(ch=(32, 64, 128, 192), hid=192, layers=3),  # größeres Netz
}


def block(cin, cout):
    return nn.Sequential(nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True))


class Encoder(nn.Module):
    def __init__(self, height=40, size="s"):
        super().__init__()
        c1, c2, c3, c4 = SIZES[size]["ch"]
        hid, layers = SIZES[size]["hid"], SIZES[size]["layers"]
        self.cnn = nn.Sequential(
            block(1, c1), nn.MaxPool2d(2, 2),            # 20 x W/2
            block(c1, c2), nn.MaxPool2d(2, 2),           # 10 x W/4
            block(c2, c3), block(c3, c3), nn.MaxPool2d((2, 1), (2, 1)),  # 5 x W/4
            block(c3, c4), block(c4, c4),
            nn.Dropout2d(0.1),
        )
        self.proj = nn.Linear(c4 * (height // 8), 2 * hid)
        self.rnn = nn.LSTM(2 * hid, hid, num_layers=layers, bidirectional=True, batch_first=True, dropout=0.2)
        self.drop = nn.Dropout(0.2)

    def forward(self, x):  # x: B x 1 x H x W  (Tinte = 1, Papier = 0)
        f = self.cnn(x)
        b, c, h, w = f.shape
        f = f.permute(0, 3, 1, 2).reshape(b, w, c * h)
        f = torch.relu(self.proj(f))
        f, _ = self.rnn(f)
        return self.drop(f)  # B x T x FEAT


class CRNN(nn.Module):
    def __init__(self, n_classes, height=40, size="s"):
        super().__init__()
        self.size = size
        self.encoder = Encoder(height, size)
        self.head = nn.Linear(2 * SIZES[size]["hid"], n_classes)

    def forward(self, x):
        return self.head(self.encoder(x))  # B x T x C (Index 0 = CTC-Blank)


def load_model(path, n_classes, height=40):
    """Checkpoint laden; die Netzgröße steht im Checkpoint (fehlt sie: Grundmodell „s“)."""
    ck = torch.load(path, map_location="cpu", weights_only=False)
    m = CRNN(n_classes, height, ck.get("size", "s"))
    m.load_state_dict(ck["model"])
    return m, ck
