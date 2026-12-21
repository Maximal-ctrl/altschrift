// Historische Datumsangaben in heutige Daten umrechnen:
// Sonntage des Kirchenjahres (Oculi, Trinitatis + n …), Heiligen- und Festtage (Martini, Michaelis …).
// Ostern nach Gauß/Meeus – gregorianisch, und julianisch für Jahre vor der Kalenderreform
// (katholische Gebiete ab Okt. 1582, evangelische meist erst ab 1700).

const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

// Tage relativ zu Ostern
const MOVABLE = [
  [/septuages/i, -63, 'Septuagesimae'], [/sexages/i, -56, 'Sexagesimae'],
  [/estomihi|quinquages|esto\s*mihi/i, -49, 'Estomihi'], [/fastnacht/i, -47, 'Fastnacht'],
  [/aschermittwoch|cinerum/i, -46, 'Aschermittwoch'],
  [/invoc|invok/i, -42, 'Invocavit'], [/reminisc/i, -35, 'Reminiscere'], [/oculi/i, -28, 'Oculi'],
  [/l(ae|ä)tare/i, -21, 'Laetare'], [/judica/i, -14, 'Judica'], [/palmar|palmsonntag/i, -7, 'Palmarum'],
  [/gr(ü|ue)ndonnerstag/i, -3, 'Gründonnerstag'], [/karfreitag|charfreitag|parasceve/i, -2, 'Karfreitag'],
  [/ostermontag/i, 1, 'Ostermontag'], [/ostersonntag|\bostern\b|\bpaschae?\b/i, 0, 'Ostersonntag'],
  [/quasimodo/i, 7, 'Quasimodogeniti'], [/misericord/i, 14, 'Misericordias Domini'], [/jubilate/i, 21, 'Jubilate'],
  [/cantate/i, 28, 'Cantate'], [/rogate/i, 35, 'Rogate'], [/himmelfahrt|ascensio/i, 39, 'Christi Himmelfahrt'],
  [/exaudi/i, 42, 'Exaudi'], [/pfingstmontag/i, 50, 'Pfingstmontag'], [/pfingst|pentecost/i, 49, 'Pfingstsonntag'],
  [/fronleichnam|corporis\s+christi/i, 60, 'Fronleichnam'],
];

