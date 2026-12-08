import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  hasMediaPermission,
  listDeviceMedia,
  MediaItem,
} from '../services/media/mediaLibrary';
import {
  collectFolders,
  FolderSelection,
  loadFolderSelection,
  saveFolderSelection,
} from '../services/media/mediaFolders';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export const MediaFoldersScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [selection, setSelection] = useState<FolderSelection>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        setLoading(true);
        try {
          const ok = await hasMediaPermission();
          if (!active) return;
          setAllowed(ok);
          if (ok) {
            const [list, sel] = await Promise.all([listDeviceMedia(), loadFolderSelection()]);
            if (!active) return;
            setItems(list);
            setSelection(sel);
          }
        } catch (e) {
          Alert.alert(t.appName, e instanceof Error ? e.message : String(e));
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [t.appName])
  );

  const folders = useMemo(() => collectFolders(items), [items]);
  const allPaths = useMemo(() => folders.map((f) => f.folder), [folders]);

  const apply = (next: FolderSelection) => {
    // Sind alle Ordner markiert, gilt wieder "alle" (auch fuer spaeter neue Ordner)
    const normalized =
      next !== null && allPaths.length > 0 && allPaths.every((p) => next.includes(p)) ? null : next;
    setSelection(normalized);
    saveFolderSelection(normalized);
  };

  const isChecked = (folder: string) => selection === null || selection.includes(folder);

  const toggle = (folder: string) => {
    const subtree = allPaths.filter((p) => p === folder || (folder !== '' && p.startsWith(folder)));
    const current = selection ?? allPaths;
    if (isChecked(folder)) {
      apply(current.filter((p) => !subtree.includes(p)));
    } else {
      apply(Array.from(new Set([...current, ...subtree])));
    }
  };

  const noFolderInfo = items.length > 0 && items.every((i) => i.folder === '');

  const labelOf = (folder: string) => {
    if (folder === '') return '/';
    const parts = folder.split('/').filter(Boolean);
    return parts[parts.length - 1] ?? folder;
  };
  const depthOf = (folder: string) => Math.max(0, folder.split('/').filter(Boolean).length - 1);

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        {noFolderInfo ? t.mediaFoldersNoInfo : t.mediaFoldersHint}
      </Text>
      <View style={styles.bulk}>
        {[
          { label: t.mediaFoldersAll, onPress: () => apply(null) },
          { label: t.mediaFoldersNone, onPress: () => apply([]) },
        ].map((b) => (
          <TouchableOpacity
            key={b.label}
            onPress={b.onPress}
            style={[styles.bulkBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>{b.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={folders}
          keyExtractor={(f) => f.folder || '__root__'}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}
          ListEmptyComponent={
            <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
              {allowed ? t.mediaEmpty : t.mediaFoldersEmpty}
            </Text>
          }
          renderItem={({ item }) => {
            const checked = isChecked(item.folder);
            return (
              <TouchableOpacity
                onPress={() => toggle(item.folder)}
                style={[
                  styles.row,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    marginLeft: Math.min(depthOf(item.folder), 4) * 14,
                  },
                ]}
              >
                <View
                  style={[
                    styles.box,
                    { borderColor: colors.accent, backgroundColor: checked ? colors.accent : 'transparent' },
                  ]}
                >
                  {checked ? <Text style={{ color: colors.accentText, fontWeight: '800' }}>✓</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                    📁 {labelOf(item.folder)}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {item.folder || '/'}  ·  {item.audio + item.video} {t.mediaFoldersFiles}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  hint: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, fontSize: 13, lineHeight: 19 },
  bulk: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  bulkBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
});
