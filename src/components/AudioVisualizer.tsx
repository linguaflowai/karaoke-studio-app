import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface AudioVisualizerProps {
  isPlaying: boolean;
  songTitle: string;
  detectedLanguage?: string;
}

const BAR_COUNT = 16;
const INPUT_RANGE = Array.of(0, 1);
const OUTPUT_RANGE = Array.of(10, 56);

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  isPlaying,
  songTitle,
  detectedLanguage,
}) => {
  const { colors } = useTheme();
  const animValues = useRef(
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.25))
  ).current;

  useEffect(() => {
    let active = true;

    const animateBars = () => {
      if (!active) return;
      if (!isPlaying) {
        animValues.forEach((val) => {
          Animated.timing(val, {
            toValue: 0.2,
            duration: 250,
            useNativeDriver: false,
          }).start();
        });
        return;
      }

      const animations = animValues.map((val) =>
        Animated.timing(val, {
          toValue: 0.2 + Math.random() * 0.8,
          duration: 180 + Math.floor(Math.random() * 160),
          useNativeDriver: false,
        })
      );

      Animated.parallel(animations).start(() => {
        if (active && isPlaying) {
          animateBars();
        }
      });
    };

    animateBars();

    return () => {
      active = false;
    };
  }, [isPlaying, animValues]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          numberOfLines={1}
          style={[styles.title, { color: colors.textPrimary }]}
        >
          🎵 {songTitle}
        </Text>
        {detectedLanguage ? (
          <View
            style={[
              styles.langBadge,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.langText, { color: colors.accent }]}>
              {detectedLanguage.toUpperCase()}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.barsRow}>
        {animValues.map((anim, idx) => {
          const barHeight = anim.interpolate({
            inputRange: INPUT_RANGE,
            outputRange: OUTPUT_RANGE,
          });
          const barColor =
            idx % 2 === 0 ? colors.accent : colors.secondaryAccent;

          return (
            <Animated.View
              key={`bar_${idx}`}
              style={[
                styles.bar,
                {
                  height: barHeight,
                  backgroundColor: barColor,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 118,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  langBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  langText: {
    fontSize: 11,
    fontWeight: '800',
  },
  barsRow: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
  },
  bar: {
    flex: 1,
    borderRadius: 4,
  },
});
