import * as FileSystem from 'expo-file-system';
import { FFmpegKit, ReturnCode } from 'ffmpeg-kit-react-native';
import { LrcLine, MediaKind } from '../../types/karaoke';
import { serializeToSrt } from '../ai/lrcParser';

/**
 * Entfernt file:// Präfixe für native FFmpeg-Pfade unter Android.
 */
const toNativePath = (uri: string): string => {
  return uri.startsWith('file://') ? uri.replace('file://', '') : uri;
};

const runFfmpegCommand = async (command: string): Promise<void> => {
  const session = await FFmpegKit.execute(command);
  const returnCode = await session.getReturnCode();
  if (!ReturnCode.isSuccess(returnCode)) {
    const logs = await session.getAllLogsAsString();
    throw new Error(`FFmpeg failed: ${logs.slice(-400)}`);
  }
};

/**
 * Modus A (100 % Lokal): Erzeugt eine Instrumental-Spur per Center-Channel /
 * Phasenauslöschung (pan=stereo|c0=c0-c1|c1=c1-c0) sowie eine saubere
 * Referenz-Audiospur für die Stimmhilfe.
 */
export const separateVocalsLocally = async (
  originalUri: string,
  projectDir: string
): Promise<{ instrumentalUri: string; referenceAudioUri: string }> => {
  const inputPath = toNativePath(originalUri);
  const instrumentalUri = `${projectDir}instrumental_local.m4a`;
  const referenceAudioUri = `${projectDir}reference_original.m4a`;

  const instPath = toNativePath(instrumentalUri);
  const refPath = toNativePath(referenceAudioUri);

  // 1. Referenz-Audiospur extrahieren (für synchronisierte Stimmhilfe)
  await runFfmpegCommand(
    `-y -i "${inputPath}" -vn -c:a aac -b:a 192k "${refPath}"`
  );

  // 2. Center-Channel-Cancellation (entfernt mittig gemischten Lead-Gesang, behält Bass-Lowpass bei)
  const filterComplex =
    'asplit[low][high];' +
    '[low]lowpass=f=130[bass];' +
    '[high]highpass=f=130,pan=stereo|c0=c0-c1|c1=c1-c0[side];' +
    '[bass][side]amix=inputs=2:duration=first:weights=1 1.4[out]';

  await runFfmpegCommand(
    `-y -i "${inputPath}" -vn -filter_complex "${filterComplex}" -map "[out]" -c:a aac -b:a 192k "${instPath}"`
  );

  return { instrumentalUri, referenceAudioUri };
};

/**
 * Extrahiert eine kompakte Mono-MP3 (32 kbps, 16 kHz) für den schnellen,
 * datensparenden Upload an die Gemini API.
 */
export const extractCompressedAudioForAi = async (
  originalUri: string,
  projectDir: string
): Promise<string> => {
  const inputPath = toNativePath(originalUri);
  const compressedUri = `${projectDir}ai_analysis_mono.mp3`;
  const outputPath = toNativePath(compressedUri);

  await runFfmpegCommand(
    `-y -i "${inputPath}" -vn -ac 1 -ar 16000 -b:a 32k "${outputPath}"`
  );

  return compressedUri;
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

/**
 * Rendert das fertige Karaoke-Video (MP4) mit abgemischtem Instrumental + Stimmhilfe
 * sowie eingebrannten synchronisierten Karaoke-Untertiteln.
 */
export const exportKaraokeMp4 = async (
  options: ExportKaraokeVideoOptions
): Promise<string> => {
  const {
    projectDir,
    mediaKind,
    originalUri,
    instrumentalUri,
    vocalsUri,
    instrumentalVolume,
    vocalAssistVolume,
    lyrics,
    durationMs,
  } = options;

  const outputUri = `${projectDir}karaoke_export_${Date.now()}.mp4`;
  const outputPath = toNativePath(outputUri);
  const instPath = toNativePath(instrumentalUri);
  const vocPath = toNativePath(vocalsUri);
  const origPath = toNativePath(originalUri);

  // SRT-Untertiteldatei schreiben, falls Lyrics vorhanden sind
  let subtitleFilter = '';
  if (lyrics.length > 0) {
    const srtUri = `${projectDir}burn_subtitles.srt`;
    const srtContent = serializeToSrt(lyrics, durationMs);
    await FileSystem.writeAsStringAsync(srtUri, srtContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    const escapedSrtPath = toNativePath(srtUri).replace(/:/g, '\\:').replace(/'/g, "\\'");
    subtitleFilter = `,subtitles='${escapedSrtPath}':force_style='FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Alignment=2,MarginV=42'`;
  }

  const instVol = Math.max(0, Math.min(1.5, instrumentalVolume)).toFixed(2);
  const vocVol = Math.max(0, Math.min(1.5, vocalAssistVolume)).toFixed(2);

  if (mediaKind === 'video') {
    // Original-Video + gemischtes Karaoke-Audio + Untertitel
    const cmd =
      `-y -i "${origPath}" -i "${instPath}" -i "${vocPath}" ` +
      `-filter_complex "[0:v]scale=1280:-2${subtitleFilter}[vout];` +
      `[1:a]volume=${instVol}[a1];[2:a]volume=${vocVol}[a2];` +
      `[a1][a2]amix=inputs=2:duration=first[aout]" ` +
      `-map "[vout]" -map "[aout]" -c:v libx264 -preset veryfast -crf 23 -c:a aac -b:a 192k -shortest "${outputPath}"`;
    await runFfmpegCommand(cmd);
  } else {
    // Reines Audio: Dunkler Studio-Hintergrund (1280x720) + Untertitel + gemischtes Karaoke-Audio
    const durationSec = Math.max(5, Math.ceil(durationMs / 1000));
    const cmd =
      `-y -f lavfi -i "color=c=#0B0D14:s=1280x720:d=${durationSec}:r=24" ` +
      `-i "${instPath}" -i "${vocPath}" ` +
      `-filter_complex "[0:v]format=yuv420p${subtitleFilter}[vout];` +
      `[1:a]volume=${instVol}[a1];[2:a]volume=${vocVol}[a2];` +
      `[a1][a2]amix=inputs=2:duration=shortest[aout]" ` +
      `-map "[vout]" -map "[aout]" -c:v libx264 -preset veryfast -crf 23 -c:a aac -b:a 192k -shortest "${outputPath}"`;
    await runFfmpegCommand(cmd);
  }

  return outputUri;
};
