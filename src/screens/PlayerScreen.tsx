import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  RouteProp,
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as Sharing from 'expo-sharing';
import Slider from '@react-native-community/slider';
import { KaraokeProject, MixerSettings } from '../types/karaoke';
import {
  getProjectById,
  getProjectDirectory,
  saveProject,
} from '../storage/projectRepository';
import { exportKaraokeMp4 } from '../services/audio/ffmpegProcessor';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { LyricsPrompter } from '../components/LyricsPrompter';
import { MixerPanel } from '../components/MixerPanel';
import { StudioButton } from '../components/StudioButton';
import { RootStackParamList } from '../../App';

type PlayerRouteProp = RouteProp<RootStackParamList, 'Player'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'Player'>;

const formatTime = (ms: number): string => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

const ProjectVideoStage: React.FC<{
  uri: string;
  isPlaying: boolean;
  playbackRate: number;
  seekMs: number | null;
  overlayText?: string;
}> = ({ uri, isPlaying, playbackRate, seekMs, overlayText }) => {
  const { colors } = useTheme();
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = false;
  });

  useEffect(() => {
    player.playbackRate = playbackRate;
  }, [player, playbackRate]);

  useEffect(() => {
    if (isPlaying) {
      player.play();
    } else {
      player.pause();
    }
  }, [player, isPlaying]);

  useEffect(() => {
    if (seekMs !== null) {
      player.currentTime = seekMs / 1000;
    }
  }, [player, seekMs]);

  return (
    <View style={[styles.videoWrapper, { borderColor: colors.border }]}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="contain"
        nativeControls={false}
      />
      {overlayText ? (
        <View style={styles.videoOverlay} pointerEvents="none">
          <Text style={styles.videoOverlayText}>{overlayText}</Text>
        </View>
      ) : null}
    </View>
  );
};

