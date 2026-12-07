import React, { useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LrcLine, MixerSettings } from '../types/karaoke';
import { LyricsPrompter } from './LyricsPrompter';
import { MixerPanel } from './MixerPanel';
import { StudioButton } from './StudioButton';
import { TransportIcon } from './TransportIcon';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface AudioPlayerViewProps {
  title: string;
  language?: string;
  /** Optionales Cover (Dateipfad); ohne Angabe erscheint ein Symbol */
  coverUri?: string;
  lyrics: LrcLine[];
  positionMs: number;
  durationMs: number;
  isPlaying: boolean;
  mixer: MixerSettings;
  hasStems: boolean;
  recreatingStems: boolean;
  onTogglePlay: () => void;
  onSeek: (ms: number) => void;
  onChangeMixer: (mixer: MixerSettings) => void;
  onEditLyrics: () => void;
  onRecreateStems: () => void;
  /** Wiedergabeliste: nur gesetzt, wenn mehr als ein Titel in der Liste ist */
  onPrev?: () => void;
  onNext?: () => void;
  onOpenQueue?: () => void;
  queueCount?: number;
}

const SKIP_MS = 10000;

const formatTime = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** Audio-Player im Streaming-Stil: Cover und Titel oben, Lyrics gross, unten Zeitleiste und Tasten. */
export const AudioPlayerView: React.FC<AudioPlayerViewProps> = ({
  title,
  language,
  coverUri,
  lyrics,
  positionMs,
  durationMs,
  isPlaying,
  mixer,
  hasStems,
  recreatingStems,
  onTogglePlay,
  onSeek,
  onChangeMixer,
  onEditLyrics,
  onRecreateStems,
  onPrev,
  onNext,
  onOpenQueue,
  queueCount = 0,
}) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [mixerOpen, setMixerOpen] = useState(false);
  const offsetMs = mixer.lyricsOffsetMs ?? 0;

  const iconButton = (label: string, onPress: () => void, active = false) => (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.iconBtn,
        {
          backgroundColor: active ? colors.accent : colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <Text style={{ fontSize: 20, color: active ? colors.accentText : colors.textPrimary }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      {/* Kopf: Cover, Titel, Sprach-Badge */}
      <View style={styles.header}>
        <View
          style={[
            styles.cover,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={styles.coverImage} />
          ) : (
            <Text style={{ fontSize: 30 }}>🎵</Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
          {language ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '800' }}>
                {language.toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>
        {onOpenQueue ? (
          <TouchableOpacity onPress={onOpenQueue} hitSlop={8} style={[styles.queueBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 14 }}>☰ {queueCount}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Lyrics grossflaechig */}
      <View style={styles.lyrics}>
        <LyricsPrompter
          lyrics={lyrics}
          currentPositionMs={positionMs + offsetMs}
          onSeekToMs={(ms) => onSeek(ms - offsetMs)}
          offsetMs={offsetMs}
          onChangeOffset={(v) => onChangeMixer({ ...mixer, lyricsOffsetMs: v })}
        />
      </View>

      {/* Zeitleiste */}
      <View style={styles.timeline}>
        <Slider
          minimumValue={0}
          maximumValue={Math.max(1, durationMs)}
          value={positionMs}
          minimumTrackTintColor={colors.accent}
          maximumTrackTintColor={colors.surfaceElevated}
          thumbTintColor={colors.accent}
          onSlidingComplete={onSeek}
        />
        <View style={styles.timeRow}>
          <Text style={[styles.time, { color: colors.textSecondary }]}>{formatTime(positionMs)}</Text>
          <Text style={[styles.time, { color: colors.textSecondary }]}>{formatTime(durationMs)}</Text>
        </View>
      </View>

      {/* Tasten */}
      <View style={styles.transport}>
        {iconButton('🎚', () => setMixerOpen(true), mixerOpen)}
        <View style={styles.center}>
          <TouchableOpacity
            onPress={onPrev ?? (() => onSeek(Math.max(0, positionMs - SKIP_MS)))}
            style={styles.skipBtn}
            hitSlop={8}
          >
            <TransportIcon kind={onPrev ? 'prev' : 'rewind'} color={colors.textPrimary} size={onPrev ? 22 : 26} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onTogglePlay}
            style={[styles.playBtn, { backgroundColor: colors.accent }]}
          >
            <TransportIcon kind={isPlaying ? 'pause' : 'play'} color={colors.accentText} size={30} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onNext ?? (() => onSeek(Math.min(durationMs, positionMs + SKIP_MS)))}
            style={styles.skipBtn}
            hitSlop={8}
          >
            <TransportIcon kind={onNext ? 'next' : 'forward'} color={colors.textPrimary} size={onNext ? 22 : 26} />
          </TouchableOpacity>
        </View>
        {iconButton('📝', onEditLyrics)}
      </View>

      {/* Mixer als aufklappbares Bottom-Sheet */}
      <Modal
        visible={mixerOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setMixerOpen(false)}
      >
        <View style={styles.backdrop}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setMixerOpen(false)} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                paddingBottom: 16 + insets.bottom,
              },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '800' }}>🎚 Mixer</Text>
              <TouchableOpacity onPress={() => setMixerOpen(false)} hitSlop={10}>
                <Text style={{ color: colors.textSecondary, fontSize: 24 }}>×</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <MixerPanel mixer={mixer} onChangeMixer={onChangeMixer} />
              <View
                style={[
                  styles.stemRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 12, flex: 1 }}>
                  {hasStems ? '' : t.noStemsHint}
                </Text>
                <StudioButton
                  variant="secondary"
                  icon="🔁"
                  label={t.recreateStemsBtn}
                  loading={recreatingStems}
                  onPress={onRecreateStems}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, padding: 14, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cover: {
    width: 72,
    height: 72,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverImage: { width: '100%', height: '100%' },
  title: { fontSize: 18, fontWeight: '800' },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  lyrics: { flex: 1 },
  queueBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  timeline: { paddingHorizontal: 2 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  time: { fontSize: 12, fontWeight: '600' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 4 },
  center: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 10 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  stemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 10,
  },
});
