import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { KaraokeProject, LrcLine } from '../types/karaoke';
import { getProjectById, saveProject } from '../storage/projectRepository';
import {
  formatMsToLrcTimestamp,
  parseLrcString,
  parseLrcTimestampToMs,
} from '../services/ai/lrcParser';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from '../components/StudioButton';
import { RootStackParamList } from '../../App';

type EditorRouteProp = RouteProp<RootStackParamList, 'LyricsEditor'>;

interface EditableLine {
  id: string;
  timestampText: string;
  lyricText: string;
}

export const LyricsEditorScreen: React.FC = () => {
  const route = useRoute<EditorRouteProp>();
  const navigation = useNavigation();
  const { projectId } = route.params;
  const { colors } = useTheme();
  const { t } = useI18n();

  const [project, setProject] = useState<KaraokeProject | null>(null);
  const [rows, setRows] = useState<EditableLine[]>([]);

  useEffect(() => {
    getProjectById(projectId).then((loaded) => {
      if (!loaded) return;
      setProject(loaded);
      setRows(
        loaded.lyrics.map((l) => ({
          id: l.id,
          timestampText: formatMsToLrcTimestamp(l.startTimeMs).replace(/[\[\]]/g, ''),
          lyricText: l.text,
        }))
      );
    });
  }, [projectId]);

  const handleImportLrcFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/plain', 'application/octet-stream', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;

      const rawText = await FileSystem.readAsStringAsync(res.assets[0].uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const parsed = parseLrcString(rawText);
      if (parsed.length === 0) {
        Alert.alert(t.appName, 'No valid [mm:ss.xx] LRC lines found.');
        return;
      }

      setRows(
        parsed.map((l) => ({
          id: l.id,
          timestampText: formatMsToLrcTimestamp(l.startTimeMs).replace(/[\[\]]/g, ''),
          lyricText: l.text,
        }))
      );
    } catch (err) {
      Alert.alert(
        t.appName,
        err instanceof Error ? err.message : 'LRC import failed'
      );
    }
  };

  const handleAddRow = () => {
    const nextId = `manual_${Date.now()}_${rows.length}`;
    setRows((prev) => [
      ...prev,
      { id: nextId, timestampText: '00:00.00', lyricText: '' },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveAll = async () => {
    if (!project) return;
    const validLines: LrcLine[] = [];

    rows.forEach((row, index) => {
      const ms = parseLrcTimestampToMs(row.timestampText);
      const text = row.lyricText.trim();
      if (ms !== null && text.length > 0) {
        validLines.push({
          id: row.id || `line_${index}_${ms}`,
          startTimeMs: ms,
          text,
        });
      }
    });

    validLines.sort((a, b) => a.startTimeMs - b.startTimeMs);
    await saveProject({ ...project, lyrics: validLines });
    navigation.goBack();
  };

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <StudioButton
          variant="secondary"
          icon="📄"
          label={t.importLrcBtn}
          onPress={handleImportLrcFile}
          style={{ flex: 1 }}
        />
        <StudioButton
          variant="secondary"
          label={t.addLineBtn}
          onPress={handleAddRow}
          style={{ flex: 1 }}
        />
      </View>

      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View
            style={[
              styles.rowCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <TextInput
              value={item.timestampText}
              onChangeText={(txt) =>
                setRows((prev) =>
                  prev.map((r) =>
                    r.id === item.id ? { ...r, timestampText: txt } : r
                  )
                )
              }
              placeholder="00:15.00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.timeInput,
                {
                  color: colors.accent,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            />
            <TextInput
              value={item.lyricText}
              onChangeText={(txt) =>
                setRows((prev) =>
                  prev.map((r) =>
                    r.id === item.id ? { ...r, lyricText: txt } : r
                  )
                )
              }
              placeholder="Songtext..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.lyricInput,
                {
                  color: colors.textPrimary,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            />
            <TouchableOpacity
              onPress={() => handleRemoveRow(item.id)}
              style={[styles.delBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Text style={{ color: colors.danger, fontWeight: '700' }}>✕</Text>
            </TouchableOpacity>
          </View>
        )}
      />

      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <StudioButton icon="✓" label={t.save} onPress={handleSaveAll} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', padding: 12, gap: 10 },
  listContent: { paddingHorizontal: 12, paddingBottom: 24, gap: 8 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  timeInput: {
    width: 82,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  lyricInput: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 14,
  },
  delBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { padding: 12, borderTopWidth: 1 },
});
