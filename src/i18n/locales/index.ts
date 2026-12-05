import type { TranslationStrings } from '../translations';
import { vi } from './vi';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { pt } from './pt';
import { tr } from './tr';

// Weitere Sprachen: Datei src/i18n/locales/<code>.ts anlegen und hier eintragen.
// Fehlende Texte werden automatisch durch Englisch ersetzt.
export const bundledLocales: Record<string, Partial<TranslationStrings>> = {
  vi,
  es,
  fr,
  it,
  pt,
  tr,
};
