import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  KaraokeProject,
  LrcLine,
  ProcessingStep,
  SeparationMode,
} from '../types/karaoke';
import { getProjectDirectory, saveProject } from '../storage/projectRepository';
import { getGeminiApiKey, getReplicateApiKey } from '../storage/secureKeys';
import {
  extractCompressedAudioForAi,
  separateVocalsLocally,
} from '../services/audio/ffmpegProcessor';
import { separateVocalsWithReplicate } from '../services/audio/stemApiService';
import { generateSyncedLyricsWithGemini } from '../services/ai/geminiLyrics';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { StudioButton } from '../components/StudioButton';
import { RootStackParamList } from '../../App';

type SetupRouteProp = RouteProp<RootStackParamList, 'StudioSetup'>;
type NavProp = NativeStackNavigationProp<RootStackParamList, 'StudioSetup'>;

export const StudioSetupScreen: React.FC = () => {
  const route = useRoute<SetupRouteProp>();
  const navigation = useNavigation<NavProp>();
  const { imported } = route.params;
  const { colors } = useTheme();
  const { t, locale } = useI18n();

  const [mode, setMode] = useState<SeparationMode>('local_ffmpeg');
  const [enableAiLyrics, setEnableAiLyrics] = useState<boolean>(true);
  const [step, setStep] = useState<ProcessingStep>('idle');

  const isProcessing = step !== 'idle' && step !== 'error';

  const getStepLabel = (): string => {
    switch (step) {
      case 'separating_audio':
        return t.stepSeparating;
      case 'extracting_for_ai':
        return t.stepExtracting;
      case 'generating_lyrics':
        return t.stepGeneratingLyrics;
      default:
        return '';
    }
  };

  const handleStartProcessing = async () => {
    try {
      const geminiKey = enableAiLyrics ? await getGeminiApiKey() : null;
      const replicateKey = mode === 'cloud_demucs' ? await getReplicateApiKey() : null;

      if (enableAiLyrics && !geminiKey) {
        Alert.alert(t.appName, t.missingGeminiKeyWarn, [
          { text: t.cancel, style: 'cancel' },
          { text: t.settingsBtn, onPress: () => navigation.navigate('Settings') },
        ]);
        return;
      }

      if (mode === 'cloud_demucs' && !replicateKey) {
        Alert.alert(t.appName, t.missingReplicateKeyWarn, [
          { text: t.cancel, style: 'cancel' },
          { text: t.settingsBtn, onPress: () => navigation.navigate('Settings') },
        ]);
        return;
      }

      const projectDir = await getProjectDirectory(imported.projectId);
      let compressedAudioUri: string | null = null;

      if (enableAiLyrics || mode === 'cloud_demucs') {
        setStep('extracting_for_ai');
        compressedAudioUri = await extractCompressedAudioForAi(
          imported.originalUri,
          projectDir
        );
      }

      setStep('separating_audio');
      let instrumentalUri = '';
      let vocalsUri = '';
      let hasIsolatedVocals = false;

      if (mode === 'cloud_demucs' && replicateKey && compressedAudioUri) {
        const stems = await separateVocalsWithReplicate(
          compressedAudioUri,
          projectDir,
          replicateKey
        );
        instrumentalUri = stems.instrumentalUri;
        vocalsUri = stems.vocalsUri;
        hasIsolatedVocals = true;
      } else {
        const localStems = await separateVocalsLocally(
          imported.originalUri,
          projectDir
        );
        instrumentalUri = localStems.instrumentalUri;
        vocalsUri = localStems.referenceAudioUri;
        hasIsolatedVocals = false;
      }

      let lyrics: LrcLine[] = [];
      let detectedLanguage: string = locale;

      if (enableAiLyrics && geminiKey && compressedAudioUri) {
        setStep('generating_lyrics');
        const aiResult = await generateSyncedLyricsWithGemini(
          compressedAudioUri,
          geminiKey
        );
        lyrics = aiResult.lyrics;
        detectedLanguage = aiResult.detectedLanguage;
      }

      const newProject: KaraokeProject = {
        id: imported.projectId,
        title: imported.title,
        mediaKind: imported.mediaKind,
        durationMs: imported.durationMs,
        detectedLanguage,
        separationMode: mode,
        tracks: {
          originalUri: imported.originalUri,
          instrumentalUri,
          vocalsUri,
          hasIsolatedVocals,
        },
        lyrics,
        mixer: {
          instrumentalVolume: 1.0,
          vocalAssistVolume: 0.15,
          playbackRate: 1.0,
        },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await saveProject(newProject);
      setStep('ready');
      navigation.replace('Player', { projectId: newProject.id });
    } catch (err) {
      setStep('error');
      Alert.alert(
        t.appName,
        err instanceof Error ? err.message : 'Processing error'
      );
    }
  };
    return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.songHeading, { color: colors.textPrimary }]}>
          {imported.mediaKind === 'video' ? '🎬' : '🎵'} {imported.title}
        </Text>

        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          {t.separationModeLabel}
        </Text>

        {/* Modus A: 100 % Lokal */}
        <TouchableOpacity
          disabled={isProcessing}
          onPress={() => setMode('local_ffmpeg')}
          style={[
            styles.optionCard,
            {
              backgroundColor: colors.surface,
              borderColor:
                mode === 'local_ffmpeg' ? colors.accent : colors.border,
              borderWidth: mode === 'local_ffmpeg' ? 2 : 1,
            },
          ]}
        >
          <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
            ⚡ {t.modeLocalTitle}
          </Text>
          <Text style={[styles.optionDesc, { color: colors.textSecondary }]}>
            {t.modeLocalDesc}
          </Text>
        </TouchableOpacity>

        {/* Modus B: Cloud Demucs BYOK */}
        <TouchableOpacity
          disabled={isProcessing}
          onPress={() => setMode('cloud_demucs')}
          style={[
            styles.optionCard,
            {
              backgroundColor: colors.surface,
              borderColor:
                mode === 'cloud_demucs' ? colors.accent : colors.border,
              borderWidth: mode === 'cloud_demucs' ? 2 : 1,
            },
          ]}
        >
          <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
            🎛 {t.modeCloudTitle}
          </Text>
          <Text style={[styles.optionDesc, { color: colors.textSecondary }]}>
            {t.modeCloudDesc}
          </Text>
        </TouchableOpacity>

        {/* KI-Songtext & Zeitstempel Schalter */}
        <View
          style={[
            styles.optionCard,
            styles.switchRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
              ✨ {t.generateLyricsSwitch}
            </Text>
            <Text style={[styles.optionDesc, { color: colors.textSecondary }]}>
              {t.generateLyricsDesc}
            </Text>
          </View>
          <Switch
            disabled={isProcessing}
            value={enableAiLyrics}
            onValueChange={setEnableAiLyrics}
            trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
          />
        </View>

        {isProcessing ? (
          <View
            style={[
              styles.progressBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={[styles.progressText, { color: colors.textPrimary }]}>
              {getStepLabel()}
            </Text>
          </View>
        ) : (
          <StudioButton
            icon="🚀"
            label={t.startProcessingBtn}
            onPress={handleStartProcessing}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  songHeading: { fontSize: 20, fontWeight: '800', marginBottom: 4 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  optionCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionTitle: { fontSize: 16, fontWeight: '700' },
  optionDesc: { fontSize: 13, lineHeight: 19 },
  progressBox: {
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    gap: 12,
  },
  progressText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
