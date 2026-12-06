// Uebersetzt fehlende UI-Texte per Gemini in die Sprachen aus src/i18n/languages.ts.
// Aufruf (GitHub Actions): node --experimental-strip-types scripts/translate-fill.mjs
//
// Umgebungsvariablen:
//   GEMINI_API_KEY  (Pflicht, als Repository-Secret hinterlegen)
//   MAX_LANGS       Wie viele Sprachen in diesem Lauf (Standard 10)
//   ONLY            Nur diese Sprachcodes, durch Komma getrennt (leer = alle mit fehlenden Texten)
//   GEMINI_MODEL    Optional, ueberschreibt die Modellliste
//   MOCK=1          Testlauf ohne Netzwerk (schreibt Platzhalter-Texte)

import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES_DIR = path.join(ROOT, 'src', 'i18n', 'locales');

// Nicht uebersetzen: Links und im Code nicht mehr genutzte Texte
const SKIP_KEYS = new Set([
  'privacyUrl',
  'imprintUrl',
  'langDe',
  'langEn',
  'modeLocalTitle',
  'modeLocalDesc',
  'modeCloudTitle',
  'modeCloudDesc',
  'missingReplicateKeyWarn',
  'replicateKeyLabel',
]);
// de und en liegen vollstaendig in translations.ts
const SKIP_CODES = new Set(['en', 'de']);

