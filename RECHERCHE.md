# Recherche: altdeutsche Schriften, Lesehilfen und vorhandene KI-Modelle

Stand: Dezember 2026. Ergebnisse einer Internet-Recherche – und was davon in Altschrift-KI eingebaut wurde.

## 1. Die Schriften

| Schrift | Zeit | Kennzeichen |
|---|---|---|
| **Kurrent** (Deutsche Schreibschrift) | ca. 1500–1941 | spitzwinklige, stark geneigte Schreibschrift; regional und je Schreiber sehr verschieden; im 16.–17. Jh. als *Kanzleikurrent* mit vielen Schnörkeln |
| **Sütterlin** | 1915–1941 (Schulschrift) | von Ludwig Sütterlin vereinfachte, senkrechte Form der Kurrent; runder und gleichmäßiger |
| **Fraktur** und andere gebrochene Druckschriften (Schwabacher, Textura) | ca. 1500–1941 | Druckschrift; langes ſ, Ligaturen (ch, ck, tz, ß) |

1941 verbot der „Normalschrifterlass“ die gebrochenen Schriften; seitdem wird lateinisch geschrieben.
Darum können heute nur noch wenige Menschen Briefe, Kirchenbücher und Akten vor 1941 lesen.

## 2. Wie Menschen Kurrent lesen lernen – und was die App daraus macht

Tipps aus Leitfäden von Archiven und Universitäten (Staatsarchiv Bremen, Uni Bern, Uni Mainz, Wikibooks „Sütterlinschrift“):

* **Buchstabieren statt raten**: bekannte Buchstaben zuerst, unsichere offen lassen und später aus anderen Stellen derselben Hand erschließen.
  → Die App markiert unsichere Zeichen farbig und lernt aus jeder korrigierten Zeile das „Alphabet“ genau dieses Schreibers.
* **Typische Verwechslungen**: e sieht aus wie lateinisches n, n wie u (der **u-Bogen** unterscheidet sie), r ähnelt e/n/v, ſ ähnelt h und f.
  → Schrifttafel mit Verwechslungs-Hinweisen und Lese-Training (Reiter *Schrifttafel*).
* **Im Zusammenhang lesen**: erst die ganze Seite überfliegen, häufige Wörter und Namen suchen.
  → **Neu: Zeichen-Sprachmodell** (siehe 5.) – die KI liest jetzt ebenfalls „im Zusammenhang“.
* **Datumsangaben**: Kirchenbücher datieren nach Sonntagen des Kirchenjahres und Heiligentagen
  („Dom. Oculi 1789“, „3. p. Trin.“, „Martini“), Monate oft lateinisch abgekürzt (7bris = September, 8bris = Oktober, 9bris = November, Xbris = Dezember).
  Protestantische Gebiete rechneten bis 1700 noch julianisch (alter Stil).
  → **Neu: Datumshelfer** (siehe 5.).

## 3. Vorhandene KI-Modelle (Auswahl)

| Modell | Art | Genauigkeit (laut Anbieter) | Hinweis |
|---|---|---|---|
| Transkribus „German Kurrent and Sütterlin 17th–20th c.“ | PyLaia, Cloud | ≈ 5,4 % CER | kostenpflichtig ab gewisser Menge, Daten in der Cloud |
| Transkribus „German Handwriting M1“ | Cloud | ≈ 4,7 % CER | wie oben |
| dh-unibe/trocr-kurrent (Uni Bern) | TrOCR, ~293.000 Zeilen 19. Jh. | ≈ 2,7 % CER | sehr genau, aber ≈ 1,3 GB – zu groß für den Browser |
| dh-unibe/trocr-kurrent-XVI-XVII | TrOCR, 16.–18. Jh. | – | wie oben |
| naeyn/de-htr-web-v2 | 10 MB ONNX im Browser | ≈ 8 % CER | nur **moderne** Handschrift, Kurrent/Sütterlin ausdrücklich nicht |
| Tesseract `deu_latf` | Druckschrift | gut bei sauberem Fraktur-Druck | in der App für Fraktur eingebaut |

