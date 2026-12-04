import React, { useEffect, useMemo, useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LrcLine } from '../types/karaoke';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface LyricsPrompterProps {
  lyrics: LrcLine[];
  currentPositionMs: number;
  onSeekToMs: (ms: number) => void;
}

const ITEM_ESTIMATED_HEIGHT = 58;

export const LyricsPrompter: React.FC<LyricsPrompterProps> = ({
  lyrics,
  currentPositionMs,
  onSeekToMs,
}) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const scrollRef = useRef<ScrollView>(null);

  const activeIndex = useMemo(() => {
    if (lyrics.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (currentPositionMs >= lyrics[i].startTimeMs) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [lyrics, currentPositionMs]);

  useEffect(() => {
    if (activeIndex >= 0 && scrollRef.current) {
      const targetY = Math.max(0, activeIndex * ITEM_ESTIMATED_HEIGHT - 90);
      scrollRef.current.scrollTo({ y: targetY, animated: true });
    }
  }, [activeIndex]);

  if (lyrics.length === 0) {
    return (
      <View
        style={[
          styles.emptyContainer,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
          {t.noLyricsYet}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {lyrics.map((line, index) => {
          const isCurrent = index === activeIndex;
          const isPast = index < activeIndex;

          const textColor = isCurrent
            ? colors.lyricActive
            : isPast
              ? colors.lyricPast
              : colors.lyricUpcoming;

          return (
            <TouchableOpacity
              key={line.id}
              activeOpacity={0.7}
              onPress={() => onSeekToMs(line.startTimeMs)}
              style={[
                styles.lineWrapper,
                isCurrent && {
                  backgroundColor: colors.surfaceElevated,
                  borderLeftColor: colors.lyricActive,
                  borderLeftWidth: 4,
                },
              ]}
            >
              <Text
                style={[
                  styles.lyricText,
                  {
                    color: textColor,
                    fontSize: isCurrent ? 20 : 16,
                    fontWeight: isCurrent ? '800' : '500',
                  },
                ]}
              >
                {line.text}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingVertical: 24,
    paddingHorizontal: 14,
    gap: 6,
  },
  lineWrapper: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: 'center',
  },
  lyricText: {
    lineHeight: 26,
  },
  emptyContainer: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
});