// feste Fest- und Heiligentage [Muster, Monat (1–12), Tag, Name]
const FIXED = [
  [/neujahr|circumcis/i, 1, 1, 'Neujahr'], [/epiphan|drei\s*k(ö|oe)nig|heilige?n?\s*drei/i, 1, 6, 'Epiphanias / Dreikönig'],
  [/pauli\s+bekehr|conversio(nis)?\s+pauli/i, 1, 25, 'Pauli Bekehrung'], [/lichtme(ss|ß)|purificat/i, 2, 2, 'Mariä Lichtmess'],
  [/petri\s+stuhl|cathedra\s+petri/i, 2, 22, 'Petri Stuhlfeier'], [/matthi(ae|ä|as)/i, 2, 24, 'Matthias'],
  [/gregor/i, 3, 12, 'Gregor'], [/josephi?\b|josefs?tag/i, 3, 19, 'Josef'],
  [/mari(ae|ä)\s+verk(ü|ue)nd|annunciat/i, 3, 25, 'Mariä Verkündigung'], [/georgi/i, 4, 23, 'Georg'],
  [/marci\b|markustag/i, 4, 25, 'Markus'], [/walpurg|philipp(i)?\s+(und|et|u\.)\s+jacob/i, 5, 1, 'Walpurgis / Philippus und Jakobus'],
  [/urban/i, 5, 25, 'Urban'], [/veit|viti\b/i, 6, 15, 'Veit'],
  [/johannis|johanni\b|johannes\s+(der\s+)?t(ä|ae)uf|nativitas\s+johannis/i, 6, 24, 'Johannis (Johannes der Täufer)'],
  [/peter\s+und\s+paul|petri\s+(und|et|u\.)\s+pauli/i, 6, 29, 'Peter und Paul'],
  [/mari(ae|ä)\s+heimsuch|visitat/i, 7, 2, 'Mariä Heimsuchung'], [/kilian/i, 7, 8, 'Kilian'], [/margareth/i, 7, 13, 'Margaretha'],
  [/magdalen/i, 7, 22, 'Maria Magdalena'], [/jacobi\b|jakobi\b|jakobstag/i, 7, 25, 'Jakobus'], [/ann(ae|ä)\b|annentag/i, 7, 26, 'Anna'],
  [/petri\s+kettenfeier|ad\s+vincula/i, 8, 1, 'Petri Kettenfeier'], [/laurent/i, 8, 10, 'Laurentius'],
  [/mari(ae|ä)\s+himmelfahrt|assumpt/i, 8, 15, 'Mariä Himmelfahrt'], [/bartholom/i, 8, 24, 'Bartholomäus'],
  [/[aä]gidi/i, 9, 1, 'Ägidius'], [/mari(ae|ä)\s+geburt|nativitas\s+mari/i, 9, 8, 'Mariä Geburt'],
  [/kreuzerh(ö|oe)h|exaltat/i, 9, 14, 'Kreuzerhöhung'], [/matth(ae|ä)i\b|matth(ä|ae)us/i, 9, 21, 'Matthäus'],
  [/michael|michaelis/i, 9, 29, 'Michaelis'], [/galli\b|gallus/i, 10, 16, 'Gallus'], [/lucae\b|lukas/i, 10, 18, 'Lukas'],
  [/simon(is)?\s+(und|et|u\.)\s+jud/i, 10, 28, 'Simon und Judas'], [/allerheilig|omnium\s+sanct/i, 11, 1, 'Allerheiligen'],
  [/allerseel/i, 11, 2, 'Allerseelen'], [/leonhard/i, 11, 6, 'Leonhard'], [/martin/i, 11, 11, 'Martini'],
  [/elisabeth/i, 11, 19, 'Elisabeth'], [/katharin|catharin/i, 11, 25, 'Katharina'], [/andre(ae|ä|as)/i, 11, 30, 'Andreas'],
  [/barbara/i, 12, 4, 'Barbara'], [/nikola|nicola/i, 12, 6, 'Nikolaus'], [/mari(ae|ä)\s+empf(ä|ae)ngnis|conceptio/i, 12, 8, 'Mariä Empfängnis'],
  [/luci(ae|ä)\b/i, 12, 13, 'Lucia'], [/thom(ae|ä|as)\b/i, 12, 21, 'Thomas'], [/heilig(er)?\s*abend/i, 12, 24, 'Heiligabend'],
  [/weihnacht|nativitas\s+(domini|christi)/i, 12, 25, 'Weihnachten'], [/stephan/i, 12, 26, 'Stephanus'],
  [/unschuldige\s+kinder|innocent/i, 12, 28, 'Unschuldige Kinder'], [/silvester|sylvester/i, 12, 31, 'Silvester'],
];

// Ostersonntag: gregorianisch (Meeus/Jones/Butcher) oder julianisch (Meeus) – als [Monat, Tag]
export function easter(y, julian = false) {
  if (julian) {
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    const m = Math.floor((d + e + 114) / 31), t = ((d + e + 114) % 31) + 1;
    return [m, t];
  }
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}

// Tageszahl (julianische Tageszahl, JDN) für gregorianisch/julianisch – damit lassen sich Wochentage und Umrechnungen bestimmen
function jdn(y, m, d, julian) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  const base = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4);
  return julian ? base - 32083 : base - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function fromJdn(J) { // gregorianisch
  const a = J + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
  return [100 * b + d - 4800 + Math.floor(m / 10), m + 3 - 12 * Math.floor(m / 10), e - Math.floor((153 * m + 2) / 5) + 1];
}
const fmt = J => { const [y, m, d] = fromJdn(J); return `${WD[(J + 1) % 7]}, ${d}. ${MON[m - 1]} ${y}`; };

// n-ter Sonntag nach Trinitatis / Epiphanias / Ostern, 1.–4. Advent
const NTH = [
  [/(\d{1,2})\.?\s*(sonntag\s*)?(nach|n\.|p\.|post)\s*(dem\s+)?(fest\s+)?trin/i, 'trin'],
  [/dom(inica|\.)?\s*(\d{1,2})\.?\s*(p\.|post)\s*trin/i, 'trin2'],
  [/(\d{1,2})\.?\s*(sonntag\s*)?(nach|n\.|p\.|post)\s*epiph/i, 'epi'],
  [/(\d)\.?\s*advent|dom(inica|\.)?\s*(\d)\.?\s*advent/i, 'adv'],
];

