import React, { createContext, useContext, useEffect, useState } from 'react';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LanguagePreference } from '../types/karaoke';
import { translations, TranslationStrings } from './translations';

const LANG_STORAGE_KEY = '@karaoke_studio_lang_pref';

interface I18nContextValue {
  preference: LanguagePreference;
  locale: 'de' | 'en';
  t: TranslationStrings;
  setPreference: (pref: LanguagePreference) => Promise<void>;
}

const detectSystemLocale = (): 'de' | 'en' => {
  const locales = Localization.getLocales();
  const primaryCode = locales[0]?.languageCode?.toLowerCase();
  return primaryCode === 'de' ? 'de' : 'en';
};

const I18nContext = createContext<I18nContextValue>({
  preference: 'system',
  locale: detectSystemLocale(),
  t: translations[detectSystemLocale()],
  setPreference: async () => {},
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<LanguagePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(LANG_STORAGE_KEY).then((saved) => {
      if (saved === 'system' || saved === 'de' || saved === 'en') {
        setPreferenceState(saved);
      }
    });
  }, []);

  const setPreference = async (pref: LanguagePreference) => {
    setPreferenceState(pref);
    await AsyncStorage.setItem(LANG_STORAGE_KEY, pref);
  };

  const resolvedLocale: 'de' | 'en' =
    preference === 'system' ? detectSystemLocale() : preference;

  return (
    <I18nContext.Provider
      value={{
        preference,
        locale: resolvedLocale,
        t: translations[resolvedLocale],
        setPreference,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
