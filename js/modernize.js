// Übertragung historischer Schreibweisen ins heutige Deutsch + Erklärungen.
// Grundlage: Orthographische Konferenz 1901, typische Schreibungen des 18./19. Jh.,
// Abkürzungen aus Kirchenbüchern und Standesamtsregistern.
import { explainDates } from './kalender.js';
import { explainWords } from './glossar.js';

// Ganze Wörter (Kleinschreibung als Schlüssel, Großschreibung wird übernommen)
const WORDS = {
  seyn: 'sein', seyd: 'seid', bey: 'bei', beym: 'beim', zwey: 'zwei', drey: 'drei', frey: 'frei', frei: 'frei',
  thun: 'tun', thut: 'tut', that: 'tat', thaten: 'taten', thät: 'tät', gethan: 'getan', thue: 'tue',
  theil: 'Teil', theile: 'Teile', theilen: 'teilen', theilung: 'Teilung', theils: 'teils', theilt: 'teilt', getheilt: 'geteilt',
  thür: 'Tür', thüre: 'Türe', thüren: 'Türen', thal: 'Tal', thäler: 'Täler', thau: 'Tau', thon: 'Ton', thor: 'Tor', thore: 'Tore',
  thier: 'Tier', thiere: 'Tiere', thräne: 'Träne', thränen: 'Tränen', thurm: 'Turm', thüringen: 'Thüringen',
  thaler: 'Taler', thalern: 'Talern', thal: 'Tal',
  noth: 'Not', nöthig: 'nötig', muth: 'Mut', werth: 'Wert', werthe: 'Werte', rath: 'Rat', räthe: 'Räte', rathhaus: 'Rathaus',
  wirth: 'Wirt', wirthin: 'Wirtin', wirthshaus: 'Wirtshaus', gastwirth: 'Gastwirt', loth: 'Lot', roth: 'rot', todt: 'tot', todte: 'Tote',
  brodt: 'Brot', brod: 'Brot', waare: 'Ware', waaren: 'Waren', loos: 'Los', moos: 'Moos', haar: 'Haar',
  hülfe: 'Hilfe', giebt: 'gibt', gieng: 'ging', giengen: 'gingen', fieng: 'fing', hieng: 'hing',
  daß: 'dass', muß: 'muss', mußte: 'musste', mußten: 'mussten', laß: 'lass', läßt: 'lässt', faß: 'Fass', fluß: 'Fluss', schluß: 'Schluss',
  kuß: 'Kuss', küße: 'Küsse', küssen: 'Küssen', gewiß: 'gewiss', wißen: 'wissen', wußte: 'wusste', biß: 'bis', bißchen: 'bisschen',
  erzeigt: 'erzeugt', ehelich: 'ehelich', copulirt: 'kopuliert (getraut)', copulation: 'Kopulation (Trauung)', getraut: 'getraut',
  ceremonie: 'Zeremonie', ceremonien: 'Zeremonien', centner: 'Zentner', cammer: 'Kammer', capital: 'Kapital', canzlei: 'Kanzlei',
  compagnie: 'Kompanie', kompagnie: 'Kompanie', comptoir: 'Kontor', concert: 'Konzert', creditor: 'Kreditor',
  wittwe: 'Witwe', wittwer: 'Witwer', verwittwet: 'verwitwet', jänner: 'Januar',
  mitzutheilen: 'mitzuteilen', mittheilen: 'mitteilen', mittheilung: 'Mitteilung', urtheil: 'Urteil', vortheil: 'Vorteil', nachtheil: 'Nachteil',
  unterthan: 'Untertan', unterthänig: 'untertänig', unterthänigst: 'untertänigst', gemüth: 'Gemüt', güte: 'Güte', blüthe: 'Blüte',
  athem: 'Atem', athmen: 'atmen', heirath: 'Heirat', heirathen: 'heiraten', verheirathet: 'verheiratet', monath: 'Monat', monathe: 'Monate',
  gemeinderath: 'Gemeinderat', hofrath: 'Hofrat', vorrath: 'Vorrat', zierrath: 'Zierrat', armuth: 'Armut', wermuth: 'Wermut',
  sammt: 'samt', nebst: 'nebst', itzt: 'jetzt', izt: 'jetzt', jezt: 'jetzt', ietzt: 'jetzt', ohngefähr: 'ungefähr', ohne: 'ohne',
  hiemit: 'hiermit', hiedurch: 'hierdurch', allhier: 'hier (allhier)', allda: 'dort (allda)', dahier: 'hier (dahier)', ebendaselbst: 'ebenda',
  sonnabend: 'Samstag (Sonnabend)', hornung: 'Februar (Hornung)',
};

