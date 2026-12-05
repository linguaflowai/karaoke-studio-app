type Info = { country?: string; symbol?: string; native: string };

export const showNative = true;

export const languageInfo: Record<string, Info> = {
  en: { country: 'GB', native: 'English' },
  es: { country: 'ES', native: 'Español' },
  vi: { country: 'VN', native: 'Tiếng Việt' },
  fr: { country: 'FR', native: 'Français' },
  de: { country: 'DE', native: 'Deutsch' },
  it: { country: 'IT', native: 'Italiano' },
  pt: { country: 'PT', native: 'Português' },
  ja: { country: 'JP', native: '日本語' },
  ko: { country: 'KR', native: '한국어' },
  zh: { country: 'CN', native: '中文' },
  yue: { country: 'HK', native: '粵語' },
  ru: { country: 'RU', native: 'Русский' },
  tr: { country: 'TR', native: 'Türkçe' },
  ar: { country: 'SA', native: 'العربية' },
  hi: { country: 'IN', native: 'हिन्दी' },
  tl: { country: 'PH', native: 'Filipino' },
  th: { country: 'TH', native: 'ภาษาไทย' },
  id: { country: 'ID', native: 'Bahasa Indonesia' },
  ms: { country: 'MY', native: 'Bahasa Melayu' },
  nl: { country: 'NL', native: 'Nederlands' },
  pl: { country: 'PL', native: 'Polski' },
  uk: { country: 'UA', native: 'Українська' },
  sv: { country: 'SE', native: 'Svenska' },
  el: { country: 'GR', native: 'Ελληνικά' },
  da: { country: 'DK', native: 'Dansk' },
  no: { country: 'NO', native: 'Norsk' },
  fi: { country: 'FI', native: 'Suomi' },
  cs: { country: 'CZ', native: 'Čeština' },
  hu: { country: 'HU', native: 'Magyar' },
  ro: { country: 'RO', native: 'Română' },
  hr: { country: 'HR', native: 'Hrvatski' },
  sr: { country: 'RS', native: 'Српски' },
  sk: { country: 'SK', native: 'Slovenčina' },
  sl: { country: 'SI', native: 'Slovenščina' },
  bg: { country: 'BG', native: 'Български' },
  he: { country: 'IL', native: 'עברית' },
  fa: { country: 'IR', native: 'فارسی' },
  sw: { country: 'KE', native: 'Kiswahili' },
  am: { country: 'ET', native: 'አማርኛ' },
  yo: { country: 'NG', native: 'Èdè Yorùbá' },
  zu: { country: 'ZA', native: 'isiZulu' },
  af: { country: 'ZA', native: 'Afrikaans' },
  bn: { country: 'BD', native: 'বাংলা' },
  ur: { country: 'PK', native: 'اردو' },
  ta: { country: 'IN', native: 'தமிழ்' },
  te: { country: 'IN', native: 'తెలుగు' },
  pa: { country: 'IN', native: 'ਪੰਜਾਬੀ' },
  my: { country: 'MM', native: 'မြန်မာစာ' },
  km: { country: 'KH', native: 'ភាសាខ្មែរ' },
  lo: { country: 'LA', native: 'ພາສາລາວ' },
  mn: { country: 'MN', native: 'Монгол' },
  ka: { country: 'GE', native: 'ქართული' },
  hy: { country: 'AM', native: 'Հայերեն' },
  sq: { country: 'AL', native: 'Shqip' },
  lt: { country: 'LT', native: 'Lietuvių' },
  lv: { country: 'LV', native: 'Latviešu' },
  et: { country: 'EE', native: 'Eesti' },
  eu: { country: 'ES', native: 'Euskara' },
  ca: { country: 'AD', native: 'Català' },
  ga: { country: 'IE', native: 'Gaeilge' },
  is: { country: 'IS', native: 'Íslenska' },
  qu: { country: 'PE', native: 'Runasimi' },
  gn: { country: 'PY', native: "Avañe'ẽ" },
  nv: { symbol: '\u{1FAB6}', native: 'Diné bizaad' },
  eo: { symbol: '\u{1F7E2}', native: 'Esperanto' },
  la: { symbol: '\u{1F3DB}', native: 'Lingua Latina' },
  sa: { symbol: '\u{1F549}', native: 'संस्कृतम्' },
  grc: { symbol: '\u{1F3FA}', native: 'Ἑλληνική' },
};

export function flagFor(code: string): string {
  const info = languageInfo[code];
  if (!info) return '';
  if (info.symbol) return info.symbol;
  if (!info.country) return '';
  return Array.from(info.country.toUpperCase())
    .map((c) => String.fromCodePoint(127397 + c.charCodeAt(0)))
    .join('');
}
