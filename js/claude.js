// Optional: Claude Vision als zusätzliche "Expertin" – mit dem gelernten Wissen als Kontext.
import { knowledgeForPrompt } from './learn.js';

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@latest';
let sdkP = null;

export const settings = {
  get key() { return localStorage.getItem('ak_key') || ''; },
  get model() { return localStorage.getItem('ak_model') || 'claude-opus-5-5'; },
};

async function client() {
  if (!settings.key) throw new Error('Kein API-Schlüssel hinterlegt (⚙ Einstellungen).');
  sdkP ??= import(SDK_URL);
  const { default: Anthropic } = await sdkP;
  // Der Schlüssel gehört dem Nutzer selbst und bleibt in seinem Browser.
  return new Anthropic({ apiKey: settings.key, dangerouslyAllowBrowser: true });
}

async function ask({ system, content, maxTokens = 16000 }) {
  const c = await client();
  const params = {
    model: settings.model,
    max_tokens: maxTokens,
    system,
    output_config: { effort: 'high' },
    messages: [{ role: 'user', content }],
  };
  let res;
  if (settings.model !== 'claude-haiku-5-5') {
    // Server-seitiger Ausweichplan, falls ein Modell eine Anfrage ablehnt
    res = await c.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } else {
    res = await c.messages.create(params);
  }
  if (res.stop_reason === 'refusal') throw new Error('Claude hat die Anfrage abgelehnt.');
  return res.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
}

function knowledgeBlock() {
  const k = knowledgeForPrompt();
  const parts = [];
  if (k.rules.length) parts.push('Korrekturen, die der Nutzer früher vorgenommen hat (gelesen → richtig):\n' + k.rules.join('\n'));
  if (k.conf.length) parts.push('Typische Buchstaben-Verwechslungen in den Dokumenten dieses Nutzers:\n' + k.conf.join('\n'));
  if (k.words.length) parts.push('Namen und Wörter, die in diesen Dokumenten vorkommen:\n' + k.words.join(', '));
  if (k.ex.length) parts.push('Bereits bestätigte Zeilen aus ähnlichen Dokumenten:\n' + k.ex.map(t => '• ' + t).join('\n'));
  return parts.length ? '\n\n<gelerntes_wissen>\n' + parts.join('\n\n') + '\n</gelerntes_wissen>' : '';
}

const SYSTEM = `Du bist Expertin für deutsche Paläographie: Kurrent (deutsche Schreibschrift, 16.–20. Jh.), Sütterlin (1915–1941), Offenbacher Schrift, Fraktur, Schwabacher und Textura.
Transkribiere buchstabengetreu (diplomatisch): Behalte historische Schreibweisen (z. B. "Theil", "seyn", "daß") bei, schreibe das lange ſ als normales s, löse Abkürzungen NICHT auf, setze unleserliche Stellen als [?] und unsichere Lesungen als Wort[?].
Achte auf typische Verwechslungen: Kurrent-e sieht aus wie n, n wie u/m, h hat eine Unterschlinge, das lange s wie f/h, k wie R, r wie w/v, u trägt einen Bogen darüber, x/y/z unterscheiden sich durch Unterlängen; in Fraktur ähneln sich ſ/f, B/V/R, C/E/G/T, k/t, r/x.
Gib ausschließlich JSON zurück, ohne Markdown:
{"script":"Kurrent|Sütterlin|Fraktur|Latein|gemischt","lines":[{"text":"...","confidence":0.0-1.0}],"notes":"kurze Hinweise zu Schrift, Datierung, Besonderheiten"}`;

export async function transcribeImage(dataURL, { hint = '' } = {}) {
  const [, mime, b64] = dataURL.match(/^data:(image\/[a-z+]+);base64,(.*)$/) || [];
  const content = [
    { type: 'image', source: { type: 'base64', media_type: mime, data: b64 } },
    { type: 'text', text: `Transkribiere den Text auf diesem Bild Zeile für Zeile.${hint ? ' Hinweis: ' + hint : ''}${knowledgeBlock()}` },
  ];
  const txt = await ask({ system: SYSTEM, content });
  return parseJSON(txt);
}

export async function checkLine(dataURL, localReading) {
  const [, mime, b64] = dataURL.match(/^data:(image\/[a-z+]+);base64,(.*)$/) || [];
  const content = [
    { type: 'image', source: { type: 'base64', media_type: mime, data: b64 } },
    { type: 'text', text: `Dies ist EINE Zeile. Eine lokale Erkennung las: "${localReading}". Prüfe und gib die richtige Lesung zurück.${knowledgeBlock()}` },
  ];
  const r = parseJSON(await ask({ system: SYSTEM, content, maxTokens: 4000 }));
  return r.lines?.map(l => l.text).join(' ') ?? localReading;
}

export async function translate(text, lang) {
  const system = 'Du übersetzt historische deutsche Texte (18.–20. Jh.) sinngetreu. Erkläre veraltete Begriffe, Berufe, Maßeinheiten und Abkürzungen in eckigen Klammern. Gib nur die Übersetzung aus.';
  const target = lang === 'Einfaches Deutsch' ? 'leicht verständliches heutiges Deutsch' : lang;
  return ask({ system, content: [{ type: 'text', text: `Übersetze in ${target}:\n\n${text}` }], maxTokens: 8000 });
}

function parseJSON(txt) {
  const m = txt.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : txt); }
  catch { return { script: '?', lines: txt.split('\n').filter(Boolean).map(t => ({ text: t, confidence: 0.5 })), notes: '' }; }
}