**Einordnung von Altschrift-KI:** Das eigene Netz ist klein (≈ 5 MB), läuft vollständig offline im Browser und lernt
aus Korrekturen nach. Auf echten zurückgehaltenen Zeilen liegt es bei 2–4 % (Herrnhuter Kurrent) bis ≈ 15 % (Schweizer
Protokolle, frühe Bozener Hände) – mit Sprachmodell deutlich darunter (siehe 5.). Die großen Cloud-/Transformer-Modelle sind
genauer, aber nicht lokal, nicht lernend oder nicht frei.

## 4. Frei nutzbare Trainingsdaten

| Datensatz | Umfang | Lizenz | Status |
|---|---|---|---|
| Schweizer Bundesratsprotokolle 1848–1903 (Hodel et al.) | ≈ 2.700 Zeilen | CC BY 4.0 | im Training |
| Ratsprotokolle Bozen 1470–1805 (READ/ICFHR 2016) | ≈ 9.300 Zeilen | CC BY 4.0 | im Training |
| Herrnhuter Gemein-Nachrichten 1765–1806 (mkn-kurrent-gt) | ≈ 19.400 Zeilen | CC BY-SA 4.0 / PD | im Training |
| **Tübinger Senatsprotokolle 1799–1847** (UB Tübingen, github.com/ubtue/Ground-Truth) | **≈ 7.250 Zeilen** | **CC0** | **neu im Training** |
| **Dresdner Hofdiarium 1653–56 und 1673** (Zenodo 15303398, 15303243) | **≈ 620 Zeilen** | **CC BY 4.0** | **neu im Training** |
| Kurrent 19. Jh. (Zenodo 17252677, 9.317 Zeilen) | 7,7 GB Download | CC BY 4.0 | überwiegend dieselben Senatsprotokolle – nicht zusätzlich geladen |
| Bullinger-Briefwechsel 1523–1575 | ≈ 165.000 Zeilen | CC BY-SA 4.0 | mehrere GB; Kandidat für später |
| Königsfelden 1308–1662 | ≈ 60.000 Zeilen | CC BY 4.0 | spätmittelalterlich, Kandidat für später |
| ScaDS.AI German Handwriting (moderne Schrift) | ≈ 5.800 Zeilen | CC BY 4.0 | nicht Kurrent – nicht verwendet |
| StABS Ratsbücher, Dresdner Hofdiarium 1665 | – | CC BY-NC-SA | nicht-kommerziell – bewusst nicht verwendet |
| Tagebücher Edwin Hennig (UB Tübingen) | ≈ 400 Seiten | keine Lizenzangabe, Autor † 1977 | rechtlich unklar – nicht verwendet |

## 5. Was daraus in die App eingebaut wurde

1. **Mehr echte Handschrift**: ≈ 7.900 neue Zeilen (Senatsprotokolle, Hofdiarium) → Trainingsrunden p9–p11.
   `training/prepare_real.py` liest jetzt auch **ALTO-XML** (Export aus eScriptorium/Kraken), nicht nur PAGE-XML.
2. **Zeichen-Sprachmodell** (`training/charlm.py` → `models/charlm.json`, `js/charlm.js`): 6-Gramm-Modell aus
   historischen Transkriptionen und dem Textkorpus, in der Strahlsuche mit dem Netz kombiniert.
   Gemessen auf zurückgehaltenen Zeilen: Schweizer Protokolle 15,7 → 11,4 %, Herrnhuter 3,7 → 2,1 %, Bozen 11,1 → 9,0 %;
   auf ganzen Testseiten 16,7 → 15,1 % (Testseiten-Texte sind dabei aus dem Sprachmodell ausgeschlossen).
3. **Datumshelfer** (`js/kalender.js`): rechnet Sonntage des Kirchenjahres (Septuagesimae … Trinitatis + n, Advent),
   bewegliche Feste und ≈ 50 Heiligentage für jedes Jahr in ein heutiges Datum mit Wochentag um – mit Hinweis auf den
   alten (julianischen) Stil vor 1700. Automatisch im Reiter *Heutiges Deutsch* und als Rechner in der Schrifttafel.
