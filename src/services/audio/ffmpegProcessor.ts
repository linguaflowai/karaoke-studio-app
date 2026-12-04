import * as FileSystem from 'expo-file-system/legacy';
import { LrcLine, MediaKind } from '../../types/karaoke';
import { serializeToSrt } from '../ai/lrcParser';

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
