import { requireNativeModule } from 'expo';
import * as FileSystem from 'expo-file-system/legacy';
import { LrcLine } from '../../types/karaoke';
import { buildCaptionCues } from './captionCues';

interface KaraokeExportNative {
  exportVideo(
    inputUri: string,
    outputUri: string,
    cuesJson: string,
    highlightColor: string
  ): Promise<string>;
  addListener(
    eventName: 'onProgress',
    listener: (event: { progress: number }) => void
  ): { remove: () => void };
}

const loadNative = (): KaraokeExportNative => {
  try {
    return requireNativeModule<KaraokeExportNative>('KaraokeExport');
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(
      'Das Video-Export-Modul ist in dieser App nicht eingebunden. ' +
        'Pruefe, ob der Ordner modules/karaoke-export im Repository liegt, und baue die APK neu. ' +
        `(Details: ${detail.slice(0, 160)})`
    );
  }
};

export interface ExportBurnedVideoOptions {
  projectDir: string;
  originalUri: string;
  lyrics: LrcLine[];
  lyricsOffsetMs: number;
  highlightColor: string;
  onProgress?: (percent: number) => void;
}

/** Rechnet das Video neu und brennt den Karaoke-Text (Wort fuer Wort farbig) ein. */
export const exportBurnedVideo = async (
  options: ExportBurnedVideoOptions
): Promise<string> => {
  const native = loadNative();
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
    return await native.exportVideo(originalUri, outputUri, JSON.stringify(cues), color);
  } finally {
    subscription.remove();
  }
};
