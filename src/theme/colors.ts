import { CustomThemeConfig } from '../types/karaoke';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  secondaryAccent: string;
  success: string;
  warning: string;
  danger: string;
  lyricActive: string;
  lyricUpcoming: string;
  lyricPast: string;
}

export const DarkThemeColors: ThemeColors = {
  background: '#0B0D14',
  surface: '#141824',
  surfaceElevated: '#1E2436',
  border: '#2A3148',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#64748B',
  accent: '#6366F1',
  accentText: '#FFFFFF',
  secondaryAccent: '#EC4899',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  lyricActive: '#F43F5E',
  lyricUpcoming: '#E2E8F0',
  lyricPast: '#475569',
};

export const LightThemeColors: ThemeColors = {
  background: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceElevated: '#E2E8F0',
  border: '#CBD5E1',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  accent: '#4F46E5',
  accentText: '#FFFFFF',
  secondaryAccent: '#DB2777',
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
  lyricActive: '#E11D48',
  lyricUpcoming: '#1E293B',
  lyricPast: '#94A3B8',
};

export const THEME_PRESETS: CustomThemeConfig[] = [
  {
    name: 'Neon Stage',
    isDarkBase: true,
    background: '#090514',
    surface: '#140C29',
    accent: '#A855F7',
    secondaryAccent: '#06B6D4',
    lyricActive: '#22D3EE',
  },
  {
    name: 'Warm Vinyl',
    isDarkBase: true,
    background: '#17110D',
    surface: '#241B15',
    accent: '#F59E0B',
    secondaryAccent: '#EF4444',
    lyricActive: '#FBBF24',
  },
  {
    name: 'Emerald Lounge',
    isDarkBase: true,
    background: '#061410',
    surface: '#0D241E',
    accent: '#10B981',
    secondaryAccent: '#34D399',
    lyricActive: '#6EE7B7',
  },
  {
    name: 'Daylight Rose',
    isDarkBase: false,
    background: '#FFF1F2',
    surface: '#FFFFFF',
    accent: '#E11D48',
    secondaryAccent: '#8B5CF6',
    lyricActive: '#BE123C',
  },
];

const getContrastTextColor = (hexColor: string): string => {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#0F172A' : '#FFFFFF';
};

export const buildCustomThemeColors = (config: CustomThemeConfig): ThemeColors => {
  const base = config.isDarkBase ? DarkThemeColors : LightThemeColors;
  return {
    ...base,
    background: config.background,
    surface: config.surface,
    surfaceElevated: config.isDarkBase ? '#252B3D' : '#E2E8F0',
    accent: config.accent,
    accentText: getContrastTextColor(config.accent),
    secondaryAccent: config.secondaryAccent,
    lyricActive: config.lyricActive,
  };
};
