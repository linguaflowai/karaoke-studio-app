import React, { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import {
  CPP_LICENSES,
  MAIN_LICENSES,
  NATIVE_FALLBACK,
  textForKind,
} from '../legal/openSourceLicenses';
import { GENERATED_NATIVE_LICENSES } from '../legal/generatedNativeLicenses';
import {
  GENERATED_LICENSES,
  GENERATED_LICENSE_TEXTS,
} from '../legal/generatedLicenses';

interface Props {
  visible: boolean;
  onClose: () => void;
}

interface Row {
  id: string;
  name: string;
  license: string;
  copyright: string;
  url: string;
  text: string;
}

export const LicensesModal: React.FC<Props> = ({ visible, onClose }) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Hauptkomponenten zuerst, danach alle JavaScript-Pakete aus dem Build, danach alphabetisch
  const rows = useMemo<Row[]>(() => {
    const toRow = (prefix: string) => (e: (typeof MAIN_LICENSES)[number]): Row => ({
      id: `${prefix}-${e.name}`,
      ...e,
    });
    const main: Row[] = [...MAIN_LICENSES, ...CPP_LICENSES].map(toRow('main'));
    // Android-Bibliotheken: aus dem Build erfasst, sonst die handgepflegte Liste
    const native: Row[] =
      GENERATED_NATIVE_LICENSES.length > 0
        ? GENERATED_NATIVE_LICENSES.map((g) => ({
            id: `native-${g.n}`,
            name: `${g.n} ${g.v}`,
            license: g.l,
            copyright: g.c,
            url: g.u,
            text: textForKind(g.k, g.c, g.l, g.u),
          }))
        : NATIVE_FALLBACK.map(toRow('fallback'));
    const generated: Row[] = GENERATED_LICENSES.map((g, i) => ({
      id: `pkg-${i}-${g.n}`,
      name: g.v ? `${g.n} ${g.v}` : g.n,
      license: g.l,
      copyright: g.c,
      url: g.u,
      text: GENERATED_LICENSE_TEXTS[g.t] ?? '',
    }));
    return [...main, ...native, ...generated];
  }, []);

  const toggle = (id: string) => setOpen((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaProvider>
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800', flex: 1 }}>
            {t.openSourceLicenses}
          </Text>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 16 }}>{t.close}</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          initialNumToRender={12}
          windowSize={7}
          contentContainerStyle={styles.content}
          renderItem={({ item }) => {
            const expanded = !!open[item.id];
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => toggle(item.id)}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800' }}>
                  {item.name}
                </Text>
                <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '700' }}>{item.license}</Text>
                {item.copyright ? (
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{item.copyright}</Text>
                ) : null}
                {item.url ? (
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{item.url}</Text>
                ) : null}
                {expanded ? (
                  <Text style={[styles.licenseText, { color: colors.textSecondary }]} selectable>
                    {item.text}
                  </Text>
                ) : (
                  <Text style={{ color: colors.accent, fontSize: 12, marginTop: 4 }}>▸</Text>
                )}
              </TouchableOpacity>
            );
          }}
        />
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 4 },
  licenseText: { fontSize: 11, lineHeight: 16, marginTop: 8 },
});
