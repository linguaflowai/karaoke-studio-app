import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LrcLine } from '../types/karaoke';
import { useTheme } from '../theme/ThemeContext';

interface VideoLyricsOverlayProps {
  lyrics: LrcLine[];
  /** Position inklusive Lyrics-Versatz */
  positionMs: number;
  offsetMs: number;
  onChangeOffset: (ms: number) => void;
  /** Groessere Schrift (Vollbild) */
  large?: boolean;
  /** Abstand unten, z. B. fuer Bedienelemente */
  bottomOffset?: number;
}

/** Schaetzt, wie lange eine Zeile gesungen wird (LRC kennt nur den Zeilenbeginn). */
const estimateSungDurationMs = (line: LrcLine, wordCount: number): number => {
  const end = line.endTimeMs ?? line.startTimeMs + 5000;
  const available = Math.max(300, end - line.startTimeMs);
  const estimated = Math.max(1500, wordCount * 450);
  return Math.max(300, Math.min(available * 0.92, estimated));
};

export const VideoLyricsOverlay: React.FC<VideoLyricsOverlayProps> = ({
  lyrics,
  positionMs,
  offsetMs,
  onChangeOffset,
  large = false,
  bottomOffset = 0,
}) => {
  const { colors } = useTheme();

  const activeIndex = useMemo(() => {
    let found = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (positionMs >= lyrics[i].startTimeMs) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [lyrics, positionMs]);

  const words = useMemo(() => {
    if (activeIndex < 0) return [] as { text: string; startFrac: number }[];
    const list = lyrics[activeIndex].text.split(/\s+/).filter(Boolean);
    const total = list.reduce((sum, w) => sum + w.length + 1, 0) || 1;
    let cumulative = 0;
    return list.map((w) => {
      const startFrac = cumulative / total;
      cumulative += w.length + 1;
      return { text: w, startFrac };
    });
  }, [lyrics, activeIndex]);

  const progress =
    activeIndex < 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            (positionMs - lyrics[activeIndex].startTimeMs) /
              estimateSungDurationMs(lyrics[activeIndex], words.length || 1)
          )
        );

  const nextLine = activeIndex + 1 < lyrics.length ? lyrics[activeIndex + 1] : undefined;

  return (
    <View style={[styles.root, { paddingBottom: bottomOffset }]} pointerEvents="box-none">
      <View
        style={[
          styles.syncBar,
          { backgroundColor: 'rgba(0,0,0,0.55)', borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          hitSlop={8}
          onPress={() => onChangeOffset(Math.max(-3000, offsetMs - 250))}
        >
          <Text style={styles.syncBtn}>{'\u2212'}</Text>
        </TouchableOpacity>
        <Text style={styles.syncValue}>
          {`${offsetMs > 0 ? '+' : ''}${(offsetMs / 1000).toFixed(2)} s`}
        </Text>
        <TouchableOpacity
          hitSlop={8}
          onPress={() => onChangeOffset(Math.min(3000, offsetMs + 250))}
        >
          <Text style={styles.syncBtn}>+</Text>
        </TouchableOpacity>
      </View>

      {activeIndex >= 0 ? (
        <View style={styles.textBox} pointerEvents="none">
          <Text
            style={[
              styles.currentLine,
              large && { fontSize: 32, lineHeight: 42 },
            ]}
          >
            {words.map((w, i) => (
              <Text
                key={`${activeIndex}_${i}`}
                style={{ color: progress >= w.startFrac ? colors.lyricActive : '#FFFFFF' }}
              >
                {w.text}
                {i < words.length - 1 ? ' ' : ''}
              </Text>
            ))}
          </Text>
          {nextLine ? (
            <Text
              style={[styles.nextLine, large && { fontSize: 20, lineHeight: 27 }]}
              numberOfLines={2}
            >
              {nextLine.text}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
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
  },
  syncBtn: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', paddingHorizontal: 4 },
  syncValue: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    minWidth: 52,
    textAlign: 'center',
  },
  textBox: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  currentLine: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  nextLine: {
    marginTop: 4,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '700',
    textAlign: 'center',
    color: 'rgba(255,255,255,0.7)',
    textShadowColor: 'rgba(0,0,0,0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
