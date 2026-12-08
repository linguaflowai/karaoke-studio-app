import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export const HelpScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useI18n();

  const items: Array<{ title: string; text: string }> = [
    { title: t.helpMediaTitle, text: t.helpMediaText },
    { title: t.helpQueueTitle, text: t.helpQueueText },
    { title: t.helpFoldersTitle, text: t.helpFoldersText },
    { title: t.helpKaraokeTitle, text: t.helpKaraokeText },
    { title: t.helpPlayerTitle, text: t.helpPlayerText },
    { title: t.helpGeminiTitle, text: t.helpGeminiText },
    { title: t.helpBackgroundTitle, text: t.helpBackgroundText },
    { title: t.helpProTitle, text: t.helpProText },
  ];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        {items.map((it) => (
          <View
            key={it.title}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 15 }}>{it.title}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}>{it.text}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 32 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 4 },
});
