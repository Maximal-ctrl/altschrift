# Altschrift-KI 📜

**Eine lernende KI, die altdeutsche Schriften liest – Kurrent, Sütterlin und Fraktur – und dabei von jeder deiner Korrekturen dazulernt.**
Läuft komplett im Browser (auch als installierbare App/PWA), deine Dokumente bleiben auf deinem Gerät.

## Was die App kann

| Funktion | Beschreibung |
|---|---|
| ✍ **Handschrift erkennen** | Eigenes neuronales Netz (CRNN + BiLSTM + CTC) für Kurrent/Sütterlin, trainiert auf synthetischen Zeilen **und über 30.000 echten, von Menschen transkribierten Kurrent-Zeilen** (1470–1903). |
| 🖨 **Fraktur-Druck erkennen** | Tesseract 5 mit dem Fraktur-Modell `deu_latf`; die App erkennt automatisch, ob Druck oder Handschrift vorliegt. |
| 🧠 **Lernt von dir** | Korrigiere eine Zeile → ✓ Lernen. Das Netz trainiert sich sofort im Browser nach (CTC-Gradient, Adam, Rehearsal gegen Vergessen), bildet Wortregeln, eine Verwechslungsstatistik und erweitert seinen Wortschatz. Offene Zeilen werden mit dem neuen Wissen sofort neu gelesen. |
| 🛰 **KI-Protokoll** | Zeigt live jeden Schritt: Binarisierung, Schräglage, Zeilenfindung, Lesung je Zeile mit Sicherheit, angewandtes Wissen, Trainingsfortschritt. |
| 📖 **Übertragen** | Buchstabengetreue Transkription, Übertragung in heutige Rechtschreibung (th→t, ß→ss, -iren→-ieren, alte Wörter), Auflösung von Abkürzungen aus Kirchenbüchern & Akten, alte Monatsnamen (7bris, Hornung …). |
| 🌍 **Übersetzen** | Optional mit Claude (eigener API-Schlüssel) in viele Sprachen oder „einfaches Deutsch“. |
| ☁ **Claude Vision** | Optional: Claude liest schwierige Seiten mit deinem gelernten Wissen als Kontext; Hybrid-Modus prüft nur unsichere Zeilen. |
| 🔤 **Schrifttafel & Lese-Training** | Alphabet in Kurrent und Fraktur mit Hinweisen zu typischen Verwechslungen, Quiz zum Selbstlernen. |
| 📄 **PDF & mehrere Seiten** | PDF-Scans (z. B. Archiv-Downloads) öffnen, Seiten blättern, „Alle Seiten lesen“, Gesamtabschrift mit Seitenangaben. |
| 📚 **Transkribierte Seiten lernen** | Bild + PAGE-XML (z. B. aus Transkribus) im Lernspeicher importieren – die KI trainiert sich gezielt auf diese Handschrift. |
| 🗂 **PAGE-XML-Export** | Zeilen mit Koordinaten und Text im Standardformat – weiterverwendbar in Transkribus, eScriptorium, OCR-D. |
| ✂ **Ausschnitt** | Nur den Textbereich lesen (Ränder, Stempel, Fotos weglassen). |
| 📦 **Wissen teilen** | Lernspeicher exportieren/importieren; in `training/corrections/` abgelegt, fließt er beim Weitertrainieren ins Grundmodell ein. |

## Starten

Die App ist eine statische Website – kein Server-Code nötig:

```bash
cd altschrift-ki
python3 -m http.server 8765
# dann http://localhost:8765 öffnen
```

### Auf GitHub veröffentlichen (GitHub Pages)

1. Repository auf GitHub anlegen und diesen Ordner pushen (erledigt: github.com/Maximal-ctrl/altschrift).
2. In den Repository-Einstellungen → *Pages* → *Source: GitHub Actions* wählen.
3. Der Workflow `.github/workflows/pages.yml` veröffentlicht die App automatisch bei jedem Push auf `main`.

## Wie die KI aufgebaut ist

```
Bild ─► Graustufen ─► Sauvola-Binarisierung ─► Schräglage ─► Hintergrund/Ränder entfernen
     ─► Zeilen per Grat-Verfolgung ─► Zeile normieren (40 px hoch)
     ─► CNN (6 Schichten) ─► BiLSTM (2×128) ─► Ausgabekopf (lernbar im Browser) ─► CTC
     ─► Strahlsuche + Wörterbuch-Dekodierung ─► gelernte Wortregeln ─► Text
```

