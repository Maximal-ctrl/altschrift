export const ABOUT_HTML = `
<h2>Wie die Altschrift-KI arbeitet</h2>
<p>Die App ist eine <b>echte, lernende KI, die komplett in deinem Browser läuft</b>. Deine Bilder verlassen das Gerät nicht
(außer du schaltest Claude Vision bewusst ein).</p>

<h3>1. Bildvorbereitung</h3>
<ul>
  <li><b>Graustufen</b> mit Betonung brauner Tinte.</li>
  <li><b>Sauvola-Binarisierung</b>: trennt Tinte vom vergilbten, fleckigen Papier mit einem örtlich angepassten Schwellwert.</li>
  <li><b>Schräglagen-Korrektur</b>: probiert Winkel von −6° bis +6° und wählt den mit den schärfsten Zeilen.</li>
  <li><b>Zeilenfindung</b>: horizontales Tintenprofil, Zeilenabstand per Autokorrelation, Ober-/Unterlängen werden mitgenommen.
  Falsch erkannte Zeilen kannst du mit „▭ Zeile markieren“ selbst aufziehen.</li>
</ul>

<h3>2. Das neuronale Netz (CRNN + CTC)</h3>
<ul>
  <li><b>Faltungsnetz (CNN)</b> mit 6 Schichten erkennt Striche, Schleifen und Bögen.</li>
  <li><b>Bidirektionales LSTM</b> liest die Zeile von links nach rechts und zurück – wichtig für verbundene Kurrent-Buchstaben.</li>
  <li><b>CTC-Ausgabe</b> (Connectionist Temporal Classification): das Netz muss nicht wissen, wo ein Buchstabe anfängt –
  es liefert pro Bildspalte Wahrscheinlichkeiten, daraus entstehen Text, Alternativen und eine Sicherheit pro Buchstabe.</li>
  <li>Trainiert auf hunderttausenden <b>synthetischen Zeilen</b> (Kurrent- und Frakturschriften mit Verzerrungen, Papier, Flecken,
  Tintenstärke, Neigung) aus deutschen Texten des 18.–20. Jahrhunderts, Briefen und Kirchenbuch-Formulierungen.</li>
  <li><b>Zeichen-Sprachmodell</b> (6-Gramm aus historischen Transkriptionen): die Strahlsuche bevorzugt Lesarten, die wie
  echtes (altes) Deutsch aussehen – so wie ein Mensch im Zusammenhang liest. Senkt die Fehler auf echten Zeilen um rund ein Viertel.</li>
  <li><b>Anpassung an enge Schrift</b>: Erkennt das Netz sehr viele Zeichen auf engem Raum, streckt es die Zeile und liest sie ein zweites Mal
  (auf Prüfzeilen −1,5 Prozentpunkte Fehler).</li>
  <li><b>Wörterbuch-gestützte Dekodierung</b>: unsichere Wörter werden gegen einen Wortschatz geprüft – aber nur ersetzt,
  wenn das Netz das Wörterbuchwort im Bild (fast) genauso gut „sieht“.</li>
  <li><b>Automatische Schriftart-Erkennung</b>: ein zusätzlicher Klassifikator unterscheidet Handschrift von Frakturdruck
  und wählt die passende Engine.</li>
</ul>

<h3>3. So lernt die KI von dir</h3>
<ol>
  <li>Du verbesserst eine Zeile und drückst <b>✓ Lernen</b>.</li>
  <li>Bild + richtiger Text werden im <b>Lernspeicher</b> (IndexedDB) abgelegt.</li>
  <li>Die KI vergleicht ihre Lesung mit deiner: daraus entstehen <b>Wortregeln</b> („Hans“ → „Haus“) und eine
  <b>Verwechslungsstatistik</b> (z. B. „n“ statt „e“).</li>
  <li>Das <b>Netz wird sofort nachtrainiert</b>: Die Ausgabeschicht erhält per CTC-Gradient und Adam-Optimierer neue Gewichte.
  Dabei werden immer auch gemerkte Beispielzeilen (synthetisch und echt) wiederholt, damit Altes nicht vergessen wird;
  ein Training, das die Fehlerquote erhöht, wird verworfen.</li>
  <li><i>Gemessen</i> an einer echten Seite, deren Handschrift das Netz nie gesehen hatte: nach 10 korrigierten Zeilen sanken
  die Fehler auf den <i>übrigen</i> Zeilen der Seite von 38 % auf 34 %; offline mit 30 Zeilen derselben Hand von 35 % auf 28 %.
  Je mehr du korrigierst, desto besser kennt die KI „deine“ Schreiberin bzw. „deinen“ Schreiber.</li>
  <li>Alle noch offenen Zeilen werden mit dem neuen Wissen <b>sofort neu gelesen</b> – du siehst den Lerneffekt direkt.</li>
  <li>Deine Wörter (Namen, Orte, Berufe) landen im Wortschatz und werden bevorzugt.</li>
  <li>Über <b>Exportieren</b> kann der Lernspeicher ins große Training (<code>training/train.py --corrections</code>) einfließen –
  so verbessert sich das Grundmodell für alle.</li>
</ol>

<h3>4. Weitere Engines</h3>
<ul>
  <li><b>Tesseract 5 (LSTM) mit dem Modell <code>deu_latf</code></b> für gedruckte Fraktur – sehr zuverlässig bei Büchern und Zeitungen.</li>
  <li><b>Claude Vision</b> (optional, eigener API-Schlüssel): liest schwierige Handschriften. Dein gelerntes Wissen
  (Regeln, Namen, bestätigte Zeilen) wird als Erfahrung mitgegeben. Im <b>Hybrid-Modus</b> prüft Claude nur unsichere Zeilen.</li>
</ul>

<h3>5. Übertragung ins heutige Deutsch</h3>
<p>Regeln der Rechtschreibreformen 1901 und 1996 (th → t, ß → ss, -iren → -ieren, C → K/Z …), über 150 historische Wörter,
Abkürzungen aus Kirchenbüchern, Briefen, Amts- und Militärakten sowie alte Monatsnamen (7bris = September, Hornung = Februar).
Ein <b>Glossar</b> erklärt alte Berufe (Büttner, Hafner, Bader), ländliche Stände (Häusler, Söldner, Inwohner), Verwandtschaft (Eidam, Gevatter),
Todesursachen aus Sterbebüchern (Schwindsucht, Gichter) sowie Münzen und Maße (Gulden = 60 Kreuzer, Elle, Scheffel, Tagwerk).
Ein <b>Kalender</b> rechnet Festtagsdatierungen wie „Montag nach Oculi 1789“ in ein Datum um (mit julianischem Kalender vor 1700).</p>

<h3>Ehrliche Grenzen</h3>
<ul>
  <li><b>Gemessene Zeichenfehler</b> des Grundmodells auf zurückgehaltenen echten Zeilen: Herrnhuter Kurrent 1765–1806 ≈ 4 %,
  Schweizer Bundesratsprotokolle 1848–1903 ≈ 15 %, Tübinger Senatsprotokolle 1799–1847 ≈ 27 %, Bozener Ratsprotokolle 1470–1805 ≈ 16 %; Formularbuch 1480er ≈ 30 %, Briefe 1829–1880 ≈ 29 %; ganze nie gesehene Seiten inkl. Zeilenfindung ≈ 27 % (mit Sprachmodell und gelerntem Zeilenfinder; vorher ≈ 42 %).</li>
  <li>Das Grundnetz wurde mit synthetischen Zeilen und rund 42.000 echten Zeilen trainiert: Formularbuch Kaiser Friedrichs III. (1480er), Bozener Ratsprotokolle 1470–1805, Dresdner Hofdiarium 1653–73, Herrnhuter Gemein-Nachrichten 1765–1806,
  Tübinger Senatsprotokolle 1799–1847, Schweizer Bundesratsprotokolle 1848–1903 sowie Briefe und Tagebücher 1829–1880 aus dem Deutschen Textarchiv trainiert. Echte Kurrent-Handschriften sind aber sehr
  individuell – <b>je mehr Zeilen du korrigierst, desto besser wird die KI für genau deine Dokumente</b>.</li>
  <li>Stark beschädigte oder sehr enge Schriften: Zeilen ggf. manuell markieren.</li>
  <li>Lateinische Passagen, Zahlen in Tabellen und Unterschriften sind schwierig.</li>
</ul>

<h3>Andere Werkzeuge (Recherche)</h3>
<ul>
  <li><a href="https://www.transkribus.org" target="_blank" rel="noopener">Transkribus</a> (READ-COOP): große Plattform mit öffentlichen
  Kurrent-Modellen, z. B. „German Kurrent 17th–18th century“ (Uni Greifswald, ~5,5 % Zeichenfehler) oder
  „German Kurrent and Sütterlin 17th–20th century“ (~5,4 %). Kostenpflichtig ab einer gewissen Seitenzahl, Daten liegen in der Cloud.</li>
  <li><a href="https://huggingface.co/dh-unibe/trocr-kurrent" target="_blank" rel="noopener">TrOCR Kurrent</a> (Digital Humanities, Uni Bern):
  Transformer-Modell, trainiert auf ~293.000 Zeilen des 19. Jh. (2,7 % Zeichenfehler im eigenen Test). Sehr genau, aber 1,3 GB groß
  und mehrere Sekunden pro Zeile auf dem Computer – daher nicht im Browser.</li>
  <li><a href="https://escriptorium.inria.fr" target="_blank" rel="noopener">eScriptorium</a> mit
  <a href="https://kraken.re" target="_blank" rel="noopener">Kraken</a>: freie Software, ähnlicher Ansatz (CNN+LSTM+CTC) wie diese App, für eigene Server.</li>
  <li><b>Diese App</b> setzt auf das, was die anderen nicht bieten: läuft komplett offline im Browser, deine Bilder verlassen nie das Gerät,
  und sie lernt <i>sofort</i> aus jeder einzelnen Korrektur.</li>
</ul>

<h3>Schriftgeschichte in Kürze</h3>
<ul>
  <li><b>Kurrent</b> (Deutsche Schreibschrift): ab dem 16. Jh. Alltagsschrift im deutschen Sprachraum, stark nach rechts geneigt, spitz.</li>
  <li><b>Sütterlin</b>: 1911 von Ludwig Sütterlin im Auftrag des preußischen Kultusministeriums entwickelt, ab 1915 in Preußen gelehrt –
  senkrecht, rund, gleichmäßig. 1941 durch den „Normalschrifterlass“ abgeschafft.</li>
  <li><b>Offenbacher Schrift</b>: 1927 von Rudolf Koch entwickelte Variante, z. B. in Hessen und Baden gelehrt;
  ab 1935 wurde Sütterlin als „Deutsche Volksschrift“ reichsweit vorgeschrieben.</li>
  <li><b>Schwabacher</b>: ältere, rundere gebrochene Druckschrift (15./16. Jh.), wurde 1941 – wie die Fraktur – als angebliche
  „Schwabacher Judenlettern“ verboten; der Erlass diente in Wahrheit der Lesbarkeit im besetzten Ausland.</li>
  <li><b>Lateinische Schrift in deutschen Texten</b>: Fremdwörter, Namen und Ortsnamen wurden oft in lateinischer Schrift
  mitten in Kurrent-Text geschrieben – eine häufige Fehlerquelle.</li>
  <li><b>Fraktur</b>: gebrochene Druckschrift, vom 16. Jh. bis 1941 im deutschen Buchdruck vorherrschend; erkennbar an langem ſ und Ligaturen (ch, ck, tz).</li>
</ul>

<h3>Lizenzen</h3>
<p>Schriften: Ottilie und Greifswalder Deutsche Schrift (Kurrent, Peter Wiegel), UnifrakturMaguntia, UnifrakturCook, Grenze Gotisch, Pirata One – alle SIL Open Font License.
Textkorpus: gemeinfreie Werke von Project Gutenberg. Echte Trainingszeilen: READ/ICFHR 2016 (Bozen) und Swiss Federal Council Minutes (CC BY 4.0), mkn-kurrent-gt (CC BY-SA 4.0, Bilder SLUB Dresden). Tesseract: Apache 2.0. ONNX Runtime: MIT.</p>
`;