// Wortteile (Endungen / Silben)
const PARTS = [
  [/thum(s|e|er|es)?\b/g, 'tum$1'],          // Eigenthum -> Eigentum
  [/thüm/g, 'tüm'],
  [/niß\b/g, 'nis'], [/nisse\b/g, 'nisse'], [/nißes\b/g, 'nisses'],
  [/([a-zäöü])iren\b/g, '$1ieren'], [/([a-zäöü])irt(e|en|er|es)?\b/g, '$1iert$2'], [/([a-zäöü])irung/g, '$1ierung'],
  [/([^aeiouäöü])ey([^a-zäöü]|$)/g, '$1ei$2'],
];

// Abkürzungen aus Kirchenbüchern, Registern und Briefen
const ABBR = {
  'geb.': 'geboren/geborene', 'gest.': 'gestorben', 'get.': 'getauft', 'gef.': 'gefallen', 'begr.': 'begraben', 'cop.': 'getraut (copuliert)',
  'verh.': 'verheiratet', 'verw.': 'verwitwet', 'led.': 'ledig', 'ev.': 'evangelisch', 'evang.': 'evangelisch', 'kath.': 'katholisch', 'luth.': 'lutherisch',
  'ref.': 'reformiert', 'isr.': 'israelitisch', 'Ehefr.': 'Ehefrau', 'Wwe.': 'Witwe', 'Wwr.': 'Witwer', 'Wittib': 'Witwe',
  'Nr.': 'Nummer', 'Hs.': 'Haus', 'Hsnr.': 'Hausnummer', 'Pfr.': 'Pfarrer', 'Kpl.': 'Kaplan', 'Lt.': 'Leutnant', 'Gefr.': 'Gefreiter',
  'Uffz.': 'Unteroffizier', 'Inf.': 'Infanterie', 'Rgt.': 'Regiment', 'Komp.': 'Kompanie', 'Batl.': 'Bataillon',
  'Hr.': 'Herr', 'Hrn.': 'Herrn', 'Fr.': 'Frau', 'Frl.': 'Fräulein', 'Sr.': 'Seiner', 'Ew.': 'Euer', 'Hochwohlgeb.': 'Hochwohlgeboren',
  'Thlr.': 'Taler', 'Rthlr.': 'Reichstaler', 'fl.': 'Gulden', 'kr.': 'Kreuzer', 'Xr.': 'Kreuzer', 'Sgr.': 'Silbergroschen', 'Pf.': 'Pfennig', 'Mk.': 'Mark',
  'd. J.': 'dieses Jahres', 'd. M.': 'dieses Monats', 'v. J.': 'vorigen Jahres', 'u.': 'und', 'resp.': 'beziehungsweise', 'sc.': 'nämlich',
  'p. p.': 'und so weiter (perge perge)', 'etc.': 'und so weiter', 'sel.': 'selig (verstorben)',
  'Br.': 'Bruder', 'Schw.': 'Schwester', 'Ao.': 'im Jahr (anno)', 'a. c.': 'dieses Jahres (anni currentis)', 'dto.': 'desgleichen (dito)', 'do.': 'desgleichen (dito)',
  'St.': 'Sankt', 'Joh.': 'Johann', 'Gottl.': 'Gottlieb', 'Chr.': 'Christian/Christoph', 'Friedr.': 'Friedrich', 'Wilh.': 'Wilhelm', 'Heinr.': 'Heinrich',
  'Mar.': 'Maria', 'Cath.': 'Catharina', 'Elis.': 'Elisabeth', 'Marg.': 'Margaretha', 'Dor.': 'Dorothea', 'Jgfr.': 'Jungfrau', 'Jggs.': 'Junggeselle',
  'Gde.': 'Gemeinde', 'Kr.': 'Kreis', 'Amtsg.': 'Amtsgericht', 'Bürgerm.': 'Bürgermeister', 'Taglöhn.': 'Tagelöhner', 'Bauersm.': 'Bauersmann',
  'ehel.': 'ehelich', 'unehel.': 'unehelich', 'S.': 'Sohn', 'T.': 'Tochter', 'Tr.': 'Trauung', 'Pat.': 'Pate', 'Gev.': 'Gevatter (Pate)',
  // Kirchenbuch-Latein
  'bapt.': 'getauft (baptizatus/-a)', 'nat.': 'geboren (natus/-a)', 'ob.': 'gestorben (obiit)', 'sepult.': 'begraben (sepultus/-a)',
  'fil.': 'Sohn/Tochter (filius/filia)', 'leg.': 'ehelich (legitimus)', 'illeg.': 'unehelich (illegitimus)', 'vid.': 'verwitwet (viduus/vidua)',
  'test.': 'Zeuge/Pate (testis)', 'patr.': 'Pate (patrinus)', 'conj.': 'Eheleute (coniuges)', 'pp.': 'und so weiter', 'weil.': 'weiland (verstorben)', '†': 'gestorben',
  // Briefe und Akten
  'dergl.': 'dergleichen', 'desgl.': 'desgleichen', 'ejusd.': 'desselben (Monats/Jahres)', 'h. a.': 'dieses Jahres (huius anni)', 'a. p.': 'vorigen Jahres (anni praeteriti)',
  'c. a.': 'mit Zubehör (cum annexis)', 's. v.': 'mit Verlaub (salva venia)', 'P. S.': 'Nachschrift', 'N. S.': 'Nachschrift', 'NB.': 'merke wohl (nota bene)',
  'Ew. Hochw.': 'Euer Hochwürden', 'Hochw.': 'Hochwürden', 'Hochgeb.': 'Hochgeboren', 'Wohlgeb.': 'Wohlgeboren', 'Exc.': 'Exzellenz', 'Durchl.': 'Durchlaucht',
  'gehors.': 'gehorsam(st)', 'ergeb.': 'ergeben(st)', 'unterth.': 'untertänig(st)', 'dienstl.': 'dienstlich', 'Hochl.': 'hochlöblich',
  'Kgl.': 'Königlich', 'Königl.': 'Königlich', 'Kais.': 'Kaiserlich', 'Großh.': 'Großherzoglich', 'Hzgl.': 'Herzoglich', 'Fürstl.': 'Fürstlich',
  'Reg.': 'Regierung', 'Dep.': 'Departement', 'Prot.': 'Protokoll', 'Rescr.': 'Erlass (Reskript)', 'Rel.': 'Bericht (Relation)',
  'Fol.': 'Blatt (folio)', 'fol.': 'Blatt (folio)', 'pag.': 'Seite (pagina)', 'Cap.': 'Kapitel', 'Art.': 'Artikel', 'Beil.': 'Beilage', 'Anl.': 'Anlage',
  'Kgl. Maj.': 'Königliche Majestät', 'Maj.': 'Majestät', 'Mstr.': 'Meister', 'Ksm.': 'Kaufmann', 'Wittw.': 'Witwe', '*': 'geboren', '⚭': 'verheiratet',
};