4. **Stärkere Daten-Variation im Training** (Schräglage, Strichdicke, Verschiebung) für robustere Erkennung echter Seiten.

## Quellen

* Transkribus-Modelle: [German Kurrent and Sütterlin 17th–20th c.](https://www.transkribus.org/models/german-kurrent-and-sutterlin-17th-20th-century), [German Handwriting M1](https://www.transkribus.org/models/transkribus-german-handwriting-m1), [Kurrent-Transkription](https://readcoop.eu/kurrent-transcription)
* Uni Bern: [trocr-kurrent](https://huggingface.co/dh-unibe/trocr-kurrent), [trocr-kurrent-XVI-XVII](https://huggingface.co/dh-unibe/trocr-kurrent-XVI-XVII); Hodel et al. 2021, [doi:10.5334/johd.46](https://doi.org/10.5334/johd.46)
* [DE·HTR v2 (Browser, moderne Handschrift)](https://huggingface.co/naeyn/de-htr-web-v2)
* Daten: [UB Tübingen Ground-Truth](https://github.com/ubtue/Ground-Truth), [Zenodo 15303243](https://zenodo.org/records/15303243), [Zenodo 15303398](https://zenodo.org/records/15303398), [Zenodo 17252677](https://zenodo.org/records/17252677), [Zenodo 18301532 (ScaDS.AI)](https://zenodo.org/records/18301532), [HTR-United-Katalog](https://htr-united.github.io/catalog.html), [Bullinger HTR](https://github.com/pstroe/bullinger-htr)
* Lesehilfen: [GenWiki – Lesen von Kirchenbuchdaten](https://wiki.genealogy.net/Lesen_von_Kirchenbuchdaten), [Staatsarchiv Bremen – Leitfaden Paläographie](https://www.staatsarchiv.bremen.de/sixcms/media.php/13/StAB_Leitfaden%2BPal%25C3%25A4ographie_2026-07-31.pdf), [Wikibooks Sütterlinschrift](https://de.wikibooks.org/wiki/S%C3%BCtterlinschrift), [BYU Script Tutorial – Abkürzungen](https://script.byu.edu/german-handwriting/tools/symbols-and-abbreviations), [BYU – Festtage](https://script.byu.edu/german-handwriting/tools/genealogical-vocabulary/feast-days)
* Kirchenjahr/Ostern: [Feast days dependent on Easter (Uni Utrecht)](https://webspace.science.uu.nl/~gent0113/easter/easter_text2b.htm), [Wikibooks – Osterdatum](https://de.wikibooks.org/wiki/Quadriviale_Kuriosit%C3%A4ten/_Osterdatum)

## 6. Zweite Recherche-Runde

**Schriften für synthetische Zeilen.** Bei Peter Wiegel gibt es drei weitere Schriften unter der SIL Open Font License:
*Wiegel Kurrent* (Kurrent mit feinen Haarstrichen), *Volk Redis* (Sütterlin-Schulschrift) und *Gruenewald VA* (lateinische
Schreibschrift). Alle drei sind jetzt im Training. Volk Redis zeigt außerdem die neue **Sütterlin-Schrifttafel** in der App.
Für Wiegel Kurrent braucht der Zeilengenerator eine Mindeststrichstärke, sonst verschwinden die Haarstriche.

**Glossar alter Wörter** (`js/glossar.js`): ≈ 70 Begriffe aus Kirchenbüchern und Akten mit kurzer Erklärung im Reiter
*Heutiges Deutsch*. Dazu gehören Berufe (Büttner, Hafner, Bader …), ländliche Stände (Häusler, Kossat, Söldner, Inwohner),
Verwandtschaft (Eidam, Schnur, Gevatter, Muhme) und Todesursachen (Schwindsucht, Gichter, Stickhusten, Nervenfieber).
Außerdem Münzen und Maße (Gulden = 60 Kreuzer; Taler = 24 gute bzw. 30 Silbergroschen; Elle, Scheffel, Tagwerk, Lot …).
Maße und Münzen schwankten stark nach Land und Zeit, deshalb nennt das Glossar Größenordnungen statt scheinbar genauer Werte.

**Zeilenfindung.** Laut Literatur sind Seam Carving und A*-Pfadsuche bei alten Handschriften besser als reine Projektionsprofile.
Am besten wirkt es, die Trennlinien auf den Bereich zwischen zwei Zeilen zu begrenzen. Getestet habe ich eine verwandte Idee:
Jeder Tintenbestandteil wird seiner nächsten Zeile zugeordnet, und Ober- und Unterlängen der Nachbarzeilen werden weiß übermalt.
**Ergebnis: schlechter** (14,6 → 16,0 %). Das Netz hat mit solchen Nachbar-Fragmenten trainiert und kommt mit ihnen besser zurecht.
Die Option bleibt deshalb aus (`SEG.maskNeighbors` in `js/preprocess.js`). Sinnvoll wäre sie erst, wenn auch die Trainingszeilen so ausgeschnitten werden.

**Feinabstimmung.** Die Gewichte des Sprachmodells (α 0,4 / β 1,2) bleiben die besten der getesteten Varianten.
Das Wörterbuch hilft zusätzlich noch leicht (ganze Seiten 14,8 % ohne, 14,6 % mit).
Mit Sprachmodell liegt das Modell p11 auf zurückgehaltenen Zeilen bei: Herrnhuter 1,9 % · Bozen 9,1 % · Schweizer Protokolle 11,3 % ·
Dresdner Hofdiarium 14,1 % · Tübinger Senatsprotokolle 22,1 %.

Quellen: [Wiegel Kurrent](https://www.fontspace.com/wiegel-kurrent-font-f7856), [1001fonts – Sütterlin](https://www.1001fonts.com/suetterlin-fonts.html),
[Roland zu Dortmund – Historische Berufe](https://tng.rolandgen.de/documents/RzD-Forschungshilfen%20Heft%2015%20-%20Historische%20Berufe%20und%20Berufsbezeichnungen.pdf),
[Bayerische Hofformen](https://sites.google.com/site/auswanderer20/types-of-farms-in-germany), [Alte Maße (Wikipedia)](https://www.Wikipedia.org/wiki/German_unit),
[Alte Maße Preußen](https://de-academic.com/dic.nsf/dewiki/62840), [Kreuzer](https://en.wikipedia.org/wiki/Kreuzer), [Süddeutscher Gulden](https://Www.wikipedia.org/wiki/South_German_gulden),
[Survey Zeilensegmentierung](https://arxiv.org/pdf/0704.1267), [Labeling, Cutting, Grouping](https://arxiv.org/pdf/1906.11894), [EPFL Text Line Extraction](https://www.epfl.ch/labs/ivrl/research/handwriting-recognition/text-line-extraction)

**Neue echte Trainingsdaten (Runde 2).**
- *Formularbuch Friedrichs III.* (Regesta Imperii/BBAW, 1480er, CC BY 4.0): 1.969 Zeilen bairische Kanzleischrift.
  Die diplomatische Umschrift wird vereinfacht (ſ→s, ꝛ→r, ʒ→z; Kürzungsstriche und `*` fallen weg; Zeilen mit `#` = unlesbar werden verworfen).
- *Kurrent 19. Jh.* ([Zenodo 17252677](https://zenodo.org/records/17252677)): nur die Teile aus dem Deutschen Textarchiv (CC BY 4.0).
  Das sind 671 Zeilen aus Hufelands Humboldt-Mitschrift 1829, Erbkams Reisetagebuch 1842, Auerbachs Briefen 1869/1880 und Libelt, also vier verschiedene private Hände.
  Das Archiv ist 7,7 GB groß. Per HTTP-Range-Anfragen (ZIP-Inhaltsverzeichnis lesen, nur gewünschte Einträge holen) wurden nur ≈ 160 MB geladen.
  Die bayerischen Teile (Transkriptionen CC BY-NC-SA) wurden bewusst ausgelassen.
- HTR-United-Katalog durchgesehen. *Bullinger* (165.000 Zeilen, 16. Jh.) und *StABS Ratsbücher* stehen unter CC BY-SA.
  Das Weitergabe-Gebot würde auf das Modell durchschlagen, deshalb nicht verwendet.
  NZZ-Fraktur und die Shakespeare/Scott-Übersetzungen sind Druckschrift; Fraktur erkennt die App schon gut (1,7 %).

**Zeichendichte.** Experiment auf 1.000 zurückgehaltenen echten Zeilen: Gestreckte Zeilenbilder (×1,15 bzw. ×1,3) liest das Netz bei enger Schrift deutlich besser.
Eine einfache Regel greift, wenn das Netz viele Zeichen pro Merkmalsspalte erkennt (Greedy-Zeichen / Spalten ≥ 0,35): dann die Zeile gestreckt ein zweites Mal lesen.
Ergebnis auf den Prüfzeilen: Zeichenfehler 14,7 → 13,2 % (Tübingen 27,4 → 23,6 %, Dresden 18,5 → 16,0 %).
Auf den Testseiten mit automatischer Zeilenfindung bleibt es neutral (14,8 %), weil die Zeilenrahmen dort mehr Rand haben und die Dichte darum seltener die Schwelle erreicht.
Eingebaut als `ADAPT` in `js/htr.js`. Außerdem streckt das Training echte Zeilen jetzt zufällig bis ×1,35 statt bis ×1,15.

## 7. Runde 3: Fremde Modelle und gelernter Zeilenfinder (Dezember 2026)

* **Ehrlicher Test:** Die alten Testseiten m1–m5 waren zu ~90 % Trainingszeilen. Neuer Test: 10 nie trainierte Bozener Seiten (`tests/honest/`) + 6 bayerische Seiten (nur lokal, NC-Lizenz). Ausgangswert: **42,0 %** Seitenfehler.
* **TrOCR-Kurrent** (dh-unibe, MIT, 1,3 GB): auf unseren Zeilen deutlich schlechter (16,3 % vs. 5,7 %), zu groß für den Browser. Verworfen.
* **Kraken-Kurrent-Modell** (Tydning-ONNX, Zenodo 21747522): Mittel 37,7 % vs. unser ≈ 20 %. Verworfen.
* **Transkribus-Modelle:** nur auf der Plattform nutzbar.
* **Kraken blla** (Zeilenfinder, Apache 2.0, ONNX von Tydning): Entscheidend war die Vorverarbeitung wie in Kraken (RGB 0..1, **invertiert**, Höhe 1800). Danach Grundlinien schwellen (0,3), Bruchstücke verbinden, Zeile entlang der Grundlinie begradigen (0,9 Abstand hoch, 0,4 runter). Ergebnis: **42,0 → 27,0 %**.
* **Netz auf diesen Zuschnitt nachtrainiert** (`prepare_bl.py`, Modell p15): Zeilenfehler Formularbuch 29,6 → 25,6 %, Briefe 28,9 → 27,0 %; Seiten 26,9 %.
* Obergrenze mit perfekten Zeilen (Grundwahrheit): ≈ 21 %. Der Rest liegt an der Erkennung schwieriger Hände (z. B. Heroldenamt 1894: ≈ 53 %).
* Negativ: Vertrauensfilter für Zeilen (verwirft auf schweren Seiten echte Zeilen), Bandzuschnitt nach dem Ausschnitt (neutral).
* **Größeres Netz** (`--size l`: Kanäle 32/64/128/192, 3 BiLSTM-Schichten à 192, ≈ 3,9 Mio. Parameter, ONNX 15 MB statt 5 MB). Lauf l1: 20.000 Schritte von Grund auf (Seiten 27,1 %, knapp schlechter als p15). Lauf l2: 10.000 weitere Schritte mit kleinerer Lernrate. Ergebnis l2: Zeilenmittel echter Quellen ≈ 15 % (p15 ≈ 18 %), Formularbuch 25,6 → 15,3 %, Tübingen 26,7 → 23,8 %, Briefe 27,0 → 23,6 %; etwas schlechter bei Bozen (16,2 → 17,3 %) und Schweiz (15,2 → 15,7 %). Ungesehene Seiten: **26,9 → 26,2 %**. Übernommen. `train.py` übernimmt die Netzgröße jetzt automatisch aus `--init`.
