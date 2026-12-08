import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ScreenOrientation from 'expo-screen-orientation';
import { importMediaFromUri } from '../services/audio/mediaImporter';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from '../components/StudioButton';
import { QueueSheet } from '../components/QueueSheet';
import { usePlaybackQueue } from '../playback/PlaybackQueue';
import { openQueueItem } from '../playback/openQueueItem';
import { registerPlayer, stopAllPlayers } from '../playback/playerRegistry';
import { ensureNotificationPermission } from '../playback/backgroundNotification';
import { TransportIcon } from '../components/TransportIcon';
import { RootStackParamList } from '../../App';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MediaPlayer'>;
type RouteP = RouteProp<RootStackParamList, 'MediaPlayer'>;

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const formatTime = (sec: number): string => {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

export const MediaPlayerScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { params } = useRoute<RouteP>();
  const { colors } = useTheme();
  const { t } = useI18n();

  const [landscape, setLandscape] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playing, setPlaying] = useState(true);
  const endHandled = useRef(false);
  const queue = usePlaybackQueue();
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const [queueOpen, setQueueOpen] = useState(false);
  const { width, height } = useWindowDimensions();

  const ownerId = useRef(`media-${Math.random().toString(36).slice(2)}`).current;
  const player = useVideoPlayer(
    { uri: params.uri, metadata: { title: params.title, artist: 'Karaoke Studio' } },
    (p) => {
      p.loop = false;
      // Hintergrundwiedergabe (Ton laeuft weiter) mit Benachrichtigung und Sperrbildschirm-Steuerung
      p.staysActiveInBackground = true;
      p.showNowPlayingNotification = true;
    }
  );

  // Start: zuerst alle anderen Player stoppen, dann diesen starten (keine Doppel-Wiedergabe)
  useEffect(() => {
    stopAllPlayers(ownerId);
    ensureNotificationPermission();
    try {
      player.play();
    } catch {
      // ignorieren
    }
  }, [player, ownerId]);

  // Sofortiger Stopp beim Verlassen (Zurueck, replace) und beim Entfernen; von anderen Playern stoppbar
  useEffect(() => {
    const stop = () => {
      try {
        player.pause();
        player.currentTime = 0;
      } catch {
        // Player bereits freigegeben
      }
      setPlaying(false);
      setPositionSec(0);
    };
    const unregister = registerPlayer(ownerId, stop);
    const unsub = navigation.addListener('beforeRemove', stop);
    return () => {
      unsub();
      unregister();
      stop();
    };
  }, [navigation, player, ownerId]);

  // Beim Wegwechseln auf einen anderen Screen (z. B. Studio-Einrichtung) anhalten
  useFocusEffect(
    useCallback(() => {
      return () => {
        try {
          player.pause();
        } catch {
          // ignorieren
        }
      };
    }, [player])
  );

  useEffect(() => {
    navigation.setOptions({ title: params.title });
  }, [navigation, params.title]);

  useEffect(() => {
    player.playbackRate = speed;
  }, [player, speed]);

  // Position, Dauer und Zustand abfragen; am Ende zurueck an den Anfang
  useEffect(() => {
    const id = setInterval(() => {
      const pos = player.currentTime;
      const dur = player.duration;
      const isPlaying = player.playing;
      setPositionSec(pos);
      setDurationSec(Number.isFinite(dur) && dur > 0 ? dur : 0);
      setPlaying(isPlaying);
      if (dur > 0 && pos >= dur - 0.3 && !isPlaying) {
        if (!endHandled.current) {
          endHandled.current = true;
          player.currentTime = 0;
          setPositionSec(0);
          // Wiedergabeliste nur beachten, wenn dieser Titel der aktuelle Listeneintrag ist
          const cur = queueRef.current.current;
          const inQueue = !!cur && cur.type === 'media' && cur.uri === params.uri;
          if (inQueue) {
            // Liefert null am Listenende (Wiederholen aus) -> Wiedergabe bleibt gestoppt bei 0:00
            const nextItem = queueRef.current.advance();
            if (nextItem) {
              if (nextItem.type === 'media' && nextItem.uri === params.uri) player.play();
              else openQueueItem(navigation, nextItem, true);
            }
          }
        }
      } else if (dur > 0 && pos < dur - 1) {
        endHandled.current = false;
      }
    }, 250);
    return () => clearInterval(id);
  }, [player, navigation, params.uri]);

  const togglePlay = () => {
    if (player.playing) player.pause();
    else player.play();
  };

  const seekTo = (sec: number) => {
    player.currentTime = Math.max(0, Math.min(durationSec || sec, sec));
  };

  // Querformat: Kopfzeile ausblenden, beim Verlassen zurueck auf Hochformat
  useEffect(() => {
    if (!landscape) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    navigation.setOptions({ headerShown: false });
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setLandscape(false);
      return true;
    });
    return () => {
      sub.remove();
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      navigation.setOptions({ headerShown: true });
    };
  }, [landscape, navigation]);

  const makeKaraoke = async () => {
    setBusy(true);
    try {
      player.pause();
      const imported = await importMediaFromUri(params.uri, params.fileName);
      navigation.navigate('StudioSetup', { imported });
    } catch (e) {
      Alert.alert(t.appName, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const isVideo = params.kind === 'video';

  const goPrev = () => {
    const it = queue.previous();
    if (it) openQueueItem(navigation, it, true);
  };
  const goNext = () => {
    const it = queue.advance();
    if (it) openQueueItem(navigation, it, true);
  };
  const hasQueue =
    queue.items.length > 1 &&
    !!queue.current &&
    queue.current.type === 'media' &&
    queue.current.uri === params.uri;
  const prevBtn = hasQueue ? (
    <TouchableOpacity onPress={goPrev} hitSlop={8} style={styles.skipBtn}>
      <TransportIcon kind="prev" color={colors.textPrimary} size={22} />
    </TouchableOpacity>
  ) : null;
  const nextBtn = hasQueue ? (
    <TouchableOpacity onPress={goNext} hitSlop={8} style={styles.skipBtn}>
      <TransportIcon kind="next" color={colors.textPrimary} size={22} />
    </TouchableOpacity>
  ) : null;
  const queueRow = (
    <View style={styles.queueRow}>
      <TouchableOpacity onPress={queue.toggleShuffle} hitSlop={10}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: queue.shuffle ? colors.accent : colors.textSecondary }}>⇄</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => setQueueOpen(true)} hitSlop={10}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.textPrimary }}>☰ {queue.items.length}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={queue.cycleRepeat} hitSlop={10}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: queue.repeat === 'off' ? colors.textSecondary : colors.accent }}>
          ↻{queue.repeat === 'one' ? '1' : ''}
        </Text>
      </TouchableOpacity>
    </View>
  );
  const queueSheet = (
    <QueueSheet
      visible={queueOpen}
      onClose={() => setQueueOpen(false)}
      onSelect={(picked) => {
        setQueueOpen(false);
        openQueueItem(navigation, picked, true);
      }}
    />
  );

  if (!isVideo) {
    // Platz fuer Kopfzeile, Titel und Bedienelemente freihalten, damit das Cover nicht abgeschnitten wird
    const coverSize = Math.max(140, Math.min(width - 56, height - 500, 340));
    return (
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={styles.audioMain}>
          <View
            style={[
              styles.coverBox,
              {
                width: coverSize,
                height: coverSize,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={{ fontSize: 64, position: 'absolute' }}>🎵</Text>
            <VideoView
              player={player}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              nativeControls={false}
            />
          </View>
          <Text numberOfLines={2} style={[styles.audioTitle, { color: colors.textPrimary }]}>
            {params.title}
          </Text>
        </View>

        <View style={styles.controls}>
          <View>
            <Slider
              minimumValue={0}
              maximumValue={Math.max(1, durationSec)}
              value={positionSec}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.surfaceElevated}
              thumbTintColor={colors.accent}
              onSlidingComplete={seekTo}
            />
            <View style={styles.timeRow}>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{formatTime(positionSec)}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{formatTime(durationSec)}</Text>
            </View>
          </View>

          <View style={styles.transport}>
            {prevBtn}
            <TouchableOpacity onPress={() => seekTo(positionSec - 10)} hitSlop={8} style={styles.skipBtn}>
              <TransportIcon kind="rewind" color={colors.textPrimary} size={26} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={togglePlay}
              style={[styles.playBtn, { backgroundColor: colors.accent }]}
            >
              <TransportIcon kind={playing ? 'pause' : 'play'} color={colors.accentText} size={30} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => seekTo(positionSec + 10)} hitSlop={8} style={styles.skipBtn}>
              <TransportIcon kind="forward" color={colors.textPrimary} size={26} />
            </TouchableOpacity>
            {nextBtn}
          </View>

          {queueRow}

          <View style={styles.speedRow}>
            {SPEEDS.map((sp) => (
              <TouchableOpacity
                key={sp}
                onPress={() => setSpeed(sp)}
                style={[
                  styles.speedChip,
                  {
                    backgroundColor: speed === sp ? colors.accent : colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: speed === sp ? colors.accentText : colors.textPrimary,
                    fontWeight: '700',
                    fontSize: 12,
                  }}
                >
                  {sp}x
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <StudioButton icon="🎤" label={t.mediaMakeKaraoke} loading={busy} onPress={makeKaraoke} />
        </View>
        {queueSheet}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={landscape ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']}
      style={[styles.container, { backgroundColor: landscape ? '#000000' : colors.background }]}
    >
      {landscape ? <StatusBar hidden /> : null}

      {!isVideo && !landscape ? (
        <View style={styles.audioArt}>
          <Text style={{ fontSize: 72 }}>🎵</Text>
          <Text numberOfLines={3} style={[styles.audioTitle, { color: colors.textPrimary }]}>
            {params.title}
          </Text>
        </View>
      ) : null}

      <View style={isVideo || landscape ? styles.videoBox : styles.audioBox}>
        <VideoView
          player={player}
          style={{ width: '100%', height: '100%' }}
          contentFit="contain"
          nativeControls
        />
        {landscape ? (
          <TouchableOpacity onPress={() => setLandscape(false)} style={styles.exitBtn} hitSlop={8}>
            <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>×</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {!landscape ? (
        <View style={styles.controls}>
          <View style={styles.speedRow}>
            {SPEEDS.map((s) => (
              <TouchableOpacity
                key={s}
                onPress={() => setSpeed(s)}
                style={[
                  styles.speedChip,
                  {
                    backgroundColor: speed === s ? colors.accent : colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: speed === s ? colors.accentText : colors.textPrimary,
                    fontWeight: '700',
                    fontSize: 12,
                  }}
                >
                  {s}x
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {queueRow}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {isVideo ? (
              <StudioButton
                variant="secondary"
                icon="↻"
                label={t.mediaLandscape}
                onPress={() => setLandscape(true)}
                style={{ flex: 1 }}
              />
            ) : null}
            <StudioButton
              icon="🎤"
              label={t.mediaMakeKaraoke}
              loading={busy}
              onPress={makeKaraoke}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : null}
      {queueSheet}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  audioMain: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 20 },
  coverBox: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  queueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  skipBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  audioArt: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  audioTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  audioBox: { height: 90, marginHorizontal: 16, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000000' },
  videoBox: { flex: 1, backgroundColor: '#000000' },
  exitBtn: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: { padding: 16, gap: 12 },
  speedRow: { flexDirection: 'row', justifyContent: 'space-between' },
  speedChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
});
