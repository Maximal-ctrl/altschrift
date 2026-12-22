// Glossar: alte Wörter aus Kirchenbüchern, Briefen und Akten mit kurzer Erklärung.
// Werte von Maßen und Münzen schwankten stark nach Land und Zeit – angegeben sind typische Größenordnungen.
// Quellen u. a.: GenWiki, Roland zu Dortmund „Historische Berufe“ (Heft 15), Wikipedia „Alte Maße und Gewichte“.

const G = [
  // Berufe
  [/^(b(ü|ue)ttner|b(ö|oe)ttcher|fa(ss|ß)binder|k(ü|ue)fer|sch(ä|ae)ffler)/, 'Böttcher/Büttner', 'Fassmacher (Fässer, Bottiche, Zuber)'],
  [/^(h(ä|ae)fner|hafner)/, 'Hafner/Häfner', 'Töpfer (oberdeutsch), auch Ofensetzer'],
  [/^(stellmacher|wagner)$/, 'Stellmacher/Wagner', 'baute Wagen, Räder und Ackergerät aus Holz'],
  [/^(lohgerber|rotgerber|wei(ss|ß)gerber|gerber)/, 'Gerber', 'machte aus Tierhäuten Leder'],
  [/^(bader)$/, 'Bader', 'betrieb eine Badestube; auch Wundarzt, Zahnzieher, Barbier'],
  [/^(chirurgus|wundarzt|feldscher)/, 'Chirurgus/Wundarzt', 'handwerklich ausgebildeter Heiler (kein studierter Arzt)'],
  [/^(hebamme|wehmutter|bademutter)/, 'Hebamme', 'Geburtshelferin; durfte im Notfall die Nottaufe spenden'],
  [/^(kantor|cantor)/, 'Kantor', 'Kirchenmusiker und oft zugleich Lehrer'],
  [/^(k(ü|ue)ster|mesner|messner|sigrist|glöckner)/, 'Küster/Mesner', 'Kirchendiener: läutete, schloss auf, half beim Gottesdienst'],
  [/^(schulthei(ss|ß)|schultes|schulze)$/, 'Schultheiß/Schulze', 'Dorfvorsteher, Ortsrichter (heute etwa Bürgermeister)'],
  [/^(vogt|amtmann|rentmeister|kastner)$/, 'Vogt/Amtmann', 'herrschaftlicher Verwaltungsbeamter eines Amtes'],
  [/^(taglöhner|tagl(ö|oe)hner|tagelöhner)/, 'Tagelöhner', 'Arbeiter ohne festes Dienstverhältnis, tageweise bezahlt'],
  [/^(knecht|magd)$/, 'Knecht/Magd', 'Dienstbote auf einem Hof, meist ledig, mit Kost und Lohn'],
  [/^(leinweber|barchentweber|zeugmacher)/, 'Leinweber/Zeugmacher', 'Weber von Leinen bzw. Wollstoffen'],
  [/^(seiler|reepschläger)/, 'Seiler', 'stellte Seile und Taue her'],
  [/^(schuster|schuhmacher|schuhknecht)/, 'Schuhmacher', 'Schuhmacher'],
  [/^(krämer|kraemer|höker|hoeker)/, 'Krämer/Höker', 'Kleinhändler'],
  [/^(fuhrmann|kärrner|kaerrner)/, 'Fuhrmann/Kärrner', 'transportierte Waren mit Pferd und Wagen'],
  [/^(köhler|koehler)/, 'Köhler', 'stellte Holzkohle im Meiler her'],
  [/^(flö(ss|ß)er|floesser)/, 'Flößer', 'beförderte Holz als Floß auf Flüssen'],
  [/^(abdecker|wasenmeister|schinder)/, 'Abdecker/Wasenmeister', 'beseitigte Tierkadaver (unehrlicher Beruf)'],
  [/^(scharfrichter|nachrichter|henker)/, 'Scharfrichter', 'Henker; oft auch Heilkundiger'],
  [/^(pr(ä|ae)ceptor|schulmeister|schulhalter)/, 'Präzeptor/Schulmeister', 'Lehrer'],
  // Stände auf dem Land
  [/^(h(ä|ae)usler|häusler|büdner|buedner|kätner|kaetner|kossat|kossäte|kötter|koetter)$/, 'Häusler/Kossat/Kötter', 'Kleinstellenbesitzer: kleines Haus, wenig oder kein Land, kein Zugvieh; oft zusätzlich Tagelöhner'],
  [/^(söldner|soeldner|seldner|selbner)$/, 'Söldner/Seldner', 'in Süddeutschland meist Kleinbauer mit kleinem Anwesen (nicht Soldat)'],
  [/^(inwohner|inmann|einlieger|hausgenosse|beisasse|hintersasse|hintersass)/, 'Inwohner/Einlieger', 'Bewohner ohne eigenes Haus, zur Miete im Haus eines anderen; meist ohne Gemeinderecht'],
  [/^(hufner|hüfner|huefner|vollbauer|ganzbauer|ackermann|halbbauer|halbspänner|kotsasse)/, 'Hufner/Vollbauer', 'Bauer mit voller (oder halber) Hofstelle und Gespann'],
  [/^(auszügler|auszuegler|altenteiler|ausgedinger|leibzüchter)/, 'Auszügler/Altenteiler', 'Altbauer, der den Hof übergeben hat und vom Altenteil lebt'],
  [/^(bürger|buerger)$/, 'Bürger', 'Stadtbewohner mit Bürgerrecht (nicht jeder Einwohner)'],
  // Verwandtschaft
  [/^(gevatter|gevatterin|gevattersmann|pate|pathe|pathin|taufzeuge)/, 'Gevatter/Pate', 'Taufpate'],
  [/^(eidam)$/, 'Eidam', 'Schwiegersohn'],
  [/^(schnur|schnor)$/, 'Schnur', 'Schwiegertochter'],
  [/^(schw(ä|ae)her|schwieger)$/, 'Schwäher', 'Schwiegervater'],
  [/^(oheim|ohm|öhm)$/, 'Oheim', 'Onkel (meist Bruder der Mutter)'],
  [/^(muhme|base|baas)$/, 'Muhme/Base', 'Tante oder Cousine'],
  [/^(vetter)$/, 'Vetter', 'Cousin, früher auch allgemein männlicher Verwandter'],
  [/^(jungfer|jungfrau)$/, 'Jungfer', 'unverheiratete Frau'],
  [/^(junggesell|hagestolz)/, 'Junggeselle/Hagestolz', 'unverheirateter Mann'],
  [/^(wittib|witib|wittwe)$/, 'Wittib', 'Witwe'],
  [/^(kindbetterin|kindbetterinn|wöchnerin|kindbett)/, 'Kindbetterin', 'Frau im Wochenbett (nach der Geburt)'],
  [/^(posthumus|nachgeboren)/, 'posthumus', 'nach dem Tod des Vaters geboren'],
  [/^(spurius|spuria|uneheliche?|illegitim)/, 'spurius/unehelich', 'unehelich geboren'],
  // Todesursachen in Sterberegistern
  [/^(schwindsucht|auszehrung|lungensucht|abzehrung)/, 'Schwindsucht/Auszehrung', 'meist Lungentuberkulose (allg. starker Gewichtsverlust)'],
  [/^(wassersucht)/, 'Wassersucht', 'Ödeme/Bauchwasser, oft bei Herz- oder Nierenschwäche'],
  [/^(gichter|fraisen|fraisch)$/, 'Gichter/Fraisen', 'Krämpfe, v. a. bei Säuglingen (Fieber, Infektion, Rachitis)'],
  [/^(stickhusten|keichhusten|blauhusten)/, 'Stickhusten', 'Keuchhusten'],
  [/^(blattern|pocken|kindsblattern)/, 'Blattern', 'Pocken'],
  [/^(nervenfieber|faulfieber|fleckfieber|hitziges)/, 'Nervenfieber/Faulfieber', 'meist Typhus oder Fleckfieber'],
  [/^(schlagflu(ss|ß)|stickflu(ss|ß)|steckflu(ss|ß))$/, 'Schlagfluss/Stickfluss', 'Schlaganfall bzw. Ersticken (z. B. Lungenödem)'],
  [/^(rotlauf|rothlauf)/, 'Rotlauf', 'Wundrose (Hautinfektion)'],
  [/^(bräune|braeune|halsbräune)/, 'Bräune', 'Diphtherie oder schwere Halsentzündung'],
  [/^(ruhr|rote ruhr)/, 'Ruhr', 'schwere Durchfallerkrankung'],
  [/^(altersschwäche|alterschwäche|entkräftung)/, 'Altersschwäche', 'Tod im hohen Alter ohne nähere Angabe'],
  // Münzen
  [/^(gulden|fl\.?)$/, 'Gulden (fl.)', 'Süddeutschland/Österreich: 1 Gulden = 60 Kreuzer = 240 Pfennig'],
  [/^(kreuzer|xr\.?|kr\.?)$/, 'Kreuzer (xr./kr.)', '1/60 Gulden = 4 Pfennig = 8 Heller'],
  [/^(reichsthaler|reichstaler|thaler|taler|rthlr\.?|rtl\.?)$/, 'Taler/Reichstaler', 'Mittel- und Norddeutschland: meist 24 gute Groschen oder (Preußen ab 1821) 30 Silbergroschen'],
  [/^(silbergroschen|sgr\.?|groschen|ggr\.?)$/, 'Groschen', 'guter Groschen = 12 Pfennig (1/24 Taler); Silbergroschen = 1/30 Taler'],
  [/^(pfennig|pf\.?|heller|hl\.?)$/, 'Pfennig/Heller', 'kleinste Münzen; 1 Pfennig = 2 Heller'],
  [/^(batzen)$/, 'Batzen', 'Süddeutschland/Schweiz: 4 Kreuzer'],
  [/^(mark)$/, 'Mark', 'ab 1873 Reichswährung (1 Mark = 100 Pfennig); früher auch Gewichtseinheit für Silber'],
  // Maße und Gewichte
  [/^(elle|ellen)$/, 'Elle', 'Längenmaß, je nach Ort ca. 55–80 cm (Preußen 66,7 cm)'],
  [/^(klafter)$/, 'Klafter', 'Längenmaß (Armspanne, ca. 1,7–2 m) oder Holzmaß (Raummaß Brennholz)'],
  [/^(rute|ruthe)$/, 'Rute', 'Längenmaß, ca. 3–5 m (Preußen 3,77 m)'],
  [/^(werkschuh|werkfu(ss|ß))$/, 'Werkschuh/Fuß', 'ca. 28–33 cm'],
  [/^(tagwerk|tagwerke|juchart|jauchert)$/, 'Tagwerk/Juchart (wie Morgen)', 'Feldmaß: so viel, wie man an einem Tag pflügt; je nach Ort ca. 0,25–0,6 ha'],
  [/^(scheffel)$/, 'Scheffel', 'Hohlmaß für Getreide, je nach Ort ca. 30–200 Liter (Preußen ≈ 55 l)'],
  [/^(malter)$/, 'Malter', 'großes Getreidemaß, meist mehrere Scheffel (ca. 1,5–7 hl)'],
  [/^(metze|metzen)$/, 'Metze', 'kleines Getreidemaß, Bruchteil eines Scheffels; auch Mahllohn des Müllers'],
  [/^(fuder)$/, 'Fuder', 'Wagenladung; als Weinmaß ca. 800–1.000 Liter'],
  [/^(eimer)$/, 'Eimer/Ohm', 'Flüssigkeitsmaß, je nach Ort ca. 60–150 Liter'],
  [/^(quart|schoppen|nösel|noesel)$/, 'Quart/Schoppen/Nösel', 'Flüssigkeitsmaße um 1–2 Liter (Schoppen ≈ 0,5 l)'],
  [/^(zentner|centner|ctr\.?)$/, 'Zentner', 'meist 100 (regional 108–110) Pfund; ab 1858 = 50 kg'],
  [/^(pfund|℔|lb\.?)$/, 'Pfund', 'regional ca. 460–560 g; ab 1858 Zollpfund = 500 g'],
  [/^(lot|loth)$/, 'Lot', '1/32 Pfund ≈ 15 g; auch Feinheitsangabe bei Silber'],
  [/^(quentchen|quentlein|quint)$/, 'Quentchen', '1/4 Lot ≈ 3,7–4 g'],
];

// Liefert für einen Text die Erklärungen der darin vorkommenden Glossar-Wörter (jede nur einmal)
export function explainWords(text) {
  const out = new Map();
  for (const raw of text.split(/[\s,;:!?()"„“]+/)) {
    const w = raw.toLowerCase().replace(/^[^a-zäöüß℔]+|[^a-zäöüß.℔]+$/g, '');
    if (w.length < 2) continue;
    for (const [re, label, expl] of G) {
      if (re.test(w) || re.test(w.replace(/\.$/, ''))) { if (!out.has(label)) out.set(label, expl); break; }
    }
  }
  return [...out].map(([l, e]) => `${l}: ${e}`);
}

export const _glossar = G;
