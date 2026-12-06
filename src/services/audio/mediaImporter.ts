import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { createAudioPlayer } from 'expo-audio';
import { MediaKind } from '../../types/karaoke';
import { getProjectDirectory } from '../../storage/projectRepository';

export interface ImportedMediaResult {
  projectId: string;
  title: string;
  mediaKind: MediaKind;
  originalUri: string;
  durationMs: number;
}

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'm4v', 'mkv', 'webm'];

const detectMediaKind = (fileName: string, mimeType?: string): MediaKind => {
  if (mimeType && mimeType.toLowerCase().startsWith('video/')) {
    return 'video';
  }
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return VIDEO_EXTENSIONS.includes(ext) ? 'video' : 'audio';
};

const stripExtension = (fileName: string): string => {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.substring(0, idx) : fileName;
};

const probeMediaDurationMs = async (uri: string): Promise<number> => {
  try {
    const player = createAudioPlayer({ uri });
    await new Promise((resolve) => setTimeout(resolve, 250));
    const durationSec = player.duration;
    player.remove();
    if (typeof durationSec === 'number' && durationSec > 0) {
      return Math.round(durationSec * 1000);
    }
    return 180_000;
  } catch {
    return 180_000;
  }
};

export const pickAndImportLocalMedia = async (): Promise<ImportedMediaResult | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['audio/*', 'video/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const projectId = `proj_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const projectDir = await getProjectDirectory(projectId);

  const safeFileName = asset.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const destUri = `${projectDir}original_${safeFileName}`;

  await FileSystem.copyAsync({
    from: asset.uri,
    to: destUri,
  });

  const mediaKind = detectMediaKind(asset.name, asset.mimeType);
  const title = stripExtension(asset.name);
  const durationMs = await probeMediaDurationMs(destUri);

  return {
    projectId,
    title,
    mediaKind,
    originalUri: destUri,
    durationMs,
  };
};

/** Legt aus einer Datei des Geraets (z. B. content://) ein neues Projekt an (Datei wird kopiert). */
export const importMediaFromUri = async (
  uri: string,
  fileName: string,
  mimeType?: string
): Promise<ImportedMediaResult> => {
  const projectId = `proj_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const projectDir = await getProjectDirectory(projectId);
  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const destUri = `${projectDir}original_${safeFileName}`;
  await FileSystem.copyAsync({ from: uri, to: destUri });
  return {
    projectId,
    title: stripExtension(fileName),
    mediaKind: detectMediaKind(fileName, mimeType),
    originalUri: destUri,
    durationMs: await probeMediaDurationMs(destUri),
  };
};
