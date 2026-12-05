import * as FileSystem from 'expo-file-system/legacy';
import { LrcLine, MediaKind } from '../../types/karaoke';
import { serializeToSrt } from '../ai/lrcParser';
import { extractAacAsAdts } from './mp4AudioExtractor';
import { base64ToBytes, bytesToBase64 } from './base64';

// Gemini erlaubt ca. 20 MB pro Anfrage; Base64 vergroessert um ca. 33 %.
const MAX_FALLBACK_BYTES = 14 * 1024 * 1024;
const VIDEO_CONTAINER_EXTENSIONS = ['mp4', 'm4v', 'mov'];

export const separateVocalsLocally = async (
  originalUri: string,
  projectDir: string
): Promise<{ instrumentalUri: string; referenceAudioUri: string }> => {
  const ext = originalUri.split('.').pop()?.toLowerCase() || 'mp3';
  const instrumentalUri = `${projectDir}instrumental_local.${ext}`;
  const referenceAudioUri = `${projectDir}reference_original.${ext}`;

  await Promise.all([
    FileSystem.copyAsync({ from: originalUri, to: instrumentalUri }),
    FileSystem.copyAsync({ from: originalUri, to: referenceAudioUri }),
  ]);

  return { instrumentalUri, referenceAudioUri };
};

export const extractCompressedAudioForAi = async (
  originalUri: string,
  projectDir: string
): Promise<string> => {
  const ext = originalUri.split('.').pop()?.toLowerCase() || 'mp3';

  // Videos: nur die Tonspur (AAC) herausloesen, damit nicht das ganze Video hochgeladen wird.
  if (VIDEO_CONTAINER_EXTENSIONS.includes(ext)) {
    const info = await FileSystem.getInfoAsync(originalUri);
    const fileSize = info.exists && 'size' in info ? Number(info.size) : 0;
    try {
      if (fileSize <= 0) throw new Error('Dateigroesse unbekannt');
      const adts = await extractAacAsAdts(async (position, length) => {
        const b64 = await FileSystem.readAsStringAsync(originalUri, {
          encoding: FileSystem.EncodingType.Base64,
          position,
          length,
        });
        return base64ToBytes(b64);
      }, fileSize);

      const aacUri = `${projectDir}ai_analysis_track.aac`;
      await FileSystem.writeAsStringAsync(aacUri, bytesToBase64(adts), {
        encoding: FileSystem.EncodingType.Base64,
      });
      return aacUri;
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      if (fileSize > 0 && fileSize <= MAX_FALLBACK_BYTES) {
        // Kleine Datei: Original direkt verwenden
        const fallbackUri = `${projectDir}ai_analysis_track.${ext}`;
        await FileSystem.copyAsync({ from: originalUri, to: fallbackUri });
        return fallbackUri;
      }
      throw new Error(
        `Die Tonspur des Videos konnte nicht automatisch extrahiert werden (${reason}). ` +
          'Bitte importiere stattdessen eine Audiodatei oder schalte KI-Songtext aus.'
      );
    }
  }

  const aiAudioUri = `${projectDir}ai_analysis_track.${ext}`;
  await FileSystem.copyAsync({ from: originalUri, to: aiAudioUri });
  return aiAudioUri;
};

export interface ExportKaraokeVideoOptions {
  projectDir: string;
  mediaKind: MediaKind;
  originalUri: string;
  instrumentalUri: string;
  vocalsUri: string;
  instrumentalVolume: number;
  vocalAssistVolume: number;
  lyrics: LrcLine[];
  durationMs: number;
}

export const exportKaraokeMp4 = async (
  options: ExportKaraokeVideoOptions
): Promise<string> => {
  const { projectDir, originalUri, lyrics, durationMs } = options;

  if (lyrics.length > 0) {
    const srtUri = `${projectDir}karaoke_subtitles_${Date.now()}.srt`;
    const srtContent = serializeToSrt(lyrics, durationMs);
    await FileSystem.writeAsStringAsync(srtUri, srtContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });
  }

  const ext = originalUri.split('.').pop()?.toLowerCase() || 'mp4';
  const outputUri = `${projectDir}karaoke_export_${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: originalUri, to: outputUri });

  return outputUri;
};
