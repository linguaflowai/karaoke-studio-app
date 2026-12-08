import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  hasMediaPermission,
  listDeviceMedia,
  MediaItem,
  pickMediaFile,
  requestMediaPermission,
} from '../services/media/mediaLibrary';
import {
  applyFolderSelection,
  FolderSelection,
  loadFolderSelection,
} from '../services/media/mediaFolders';
import { usePro } from '../pro/ProContext';
import { importMediaFromUri } from '../services/audio/mediaImporter';
import { QueueItem, usePlaybackQueue } from '../playback/PlaybackQueue';
import { openQueueItem } from '../playback/openQueueItem';
import { QueueSheet } from '../components/QueueSheet';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from '../components/StudioButton';
import { RootStackParamList } from '../../App';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MediaBrowser'>;
type Section = 'audio' | 'video';
type AudioView = 'artists' | 'albums' | 'genres' | 'tracks';
type GroupView = Exclude<AudioView, 'tracks'>;
interface Group {
  key: string;
  label: string;
  count: number;
  sub: string;
}

const groupKeyOf = (item: MediaItem, view: GroupView): string =>
  view === 'artists' ? item.artist : view === 'albums' ? item.album : item.genre;
type Sort = 'date' | 'name';

const formatDuration = (ms: number): string => {
  if (ms <= 0) return '';
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

const formatSize = (bytes: number): string => {
  if (bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
};

const toQueueItem = (item: MediaItem): QueueItem => ({
  type: 'media',
  id: item.id,
  title: item.title,
  uri: item.uri,
  fileName: item.name,
  kind: item.kind,
});

export const MediaBrowserScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const pro = usePro();
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const queue = usePlaybackQueue();
  const [queueOpen, setQueueOpen] = useState(false);

  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(true);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<Section>('audio');
  const [audioView, setAudioView] = useState<AudioView>('artists');
  const [group, setGroup] = useState<{ view: GroupView; key: string; label: string } | null>(null);
  const [folderSel, setFolderSel] = useState<FolderSelection>(null);
  const [sort, setSort] = useState<Sort>('date');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const ok = await hasMediaPermission();
      setAllowed(ok);
      if (ok) {
        const [list, sel] = await Promise.all([listDeviceMedia(), loadFolderSelection()]);
        setItems(list);
        setFolderSel(sel);
      }
    } catch (e) {
      Alert.alert(t.appName, e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [t.appName]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleGrant = async () => {
    const ok = await requestMediaPermission();
    setAllowed(ok);
    if (ok) load();
  };

  const playList = (list: MediaItem[], index: number, shuffle = false) => {
    if (list.length === 0) return;
    let start = index;
    if (shuffle) {
      start = Math.floor(Math.random() * list.length);
      if (!queue.shuffle) queue.toggleShuffle();
    }
    queue.setQueue(list.map(toQueueItem), start);
    openQueueItem(navigation, toQueueItem(list[start]), false);
  };

  const openPlayer = (item: MediaItem) => {
    playList([item], 0);
  };

  const makeKaraoke = async (item: MediaItem) => {
    if (!pro.requireImport()) return;
    setBusyId(item.id);
    try {
      const imported = await importMediaFromUri(item.uri, item.name);
      navigation.navigate('StudioSetup', { imported });
    } catch (e) {
      Alert.alert(t.appName, e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const handlePick = async () => {
    try {
      const picked = await pickMediaFile();
      if (picked) openPlayer(picked);
    } catch (e) {
      Alert.alert(t.appName, e instanceof Error ? e.message : String(e));
    }
  };

  const scoped = useMemo(() => applyFolderSelection(items, folderSel), [items, folderSel]);

  const sectionItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scoped.filter(
      (i) =>
        i.kind === section &&
        (q === '' ||
          i.name.toLowerCase().includes(q) ||
          i.artist.toLowerCase().includes(q) ||
          i.album.toLowerCase().includes(q) ||
          i.genre.toLowerCase().includes(q))
    );
    list.sort((a, b) =>
      sort === 'name' ? a.title.localeCompare(b.title) : b.added - a.added
    );
    return list;
  }, [scoped, query, section, sort]);

  const groupView: GroupView | null =
    section === 'audio' && audioView !== 'tracks' ? audioView : null;
  const showGroups = groupView !== null && !group;

  const groups = useMemo<Group[]>(() => {
    if (!showGroups || groupView === null) return [];
    const map = new Map<string, { count: number; artist: string }>();
    for (const i of sectionItems) {
      const key = groupKeyOf(i, groupView);
      const entry = map.get(key) ?? { count: 0, artist: i.artist };
      entry.count += 1;
      map.set(key, entry);
    }
    return Array.from(map.entries())
      .map(([key, v]) => ({
        key,
        label: key === '' ? t.mediaUnknown : key,
        count: v.count,
        sub: groupView === 'albums' ? v.artist : '',
      }))
      .sort((a, b) => {
        // "Unbekannt" ans Ende
        if (a.key === '' && b.key !== '') return 1;
        if (b.key === '' && a.key !== '') return -1;
        return a.label.localeCompare(b.label);
      });
  }, [showGroups, groupView, sectionItems, t.mediaUnknown]);

  // Titel, die gerade angezeigt bzw. bei "Alle abspielen" verwendet werden
  const visible = useMemo(
    () => (group ? sectionItems.filter((i) => groupKeyOf(i, group.view) === group.key) : sectionItems),
    [group, sectionItems]
  );

  // Zurueck-Taste schliesst zuerst die geoeffnete Gruppe
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (group) {
          setGroup(null);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [group])
  );

  const chip = (label: string, active: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.accent : colors.surface,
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
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderItem = ({ item }: { item: MediaItem }) => {
    const sub = [item.artist, formatDuration(item.durationMs), formatSize(item.size)]
      .filter(Boolean)
      .join('  ·  ');
    return (
      <TouchableOpacity
        onPress={() => openPlayer(item)}
        style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={{ fontSize: 22 }}>{item.kind === 'video' ? '🎬' : '🎵'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
            {item.title}
          </Text>
          {sub ? (
            <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
              {sub}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity
          onPress={() => queue.addItem(toQueueItem(item))}
          hitSlop={8}
          style={[styles.karaokeBtn, { borderColor: colors.border }]}
        >
          <Text style={{ fontSize: 18, color: colors.textPrimary }}>
            {queue.items.some((q) => q.id === item.id) ? '✓' : '+'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => makeKaraoke(item)}
          disabled={busyId !== null}
          hitSlop={8}
          style={[styles.karaokeBtn, { borderColor: colors.border }]}
        >
          {busyId === item.id ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Text style={{ fontSize: 18 }}>🎤</Text>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.textPrimary }]}>
          🎬 {t.mediaTitle}
        </Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Settings')}
          style={[styles.headerBtn, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}
        >
          <Text style={{ fontSize: 16 }}>⚙️</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        onPress={() => navigation.navigate('Library')}
        style={[styles.studioBtn, { backgroundColor: colors.accent }]}
      >
        <Text style={{ color: colors.accentText, fontWeight: '800', fontSize: 15 }}>
          🎤 {t.mediaOpenStudio}
        </Text>
      </TouchableOpacity>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t.mediaSearch}
        placeholderTextColor={colors.textSecondary}
        style={[
          styles.search,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textPrimary },
        ]}
      />

      <View style={styles.chips}>
        {chip(`🎵 ${t.mediaTabAudio}`, section === 'audio', () => {
          setSection('audio');
          setGroup(null);
        })}
        {chip(`🎬 ${t.mediaTabVideo}`, section === 'video', () => {
          setSection('video');
          setGroup(null);
        })}
        <View style={{ marginLeft: 'auto' }}>
          {chip(sort === 'date' ? t.mediaSortDate : t.mediaSortName, false, () =>
            setSort(sort === 'date' ? 'name' : 'date')
          )}
        </View>
      </View>

      {section === 'audio' ? (
        <View style={[styles.chips, { paddingTop: 0 }]}>
          {chip(t.mediaViewArtists, audioView === 'artists', () => {
            setAudioView('artists');
            setGroup(null);
          })}
          {chip(t.mediaViewAlbums, audioView === 'albums', () => {
            setAudioView('albums');
            setGroup(null);
          })}
          {chip(t.mediaViewGenres, audioView === 'genres', () => {
            setAudioView('genres');
            setGroup(null);
          })}
          {chip(t.mediaViewTracks, audioView === 'tracks', () => {
            setAudioView('tracks');
            setGroup(null);
          })}
        </View>
      ) : null}

      {group ? (
        <TouchableOpacity onPress={() => setGroup(null)} style={styles.groupBack} hitSlop={8}>
          <Text numberOfLines={1} style={{ color: colors.accent, fontWeight: '800', fontSize: 15 }}>
            ‹ {group.label}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          onPress={() => playList(visible, 0)}
          style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>▶ {t.queuePlayAll}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => playList(visible, 0, true)}
          style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>⇄ {t.queueShuffle}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setQueueOpen(true)}
          style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>☰ {queue.items.length}</Text>
        </TouchableOpacity>
      </View>

      {!allowed ? (
        <View style={styles.center}>
          <Text style={{ color: colors.textSecondary, textAlign: 'center', marginBottom: 14, lineHeight: 21 }}>
            {t.mediaPermission}
          </Text>
          <StudioButton icon="🔓" label={t.mediaGrant} onPress={handleGrant} />
        </View>
      ) : loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        showGroups ? (
          <FlatList
            data={groups}
            keyExtractor={(g) => `g-${g.key}`}
            refreshing={loading}
            onRefresh={load}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 90, gap: 8 }}
            ListEmptyComponent={
              <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
                {t.mediaEmpty}
              </Text>
            }
            renderItem={({ item: g }) => (
              <TouchableOpacity
                onPress={() =>
                  setGroup({ view: audioView as GroupView, key: g.key, label: g.label })
                }
                style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
                  <Text style={{ fontSize: 22 }}>
                    {audioView === 'artists' ? '👤' : audioView === 'albums' ? '💿' : '🏷️'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                    {g.label}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {[g.sub, `${g.count} ${t.mediaViewTracks}`].filter(Boolean).join('  ·  ')}
                  </Text>
                </View>
                <Text style={{ color: colors.textSecondary, fontSize: 20 }}>›</Text>
              </TouchableOpacity>
            )}
          />
        ) : (
          <FlatList
            data={visible}
            keyExtractor={(i) => i.id}
            renderItem={renderItem}
            refreshing={loading}
            onRefresh={load}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 90, gap: 8 }}
            ListEmptyComponent={
              <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
                {t.mediaEmpty}
              </Text>
            }
          />
        )
      )}

      <QueueSheet
        visible={queueOpen}
        onClose={() => setQueueOpen(false)}
        onSelect={(picked) => {
          setQueueOpen(false);
          openQueueItem(navigation, picked, false);
        }}
      />

      <View style={[styles.fab, { bottom: 16 + insets.bottom }]} pointerEvents="box-none">
        <StudioButton variant="secondary" icon="📂" label={t.mediaPickFile} onPress={handlePick} />
      </View>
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
    paddingTop: 8,
    paddingBottom: 10,
  },
  title: { fontSize: 22, fontWeight: '800', flexShrink: 1 },
  headerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    marginHorizontal: 16,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  groupBack: { paddingHorizontal: 16, paddingBottom: 8 },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  studioBtn: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  iconBox: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  karaokeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  fab: { position: 'absolute', left: 16, right: 16 },
});