const MAX_LANGS = Math.max(1, parseInt(process.env.MAX_LANGS || '10', 10) || 10);
const ONLY = (process.env.ONLY || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MOCK = process.env.MOCK === '1';
// Diese Schluessel in allen Sprachen neu uebersetzen (z. B. nach geaendertem englischem Text)
const REDO_KEYS = new Set(
  (process.env.REDO_KEYS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
const API_KEY = process.env.GEMINI_API_KEY || '';
const API = process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1beta';
const PAUSE_MS = Number(process.env.PAUSE_MS || '4500');
const CHUNK = 40;
// Dieselben Modelle wie im Schwesterprojekt (dort in Betrieb); zweites Modell prueft und ist Ersatz.
const MODEL_A = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MODEL_B = process.env.GEMINI_MODEL_B || 'gemini-3.1-flash-lite';

// Englische Sprachnamen fuer den Prompt (sonst Intl.DisplayNames)
const NAMES = {
  tl: 'Filipino (Tagalog)',
  no: 'Norwegian Bokmål',
  zh: 'Chinese (Simplified, Mainland China)',
  yue: 'Cantonese (Traditional Chinese, Hong Kong)',
  sr: 'Serbian (Cyrillic script)',
  grc: 'Ancient Greek',
  nv: 'Navajo (Diné bizaad)',
  gn: 'Guarani',
  qu: 'Quechua',
};

// Erwartete Schrift je Sprache; alle anderen gelten als lateinisch
const SCRIPT_OF = {
  ja: 'Han', zh: 'Han', yue: 'Han', ko: 'Hangul',
  ru: 'Cyrillic', uk: 'Cyrillic', bg: 'Cyrillic', sr: 'Cyrillic', mn: 'Cyrillic',
  ar: 'Arabic', fa: 'Arabic', ur: 'Arabic', he: 'Hebrew',
  el: 'Greek', grc: 'Greek', hy: 'Armenian', ka: 'Georgian',
  hi: 'Devanagari', sa: 'Devanagari', bn: 'Bengali', pa: 'Gurmukhi',
  ta: 'Tamil', te: 'Telugu', my: 'Myanmar', km: 'Khmer', lo: 'Lao', th: 'Thai', am: 'Ethiopic',
};

const SCRIPT_LIST = [
  'Latin', 'Cyrillic', 'Arabic', 'Hebrew', 'Greek', 'Armenian', 'Georgian',
  'Devanagari', 'Bengali', 'Gurmukhi', 'Tamil', 'Telugu', 'Thai', 'Lao', 'Khmer',
  'Myanmar', 'Ethiopic', 'Han', 'Hangul', 'Hiragana', 'Katakana',
];

const PLACEHOLDER = /\{[a-zA-Z]+\}/g;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileUrl = (p) => pathToFileURL(p).href;

const { translations } = await import(fileUrl(path.join(ROOT, 'src', 'i18n', 'translations.ts')));
const { languageInfo } = await import(fileUrl(path.join(ROOT, 'src', 'i18n', 'languages.ts')));

const sourceEn = Object.fromEntries(
  Object.entries(translations.en).filter(([k, v]) => !SKIP_KEYS.has(k) && typeof v === 'string')
);
const ALL_KEYS = Object.keys(sourceEn);

const localeFile = (code) => path.join(LOCALES_DIR, `${code}.ts`);

const loadExisting = async (code) => {
  if (!existsSync(localeFile(code))) return {};
  const mod = await import(`${fileUrl(localeFile(code))}?t=${Date.now()}`);
  const obj = mod[code] || {};
  return Object.fromEntries(
    Object.entries(obj).filter(
      ([k, v]) => k in sourceEn && !REDO_KEYS.has(k) && typeof v === 'string' && v.trim()
    )
  );
};

class ModelNotFound extends Error {}
class FatalApiError extends Error {}
class QuotaError extends Error {}

const languageName = (code) => {
  if (NAMES[code]) return NAMES[code];
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
};

const scriptGroup = (sc) => (sc === 'Hiragana' || sc === 'Katakana' ? 'Han' : sc);

const dominantScript = (text) => {
  const counts = {};
  for (const sc of SCRIPT_LIST) {
    const m = text.match(new RegExp(`\\p{Script=${sc}}`, 'gu'));
    if (m) counts[scriptGroup(sc)] = (counts[scriptGroup(sc)] || 0) + m.length;
  }
  let best = '';
  let max = 0;
  for (const [sc, n] of Object.entries(counts)) {
    if (n > max) {
      max = n;
      best = sc;
    }
  }
  return best;
};

const translatePrompt = (code, name, source) => `You are a professional localization translator for a mobile karaoke app.
Translate the values of the following JSON object from English into ${name} (language code "${code}").
Rules:
1. Return ONLY one JSON object with exactly the same keys. Do not add, remove or rename keys.
2. Translate naturally and idiomatically, as a native speaker would write it. Use a friendly, informal tone as usual in mobile apps. Keep button texts short.
3. Keep placeholders like {name} exactly as they are.
4. Keep unchanged: Karaoke Studio, Gemini, Google, LRC, .lrc, MP3, WAV, M4A, MP4, MOV, API. Keep a leading "+ " and a trailing "..." where present.
5. Use only the script and the official spelling and punctuation of ${name}. Do not leave English words except the names in rule 4.
6. Context: "Tempo" is the playback speed. "Vocal Assist" is the volume of a guide vocal track. "Instrumental" is the backing track without vocals. "Imprint" is the legal notice. "Keystore" is the secure key storage of the phone. "Stems" are separated audio tracks. "Surface" means the background color of cards.

${JSON.stringify(source, null, 1)}`;

const reviewPrompt = (code, name, source, draft) => `You are a native-speaker proofreader of ${name} (language code "${code}") for a mobile app.
Below are an English source and a draft translation as JSON with identical keys.
Check every value for meaning errors, unnatural wording, wrong grammar and spelling. Fix everything that is wrong.
Return ONLY one JSON object with exactly the same keys, containing the corrected translation. Keep placeholders like {name} unchanged. Keep the names Karaoke Studio, Gemini, Google, LRC, MP3, WAV, M4A, MP4, MOV and API unchanged.

English source:
${JSON.stringify(source, null, 1)}

Draft translation:
${JSON.stringify(draft, null, 1)}`;

const generate = async (model, prompt) => {
  const url = `${API}/models/${model}:generateContent`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
  };
  for (let attempt = 1; attempt <= 4; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
    } catch {
      await sleep(10000 * attempt);
      continue;
    }
    if (res.status === 404) throw new ModelNotFound(`Modell ${model} nicht gefunden`);
    if (res.status === 429 || res.status >= 500) {
      const text = await res.text();
      if (/PerDay|per day/i.test(text)) throw new QuotaError('Tageslimit erreicht');
      console.log(`  HTTP ${res.status}, warte ${20 * attempt} s`);
      await sleep(20000 * attempt);
      continue;
    }
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new FatalApiError(
        `HTTP ${res.status}: API-Key ungueltig, nicht gesetzt oder ohne Berechtigung`
      );
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cand = data?.candidates?.[0];
    if (cand?.finishReason && cand.finishReason !== 'STOP') {
      throw new Error(`Abbruch: ${cand.finishReason}`);
    }
    const text = (cand?.content?.parts || []).map((p) => p.text || '').join('');
    if (!text) throw new Error('Leere Antwort von Gemini');
    await sleep(PAUSE_MS);
    return text;
  }
  throw new Error('Zu viele Fehlversuche');
};

const parseJsonObject = (text) => {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const obj = JSON.parse(cleaned);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Kein JSON-Objekt');
  return obj;
};

const validate = (code, part, out) => {
  const problems = [];
  for (const [k, src] of Object.entries(part)) {
    const v = out[k];
    if (typeof v !== 'string' || !v.trim()) {
      problems.push(`fehlt: ${k}`);
      continue;
    }
    const a = (src.match(PLACEHOLDER) || []).sort().join();
    const b = (v.match(PLACEHOLDER) || []).sort().join();
    if (a !== b) problems.push(`Platzhalter: ${k}`);
    if (v.length > src.length * 4 + 20) problems.push(`zu lang: ${k}`);
  }
  const want = SCRIPT_OF[code] || 'Latin';
  const got = dominantScript(Object.keys(part).map((k) => out[k] || '').join(' '));
  if (got && got !== want) problems.push(`falsche Schrift (${got} statt ${want})`);
  return problems;
};

// Uebersetzt die Texte in Bloecken: Entwurf, Pruefung, Validierung
const translateOne = async (code, name, source) => {
  if (MOCK) {
    return {
      ok: true,
      result: Object.fromEntries(Object.entries(source).map(([k, v]) => [k, `[${code}] ${v}`])),
    };
  }
  const keys = Object.keys(source);
  const result = {};
  for (let i = 0; i < keys.length; i += CHUNK) {
    const part = Object.fromEntries(keys.slice(i, i + CHUNK).map((k) => [k, source[k]]));
    let draft = null;
    let problem = 'unbekannt';
    for (let round = 1; round <= 3 && !draft; round++) {
      try {
        const model = round === 2 ? MODEL_B : MODEL_A;
        const out = parseJsonObject(await generate(model, translatePrompt(code, name, part)));
        const problems = validate(code, part, out);
        if (problems.length === 0) draft = out;
        else problem = problems.slice(0, 3).join('; ');
      } catch (e) {
        if (e instanceof QuotaError || e instanceof FatalApiError) throw e;
        problem = String(e.message || e).slice(0, 120);
      }
    }
    if (!draft) return { ok: false, note: problem };
    let final = draft;
    try {
      const out = parseJsonObject(await generate(MODEL_B, reviewPrompt(code, name, part, draft)));
      if (validate(code, part, out).length === 0) final = out;
    } catch (e) {
      if (e instanceof QuotaError || e instanceof FatalApiError) throw e;
    }
    for (const k of Object.keys(part)) result[k] = final[k].trim();
  }
  return { ok: true, result };
};

const writeLocale = async (code, merged) => {
  const lines = [
    "import type { TranslationStrings } from '../translations';",
    '',
    `// Maschinell uebersetzt (Gemini) und per Skript ergaenzt: scripts/translate-fill.mjs`,
    `export const ${code}: Partial<TranslationStrings> = {`,
  ];
  for (const key of ALL_KEYS) {
    if (typeof merged[key] === 'string') lines.push(`  ${key}: ${JSON.stringify(merged[key])},`);
  }
  lines.push('};', '');
  await mkdir(LOCALES_DIR, { recursive: true });
  await writeFile(localeFile(code), lines.join('\n'), 'utf8');
};

const writeIndex = async () => {
  const files = (await readdir(LOCALES_DIR))
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .map((f) => f.replace(/\.ts$/, ''));
  const order = Object.keys(languageInfo);
  files.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
  const lines = ["import type { TranslationStrings } from '../translations';"];
  for (const c of files) lines.push(`import { ${c} } from './${c}';`);
  lines.push(
    '',
    '// Wird von scripts/translate-fill.mjs automatisch aktualisiert.',
    '// Fehlende Texte werden in der App durch Englisch ersetzt.',
    'export const bundledLocales: Record<string, Partial<TranslationStrings>> = {'
  );
  for (const c of files) lines.push(`  ${c},`);
  lines.push('};', '');
  await writeFile(path.join(LOCALES_DIR, 'index.ts'), lines.join('\n'), 'utf8');
};

// ---------------------------------------------------------------- Ablauf
if (!MOCK && !API_KEY) {
  console.error('FEHLER: GEMINI_API_KEY ist nicht gesetzt (Repository-Secret anlegen).');
  process.exit(1);
}

const candidates = (ONLY.length ? ONLY : Object.keys(languageInfo)).filter(
  (c) => languageInfo[c] && !SKIP_CODES.has(c)
);
const unknown = ONLY.filter((c) => !languageInfo[c]);
if (unknown.length) console.log(`Unbekannte Sprachcodes ignoriert: ${unknown.join(', ')}`);

const pending = [];
for (const code of candidates) {
  const existing = await loadExisting(code);
  const missing = ALL_KEYS.filter((k) => !(k in existing));
  if (missing.length) pending.push({ code, existing, missing });
}

console.log(`Sprachen mit fehlenden Texten: ${pending.length}. Dieser Lauf: max. ${MAX_LANGS}.`);

let done = 0;
let failed = 0;
try {
  for (const item of pending.slice(0, MAX_LANGS)) {
    const { code, existing, missing } = item;
    const name = languageName(code);
    console.log(`-> ${code} (${name}): ${missing.length} Texte`);
    try {
      const source = Object.fromEntries(missing.map((k) => [k, sourceEn[k]]));
      const r = await translateOne(code, name, source);
      if (r.ok) {
        await writeLocale(code, { ...existing, ...r.result });
        console.log(`   ergaenzt`);
        done++;
      } else {
        console.log(`   abgelehnt (${r.note})`);
        failed++;
      }
    } catch (e) {
      if (e instanceof QuotaError || e instanceof FatalApiError) throw e;
      failed++;
      console.error(`   FEHLER bei ${code}: ${e?.message || e}`);
    }
  }
} catch (e) {
  if (e instanceof QuotaError) {
    console.log('Tageslimit von Google erreicht. Der bisherige Stand wird gespeichert.');
  } else {
    console.error(`Lauf unterbrochen: ${String(e?.message || e).slice(0, 200)}`);
    failed++;
  }
}

await writeIndex();
const remaining = Math.max(0, pending.length - done);
console.log(`Fertig: ${done} Sprache(n) ergaenzt, ${failed} Fehler. Noch offen: ${remaining}.`);
if (failed > 0) process.exitCode = 1;
