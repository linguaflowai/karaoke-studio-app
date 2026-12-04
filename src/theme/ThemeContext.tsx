import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CustomThemeConfig, ThemePreference } from '../types/karaoke';
import {
  buildCustomThemeColors,
  DarkThemeColors,
  LightThemeColors,
  THEME_PRESETS,
  ThemeColors,
} from './colors';

const THEME_PREF_KEY = '@karaoke_studio_theme_pref';
const CUSTOM_THEME_KEY = '@karaoke_studio_custom_theme';

interface ThemeContextValue {
  preference: ThemePreference;
  isDark: boolean;
  colors: ThemeColors;
  customConfig: CustomThemeConfig;
  setPreference: (pref: ThemePreference) => Promise<void>;
  updateCustomTheme: (config: CustomThemeConfig) => Promise<void>;
}

const DEFAULT_CUSTOM_CONFIG: CustomThemeConfig = THEME_PRESETS[0];

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'system',
  isDark: true,
  colors: DarkThemeColors,
  customConfig: DEFAULT_CUSTOM_CONFIG,
  setPreference: async () => {},
  updateCustomTheme: async () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [customConfig, setCustomConfigState] = useState<CustomThemeConfig>(DEFAULT_CUSTOM_CONFIG);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(THEME_PREF_KEY),
      AsyncStorage.getItem(CUSTOM_THEME_KEY),
    ]).then(([savedPref, savedCustom]) => {
      if (
        savedPref === 'system' ||
        savedPref === 'dark' ||
        savedPref === 'light' ||
        savedPref === 'custom'
      ) {
        setPreferenceState(savedPref);
      }
      if (savedCustom) {
        try {
          const parsed = JSON.parse(savedCustom) as CustomThemeConfig;
          if (parsed.background && parsed.accent) {
            setCustomConfigState(parsed);
          }
        } catch {
          // Fallback auf Standard-Preset
        }
      }
    });
  }, []);

  const setPreference = async (pref: ThemePreference) => {
    setPreferenceState(pref);
    await AsyncStorage.setItem(THEME_PREF_KEY, pref);
  };

  const updateCustomTheme = async (config: CustomThemeConfig) => {
    setCustomConfigState(config);
    setPreferenceState('custom');
    await Promise.all([
      AsyncStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(config)),
      AsyncStorage.setItem(THEME_PREF_KEY, 'custom'),
    ]);
  };

  const isDark =
    preference === 'custom'
      ? customConfig.isDarkBase
      : preference === 'system'
        ? systemScheme !== 'light'
        : preference === 'dark';

  const colors: ThemeColors =
    preference === 'custom'
      ? buildCustomThemeColors(customConfig)
      : isDark
        ? DarkThemeColors
        : LightThemeColors;

  return (
    <ThemeContext.Provider
      value={{
        preference,
        isDark,
        colors,
        customConfig,
        setPreference,
        updateCustomTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
