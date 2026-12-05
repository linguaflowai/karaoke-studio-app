// Baut aus den Lyrics die Untertitel-Daten fuer das Einbrennen ins Video.
// Reines TypeScript (ohne React Native), damit es getestet werden kann.

export interface LyricLineInput {
  startTimeMs: number;
  endTimeMs?: number;
  text: string;
}

export interface CaptionCue {
  /** Beginn der Zeile (ms, Videozeit) */
  s: number;
  /** Woerter mit Startzeit (ms, Videozeit) */
  w: [string, number][];
  /** Text der naechsten Zeile (Vorschau) */
  n: string;
}

/** Wie lange eine Zeile gesungen wird (gleiche Schaetzung wie im Player). */
const estimateSungDurationMs = (line: LyricLineInput, wordCount: number): number => {
  const end = line.endTimeMs ?? line.startTimeMs + 5000;
  const available = Math.max(300, end - line.startTimeMs);
  const estimated = Math.max(1500, wordCount * 450);
  return Math.max(300, Math.min(available * 0.92, estimated));
};

/**
 * @param lyricsOffsetMs  Versatz aus dem Player (positiv = Text frueher); die Zeiten werden entsprechend verschoben.
 */
export const buildCaptionCues = (
  lines: LyricLineInput[],
  lyricsOffsetMs: number
): CaptionCue[] => {
  const sorted = [...lines]
    .filter((l) => l.text.trim().length > 0)
    .sort((a, b) => a.startTimeMs - b.startTimeMs);

  return sorted.map((line, index) => {
    const words = line.text.split(/\s+/).filter(Boolean);
    const totalWeight = words.reduce((sum, w) => sum + w.length + 1, 0) || 1;
    const sungMs = estimateSungDurationMs(line, words.length || 1);
    let cumulative = 0;
    const timed: [string, number][] = words.map((w) => {
      const startMs = line.startTimeMs + (cumulative / totalWeight) * sungMs - lyricsOffsetMs;
      cumulative += w.length + 1;
      return [w, Math.max(0, Math.round(startMs))];
    });
    return {
      s: Math.max(0, Math.round(line.startTimeMs - lyricsOffsetMs)),
      w: timed,
      n: index + 1 < sorted.length ? sorted[index + 1].text.trim() : '',
    };
  });
};