* `js/preprocess.js` – Bildvorverarbeitung, Layout-Analyse, Zeilenfindung
* `js/htr.js` – Netz (ONNX Runtime Web), Dekodierung, Schriftart-Klassifikator
* `js/ctc.js` – CTC-Strahlsuche, CTC-Verlust und -Gradient (für das Lernen im Browser)
* `js/learn.js` – Lernspeicher (IndexedDB), Nachtraining mit Rehearsal, Regeln, Export/Import
* `js/tess.js` – Fraktur-Druck via Tesseract
* `js/claude.js` – optionale Claude-Anbindung
* `js/modernize.js` – historische → heutige Schreibweise
* `training/` – Python-Code für Datenerzeugung, Training und Export

## Weitertrainieren – alles ist im Repository

Im Repository liegt alles, was zum Training nötig ist:

| Was | Wo |
|---|---|
| aktuelles Modell (PyTorch, Startpunkt fürs Weitertrainieren) | `training/checkpoints/model.pt` |
| ≈ 31.500 echte, von Menschen transkribierte Kurrent-Zeilen (aufbereitet, je Datei < 55 MB) | `training/real/*.npz` |
| Textkorpus (Project Gutenberg) + Brief-/Kirchenbuch-Wendungen | `training/corpus/` |
| Schriften für synthetische Zeilen | `fonts/` |
| Testseiten mit Transkription (PAGE-XML) + Test-PDF | `tests/data/` |
| Trainingsprotokolle aller bisherigen Runden | `training/train*.log` |
| deine Korrekturen aus der App (Lernspeicher-Export) | `training/corrections/*.json` |

**Auf dem eigenen Rechner** (ca. 1 Stunde für 4000 Schritte auf einer normalen CPU):

```bash
cd training
pip install -r requirements.txt
./weiter_trainieren.sh                     # oder: STEPS=16000 LR=3e-4 ./weiter_trainieren.sh
```

Das Skript trainiert vom aktuellen Modell weiter, mischt alle Korrekturen aus `training/corrections/` bei,
vergleicht das Ergebnis mit `evaluate.py` auf denselben zurückgehaltenen Prüfzeilen und übernimmt es **nur, wenn es besser ist**
(dann wird es automatisch nach `models/` exportiert – die App nutzt es sofort).

**Ohne eigenen Rechner – direkt auf GitHub:** *Actions → „Modell weitertrainieren“ → Run workflow*.
GitHub trainiert dann (kostenlos für öffentliche Repositories, max. 6 Stunden), speichert ein besseres Modell
automatisch im Repository und veröffentlicht die App neu.

**Korrekturen dauerhaft einfließen lassen:** in der App *Lernspeicher → Exportieren*, die JSON-Datei nach
`training/corrections/` legen, committen, Training starten.

### Von Grund auf neu trainieren

```bash
cd training
python make_lexicon.py                             # Wortschatz für die Dekodierung
python train.py --steps 36000                      # Phase 1: nur synthetische Zeilen
python train.py --init checkpoints/last.pt --real swiss,bozen_train,mkn --steps 27000 --lr 6e-4 --tag p2_   # Phase 2
python evaluate.py checkpoints/p2_best.pt          # Prüfzeilen
python export.py checkpoints/p2_best.pt            # -> models/
```

Neue echte Daten hinzufügen: PAGE-XML + Bilder mit `python prepare_real.py <ordner> <name>` aufbereiten,
mit `python shard_real.py` in Stücke < 50 MB teilen (GitHub-Grenze) und `--real …,<name>` angeben.
Die Rohdaten-Quellen stehen in [DATA.md](DATA.md).

## Tests

```bash
python3 -m http.server 8765 &
node tests/e2e.mjs        # Kurrent-Beispiel: erkennen, korrigieren, lernen
node tests/fraktur.mjs    # Fraktur-Beispiel: Automatik wählt Tesseract
node tests/page.mjs bild.jpg   # beliebige echte Seite
node tests/pagecer.mjs    # Zeichenfehler auf den 8 Testseiten in tests/data/
PAGEDIR=tests/honest node tests/pagecer.mjs   # ehrlicher Test: 10 nie trainierte Bozener Seiten
```

## Messergebnisse (Grundmodell, Dezember 2026)

Zeichenfehlerrate (CER) – je kleiner, desto besser. Zeilenwerte ohne Sprachmodell (reines Netz); das Sprachmodell senkt sie um rund ein Viertel:

