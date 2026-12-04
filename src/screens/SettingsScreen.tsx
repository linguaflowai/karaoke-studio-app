import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  deleteGeminiApiKey,
  deleteReplicateApiKey,
  loadAllApiKeys,
  saveGeminiApiKey,
  saveReplicateApiKey,
} from '../storage/secureKeys';
import { testGeminiApiKey } from '../services/ai/geminiLyrics';
import { testReplicateApiKey } from '../services/audio/stemApiService';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { LanguagePreference, ThemePreference } from '../types/karaoke';
import { StudioButton } from '../components/StudioButton';
import { ThemeEditorModal } from '../components/ThemeEditorModal';

export const SettingsScreen: React.FC = () => {
  const { colors, preference: themePref, setPreference: setThemePref } = useTheme();
  const { t, preference: langPref, setPreference: setLangPref } = useI18n();

  const [geminiInput, setGeminiInput] = useState('');
  const [replicateInput, setReplicateInput] = useState('');
  const [testingGemini, setTestingGemini] = useState(false);
  const [testingReplicate, setTestingReplicate] = useState(false);
  const [themeEditorVisible, setThemeEditorVisible] = useState(false);

  useEffect(() => {
    loadAllApiKeys().then(({ geminiApiKey, replicateApiKey }) => {
      if (geminiApiKey) setGeminiInput(geminiApiKey);
      if (replicateApiKey) setReplicateInput(replicateApiKey);
    });
  }, []);

  const handleSaveGemini = async () => {
    await saveGeminiApiKey(geminiInput);
    Alert.alert(t.appName, geminiInput.trim() ? t.keySavedMsg : t.keyDeletedMsg);
  };

  const handleDeleteGemini = async () => {
    await deleteGeminiApiKey();
    setGeminiInput('');
    Alert.alert(t.appName, t.keyDeletedMsg);
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    const ok = await testGeminiApiKey(geminiInput);
    setTestingGemini(false);
    Alert.alert(t.appName, ok ? t.testSuccessMsg : t.testFailedMsg);
  };

  const handleSaveReplicate = async () => {
    await saveReplicateApiKey(replicateInput);
    Alert.alert(t.appName, replicateInput.trim() ? t.keySavedMsg : t.keyDeletedMsg);
  };

  const handleDeleteReplicate = async () => {
    await deleteReplicateApiKey();
    setReplicateInput('');
    Alert.alert(t.appName, t.keyDeletedMsg);
  };

  const handleTestReplicate = async () => {
    setTestingReplicate(true);
    const ok = await testReplicateApiKey(replicateInput);
    setTestingReplicate(false);
    Alert.alert(t.appName, ok ? t.testSuccessMsg : t.testFailedMsg);
  };

  const themeOptions: { key: ThemePreference; label: string }[] = [
    { key: 'system', label: t.themeSystem },
    { key: 'dark', label: t.themeDark },
    { key: 'light', label: t.themeLight },
    { key: 'custom', label: t.themeCustom },
  ];

  const langOptions: { key: LanguagePreference; label: string }[] = [
    { key: 'system', label: t.langSystem },
    { key: 'de', label: t.langDe },
    { key: 'en', label: t.langEn },
  ];
    return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* BYOK API-Keys */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          🔑 {t.apiKeysSection}
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            {t.geminiKeyLabel}
          </Text>
          <TextInput
            value={geminiInput}
            onChangeText={setGeminiInput}
            placeholder="AIzaSy..."
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoCapitalize="none"
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />
          <View style={styles.btnRow}>
            <StudioButton
              label={t.save}
              onPress={handleSaveGemini}
              style={{ flex: 1 }}
            />
            <StudioButton
              variant="secondary"
              label={t.testConnectionBtn}
              loading={testingGemini}
              onPress={handleTestGemini}
              style={{ flex: 1.3 }}
            />
            <StudioButton
              variant="danger"
              label="🗑"
              onPress={handleDeleteGemini}
            />
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            {t.replicateKeyLabel}
          </Text>
          <TextInput
            value={replicateInput}
            onChangeText={setReplicateInput}
            placeholder="r8_..."
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoCapitalize="none"
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />
          <View style={styles.btnRow}>
            <StudioButton
              label={t.save}
              onPress={handleSaveReplicate}
              style={{ flex: 1 }}
            />
            <StudioButton
              variant="secondary"
              label={t.testConnectionBtn}
              loading={testingReplicate}
              onPress={handleTestReplicate}
              style={{ flex: 1.3 }}
            />
            <StudioButton
              variant="danger"
              label="🗑"
              onPress={handleDeleteReplicate}
            />
          </View>
        </View>

        {/* Erscheinungsbild & Eigener Theme-Editor */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          🎨 {t.appearanceSection}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.chipGrid}>
            {themeOptions.map((opt) => {
              const active = themePref === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => setThemePref(opt.key)}
                  style={[
                    styles.choiceChip,
                    {
                      backgroundColor: active ? colors.accent : colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.accentText : colors.textPrimary,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <StudioButton
            variant="secondary"
            icon="🖌"
            label={t.openThemeEditorBtn}
            onPress={() => setThemeEditorVisible(true)}
          />
        </View>

        {/* App-Sprache */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          🌐 {t.languageSection}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.chipGrid}>
            {langOptions.map((opt) => {
              const active = langPref === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => setLangPref(opt.key)}
                  style={[
                    styles.choiceChip,
                    {
                      backgroundColor: active ? colors.accent : colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.accentText : colors.textPrimary,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Rechtliches & Datenschutz */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          🛡 {t.legalSection}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.disclaimer, { color: colors.textSecondary }]}>
            {t.toolDisclaimer}
          </Text>
          <View style={styles.btnRow}>
            <StudioButton
              variant="secondary"
              label={t.privacyPolicy}
              onPress={() => Linking.openURL(t.privacyUrl)}
              style={{ flex: 1 }}
            />
            <StudioButton
              variant="secondary"
              label={t.imprint}
              onPress={() => Linking.openURL(t.imprintUrl)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </ScrollView>

      <ThemeEditorModal
        visible={themeEditorVisible}
        onClose={() => setThemeEditorVisible(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 40 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 6,
  },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  label: { fontSize: 15, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  btnRow: { flexDirection: 'row', gap: 8 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  disclaimer: { fontSize: 13, lineHeight: 19 },
});