// Monats- und Datumsangaben
const MONTHS = {
  '7bris': 'September', '7ber': 'September', '8bris': 'Oktober', '8ber': 'Oktober', '9bris': 'November', '9ber': 'November',
  'Xbris': 'Dezember', 'xbris': 'Dezember', '10bris': 'Dezember', '10ber': 'Dezember', 'Xber': 'Dezember',
  'Jänner': 'Januar', 'Hartung': 'Januar', 'Hornung': 'Februar', 'Lenzing': 'März', 'Lenzmond': 'März', 'Ostermond': 'April',
  'Wonnemond': 'Mai', 'Brachet': 'Juni', 'Brachmond': 'Juni', 'Heuet': 'Juli', 'Heumond': 'Juli', 'Ernting': 'August', 'Erntemond': 'August',
  'Scheiding': 'September', 'Herbstmond': 'September', 'Gilbhart': 'Oktober', 'Weinmond': 'Oktober', 'Nebelung': 'November',
  'Windmond': 'November', 'Julmond': 'Dezember', 'Christmond': 'Dezember', 'Sonnabend': 'Samstag',
};

function keepCase(src, rep) {
  if (src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase()) return rep[0].toUpperCase() + rep.slice(1);
  return rep;
}

// ß -> ss nach Reform 1996 (nach kurzem Vokal); Heuristik über bekannte Muster
function fixEszett(w) {
  if (!w.includes('ß')) return w;
  const lw = w.toLowerCase();
  const short = /(daß|muß|faß|fluß|schluß|kuß|haß|naß|biß|riß|schoß|schloß|genoß|goß|floß|roß|guß|schuß|gewiß|laß|läßt|wußt|mußt|ißt|vergißt|paß|fäß|flüß|schlüß|küß|bißch|abschluß|beschluß|verlaß|anlaß|nachlaß|erlaß|zeugniß|kenntniß|ereigniß|bündniß|begräbniß|gefängniß|verhältniß|geheimniß)/;
  if (short.test(lw)) return w.replace(/ß/g, 'ss');
  return w;
}