| Testmaterial | Fehler |
|---|---|
| Synthetische Kurrent-Zeilen (jetzt mit mehr Schriften, u. a. Sütterlin) | 5,1 % |
| Synthetische Fraktur-Zeilen (Netz) | 2,4 % |
| Echte Kurrent-Zeilen, Herrnhuter Gemein-Nachrichten 1765–1806 (zurückgehaltene Zeilen) | 4,6 % |
| Echte Kurrent-Zeilen, Schweizer Bundesratsprotokolle 1848–1903 (zurückgehaltene Zeilen) | 15,7 % |
| Echte Kurrent-Zeilen, Tübinger Senatsprotokolle 1799–1847 (zurückgehaltene Zeilen) | 23,8 % |
| Echte Kanzleikurrent, Dresdner Hofdiarium 1653–73 (zurückgehaltene Zeilen) | 19,4 % |
| Bairische Kanzleischrift, Formularbuch Friedrichs III., 1480er (zurückgehaltene Zeilen) | 15,3 % |
| Briefe und Tagebücher 1829–1880, Deutsches Textarchiv (zurückgehaltene Zeilen) | 23,6 % |
| Echte frühe Kurrent, Ratsprotokolle Bozen 1470–1805 (Testmenge) | 17,3 % |
| Ganze echte Seiten, 8 Testseiten in `tests/data/` (m1–m5 teils trainiert, daher zu gut) | 6,6 % |
| **Ganze ungesehene Seiten** (10 Bozen + 6 Bayern 1806–1894), inkl. Zeilenfindung und Sprachmodell | **26,2 %** (vorher 42,0 %) |
| Beispielbrief Kurrent / Fraktur-Beispiel (Tesseract) | 0 % / ≈ 0 % |

Zeilenfindung: Seit Dezember 2026 findet ein **gelerntes Netz** (Kraken „blla“, Apache 2.0, als ONNX im Browser) die Grundlinien jeder Zeile,
auch schräg, gebogen oder eng. Jede Zeile wird entlang ihrer Grundlinie begradigt ausgeschnitten. Auf 16 nie gesehenen Seiten sank der Fehler
dadurch von 42 % auf 27 %; das größere Netz (Dezember 2026) senkte ihn weiter auf 26 %. Die alte Zeilenfindung (Projektionsprofil) ist abschaltbar unter „Bildvorbereitung → Gelernter Zeilenfinder“.

Lerneffekt im Browser (gemessen mit `tests/adapt.mjs`): bei einer Handschrift, die das Netz nicht kannte, senkten 10 korrigierte
Zeilen die Fehler auf den übrigen Zeilen derselben Seite von 38 % auf 34 %; bei bereits gut bekannten Schriften ist der Effekt klein.

## Ideen für die Weiterentwicklung

* **Mehr echte Daten:** Der [Bullinger-Datensatz](https://github.com/pstroe/bullinger-htr) (≈ 165.000 Zeilen, 16. Jh., CC BY-SA 4.0) würde frühe Handschriften deutlich verbessern – mehrere GB, daher noch nicht eingebaut.
  Der Basler Datensatz „StABS Ratsbücher“ ist nur nicht-kommerziell lizenziert (CC BY-NC-SA) und wurde bewusst nicht verwendet.
* **Größeres Netz:** Seit Dezember 2026 nutzt die App ein dreimal größeres Netz (≈ 3,9 Mio. Parameter, `train.py --size l`, Modelldatei ≈ 15 MB statt 5 MB). Das kleine Netz (`--size s`) lässt sich weiter trainieren. Ein TrOCR-ähnliches Netz wäre für den Browser zu groß.
* **Zuschnitt des Zeilenfinders:** `training/prepare_bl.py <PAGE-Ordner> <name>` schneidet Trainingszeilen genau wie die App aus (die Modelle p15 und l2 sind damit trainiert). Die so erzeugten `*_bl.npz` (≈ 350 MB) liegen nicht im Repository; sie entstehen aus den in DATA.md genannten Quelldaten.

## Ehrliche Grenzen

Echte Kurrent-Handschriften sind sehr individuell. Das Grundmodell liefert einen Startpunkt; **je mehr Zeilen du korrigierst, desto besser wird die KI für genau deine Dokumente**. Für sehr schwierige Stellen kann zusätzlich Claude Vision genutzt werden.

## Recherche

Was es an Modellen, Daten und Lesehilfen gibt – und was davon eingebaut wurde: [RECHERCHE.md](RECHERCHE.md).

## Lizenzen & Quellen

Siehe [DATA.md](DATA.md). Code: MIT.
