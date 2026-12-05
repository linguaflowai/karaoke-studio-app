import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CustomThemeConfig } from '../types/karaoke';
import { buildCustomThemeColors, THEME_PRESETS } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface ThemeEditorModalProps {
  visible: boolean;
  onClose: () => void;
}

const SWATCH_PALETTE = [
  '#0B0D14', '#141824', '#090514', '#17110D', '#061410', '#F1F5F9', '#FFFFFF',
  '#6366F1', '#A855F7', '#EC4899', '#F43F5E', '#EF4444', '#F59E0B', '#10B981',
  '#06B6D4', '#3B82F6', '#8B5CF6', '#22D3EE', '#FBBF24', '#6EE7B7', '#E11D48',
];

const isValidHex = (val: string): boolean => /^#[0-9A-Fa-f]{6}$/.test(val);

export const ThemeEditorModal: React.FC<ThemeEditorModalProps> = ({ visible, onClose }) => {
  const { customConfig, updateCustomTheme, colors } = useTheme();
  const { t } = useI18n();
  const [draft, setDraft] = useState<CustomThemeConfig>(customConfig);

  const previewColors = buildCustomThemeColors(draft);

  const updateColorField = (
    field: 'background' | 'surface' | 'accent' | 'lyricActive',
    hex: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      name: 'Custom',
      [field]: hex.startsWith('#') ? hex : `#${hex}`,
    }));
  };

  const handleSave = async () => {
    const sanitized: CustomThemeConfig = {
      ...draft,
      background: isValidHex(draft.background) ? draft.background : '#0B0D14',
      surface: isValidHex(draft.surface) ? draft.surface : '#141824',
      accent: isValidHex(draft.accent) ? draft.accent : '#6366F1',
      lyricActive: isValidHex(draft.lyricActive) ? draft.lyricActive : '#F43F5E',
    };
    await updateCustomTheme(sanitized);
    onClose();
  };

  const renderColorSection = (
    label: string,
    field: 'background' | 'surface' | 'accent' | 'lyricActive',
    currentValue: string
  ) => (
    <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.colorHeaderRow}>
        <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>{label}</Text>
        <View style={styles.hexInputWrapper}>
          <View
            style={[
              styles.colorDotPreview,
              {
                backgroundColor: isValidHex(currentValue) ? currentValue : '#000000',
                borderColor: colors.border,
              },
            ]}
          />
          <TextInput
            value={currentValue}
            onChangeText={(txt) => updateColorField(field, txt)}
            maxLength={7}
            autoCapitalize="characters"
            style={[
              styles.hexInput,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />
        </View>
      </View>

      <View style={styles.swatchGrid}>
        {SWATCH_PALETTE.map((hex) => {
          const selected = currentValue.toUpperCase() === hex.toUpperCase();
          return (
            <TouchableOpacity
              key={`${field}-${hex}`}
              onPress={() => updateColorField(field, hex)}
              style={[
                styles.swatchItem,
                {
                  backgroundColor: hex,
                  borderColor: selected ? colors.textPrimary : colors.border,
                  borderWidth: selected ? 2.5 : 1,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
    return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SafeAreaProvider>
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={onClose} style={styles.headerBtn}>
            <Text style={[styles.headerBtnText, { color: colors.textSecondary }]}>
              ✕ {t.cancel}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
            🎨 {t.themeEditorTitle}
          </Text>
          {/* unsichtbarer Platzhalter, damit der Titel mittig bleibt (Speichern liegt unten) */}
          <View style={styles.headerBtn} pointerEvents="none">
            <Text style={[styles.headerBtnText, { opacity: 0 }]}>✕ {t.cancel}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Live-Vorschau Karte */}
          <Text style={[styles.groupTitle, { color: colors.textSecondary }]}>
            {t.themePreviewLabel}
          </Text>
          <View
            style={[
              styles.previewBox,
              { backgroundColor: previewColors.background, borderColor: colors.border },
            ]}
          >
            <View style={[styles.previewCard, { backgroundColor: previewColors.surface }]}>
              <Text style={[styles.previewSongTitle, { color: previewColors.textPrimary }]}>
                ♪ Midnight Karaoke Session
              </Text>
              <Text style={[styles.previewLyricActive, { color: previewColors.lyricActive }]}>
                ★ Sing along with your favorite song...
              </Text>
              <Text style={[styles.previewLyricNext, { color: previewColors.lyricUpcoming }]}>
                Next line preview in real time
              </Text>
              <View style={[styles.previewButton, { backgroundColor: previewColors.accent }]}>
                <Text style={{ color: previewColors.accentText, fontWeight: '700' }}>
                  ▶ Play Studio Mix
                </Text>
              </View>
            </View>
          </View>

          {/* 1-Klick Studio-Vorlagen */}
          <Text style={[styles.groupTitle, { color: colors.textSecondary }]}>
            {t.themePresetsLabel}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetRow}>
            {THEME_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset.name}
                onPress={() => setDraft(preset)}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: preset.surface,
                    borderColor: draft.name === preset.name ? preset.accent : colors.border,
                  },
                ]}
              >
                <View style={[styles.presetDot, { backgroundColor: preset.accent }]} />
                <Text style={{ color: preset.isDarkBase ? '#F8FAFC' : '#0F172A', fontWeight: '600' }}>
                  {preset.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Basis-Kontrast (Dunkel / Hell) */}
          <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.fieldLabel, { color: colors.textPrimary, marginBottom: 10 }]}>
              {t.themeBaseModeLabel}
            </Text>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                onPress={() => setDraft((prev) => ({ ...prev, isDarkBase: true }))}
                style={[
                  styles.toggleBtn,
                  {
                    backgroundColor: draft.isDarkBase ? colors.accent : colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: draft.isDarkBase ? colors.accentText : colors.textPrimary, fontWeight: '600' }}>
                  ☾ {t.themeDark}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setDraft((prev) => ({ ...prev, isDarkBase: false }))}
                style={[
                  styles.toggleBtn,
                  {
                    backgroundColor: !draft.isDarkBase ? colors.accent : colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: !draft.isDarkBase ? colors.accentText : colors.textPrimary, fontWeight: '600' }}>
                  ☀ {t.themeLight}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Individuelle Farbfelder */}
          {renderColorSection(t.themeColorBg, 'background', draft.background)}
          {renderColorSection(t.themeColorSurface, 'surface', draft.surface)}
          {renderColorSection(t.themeColorAccent, 'accent', draft.accent)}
          {renderColorSection(t.themeColorLyric, 'lyricActive', draft.lyricActive)}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity
            onPress={handleSave}
            style={[styles.saveBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={{ color: colors.accentText, fontSize: 16, fontWeight: '800' }}>
              ✓ {t.save}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, borderTopWidth: 1 },
  saveBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  headerBtnText: { fontSize: 15 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  scrollContent: { padding: 16, paddingBottom: 40 },
  groupTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8, marginTop: 6 },
  previewBox: { padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 18 },
  previewCard: { padding: 16, borderRadius: 12, gap: 8 },
  previewSongTitle: { fontSize: 15, fontWeight: '700' },
  previewLyricActive: { fontSize: 17, fontWeight: '800' },
  previewLyricNext: { fontSize: 14, opacity: 0.75 },
  previewButton: { marginTop: 6, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  presetRow: { flexDirection: 'row', marginBottom: 18 },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
    marginRight: 10,
    gap: 8,
  },
  presetDot: { width: 14, height: 14, borderRadius: 7 },
  sectionCard: { padding: 14, borderRadius: 14, borderWidth: 1, marginBottom: 14 },
  colorHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  fieldLabel: { fontSize: 15, fontWeight: '600' },
  hexInputWrapper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  colorDotPreview: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
  hexInput: {
    width: 88,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchItem: { width: 30, height: 30, borderRadius: 8 },
  toggleRow: { flexDirection: 'row', gap: 10 },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
});
