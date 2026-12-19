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
  Eine Anker-Regularisierung verhindert, dass Altes vergessen wird; ein Training, das die Fehlerquote erhöht, wird verworfen.</li>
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
Abkürzungen aus Kirchenbüchern und Militärakten sowie alte Monatsnamen (7bris = September, Hornung = Februar).</p>

<h3>Ehrliche Grenzen</h3>
<ul>
  <li>Das Grundnetz kennt echte Handschriften zunächst nur aus synthetischen Daten. Echte Kurrent-Handschriften sind sehr
  individuell – <b>je mehr Zeilen du korrigierst, desto besser wird die KI für genau deine Dokumente</b>.</li>
  <li>Stark beschädigte oder sehr enge Schriften: Zeilen ggf. manuell markieren.</li>
  <li>Lateinische Passagen, Zahlen in Tabellen und Unterschriften sind schwierig.</li>
</ul>

<h3>Schriftgeschichte in Kürze</h3>
<ul>
  <li><b>Kurrent</b> (Deutsche Schreibschrift): ab dem 16. Jh. Alltagsschrift im deutschen Sprachraum, stark nach rechts geneigt, spitz.</li>
  <li><b>Sütterlin</b>: 1911 von Ludwig Sütterlin im Auftrag des preußischen Kultusministeriums entwickelt, ab 1915 in Preußen gelehrt –
  senkrecht, rund, gleichmäßig. 1941 durch den „Normalschrifterlass“ abgeschafft.</li>
  <li><b>Fraktur</b>: gebrochene Druckschrift, vom 16. Jh. bis 1941 im deutschen Buchdruck vorherrschend; erkennbar an langem ſ und Ligaturen (ch, ck, tz).</li>
</ul>

<h3>Lizenzen</h3>
<p>Schriften: Ottilie (Kurrent, Peter Wiegel), UnifrakturMaguntia, UnifrakturCook, Grenze Gotisch, Pirata One – alle SIL Open Font License.
Textkorpus: gemeinfreie Werke von Project Gutenberg. Tesseract: Apache 2.0. ONNX Runtime: MIT.</p>
`;
