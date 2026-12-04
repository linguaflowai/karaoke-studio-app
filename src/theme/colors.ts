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
