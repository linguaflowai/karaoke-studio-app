import * as FileSystem from 'expo-file-system';
import { LrcLine, MediaKind } from '../../types/karaoke';
import { serializeToSrt } from '../ai/lrcParser';

const toNativePath = (uri: string): string => {
  return uri.startsWith('file://') ? uri.replace('file://', '') : uri;
};

const runFfmpegCommand = async (command: string): Promise<void> => {
  // Lazy-Load verhindert Abstürze beim App-Start
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ffmpegModule = require('ffmpeg-kit-react-native');
  const FFmpegKit = ffmpegModule.FFmpegKit;
  const ReturnCode = ffmpegModule.ReturnCode;

  if (!FFmpegKit || !ReturnCode) {
    throw new Error('Native FFmpeg engine is not available on this device.');
  }

  const session = await FFmpegKit.execute(command);
  const returnCode = await session.getReturnCode();
  if (!ReturnCode.isSuccess(returnCode)) {
    const logs = await session.getAllLogsAsString();
    throw new Error(`FFmpeg failed: ${logs.slice(-400)}`);
  }
};

export const separateVocalsLocally = async (
  originalUri: string,
  projectDir: string
): Promise<{ instrumentalUri: string; referenceAudioUri: string }> => {
  const inputPath = toNativePath(originalUri);
  const instrumentalUri = `${projectDir}instrumental_local.m4a`;
  const referenceAudioUri = `${projectDir}reference_original.m4a`;

  const instPath = toNativePath(instrumentalUri);
  const refPath = toNativePath(referenceAudioUri);

  await runFfmpegCommand(
    `-y -i "${inputPath}" -vn -c:a aac -b:a 192k "${refPath}"`
  );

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
    const cmd =
      `-y -i "${origPath}" -i "${instPath}" -i "${vocPath}" ` +
      `-filter_complex "[0:v]scale=1280:-2${subtitleFilter}[vout];` +
      `[1:a]volume=${instVol}[a1];[2:a]volume=${vocVol}[a2];` +
      `[a1][a2]amix=inputs=2:duration=first[aout]" ` +
      `-map "[vout]" -map "[aout]" -c:v libx264 -preset veryfast -crf 23 -c:a aac -b:a 192k -shortest "${outputPath}"`;
    await runFfmpegCommand(cmd);
  } else {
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
