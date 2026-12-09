import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from './StudioButton';

const WELCOME_KEY = '@karaoke_studio_welcome_seen_v1';

/** Erscheint nur beim ersten Start nach der Installation (der Marker wird bei Deinstallation geloescht). */
export const WelcomeModal: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(WELCOME_KEY)
      .then((v) => {
        if (active && v !== '1') setVisible(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const close = () => {
    setVisible(false);
    AsyncStorage.setItem(WELCOME_KEY, '1').catch(() => {});
  };

  const points: Array<{ icon: string; title: string; text: string }> = [
    { icon: '🎵', title: t.welcomeP1Title, text: t.welcomeP1Text },
    { icon: '🎤', title: t.welcomeP2Title, text: t.welcomeP2Text },
    { icon: '⭐', title: t.welcomeP3Title, text: t.welcomeP3Text },
  ];

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={close}>
      <SafeAreaProvider>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.logo}>🎤</Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t.welcomeTitle}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>{t.welcomeSub}</Text>

          {points.map((p) => (
            <View
              key={p.title}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={styles.cardIcon}>{p.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 15 }}>{p.title}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 2 }}>
                  {p.text}
                </Text>
              </View>
            </View>
          ))}

          <Text style={[styles.hint, { color: colors.textSecondary }]}>{t.welcomeHelpHint}</Text>
        </ScrollView>
        <View style={styles.footer}>
          <StudioButton label={t.welcomeStart} onPress={close} />
        </View>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 24, gap: 14, alignItems: 'stretch' },
  logo: { fontSize: 56, textAlign: 'center', marginTop: 12 },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  sub: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 6 },
  card: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: 18, borderWidth: 1, alignItems: 'center' },
  cardIcon: { fontSize: 28 },
  hint: { fontSize: 13, textAlign: 'center', marginTop: 6 },
  footer: { padding: 20 },
});
