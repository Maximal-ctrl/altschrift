# Daten, Modelle und Lizenzen

## Trainingsdaten für das neuronale Netz

| Quelle | Inhalt | Lizenz |
|---|---|---|
| **Minutes of the Swiss Federal Council (1848–1903)** – Tobias Hodel et al., [doi:10.5281/zenodo.4746342](https://doi.org/10.5281/zenodo.4746342) | ca. 2.700 handschriftliche Kurrent-Zeilen aus den Protokollen des Schweizer Bundesrats | CC BY 4.0 |
| **READ / ICFHR 2016 HTR Competition – Ratsprotokolle Bozen** – Sánchez, Romero, Toselli, Vidal, [doi:10.5281/zenodo.1297399](https://doi.org/10.5281/zenodo.1297399) | ca. 9.300 Zeilen früher Kurrent (1470–1805) | CC BY 4.0 |
| **mkn-kurrent-gt** – Gemein-Nachrichten der Herrnhuter Brüdergemeine, [github.com/bertsky/mkn-kurrent-gt](https://github.com/bertsky/mkn-kurrent-gt); Bilder: [SLUB Dresden](https://digital.slub-dresden.de) | ca. 19.400 Zeilen Kurrent (1765–1806) | Bilder: Public Domain Mark 1.0; Transkriptionen: CC BY-SA 4.0 |
| **Protokolle des Akademischen Senats Tübingen (1799–1847)** – Universitätsbibliothek/Universitätsarchiv Tübingen, [github.com/ubtue/Ground-Truth](https://github.com/ubtue/Ground-Truth/tree/main/Senatsprotokolle); Bilder: [OpenDigi](https://opendigi.ub.uni-tuebingen.de/digitue) | ca. 7.250 Zeilen Kurrent verschiedener Schreiber (`training/real/senat.npz`) | CC0 1.0 |
| **Dresdner Hofdiarium 1653–56 und 1673** (SLUB Mscr.Dresd.K.113 / K.117), [doi:10.5281/zenodo.15303398](https://doi.org/10.5281/zenodo.15303398), [doi:10.5281/zenodo.15303243](https://doi.org/10.5281/zenodo.15303243); Bilder: SLUB Dresden | ca. 620 Zeilen sächsische Kanzleikurrent des 17. Jh. (`training/real/dresden.npz`) | Transkriptionen CC BY 4.0; Bilder Public Domain Mark |
| **Formularbuch Kaiser Friedrichs III.** (BayHStA, Auswärtige Staaten, Literalien, Österreich 463), Regesta Imperii / BBAW, [doi:10.5281/zenodo.18377766](https://doi.org/10.5281/zenodo.18377766) | ca. 1.970 Zeilen bairisch-österreichische Kanzleischrift der 1480er (`training/real/regesta.npz`); diplomatische Umschrift vereinfacht (ſ→s, ꝛ→r, Kürzungszeichen weggelassen) | CC BY 4.0 |
| **Kurrent des 19. Jh., Teil Deutsches Textarchiv** (Hufeland 1829, Erbkam 1842, Auerbach 1869/1880, Libelt), aus [doi:10.5281/zenodo.17252677](https://doi.org/10.5281/zenodo.17252677) | ca. 670 Zeilen aus Briefen, Tagebüchern und Vorlesungsmitschriften, vier verschiedene Hände (`training/real/kurrent19.npz`). Nur die DTA-Teile; die bayerischen Teile (CC BY-NC-SA) wurden nicht verwendet. | CC BY 4.0 |
| **Project Gutenberg** (Goethe, Schiller, Kant, Fontane, Mann, Kafka, Hesse, Dehio u. a.) | Texte für synthetische Zeilen und den Wortschatz | gemeinfrei |
| Eigene Brief-/Kirchenbuch-Formulierungen (`training/corpus/extra_briefe_kirchenbuch.txt`) | typische Wendungen in Briefen und Registern | MIT |

Die **aufbereiteten Zeilen** (Graustufen, 40 px hoch, mit Transkription) liegen in `training/real/*.npz`; große Dateien sind in `*.partN.npz` geteilt.
Die Rohdaten (Seitenbilder, ≈ 1,6 GB) sind wegen der Größe nicht enthalten; `training/prepare_real.py` erzeugt die Zeilen daraus neu.
Die Testseiten in `tests/data/` stammen aus denselben Quellen (`m*.jpg`: Herrnhuter Gemein-Nachrichten/SLUB, `Seite*.jpg`: Ratsprotokolle Bozen) und stehen unter deren Lizenzen. Achtung: Die Zeilen von `m*.jpg` sind zu ~90 % auch Trainingszeilen – diese Seiten messen also nicht ehrlich.

**Ehrlicher Seitentest** `tests/honest/`: 10 Seiten aus dem Prüfteil der Bozener Ratsprotokolle (nie trainiert), auf den transkribierten Bereich zugeschnitten. Lokal zusätzlich 6 bayerische Seiten 1806–1894 aus [doi:10.5281/zenodo.17252677](https://doi.org/10.5281/zenodo.17252677) (Transkriptionen CC BY-NC-SA, deshalb nicht im Repository).
Wer die Zeilen weitergibt, nennt die Quellen wie in der Tabelle; die mkn-Transkriptionen stehen unter CC BY-SA 4.0 (Weitergabe unter gleichen Bedingungen).
`models/anchor.json` enthält nur abgeleitete Merkmalsvektoren synthetischer Zeilen (für das Rehearsal beim Lernen im Browser).

## Schriften (für synthetische Daten und die Darstellung)

* **Ottilie** (Kurrent) – Peter Wiegel, SIL Open Font License 1.1 (`fonts/OFL-Ottilie.txt`)
* **Greifswalder Deutsche Schrift** (Deutsche Schreibschrift) – Peter Wiegel, SIL OFL 1.1 / GPL mit Font-Ausnahme (`fonts/OFL-GreifswalderDeutscheSchrift.txt`)
* **Wiegel Kurrent** (Kurrent mit Haarstrichen) – Peter Wiegel, SIL OFL 1.1 (`fonts/OFL-WiegelKurrent.txt`)
* **Volk Redis** (Sütterlin-Schulschrift) – Peter Wiegel, SIL OFL 1.1 (`fonts/OFL-VolkRedis.txt`)
* **Gruenewald VA** (lateinische Schreibschrift, für Namen/Orte in lateinischer Schrift) – Peter Wiegel, SIL OFL 1.1 (`fonts/OFL-GruenewaldVA.txt`)
* **UnifrakturMaguntia**, **UnifrakturCook** – j. 'mach' wust / Peter Wiegel, SIL OFL 1.1
* **Grenze Gotisch** – Omnibus-Type, SIL OFL 1.1
* **Pirata One** – Rodrigo Fuenzalida, Nicolas Massi, SIL OFL 1.1

## Fremd-Software und -Modelle

* **Kraken blla** (Standard-Zeilenfinder von Kraken, B. Kiessling) – Apache 2.0; ONNX-Export von [bremerbjoern/tydning-models](https://huggingface.co/bremerbjoern/tydning-models) (`models/blla.onnx`)
* **Tesseract** + `tessdata_fast/deu_latf` (Fraktur) – Apache 2.0 (`models/tess/LICENSE-tessdata.txt`), geladen über tesseract.js (Apache 2.0)
* **ONNX Runtime Web** – MIT
* **Anthropic SDK** (optional, für Claude) – MIT
