import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { loadFolderSelection } from '../services/media/mediaFolders';
import { LicensesModal } from '../components/LicensesModal';
import { usePro } from '../pro/ProContext';
import { fillTemplate } from '../pro/fillTemplate';
import { RootStackParamList } from '../../App';
import {
  deleteGeminiApiKey,
  loadAllApiKeys,
  saveGeminiApiKey,
} from '../storage/secureKeys';
import { testGeminiApiKey } from '../services/ai/geminiLyrics';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { ThemePreference } from '../types/karaoke';
import { flagFor, languageInfo } from '../i18n/languages';
import { StudioButton } from '../components/StudioButton';
import { ThemeEditorModal } from '../components/ThemeEditorModal';

export const SettingsScreen: React.FC = () => {
  const { colors, preference: themePref, setPreference: setThemePref } = useTheme();
  const { t, preference: langPref, setPreference: setLangPref } = useI18n();

  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const pro = usePro();
  const [licensesVisible, setLicensesVisible] = useState(false);
  const [folderCount, setFolderCount] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      loadFolderSelection().then((sel) => setFolderCount(sel === null ? null : sel.length));
    }, [])
  );

  const [geminiInput, setGeminiInput] = useState('');
  const [testingGemini, setTestingGemini] = useState(false);
  const [themeEditorVisible, setThemeEditorVisible] = useState(false);
  const [langModalVisible, setLangModalVisible] = useState(false);

  useEffect(() => {
    loadAllApiKeys().then(({ geminiApiKey }) => {
      if (geminiApiKey) setGeminiInput(geminiApiKey);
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

  const themeOptions: { key: ThemePreference; label: string }[] = [
    { key: 'system', label: t.themeSystem },
    { key: 'dark', label: t.themeDark },
    { key: 'light', label: t.themeLight },
    { key: 'custom', label: t.themeCustom },
  ];

  const langOptions: { key: string; label: string }[] = [
    { key: 'system', label: t.langSystem },
    ...Object.keys(languageInfo).map((code) => ({
      key: code,
      label: `${flagFor(code)}  ${languageInfo[code].native}`,
    })),
  ];
  const currentLangLabel =
    langOptions.find((o) => o.key === langPref)?.label ?? t.langSystem;
    return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Vollversion */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>⭐ {t.proCardTitle}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            {pro.isPro
              ? t.proStatusPro
              : fillTemplate(t.proStatusTrial, { n: pro.remaining, max: pro.limit })}
          </Text>
          {!pro.isPro ? <StudioButton label={t.proUnlockBtn} onPress={pro.openUpgrade} /> : null}
          <StudioButton
            variant="secondary"
            label={t.proRestoreBtn}
            loading={pro.busy}
            onPress={pro.restore}
          />
        </View>

        {/* Medienbibliothek */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          📁 {t.mediaFoldersSection}
        </Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('MediaFolders')}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>{t.mediaFoldersTitle}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{t.mediaFoldersDesc}</Text>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>
            {folderCount === null ? t.mediaFoldersAll : `${folderCount} ${t.mediaFoldersSelected}`}
          </Text>
        </TouchableOpacity>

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
          <TouchableOpacity
            onPress={() => setLangModalVisible(true)}
            style={[
              styles.langRow,
              { backgroundColor: colors.background, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
              {currentLangLabel}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>▾</Text>
          </TouchableOpacity>

          <Modal
            visible={langModalVisible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => setLangModalVisible(false)}
          >
            <View style={styles.modalBackdrop}>
              <View
                style={[
                  styles.modalCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                  🌐 {t.languageSection}
                </Text>
                <ScrollView>
                  {langOptions.map((opt) => {
                    const active = langPref === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => {
                          setLangPref(opt.key);
                          setLangModalVisible(false);
                        }}
                        style={[
                          styles.langItem,
                          { backgroundColor: active ? colors.accent : 'transparent' },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? colors.accentText : colors.textPrimary,
                            fontWeight: active ? '800' : '600',
                            fontSize: 16,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity
                  onPress={() => setLangModalVisible(false)}
                  style={styles.modalClose}
                >
                  <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 15 }}>
                    {t.cancel}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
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

        {/* Hilfe */}
        <TouchableOpacity
          onPress={() => navigation.navigate('Help')}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>❓ {t.helpTitle}</Text>
        </TouchableOpacity>

        {/* Open-Source-Lizenzen (ganz unten) */}
        <TouchableOpacity
          onPress={() => setLicensesVisible(true)}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>{t.openSourceLicenses}</Text>
        </TouchableOpacity>
      </ScrollView>

      <LicensesModal visible={licensesVisible} onClose={() => setLicensesVisible(false)} />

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
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    maxHeight: '80%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  langItem: { paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10 },
  modalClose: { alignSelf: 'flex-end', paddingHorizontal: 8, paddingTop: 12, paddingBottom: 2 },
  disclaimer: { fontSize: 13, lineHeight: 19 },
});
