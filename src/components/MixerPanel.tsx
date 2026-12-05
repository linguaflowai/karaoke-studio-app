import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { MixerSettings } from '../types/karaoke';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface MixerPanelProps {
  mixer: MixerSettings;
  onChangeMixer: (updated: MixerSettings) => void;
}

const TEMPO_STEPS = [0.8, 0.9, 1.0, 1.1, 1.2];

export const MixerPanel: React.FC<MixerPanelProps> = ({ mixer, onChangeMixer }) => {
  const { colors } = useTheme();
  const { t } = useI18n();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {/* 1. Instrumental-Lautstärke */}
      <View style={styles.sliderBlock}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            🎹 {t.mixerInstrumental}
          </Text>
          <Text style={[styles.valueText, { color: colors.accent }]}>
            {Math.round(mixer.instrumentalVolume * 100)} %
          </Text>
        </View>
        <Slider
          minimumValue={0}
          maximumValue={1}
          step={0.01}
          value={mixer.instrumentalVolume}
          minimumTrackTintColor={colors.accent}
          maximumTrackTintColor={colors.surfaceElevated}
          thumbTintColor={colors.accent}
          onValueChange={(val) =>
            onChangeMixer({ ...mixer, instrumentalVolume: val })
          }
        />
      </View>

      {/* 2. Stimmhilfe / Original-Gesang */}
      <View style={styles.sliderBlock}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            🎤 {t.mixerVocalAssist}
          </Text>
          <Text style={[styles.valueText, { color: colors.secondaryAccent }]}>
            {Math.round(mixer.vocalAssistVolume * 100)} %
          </Text>
        </View>
        <Slider
          minimumValue={0}
          maximumValue={1}
          step={0.01}
          value={mixer.vocalAssistVolume}
          minimumTrackTintColor={colors.secondaryAccent}
          maximumTrackTintColor={colors.surfaceElevated}
          thumbTintColor={colors.secondaryAccent}
          onValueChange={(val) =>
            onChangeMixer({ ...mixer, vocalAssistVolume: val })
          }
        />
      </View>

      {/* 3. Tempo / Playback-Rate */}
      <View style={styles.tempoRow}>
        <Text style={[styles.label, { color: colors.textPrimary }]}>
          ⏱ {t.mixerTempo}
        </Text>
        <View style={styles.tempoChips}>
          {TEMPO_STEPS.map((rate) => {
            const active = Math.abs(mixer.playbackRate - rate) < 0.01;
            return (
              <TouchableOpacity
                key={rate}
                onPress={() => onChangeMixer({ ...mixer, playbackRate: rate })}
                style={[
                  styles.tempoChip,
                  {
                    backgroundColor: active ? colors.accent : colors.surfaceElevated,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.accentText : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {rate.toFixed(1)}x
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  sliderBlock: {
    gap: 2,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  valueText: {
    fontSize: 14,
    fontWeight: '700',
  },
  tempoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  tempoChips: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    marginLeft: 10,
  },
  tempoChip: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
});
