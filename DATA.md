# Daten, Modelle und Lizenzen

## Trainingsdaten für das neuronale Netz

| Quelle | Inhalt | Lizenz |
|---|---|---|
| **Minutes of the Swiss Federal Council (1848–1903)** – Tobias Hodel et al., [doi:10.5281/zenodo.4746342](https://doi.org/10.5281/zenodo.4746342) | ca. 2.700 handschriftliche Kurrent-Zeilen aus den Protokollen des Schweizer Bundesrats | CC BY 4.0 |
| **READ / ICFHR 2016 HTR Competition – Ratsprotokolle Bozen** – Sánchez, Romero, Toselli, Vidal, [doi:10.5281/zenodo.1297399](https://doi.org/10.5281/zenodo.1297399) | ca. 9.300 Zeilen früher Kurrent (1470–1805) | CC BY 4.0 |
| **mkn-kurrent-gt** – Gemein-Nachrichten der Herrnhuter Brüdergemeine, [github.com/bertsky/mkn-kurrent-gt](https://github.com/bertsky/mkn-kurrent-gt); Bilder: [SLUB Dresden](https://digital.slub-dresden.de) | ca. 19.400 Zeilen Kurrent (1765–1806) | Bilder: Public Domain Mark 1.0; Transkriptionen: CC BY-SA 4.0 |
| **Project Gutenberg** (Goethe, Schiller, Kant, Fontane, Mann, Kafka, Hesse, Dehio u. a.) | Texte für synthetische Zeilen und den Wortschatz | gemeinfrei |
| Eigene Brief-/Kirchenbuch-Formulierungen (`training/corpus/extra_briefe_kirchenbuch.txt`) | typische Wendungen in Briefen und Registern | MIT |

Die Rohdaten sind nicht im Repository enthalten; `training/prepare_real.py` bereitet sie nach dem Herunterladen auf.
`models/anchor.json` enthält nur abgeleitete Merkmalsvektoren synthetischer Zeilen (für das Rehearsal beim Lernen im Browser).

## Schriften (für synthetische Daten und die Darstellung)

* **Ottilie** (Kurrent) – Peter Wiegel, SIL Open Font License 1.1 (`fonts/OFL-Ottilie.txt`)
* **Greifswalder Deutsche Schrift** (Deutsche Schreibschrift) – Peter Wiegel, SIL OFL 1.1 / GPL mit Font-Ausnahme (`fonts/OFL-GreifswalderDeutscheSchrift.txt`)
* **UnifrakturMaguntia**, **UnifrakturCook** – j. 'mach' wust / Peter Wiegel, SIL OFL 1.1
* **Grenze Gotisch** – Omnibus-Type, SIL OFL 1.1
* **Pirata One** – Rodrigo Fuenzalida, Nicolas Massi, SIL OFL 1.1

## Fremd-Software und -Modelle

* **Tesseract** + `tessdata_fast/deu_latf` (Fraktur) – Apache 2.0 (`models/tess/LICENSE-tessdata.txt`), geladen über tesseract.js (Apache 2.0)
* **ONNX Runtime Web** – MIT
* **Anthropic SDK** (optional, für Claude) – MIT