export function modernize(text, { abbr = true, dates = true, learned = {} } = {}) {
  const notes = new Set();
  let out = text.replace(/ſ/g, 's').replace(/[ꝛ]/g, 'r');
  // gelernte Modernisierungen des Nutzers zuerst
  for (const [a, b] of Object.entries(learned)) out = out.replace(new RegExp(`\\b${escapeRe(a)}\\b`, 'g'), b);
  out = out.replace(/[A-Za-zÄÖÜäöüß]+/g, w => {
    const lw = w.toLowerCase();
    let r = WORDS[lw];
    if (r) {
      if (r !== w) notes.add(`„${w}“ → „${r}“ (alte Schreibung)`);
      return /^[A-ZÄÖÜ]/.test(r) ? r : keepCase(w, r);
    }
    let m = w;
    // th -> t in alten Stämmen (nicht in Fremdwörtern wie Theater, Thema, Mathematik, Apotheke)
    if (/th/i.test(m) && !/(schulthei|gutheiß|guthei|theat|them|thek|thol|theo|thes|thron|rhyth|mathe|ethi|ortho|method|athlet|sympath|thomas|thüring|lothring|elisabeth|matthä|matth|bartholo|goethe|thomä|dorothe|theres|theod|thusnelda|esther|ruth|edith|judith|günther|walther|lothar|berthold|bertha|martha|agatha|katharina|catharina)/i.test(m)) {
      const before = m;
      m = m.replace(/(?<=[a-zäöü])th(?=[a-zäöü])|^Th(?=[aeiouäöüy])|^th(?=[aeiouäöü])|th$|th(?=e?s$)/g, s => s[0] === 'T' ? 'T' : 't');
      if (m !== before) notes.add(`„${before}“ → „${m}“ (th → t, Reform 1901)`);
    }
    for (const [re, rep] of PARTS) m = m.replace(re, rep);
    m = fixEszett(m);
    if (/^C[aouälr]/.test(m) && m.length > 4 && !/^(Carl|Caspar|Christ|Claus|Clara|Cäcilie|Conrad|Constan|Cornel|Cölln)/.test(m)) {
      const k = 'K' + m.slice(1);
      notes.add(`„${m}“ → „${k}“ (C → K)`);
      m = k;
    }
    if (m !== w) notes.add(`„${w}“ → „${m}“`);
    return m;
  });
  if (dates) {
    for (const [a, b] of Object.entries(MONTHS)) {
      const re = new RegExp(`(^|[^A-Za-zÄÖÜäöüß0-9])${escapeRe(a)}(?![A-Za-zäöü])`, 'g');
      if (re.test(out)) { out = out.replace(re, `$1${b}`); notes.add(`„${a}“ = ${b}`); }
    }
  }
  if (dates) for (const n of explainDates(text)) notes.add(`📅 ${n}`);
  if (abbr) for (const n of explainWords(text)) notes.add(`📖 ${n}`);
  if (abbr) {
    for (const [a, b] of Object.entries(ABBR)) {
      const re = new RegExp(`(^|\\s)${escapeRe(a)}(?=\\s|$|,)`, 'g');
      if (re.test(out)) { notes.add(`Abkürzung „${a}“ = ${b}`); out = out.replace(re, `$1${a.length <= 2 && /[*†⚭]/.test(a) ? b : `${a} [${b}]`}`); }
    }
  }
  return { text: out, notes: [...notes] };
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const _test = { WORDS, ABBR, MONTHS };
