import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  RouteProp,
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Audio, AVPlaybackStatus, ResizeMode, Video } from 'expo-av';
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
  const [exporting, setExporting] = useState(false);

  const videoRef = useRef<Video | null>(null);
  const instrumentalSoundRef = useRef<Audio.Sound | null>(null);
  const vocalSoundRef = useRef<Audio.Sound | null>(null);

  const unloadAudioTracks = async () => {
    if (instrumentalSoundRef.current) {
      await instrumentalSoundRef.current.unloadAsync();
      instrumentalSoundRef.current = null;
    }
    if (vocalSoundRef.current) {
      await vocalSoundRef.current.unloadAsync();
      vocalSoundRef.current = null;
    }
  };

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      const init = async () => {
        const loaded = await getProjectById(projectId);
        if (!loaded || !mounted) return;
        setProject(loaded);
        setDurationMs(Math.max(1, loaded.durationMs));

        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });

        await unloadAudioTracks();

        const { sound: instSound } = await Audio.Sound.createAsync(
          { uri: loaded.tracks.instrumentalUri },
          {
            shouldPlay: false,
            volume: loaded.mixer.instrumentalVolume,
            rate: loaded.mixer.playbackRate,
            shouldCorrectPitch: true,
          },
          (status: AVPlaybackStatus) => {
            if (!status.isLoaded) return;
            setPositionMs(status.positionMillis);
            if (status.durationMillis) {
              setDurationMs(status.durationMillis);
            }
            if (status.didJustFinish) {
              setIsPlaying(false);
            }
          }
        );

        const { sound: vocSound } = await Audio.Sound.createAsync(
          { uri: loaded.tracks.vocalsUri },
          {
            shouldPlay: false,
            volume: loaded.mixer.vocalAssistVolume,
            rate: loaded.mixer.playbackRate,
            shouldCorrectPitch: true,
          }
        );

        if (mounted) {
          instrumentalSoundRef.current = instSound;
          vocalSoundRef.current = vocSound;
        }
      };

      init();

      return () => {
        mounted = false;
        unloadAudioTracks();
      };
    }, [projectId])
  );
    const handleTogglePlay = async () => {
    const inst = instrumentalSoundRef.current;
    const voc = vocalSoundRef.current;
    if (!inst || !voc) return;

    if (isPlaying) {
      await Promise.all([
        inst.pauseAsync(),
        voc.pauseAsync(),
        videoRef.current?.pauseAsync(),
      ]);
      setIsPlaying(false);
    } else {
      await Promise.all([
        inst.playAsync(),
        voc.playAsync(),
        videoRef.current?.playAsync(),
      ]);
      setIsPlaying(true);
    }
  };

  const handleSeekToMs = async (targetMs: number) => {
    const clamped = Math.max(0, Math.min(durationMs, targetMs));
    setPositionMs(clamped);
    await Promise.all([
      instrumentalSoundRef.current?.setPositionAsync(clamped),
      vocalSoundRef.current?.setPositionAsync(clamped),
      videoRef.current?.setPositionAsync(clamped),
    ]);
  };

  const handleMixerChange = async (updated: MixerSettings) => {
    if (!project) return;
    const nextProject: KaraokeProject = { ...project, mixer: updated };
    setProject(nextProject);

    await Promise.all([
      instrumentalSoundRef.current?.setVolumeAsync(updated.instrumentalVolume),
      vocalSoundRef.current?.setVolumeAsync(updated.vocalAssistVolume),
      instrumentalSoundRef.current?.setRateAsync(updated.playbackRate, true),
      vocalSoundRef.current?.setRateAsync(updated.playbackRate, true),
      videoRef.current?.setRateAsync(updated.playbackRate, true),
    ]);

    await saveProject(nextProject);
  };

  const handleExportVideo = async () => {
    if (!project) return;
    if (isPlaying) {
      await handleTogglePlay();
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
      <SafeAreaView style={[styles.centerBox, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        {/* Video-Bühne oder Audio-Visualizer */}
        {project.mediaKind === 'video' ? (
          <View style={[styles.videoWrapper, { borderColor: colors.border }]}>
            <Video
              ref={videoRef}
              source={{ uri: project.tracks.originalUri }}
              style={styles.video}
              resizeMode={ResizeMode.CONTAIN}
              isMuted
              shouldPlay={false}
            />
          </View>
        ) : (
          <AudioVisualizer
            isPlaying={isPlaying}
            songTitle={project.title}
            detectedLanguage={project.detectedLanguage}
          />
        )}

        {/* Synchronisierter Karaoke-Teleprompter */}
        <LyricsPrompter
          lyrics={project.lyrics}
          currentPositionMs={positionMs}
          onSeekToMs={handleSeekToMs}
        />

        {/* Transport & Zeit-Slider */}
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

        {/* Echtzeit-Mixer (Instrumental, Stimmhilfe, Tempo) */}
        <MixerPanel mixer={project.mixer} onChangeMixer={handleMixerChange} />

        {/* Aktionsleiste: Lyrics bearbeiten & Video exportieren */}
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
