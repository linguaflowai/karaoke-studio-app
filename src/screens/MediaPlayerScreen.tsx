import React, { useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ScreenOrientation from 'expo-screen-orientation';
import { importMediaFromUri } from '../services/audio/mediaImporter';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from '../components/StudioButton';
import { RootStackParamList } from '../../App';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'MediaPlayer'>;
type RouteP = RouteProp<RootStackParamList, 'MediaPlayer'>;

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const MediaPlayerScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { params } = useRoute<RouteP>();
  const { colors } = useTheme();
  const { t } = useI18n();

  const [landscape, setLandscape] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState(false);

  const player = useVideoPlayer(params.uri, (p) => {
    p.loop = false;
    p.play();
  });

  useEffect(() => {
    navigation.setOptions({ title: params.title });
  }, [navigation, params.title]);

  useEffect(() => {
    player.playbackRate = speed;
  }, [player, speed]);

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
          allowsFullscreen={false}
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
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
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
