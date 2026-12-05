import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LanguagePreference } from '../types/karaoke';
import { translations, TranslationStrings } from './translations';
import { languageInfo } from './languages';
import { bundledLocales } from './locales';

const LANG_STORAGE_KEY = '@karaoke_studio_lang_pref';

// Abweichende Sprachcodes einzelner Android-Geraete auf unsere Codes abbilden
const CODE_ALIASES: Record<string, string> = {
  nb: 'no',
  nn: 'no',
  iw: 'he',
  in: 'id',
  fil: 'tl',
  cmn: 'zh',
};

interface I18nContextValue {
  preference: LanguagePreference;
  locale: string;
  t: TranslationStrings;
  setPreference: (pref: LanguagePreference) => Promise<void>;
}

const detectSystemLocale = (): string => {
  const locales = Localization.getLocales();
  const raw = locales[0]?.languageCode?.toLowerCase() ?? 'en';
  const code = CODE_ALIASES[raw] ?? raw;
  return languageInfo[code] ? code : 'en';
};

/** Fehlende Texte einer Sprache werden durch Englisch ersetzt. */
const buildStrings = (code: string): TranslationStrings => {
  if (code === 'de') return translations.de;
  if (code === 'en') return translations.en;
  return { ...translations.en, ...(bundledLocales[code] ?? {}) };
};

const I18nContext = createContext<I18nContextValue>({
  preference: 'system',
  locale: 'en',
  t: translations.en,
  setPreference: async () => {},
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<LanguagePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(LANG_STORAGE_KEY).then((saved) => {
      if (saved === 'system' || (saved && languageInfo[saved])) {
        setPreferenceState(saved);
      }
    });
  }, []);

  const setPreference = async (pref: LanguagePreference) => {
    setPreferenceState(pref);
    await AsyncStorage.setItem(LANG_STORAGE_KEY, pref);
  };

  const resolvedLocale: string =
    preference === 'system' ? detectSystemLocale() : preference;

  const t = useMemo(() => buildStrings(resolvedLocale), [resolvedLocale]);

  return (
    <I18nContext.Provider
      value={{
        preference,
        locale: resolvedLocale,
        t,
        setPreference,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