export const PlayerScreen: React.FC = () => {
  const route = useRoute<PlayerRouteProp>();
  const navigation = useNavigation<NavProp>();
  const { projectId } = route.params;
  const { colors } = useTheme();
  const { t } = useI18n();

  const [project, setProject] = useState<KaraokeProject | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(1);
  const [videoSeekTriggerMs, setVideoSeekTriggerMs] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  const instrumentalPlayerRef = useRef<AudioPlayer | null>(null);
  const vocalPlayerRef = useRef<AudioPlayer | null>(null);

  const unloadAudioTracks = () => {
    if (instrumentalPlayerRef.current) {
      instrumentalPlayerRef.current.remove();
      instrumentalPlayerRef.current = null;
    }
    if (vocalPlayerRef.current) {
      vocalPlayerRef.current.remove();
      vocalPlayerRef.current = null;
    }
  };
    useFocusEffect(
    useCallback(() => {
      let mounted = true;
      let pollTimer: ReturnType<typeof setInterval> | null = null;

      const init = async () => {
        const loaded = await getProjectById(projectId);
        if (!loaded || !mounted) return;
        setProject(loaded);
        setDurationMs(Math.max(1, loaded.durationMs));

        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: false,
        });

        unloadAudioTracks();

        const instPlayer = createAudioPlayer({ uri: loaded.tracks.instrumentalUri });
        instPlayer.volume = loaded.mixer.instrumentalVolume;
        instPlayer.setPlaybackRate(loaded.mixer.playbackRate);

        const vocPlayer = createAudioPlayer({ uri: loaded.tracks.vocalsUri });
        vocPlayer.volume = loaded.mixer.vocalAssistVolume;
        vocPlayer.setPlaybackRate(loaded.mixer.playbackRate);

        if (mounted) {
          instrumentalPlayerRef.current = instPlayer;
          vocalPlayerRef.current = vocPlayer;

          pollTimer = setInterval(() => {
            if (!instrumentalPlayerRef.current) return;
            const curMs = Math.round(instrumentalPlayerRef.current.currentTime * 1000);
            const durMs = Math.round(instrumentalPlayerRef.current.duration * 1000);
            setPositionMs(curMs);
            if (durMs > 0) {
              setDurationMs(durMs);
            }
            if (!instrumentalPlayerRef.current.playing && curMs >= durMs - 150 && durMs > 0) {
              setIsPlaying(false);
            }
          }, 120);
        }
      };

      init();

      return () => {
        mounted = false;
        if (pollTimer) clearInterval(pollTimer);
        unloadAudioTracks();
      };
    }, [projectId])
  );

  const handleTogglePlay = () => {
    const inst = instrumentalPlayerRef.current;
    const voc = vocalPlayerRef.current;
    if (!inst || !voc) return;

    if (isPlaying) {
      inst.pause();
      voc.pause();
      setIsPlaying(false);
    } else {
      inst.play();
      voc.play();
      setIsPlaying(true);
    }
  };

  const handleSeekToMs = async (targetMs: number) => {
    const clamped = Math.max(0, Math.min(durationMs, targetMs));
    const sec = clamped / 1000;
    setPositionMs(clamped);
    setVideoSeekTriggerMs(clamped);
    await Promise.all([
      instrumentalPlayerRef.current?.seekTo(sec),
      vocalPlayerRef.current?.seekTo(sec),
    ]);
  };

  const handleMixerChange = async (updated: MixerSettings) => {
    if (!project) return;
    const nextProject: KaraokeProject = { ...project, mixer: updated };
    setProject(nextProject);

    if (instrumentalPlayerRef.current) {
      instrumentalPlayerRef.current.volume = updated.instrumentalVolume;
      instrumentalPlayerRef.current.setPlaybackRate(updated.playbackRate);
    }
    if (vocalPlayerRef.current) {
      vocalPlayerRef.current.volume = updated.vocalAssistVolume;
      vocalPlayerRef.current.setPlaybackRate(updated.playbackRate);
    }

    await saveProject(nextProject);
  };

  const handleExportVideo = async () => {
    if (!project) return;
    if (isPlaying) {
      handleTogglePlay();
    }
    setExporting(true);
    try {
      const projectDir = await getProjectDirectory(project.id);
      const exportedUri = await exportKaraokeMp4({
        projectDir,
        mediaKind: project.mediaKind,
        originalUri: project.tracks.originalUri,
        instrumentalUri: project.tracks.instrumentalUri,
        vocalsUri: project.tracks.vocalsUri,
        instrumentalVolume: project.mixer.instrumentalVolume,
        vocalAssistVolume: project.mixer.vocalAssistVolume,
        lyrics: project.lyrics,
        durationMs,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(exportedUri, {
          mimeType: 'video/mp4',
          dialogTitle: t.exportSuccessTitle,
        });
      } else {
        Alert.alert(t.exportSuccessTitle, `${t.exportSuccessMsg}\n${exportedUri}`);
      }
    } catch (err) {
      Alert.alert(
        t.appName,
        err instanceof Error ? err.message : 'Export failed'
      );
    } finally {
      setExporting(false);
    }
  };

  if (!project) {
    return (
      <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.centerBox, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </SafeAreaView>
    );
  }

  const lyricPositionMs = positionMs + (project.mixer.lyricsOffsetMs ?? 0);
  let activeLyricText = '';
  for (const line of project.lyrics) {
    if (lyricPositionMs >= line.startTimeMs) {
      activeLyricText = line.text;
    } else {
      break;
    }
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        {project.mediaKind === 'video' ? (
          <ProjectVideoStage
            uri={project.tracks.originalUri}
            isPlaying={isPlaying}
            playbackRate={project.mixer.playbackRate}
            seekMs={videoSeekTriggerMs}
            overlayText={activeLyricText}
          />
        ) : (
          <AudioVisualizer
            isPlaying={isPlaying}
            songTitle={project.title}
            detectedLanguage={project.detectedLanguage}
          />
        )}

        <LyricsPrompter
          lyrics={project.lyrics}
          currentPositionMs={positionMs + (project.mixer.lyricsOffsetMs ?? 0)}
          onSeekToMs={(ms) => handleSeekToMs(ms - (project.mixer.lyricsOffsetMs ?? 0))}
          offsetMs={project.mixer.lyricsOffsetMs ?? 0}
          onChangeOffset={(v) => handleMixerChange({ ...project.mixer, lyricsOffsetMs: v })}
        />

        <View
          style={[
            styles.transportCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.transportRow}>
            <TouchableOpacity
              onPress={handleTogglePlay}
              style={[styles.playBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.accentText, fontSize: 18, fontWeight: '800' }}>
                {isPlaying ? '⏸' : '▶'}
              </Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Slider
                minimumValue={0}
                maximumValue={durationMs}
                value={positionMs}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.surfaceElevated}
                thumbTintColor={colors.accent}
                onSlidingComplete={handleSeekToMs}
              />
              <View style={styles.timeRow}>
                <Text style={[styles.timeText, { color: colors.textSecondary }]}>
                  {formatTime(positionMs)}
                </Text>
                <Text style={[styles.timeText, { color: colors.textSecondary }]}>
                  {formatTime(durationMs)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <MixerPanel mixer={project.mixer} onChangeMixer={handleMixerChange} />

        <View style={styles.bottomActions}>
          <StudioButton
            variant="secondary"
            icon="📝"
            label={t.editLyricsBtn}
            onPress={() =>
              navigation.navigate('LyricsEditor', { projectId: project.id })
            }
            style={{ flex: 1 }}
          />
          <StudioButton
            icon="🎬"
            label={exporting ? t.stepExporting : t.exportVideoBtn}
            loading={exporting}
            onPress={handleExportVideo}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, padding: 12, gap: 10 },
  videoWrapper: {
    height: 155,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  video: { width: '100%', height: '100%' },
  videoOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  videoOverlayText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  transportCard: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  transportRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  playBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  timeText: { fontSize: 11, fontWeight: '600' },
  bottomActions: { flexDirection: 'row', gap: 10 },
});
