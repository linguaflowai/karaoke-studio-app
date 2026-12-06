import * as FileSystem from 'expo-file-system/legacy';
import { LrcLine } from '../../types/karaoke';
import { buildCaptionCues } from './captionCues';
import { loadKaraokeExportNative } from './nativeModule';

export interface ExportBurnedVideoOptions {
  projectDir: string;
  originalUri: string;
  lyrics: LrcLine[];
  lyricsOffsetMs: number;
  highlightColor: string;
  /** Mixer-Werte des Projekts (0 bis 1), damit der Ton exakt wie im Player klingt */
  instrumentalVolume: number;
  vocalAssistVolume: number;
  /** Wie die Spuren des Projekts entstanden sind (bestimmt die Misch-Formel) */
  stemMethod: 'ai' | 'spectral' | 'midside' | 'mono' | 'phase' | 'copy';
  /** Gespeicherte Spuren des Projekts (werden bei 'spectral' direkt gemischt) */
  instrumentalUri: string;
  vocalsUri: string;
  onProgress?: (percent: number) => void;
}

/** Rechnet das Video neu und brennt den Karaoke-Text (Wort fuer Wort farbig) ein. */
export const exportBurnedVideo = async (
  options: ExportBurnedVideoOptions
): Promise<string> => {
  const native = loadKaraokeExportNative();
  const { projectDir, originalUri, lyrics, lyricsOffsetMs, onProgress } = options;

  if (lyrics.length === 0) {
    throw new Error('Es gibt noch keinen Text. Bitte zuerst Lyrics erstellen oder importieren.');
  }

  // Alte Exporte aufraeumen, sie koennen sehr gross sein
  try {
    const names = await FileSystem.readDirectoryAsync(projectDir);
    for (const name of names) {
      if (name.startsWith('karaoke_export_')) {
        await FileSystem.deleteAsync(`${projectDir}${name}`, { idempotent: true });
      }
    }
  } catch {
    // Aufraeumen ist optional
  }

  const cues = buildCaptionCues(lyrics, lyricsOffsetMs);
  const color = /^#[0-9a-fA-F]{6}$/.test(options.highlightColor)
    ? options.highlightColor
    : '#F43F5E';
  const outputUri = `${projectDir}karaoke_export_${Date.now()}.mp4`;

  const subscription = native.addListener('onProgress', (event) => {
    onProgress?.(Math.max(0, Math.min(100, Math.round(event.progress))));
  });
  try {
    const optionsJson = JSON.stringify({
      color,
      instVol: Math.max(0, Math.min(1, options.instrumentalVolume)),
      vocVol: Math.max(0, Math.min(1, options.vocalAssistVolume)),
      stems: options.stemMethod,
      instPath: options.instrumentalUri,
      vocPath: options.vocalsUri,
    });
    return await native.exportVideo(originalUri, outputUri, JSON.stringify(cues), optionsJson);
  } finally {
    subscription.remove();
  }
};
