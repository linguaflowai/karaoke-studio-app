import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KaraokeProject } from '../types/karaoke';
import {
  deleteProject,
  listProjects,
  renameProject,
} from '../storage/projectRepository';
import { pickAndImportLocalMedia } from '../services/audio/mediaImporter';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from '../components/StudioButton';
import { usePro } from '../pro/ProContext';
import { fillTemplate } from '../pro/fillTemplate';
import { RootStackParamList } from '../../App';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Library'>;

const formatDuration = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
};

export const LibraryScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const pro = usePro();
  const { colors } = useTheme();
  const { t } = useI18n();

  const [projects, setProjects] = useState<KaraokeProject[]>([]);
  const [importing, setImporting] = useState(false);
  const [renameTarget, setRenameTarget] = useState<KaraokeProject | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const loadProjects = useCallback(async () => {
    const items = await listProjects();
    setProjects(items);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProjects();
    }, [loadProjects])
  );

  const handleImport = async () => {
    if (!pro.requireImport()) return;
    setImporting(true);
    try {
      const imported = await pickAndImportLocalMedia();
      if (imported) {
        navigation.navigate('StudioSetup', { imported });
      }
    } catch (err) {
      Alert.alert(
        t.appName,
        err instanceof Error ? err.message : 'Import failed'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleOpenRename = (project: KaraokeProject) => {
    setRenameTarget(project);
    setRenameDraft(project.title);
  };

  const handleConfirmRename = async () => {
    if (!renameTarget) return;
    await renameProject(renameTarget.id, renameDraft);
    setRenameTarget(null);
    await loadProjects();
  };

  const handleConfirmDelete = (project: KaraokeProject) => {
    Alert.alert(t.deleteConfirmTitle, t.deleteConfirmMsg, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          await deleteProject(project.id);
          await loadProjects();
        },
      },
    ]);
  };
    const renderProjectItem = ({ item }: { item: KaraokeProject }) => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <TouchableOpacity
        style={styles.cardMain}
        activeOpacity={0.75}
        onPress={() => {
          navigation.navigate('Player', { projectId: item.id });
        }}
      >
        <View
          style={[
            styles.mediaIconBox,
            { backgroundColor: colors.surfaceElevated },
          ]}
        >
          <Text style={styles.mediaIconText}>
            {item.mediaKind === 'video' ? '🎬' : '🎵'}
          </Text>
        </View>
        <View style={styles.cardInfo}>
          <Text
            numberOfLines={1}
            style={[styles.cardTitle, { color: colors.textPrimary }]}
          >
            {item.title}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
            {formatDuration(item.durationMs)} • {item.detectedLanguage.toUpperCase()} •{' '}
            {item.lyrics.length} LRC
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.cardActions}>
        <TouchableOpacity
          onPress={() => handleOpenRename(item)}
          style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}
        >
          <Text style={{ color: colors.textPrimary, fontSize: 14 }}>✏️</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => handleConfirmDelete(item)}
          style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated }]}
        >
          <Text style={{ color: colors.danger, fontSize: 14 }}>🗑</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          {navigation.canGoBack() ? (
            <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
              <Text style={{ color: colors.textPrimary, fontSize: 28, fontWeight: '300' }}>‹</Text>
            </TouchableOpacity>
          ) : null}
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            🎤 {t.libraryTitle}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => navigation.navigate('Settings')}
          style={[
            styles.settingsBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={{ color: colors.textPrimary, fontSize: 16 }}>⚙️</Text>
        </TouchableOpacity>
      </View>

      {!pro.isPro ? (
        <TouchableOpacity onPress={pro.openUpgrade} activeOpacity={0.7} style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {fillTemplate(t.proStatusTrial, { n: pro.remaining, max: pro.limit })}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.importBar}>
        <StudioButton
          icon="📂"
          label={t.importMediaBtn}
          loading={importing}
          onPress={handleImport}
        />
      </View>

      {projects.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyEmoji}>🎧</Text>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
            {t.libraryEmptyTitle}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            {t.libraryEmptySubtitle}
          </Text>
        </View>
      ) : (
        <FlatList
          data={projects}
          keyExtractor={(item) => item.id}
          renderItem={renderProjectItem}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* Umbenennen-Dialog */}
      <Modal
        visible={Boolean(renameTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {t.renameTitle}
            </Text>
            <TextInput
              value={renameDraft}
              onChangeText={setRenameDraft}
              autoFocus
              style={[
                styles.modalInput,
                {
                  color: colors.textPrimary,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            />
            <View style={styles.modalBtnRow}>
              <StudioButton
                variant="secondary"
                label={t.cancel}
                onPress={() => setRenameTarget(null)}
                style={{ flex: 1 }}
              />
              <StudioButton
                label={t.save}
                onPress={handleConfirmRename}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerTitle: { fontSize: 22, fontWeight: '800' },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importBar: { paddingHorizontal: 16, paddingBottom: 12 },
  listContent: { padding: 16, gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 10,
  },
  cardMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mediaIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaIconText: { fontSize: 22 },
  cardInfo: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardMeta: { fontSize: 12, fontWeight: '500' },
  cardActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    flex: 1,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyEmoji: { fontSize: 48, marginBottom: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptySubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 21 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { padding: 18, borderRadius: 16, borderWidth: 1, gap: 14 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
});
