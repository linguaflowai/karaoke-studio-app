import { Permission, PermissionsAndroid, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { MediaKind } from '../../types/karaoke';
import { loadKaraokeExportNative } from '../video/nativeModule';

export interface MediaItem {
  id: string;
  kind: MediaKind;
  uri: string;
  name: string;
  title: string;
  durationMs: number;
  size: number;
  added: number;
  artist: string;
  album: string;
  genre: string;
  /** Ordner relativ zum Speicher, z. B. "Music/Rock/" */
  folder: string;
}

const stripExtension = (fileName: string): string => {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.substring(0, idx) : fileName;
};

const neededPermissions = (): Permission[] => {
  if (Platform.OS !== 'android') return [];
  if (Number(Platform.Version) >= 33) {
    return [
      PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
      PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO,
    ];
  }
  return [PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE];
};

export const hasMediaPermission = async (): Promise<boolean> => {
  const list = neededPermissions();
  for (const p of list) {
    if (!(await PermissionsAndroid.check(p))) return false;
  }
  return true;
};

export const requestMediaPermission = async (): Promise<boolean> => {
  const list = neededPermissions();
  if (list.length === 0) return true;
  const result = await PermissionsAndroid.requestMultiple(list);
  return list.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
};

export const listDeviceMedia = async (): Promise<MediaItem[]> => {
  const native = loadKaraokeExportNative();
  if (typeof native.listMedia !== 'function') {
    throw new Error(
      'Die Medienliste fehlt im nativen Teil dieser App. Bitte die aktuelle KaraokeExportModule.kt ' +
        'und AndroidManifest.xml aus modules/karaoke-export hochladen und die APK neu bauen.'
    );
  }
  const raw = await native.listMedia();
  const parsed = JSON.parse(raw) as {
    id: string;
    kind: MediaKind;
    uri: string;
    name: string;
    durationMs: number;
    size: number;
    added: number;
    artist: string;
    album?: string;
    genre?: string;
    folder?: string;
  }[];
  return parsed.map((p) => ({
    ...p,
    album: p.album ?? '',
    genre: p.genre ?? '',
    folder: p.folder ?? '',
    title: stripExtension(p.name),
  }));
};

/** Datei ueber den System-Dialog waehlen (z. B. von SD-Karte), ohne zu kopieren. */
export const pickMediaFile = async (): Promise<MediaItem | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['audio/*', 'video/*'],
    copyToCacheDirectory: false,
    multiple: false,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const isVideo = (asset.mimeType ?? '').toLowerCase().startsWith('video/');
  return {
    id: `picked-${Date.now()}`,
    kind: isVideo ? 'video' : 'audio',
    uri: asset.uri,
    name: asset.name,
    title: stripExtension(asset.name),
    durationMs: 0,
    size: asset.size ?? 0,
    added: Math.floor(Date.now() / 1000),
    artist: '',
    album: '',
    genre: '',
    folder: '',
  };
};
