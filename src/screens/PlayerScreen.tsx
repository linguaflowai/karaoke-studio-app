import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  StatusBar,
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
import * as ScreenOrientation from 'expo-screen-orientation';
import Slider from '@react-native-community/slider';
import { KaraokeProject, LrcLine, MixerSettings } from '../types/karaoke';
import {
  getProjectById,
  getProjectDirectory,
  saveProject,
} from '../storage/projectRepository';
import { exportBurnedVideo } from '../services/video/karaokeVideoExport';
import { createStems } from '../services/audio/stemSeparation';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { LyricsPrompter } from '../components/LyricsPrompter';
import { VideoLyricsOverlay } from '../components/VideoLyricsOverlay';
import { AudioPlayerView } from '../components/AudioPlayerView';
import { TransportIcon } from '../components/TransportIcon';
import { MixerPanel } from '../components/MixerPanel';
import { StudioButton } from '../components/StudioButton';
import { QueueSheet } from '../components/QueueSheet';
import { usePlaybackQueue } from '../playback/PlaybackQueue';
import { openQueueItem } from '../playback/openQueueItem';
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
  lyrics: LrcLine[];
  lyricsPositionMs: number;
  offsetMs: number;
  onChangeOffset: (ms: number) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  fullscreenLabel: string;
  onTogglePlay: () => void;
  positionMs: number;
  durationMs: number;
  onSeek: (ms: number) => void;
}> = ({
  uri,
  isPlaying,
  playbackRate,
  seekMs,
  lyrics,
  lyricsPositionMs,
  offsetMs,
  onChangeOffset,
  fullscreen,
  onToggleFullscreen,
  fullscreenLabel,
  onTogglePlay,
  positionMs,
  durationMs,
  onSeek,
}) => {
  const { colors } = useTheme();
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = false;
    // Beim Wechsel (Vollbild) an der aktuellen Stelle weitermachen
    p.currentTime = positionMs / 1000;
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
    <View
      style={
        fullscreen
          ? styles.videoFullscreen
          : [styles.videoWrapper, { borderColor: colors.border }]
      }
    >
      <VideoView
        player={player}
        style={styles.video}
        contentFit="contain"
        nativeControls={false}
      />
      <VideoLyricsOverlay
        lyrics={lyrics}
        positionMs={lyricsPositionMs}
        offsetMs={offsetMs}
        onChangeOffset={onChangeOffset}
        large={fullscreen}
        bottomOffset={fullscreen ? 64 : 0}
      />
      <TouchableOpacity
        onPress={onToggleFullscreen}
        style={styles.fullscreenBtn}
        hitSlop={8}
      >
        <Text style={styles.fullscreenBtnText}>
          {fullscreen ? '×' : fullscreenLabel}
        </Text>
      </TouchableOpacity>

      {fullscreen ? (
        <View style={styles.fullscreenControls}>
          <TouchableOpacity
            onPress={onTogglePlay}
            style={[styles.fullscreenPlayBtn, { backgroundColor: colors.accent }]}
          >
            <TransportIcon kind={isPlaying ? 'pause' : 'play'} color={colors.accentText} size={18} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Slider
              minimumValue={0}
              maximumValue={durationMs}
              value={positionMs}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor="rgba(255,255,255,0.35)"
              thumbTintColor={colors.accent}
              onSlidingComplete={onSeek}
            />
          </View>
          <Text style={styles.fullscreenTime}>
            {formatTime(positionMs)} / {formatTime(durationMs)}
          </Text>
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
  // Spiegel von isPlaying fuer den Timer (der sonst einen alten Wert sehen wuerde)
  const isPlayingRef = useRef(false);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(1);
  const [videoSeekTriggerMs, setVideoSeekTriggerMs] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [recreatingStems, setRecreatingStems] = useState(false);
  const queue = usePlaybackQueue();
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const [queueOpen, setQueueOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // Vollbild: Querformat erzwingen, Kopfzeile ausblenden; beim Verlassen zurueck auf Hochformat
  useEffect(() => {
    if (!fullscreen) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    navigation.setOptions({ headerShown: false });
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      setFullscreen(false);
      return true;
    });
    return () => {
      backSub.remove();
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      navigation.setOptions({ headerShown: true });
    };
  }, [fullscreen, navigation]);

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
          if (route.params.autoPlay) {
            instPlayer.play();
            vocPlayer.play();
            setIsPlaying(true);
          }

          pollTimer = setInterval(() => {
            if (!instrumentalPlayerRef.current) return;
            const curMs = Math.round(instrumentalPlayerRef.current.currentTime * 1000);
            const durMs = Math.round(instrumentalPlayerRef.current.duration * 1000);
            setPositionMs(curMs);
            if (durMs > 0) {
              setDurationMs(durMs);
            }
            // Ende erreicht: anhalten und zurueck an den Anfang springen
            if (durMs > 0 && curMs >= durMs - 150 && isPlayingRef.current) {
              isPlayingRef.current = false;
              setIsPlaying(false);
              instrumentalPlayerRef.current.pause();
              vocalPlayerRef.current?.pause();
              instrumentalPlayerRef.current.seekTo(0);
              vocalPlayerRef.current?.seekTo(0);
              setPositionMs(0);
              // winziger Zufallswert, damit auch ein erneutes Springen auf 0 erkannt wird
              setVideoSeekTriggerMs(Math.random() * 0.5);
              // Wiedergabeliste: naechsten Titel starten
              const nextItem = queueRef.current.advance();
              if (nextItem) {
                if (nextItem.type === 'project' && nextItem.projectId === projectId) {
                  instrumentalPlayerRef.current?.play();
                  vocalPlayerRef.current?.play();
                  isPlayingRef.current = true;
                  setIsPlaying(true);
                } else {
                  openQueueItem(navigation, nextItem, true);
                }
              }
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

  const handleRecreateStems = async () => {
    if (!project || recreatingStems) return;
    setRecreatingStems(true);
    try {
      const projectDir = await getProjectDirectory(project.id);
      const stems = await createStems(project.tracks.originalUri, projectDir);
      if (stems.error) {
        Alert.alert(t.appName, `${t.stemFailedMsg}\n\n${stems.error}`);
        return;
      }
      const updated = {
        ...project,
        tracks: {
          ...project.tracks,
          instrumentalUri: stems.instrumentalUri,
          vocalsUri: stems.vocalsUri,
          hasIsolatedVocals: stems.separated,
          stemMethod: stems.method,
        },
        updatedAt: Date.now(),
      };
      await saveProject(updated);
      if (!stems.separated) {
        Alert.alert(t.appName, t.noStemsHint);
      } else {
        Alert.alert(t.appName, t.stemsRecreatedMsg);
      }
      navigation.replace('Player', { projectId: project.id });
    } catch (e) {
      Alert.alert(t.appName, e instanceof Error ? e.message : String(e));
    } finally {
      setRecreatingStems(false);
    }
  };

  const handleExportVideo = async () => {
    if (!project) return;
    if (isPlaying) {
      handleTogglePlay();
    }
    setExporting(true);
    try {
      const projectDir = await getProjectDirectory(project.id);
      setExportProgress(0);
      const exportedUri = await exportBurnedVideo({
        projectDir,
        originalUri: project.tracks.originalUri,
        lyrics: project.lyrics,
        lyricsOffsetMs: project.mixer.lyricsOffsetMs ?? 0,
        highlightColor: colors.lyricActive,
        instrumentalVolume: project.mixer.instrumentalVolume,
        vocalAssistVolume: project.mixer.vocalAssistVolume,
        instrumentalUri: project.tracks.instrumentalUri,
        vocalsUri: project.tracks.vocalsUri,
        stemMethod:
          project.tracks.stemMethod ??
          (project.tracks.hasIsolatedVocals ? 'phase' : 'copy'),
        onProgress: setExportProgress,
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

  if (fullscreen && project.mediaKind === 'video') {
    return (
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={styles.fullscreenRoot}
      >
        <StatusBar hidden />
        <ProjectVideoStage
          uri={project.tracks.originalUri}
          isPlaying={isPlaying}
          playbackRate={project.mixer.playbackRate}
          seekMs={videoSeekTriggerMs}
          lyrics={project.lyrics}
          lyricsPositionMs={lyricPositionMs}
          offsetMs={project.mixer.lyricsOffsetMs ?? 0}
          onChangeOffset={(v) => handleMixerChange({ ...project.mixer, lyricsOffsetMs: v })}
          fullscreen
          onToggleFullscreen={() => setFullscreen(false)}
          fullscreenLabel={t.fullscreenLabel}
          onTogglePlay={handleTogglePlay}
          positionMs={positionMs}
          durationMs={durationMs}
          onSeek={handleSeekToMs}
        />
      </SafeAreaView>
    );
  }

  const goPrev = () => {
    const it = queue.previous();
    if (it) openQueueItem(navigation, it, true);
  };
  const goNext = () => {
    const it = queue.advance();
    if (it) openQueueItem(navigation, it, true);
  };
  const hasQueue = queue.items.length > 1;

  if (project.mediaKind !== 'video') {
    return (
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <AudioPlayerView
          title={project.title}
          language={project.detectedLanguage}
          lyrics={project.lyrics}
          positionMs={positionMs}
          durationMs={durationMs}
          isPlaying={isPlaying}
          mixer={project.mixer}
          hasStems={project.tracks.hasIsolatedVocals}
          recreatingStems={recreatingStems}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeekToMs}
          onChangeMixer={handleMixerChange}
          onEditLyrics={() => navigation.navigate('LyricsEditor', { projectId: project.id })}
          onRecreateStems={handleRecreateStems}
          onPrev={hasQueue ? goPrev : undefined}
          onNext={hasQueue ? goNext : undefined}
          onOpenQueue={hasQueue ? () => setQueueOpen(true) : undefined}
          queueCount={queue.items.length}
        />
        <QueueSheet
          visible={queueOpen}
          onClose={() => setQueueOpen(false)}
          onSelect={(picked) => {
            setQueueOpen(false);
            openQueueItem(navigation, picked, true);
          }}
        />
      </SafeAreaView>
    );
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
            lyrics={project.lyrics}
            lyricsPositionMs={lyricPositionMs}
            offsetMs={project.mixer.lyricsOffsetMs ?? 0}
            onChangeOffset={(v) => handleMixerChange({ ...project.mixer, lyricsOffsetMs: v })}
            fullscreen={false}
            onToggleFullscreen={() => setFullscreen(true)}
            fullscreenLabel={t.fullscreenLabel}
            onTogglePlay={handleTogglePlay}
            positionMs={positionMs}
            durationMs={durationMs}
            onSeek={handleSeekToMs}
          />
        ) : (
          <AudioVisualizer
            isPlaying={isPlaying}
            songTitle={project.title}
            detectedLanguage={project.detectedLanguage}
          />
        )}

        {project.mediaKind === 'video' ? null : (
          <LyricsPrompter
            lyrics={project.lyrics}
            currentPositionMs={positionMs + (project.mixer.lyricsOffsetMs ?? 0)}
            onSeekToMs={(ms) => handleSeekToMs(ms - (project.mixer.lyricsOffsetMs ?? 0))}
            offsetMs={project.mixer.lyricsOffsetMs ?? 0}
            onChangeOffset={(v) => handleMixerChange({ ...project.mixer, lyricsOffsetMs: v })}
          />
        )}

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
              <TransportIcon kind={isPlaying ? 'pause' : 'play'} color={colors.accentText} size={18} />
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

        {true ? (
          <View
            style={[
              styles.stemHint,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 12, flex: 1 }}>
              {project.tracks.hasIsolatedVocals ? '' : t.noStemsHint}
            </Text>
            <StudioButton
              variant="secondary"
              icon="🔁"
              label={t.recreateStemsBtn}
              loading={recreatingStems}
              onPress={handleRecreateStems}
            />
          </View>
        ) : null}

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
          {project.mediaKind === 'video' ? (
            <StudioButton
              icon="🎬"
              label={exporting ? `${exportProgress} %` : t.exportVideoBtn}
              loading={exporting}
              onPress={handleExportVideo}
              style={{ flex: 1 }}
            />
          ) : null}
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
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  video: { width: '100%', height: '100%' },
  stemHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  fullscreenRoot: { flex: 1, backgroundColor: '#000000' },
  videoFullscreen: { flex: 1, backgroundColor: '#000000' },
  fullscreenBtn: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  fullscreenBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  fullscreenControls: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fullscreenPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullscreenTime: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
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
