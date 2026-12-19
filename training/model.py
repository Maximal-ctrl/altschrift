"""CRNN (Faltungsnetz + bidirektionales LSTM) mit CTC-Ausgabe.

Aufteilung bewusst in zwei Teile:
  * encoder: Bild -> Merkmalsfolge (T x FEAT). Wird als ONNX exportiert.
  * head:    lineare Schicht FEAT -> Klassen. Wird als JSON exportiert und
             im Browser per CTC-Gradient mit Nutzer-Korrekturen nachtrainiert.
"""
import torch
import torch.nn as nn

FEAT = 256


def block(cin, cout):
    return nn.Sequential(nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True))


class Encoder(nn.Module):
    def __init__(self, height=40):
        super().__init__()
        self.cnn = nn.Sequential(
            block(1, 16), nn.MaxPool2d(2, 2),            # 20 x W/2
            block(16, 48), nn.MaxPool2d(2, 2),           # 10 x W/4
            block(48, 80), block(80, 80), nn.MaxPool2d((2, 1), (2, 1)),  # 5 x W/4
            block(80, 128), block(128, 128),
            nn.Dropout2d(0.1),
        )
        self.proj = nn.Linear(128 * (height // 8), 256)
        self.rnn = nn.LSTM(256, FEAT // 2, num_layers=2, bidirectional=True, batch_first=True, dropout=0.2)
        self.drop = nn.Dropout(0.2)

    def forward(self, x):  # x: B x 1 x H x W  (Tinte = 1, Papier = 0)
        f = self.cnn(x)
        b, c, h, w = f.shape
        f = f.permute(0, 3, 1, 2).reshape(b, w, c * h)
        f = torch.relu(self.proj(f))
        f, _ = self.rnn(f)
        return self.drop(f)  # B x T x FEAT


class CRNN(nn.Module):
    def __init__(self, n_classes, height=40):
        super().__init__()
        self.encoder = Encoder(height)
        self.head = nn.Linear(FEAT, n_classes)

    def forward(self, x):
        return self.head(self.encoder(x))  # B x T x C (Index 0 = CTC-Blank)