function moveable(year, off, julian) {
  const [m, d] = easter(year, julian);
  return jdn(year, m, d, julian) + off;
}
function firstAdvent(year, julian) { // Sonntag zwischen 27. Nov. und 3. Dez.
  const J = jdn(year, 11, 27, julian);
  return J + ((7 - ((J + 1) % 7)) % 7);
}

// Liefert die Umrechnung für eine Festbezeichnung + Jahr (oder null)
export function resolve(label, year) {
  const res = [];
  const julianToo = year < 1700; // evangelische Gebiete rechneten bis 1700 julianisch
  const calc = (fn, name) => {
    const g = fn(false);
    let s = `${name} ${year} = ${fmt(g)}`;
    if (year < 1583) s = `${name} ${year} (julianischer Kalender) = ${fmt(fn(true))} nach heutigem Kalender`;
    else if (julianToo) s += ` (katholisch, neuer Stil); in evangelischen Gebieten (alter Stil bis 1700) = ${fmt(fn(true))} nach heutigem Kalender`;
    res.push(s);
  };
  for (const [re, kind] of NTH) {
    const m = label.match(re);
    if (!m) continue;
    const n = +(m[1] || m[2] || m[3]);
    if (kind.startsWith('trin') && n >= 1 && n <= 27) calc(j => moveable(year, 56 + 7 * n, j), `${n}. Sonntag nach Trinitatis`);
    if (kind === 'epi' && n >= 1 && n <= 6) calc(j => { const J = jdn(year, 1, 6, j); return J + ((7 - ((J + 1) % 7)) % 7 || 7) + 7 * (n - 1); }, `${n}. Sonntag nach Epiphanias`);
    if (kind === 'adv' && n >= 1 && n <= 4) calc(j => firstAdvent(year, j) + 7 * (n - 1), `${n}. Advent`);
    return res;
  }
  if (/trinitat/i.test(label)) { calc(j => moveable(year, 56, j), 'Trinitatis'); return res; }
  for (const [re, off, name] of MOVABLE) if (re.test(label)) { calc(j => moveable(year, off, j), name); return res; }
  for (const [re, mo, d, name] of FIXED) if (re.test(label)) { calc(j => jdn(year, mo, d, j), name); return res; }
  return res;
}

// Sucht im Text Festbezeichnungen mit Jahreszahl (gleiche oder vorige Zeile / letztes Jahr davor) – für die Erklärungen
const CUE = /(dom(inica|\.)\s*\S+|sonntag\s+\S+|\d{1,2}\.?\s*(sonntag\s*)?(nach|n\.|p\.|post)\s*(dem\s+)?(fest\s+)?(trin|epiph)\S*|\d\.?\s*advent|(fest|tag)\s+\S+|\b(septuages|sexages|estomihi|invoc|invok|reminisc|oculi|l(ae|ä)tare|judica|palmar|quasimodo|misericord|jubilate|cantate|rogate|exaudi|trinitat|pfingst|ostern|ostermontag|himmelfahrt|fronleichnam|martini|michaelis|johannis|jacobi|laurentii|bartholom|galli|andre(ae|ä)|thom(ae|ä)|lichtme(ss|ß)|georgii|walpurgis|weihnacht|neujahr|epiphan)\S*)/gi;
export function explainDates(text) {
  const notes = [];
  let lastYear = 0;
  const seen = new Set();
  for (const line of text.split('\n')) {
    const ys = [...line.matchAll(/\b(1[4-9]\d\d)\b/g)];
    for (const m of line.matchAll(CUE)) {
      // nächstgelegene Jahreszahl der Zeile (sonst die zuletzt gesehene)
      let year = lastYear, dist = Infinity;
      for (const y of ys) { const d = Math.abs(y.index - m.index); if (d < dist) { dist = d; year = +y[1]; } }
      if (!year) continue;
      const ctx = line.slice(m.index, m.index + 40);
      for (const s of resolve(ctx, year)) if (!seen.has(s)) { seen.add(s); notes.push(s); }
    }
    if (ys.length) lastYear = +ys[ys.length - 1][1];
  }
  return notes;
}
