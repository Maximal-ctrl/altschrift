// Schrifttafel (Kurrent / Fraktur) mit Verwechslungs-Hinweisen und Lese-Training.

export const TIPS = {
  kurrent: {
    e: 'Kurrent-e besteht aus zwei kleinen Abstrichen – sieht aus wie ein lateinisches n!',
    n: 'Kurrent-n sieht aus wie ein lateinisches u oder m-Teil. Oft mit e verwechselt.',
    u: 'Das u trägt einen Bogen (u-Bogen) darüber – sonst wäre es nicht vom n zu unterscheiden.',
    h: 'Das h hat eine Schlinge unter der Grundlinie, oben eine Schleife – erinnert an ein f.',
    s: 'Rundes s (Schluss-s) nur am Wortende, sieht aus wie eine kleine 6 oder ein b.',
    'ſ': 'Langes s am Wort- und Silbenanfang: hoch, mit Unterlänge – leicht mit h oder f zu verwechseln.',
    r: 'Das r ähnelt einem kleinen v oder w mit Häkchen.',
    k: 'Das k hat oben eine Schleife und ähnelt einem R.',
    c: 'Das c kommt fast nur in ch und ck vor: kleiner Haken.',
    d: 'Das d hat oben eine nach links gerollte Schleife.',
    x: 'Das x erinnert an ein r mit Unterlänge.',
    z: 'Das z hat eine Unterschlinge wie eine 3.',
    p: 'Das p beginnt mit einem Aufstrich und hat eine lange Unterlänge.',
    v: 'Das v beginnt oben mit einer Schleife; ähnelt w.',
    w: 'Das w ähnelt einem doppelten v – nicht mit r verwechseln.',
    y: 'Das y hat einen Punkt- oder Strichpaar und eine Unterlänge.',
    i: 'Der i-Punkt ist oft ein kleiner Strich oder Haken.',
    G: 'Großbuchstaben haben ausladende Schleifen – oft nur aus dem Wortzusammenhang lesbar.',
    'ß': 'Das ß entsteht aus ſ + z (Unterlänge).',
  },
  fraktur: {
    'ſ': 'Langes ſ: ohne Querstrich rechts – das f hat einen durchgehenden Querbalken.',
    f: 'f hat einen Querbalken, der rechts übersteht – anders als das lange ſ.',
    k: 'k und t ähneln sich; k hat oben eine Schleife.',
    t: 't ist kleiner als k und ohne Schleife.',
    r: 'r und x verwechselt man leicht.',
    B: 'B, V und R sehen sich ähnlich – auf die rechte Hälfte achten.',
    V: 'V, B und R sehen sich ähnlich.',
    C: 'C, E, G und T ähneln sich stark.',
    E: 'E hat einen mittleren Strich, sonst wie C.',
    I: 'I und J sind in Fraktur oft gleich.',
    J: 'J und I sind in Fraktur oft gleich.',
    N: 'N und R verwechselt man leicht.',
    X: 'X sieht ganz anders aus als heute.',
  },
};

// Sütterlin ist eine vereinfachte, senkrechte Kurrent – dieselben Fallen, plus ein paar eigene
TIPS.suetterlin = {
  ...TIPS.kurrent,
  e: 'Sütterlin-e: zwei schmale, senkrechte Abstriche – wie ein lateinisches n. Häufigster Lesefehler!',
  n: 'Sütterlin-n: sieht aus wie ein lateinisches u – nur der u-Bogen unterscheidet n und u.',
  h: 'Das h hat oben eine Schleife und unten eine Schlinge unter die Grundlinie.',
  s: 'Rundes s am Wortende: wie eine kleine, geschlossene 6.',
  r: 'Sütterlin-r: kurzer Abstrich mit kleinem Bogen – leicht mit e oder v zu verwechseln.',
  x: 'Das x sieht aus wie ein r mit Unterlänge.',
  D: 'Das große D ähnelt einem lateinischen O mit Schleife.',
  G: 'Das große G ähnelt einem lateinischen G, aber mit Unterschleife.',
  S: 'Das große S ähnelt einem lateinischen G.',
};

export function longS(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1] || ' ';
    out += c === 's' && /[A-Za-zÄÖÜäöüß]/.test(n) ? 'ſ' : c;
  }
  return out;
}

export function renderGrid(el, style, tipsEl) {
  const letters = [...'abcdefghijklmnopqrſsßtuvwxyzäöü', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ', ...'0123456789'];
  el.innerHTML = '';
  for (const ch of letters) {
    const tip = TIPS[style][ch];
    const d = document.createElement('div');
    d.className = 'abc' + (tip ? ' warn' : '');
    d.title = tip || '';
    d.innerHTML = `<div class="g ${style}">${ch}</div><div class="m">${ch === 'ſ' ? 'langes s' : ch === 's' ? 'rundes s' : ch}${tip ? ' ⚠' : ''}</div>`;
    d.onclick = () => { tipsEl.innerHTML = `<b>${ch}</b>: ${tip || 'Keine besondere Verwechslungsgefahr.'}`; };
    el.appendChild(d);
  }
  tipsEl.innerHTML = '⚠ = häufige Verwechslung. Klicke auf einen Buchstaben für Hinweise.';
}

const QUIZ = [
  'Mutter', 'Vater', 'Liebe', 'Bruder', 'Schwester', 'geboren', 'gestorben', 'getauft', 'Kirche', 'Pfarrer', 'Haus', 'Brief',
  'Sonntag', 'Weihnachten', 'herzlich', 'Grüße', 'Sohn', 'Tochter', 'Eltern', 'Hochzeit', 'Bauer', 'Schmied', 'Müller', 'Krieg',
  'Feldpost', 'Gesundheit', 'Wetter', 'Ernte', 'schreiben', 'Zeilen', 'Kinder', 'Großmutter', 'Taufe', 'Witwe', 'ledig', 'Zeugen',
  'Januar', 'Dezember', 'neunzehnhundert', 'Schuhmacher', 'Bürgermeister', 'Gemeinde', 'Erbschaft', 'Testament', 'Rechnung',
  'Theil', 'seyn', 'Noth', 'Wirth', 'Gulden', 'Thaler', 'Kreuzer', 'Gott', 'segne', 'Euch', 'Wiedersehen', 'Heimat',
];

export function quiz(state, wordEl, resEl, scoreEl) {
  state.score ??= { ok: 0, n: 0 };
  const next = () => {
    state.word = QUIZ[Math.floor(Math.random() * QUIZ.length)];
    wordEl.textContent = longS(state.word);
    resEl.textContent = '';
  };
  const check = guess => {
    const ok = guess.trim().toLowerCase() === state.word.toLowerCase();
    state.score.n++; if (ok) state.score.ok++;
    resEl.innerHTML = ok ? `✅ Richtig: <b>${state.word}</b>` : `❌ Gesucht war <b>${state.word}</b>. ${hint(state.word)}`;
    scoreEl.textContent = `${state.score.ok} / ${state.score.n}`;
    return ok;
  };
  return { next, check };
}

function hint(w) {
  const tips = [...new Set([...longS(w)].map(c => TIPS.kurrent[c]).filter(Boolean))];
  return tips.length ? 'Tipp: ' + tips.slice(0, 2).join(' ') : '';
}
