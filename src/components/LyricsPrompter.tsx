import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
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
  /** Aktueller Lyrics-Versatz in ms (positiv = Text frueher) */
  offsetMs?: number;
  onChangeOffset?: (ms: number) => void;
}

type LineLayout = { y: number; h: number };

const FONT_SIZE = 21;
const LINE_HEIGHT = 30;

/**
 * Schaetzt, wie lange eine Zeile tatsaechlich gesungen wird. LRC kennt nur den
 * Zeilenbeginn, nicht das Zeilenende. Daher wird die Dauer begrenzt, damit die
 * Hervorhebung bei Instrumental-Pausen nicht bis zur naechsten Zeile "kriecht".
 */
const estimateSungDurationMs = (line: LrcLine, wordCount: number): number => {
  const end = line.endTimeMs ?? line.startTimeMs + 5000;
  const available = Math.max(300, end - line.startTimeMs);
  const estimated = Math.max(1500, wordCount * 450);
  return Math.max(300, Math.min(available * 0.92, estimated));
};

export const LyricsPrompter: React.FC<LyricsPrompterProps> = ({
  lyrics,
  currentPositionMs,
  onSeekToMs,
  offsetMs = 0,
  onChangeOffset,
}) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const scrollRef = useRef<ScrollView>(null);
  const layoutsRef = useRef<Map<number, LineLayout>>(new Map());
  const activeIndexRef = useRef(-1);
  const [containerH, setContainerH] = useState(0);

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

  const scrollToIndex = useCallback(
    (index: number) => {
      if (!scrollRef.current || containerH <= 0) return;
      if (index < 0) {
        scrollRef.current.scrollTo({ y: 0, animated: true });
        return;
      }
      const layout = layoutsRef.current.get(index);
      if (!layout) return;
      const targetY = Math.max(0, layout.y + layout.h / 2 - containerH / 2);
      scrollRef.current.scrollTo({ y: targetY, animated: true });
    },
    [containerH]
  );

  useEffect(() => {
    activeIndexRef.current = activeIndex;
    scrollToIndex(activeIndex);
  }, [activeIndex, scrollToIndex]);

  // Neue Zeilen-Daten (andere Lyrics) -> gemessene Positionen verwerfen
  useEffect(() => {
    layoutsRef.current = new Map();
  }, [lyrics]);

  const handleLineLayout = (index: number) => (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    layoutsRef.current.set(index, { y, h: height });
    if (index === activeIndexRef.current) {
      scrollToIndex(index);
    }
  };

  // Wortgenaue Hervorhebung (naeherungsweise, proportional zur Wortlaenge)
  const activeWords = useMemo(() => {
    if (activeIndex < 0) return [] as { text: string; startFrac: number }[];
    const words = lyrics[activeIndex].text.split(/\s+/).filter(Boolean);
    const totalWeight = words.reduce((sum, w) => sum + w.length + 1, 0) || 1;
    let cumulative = 0;
    return words.map((w) => {
      const startFrac = cumulative / totalWeight;
      cumulative += w.length + 1;
      return { text: w, startFrac };
    });
  }, [lyrics, activeIndex]);

  const activeProgress = useMemo(() => {
    if (activeIndex < 0) return 0;
    const line = lyrics[activeIndex];
    const dur = estimateSungDurationMs(line, activeWords.length || 1);
    return Math.max(0, Math.min(1, (currentPositionMs - line.startTimeMs) / dur));
  }, [lyrics, activeIndex, activeWords, currentPositionMs]);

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
      onLayout={(e) => setContainerH(e.nativeEvent.layout.height)}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingVertical: Math.max(24, containerH / 2) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {lyrics.map((line, index) => {
          const isCurrent = index === activeIndex;
          const isPast = index < activeIndex;

          return (
            <TouchableOpacity
              key={line.id}
              activeOpacity={0.7}
              onPress={() => onSeekToMs(line.startTimeMs)}
              onLayout={handleLineLayout(index)}
              style={[
                styles.lineWrapper,
                isCurrent && { backgroundColor: colors.surfaceElevated },
              ]}
            >
              {isCurrent ? (
                <Text style={styles.lyricText}>
                  {activeWords.map((w, i) => {
                    const sung = activeProgress >= w.startFrac;
                    return (
                      <Text
                        key={`${line.id}_${i}`}
                        style={{
                          color: sung ? colors.lyricActive : colors.lyricUpcoming,
                        }}
                      >
                        {w.text}
                        {i < activeWords.length - 1 ? ' ' : ''}
                      </Text>
                    );
                  })}
                </Text>
              ) : (
                <Text
                  style={[
                    styles.lyricText,
                    {
                      color: isPast ? colors.lyricPast : colors.lyricUpcoming,
                      opacity: isPast ? 0.7 : 0.55,
                    },
                  ]}
                >
                  {line.text}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {onChangeOffset ? (
        <View
          style={[
            styles.syncBar,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          <TouchableOpacity
            hitSlop={8}
            onPress={() => onChangeOffset(Math.max(-3000, offsetMs - 250))}
          >
            <Text style={[styles.syncBtn, { color: colors.textPrimary }]}>{'\u2212'}</Text>
          </TouchableOpacity>
          <Text style={[styles.syncValue, { color: colors.textSecondary }]}>
            {`${offsetMs > 0 ? '+' : ''}${(offsetMs / 1000).toFixed(2)} s`}
          </Text>
          <TouchableOpacity
            hitSlop={8}
            onPress={() => onChangeOffset(Math.min(3000, offsetMs + 250))}
          >
            <Text style={[styles.syncBtn, { color: colors.textPrimary }]}>+</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
    paddingHorizontal: 14,
    gap: 6,
  },
  lineWrapper: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: 'center',
  },
  lyricText: {
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    fontWeight: '700',
    textAlign: 'center',
  },
  syncBar: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    opacity: 0.9,
  },
  syncBtn: { fontSize: 20, fontWeight: '800', paddingHorizontal: 4 },
  syncValue: { fontSize: 12, fontWeight: '700', minWidth: 52, textAlign: 'center' },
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
