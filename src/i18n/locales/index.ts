import type { TranslationStrings } from '../translations';
import { es } from './es';
import { vi } from './vi';
import { fr } from './fr';
import { it } from './it';
import { pt } from './pt';
import { ja } from './ja';
import { ko } from './ko';
import { zh } from './zh';
import { yue } from './yue';
import { ru } from './ru';
import { tr } from './tr';
import { ar } from './ar';
import { hi } from './hi';
import { tl } from './tl';
import { th } from './th';
import { id } from './id';

// Wird von scripts/translate-fill.mjs automatisch aktualisiert.
// Fehlende Texte werden in der App durch Englisch ersetzt.
export const bundledLocales: Record<string, Partial<TranslationStrings>> = {
  es,
  vi,
  fr,
  it,
  pt,
  ja,
  ko,
  zh,
  yue,
  ru,
  tr,
  ar,
  hi,
  tl,
  th,
  id,
};
