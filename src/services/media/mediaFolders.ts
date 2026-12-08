import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MediaItem } from './mediaLibrary';

const STORAGE_KEY = '@karaoke_studio_media_folders_v1';

/** null = alle Ordner; sonst nur die Medien dieser Ordner (exakter Vergleich). */
export type FolderSelection = string[] | null;

export interface FolderInfo {
  folder: string;
  audio: number;
  video: number;
}

export const loadFolderSelection = async (): Promise<FolderSelection> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    // beschaedigte Daten: wie "alle Ordner" behandeln
  }
  return null;
};

export const saveFolderSelection = async (sel: FolderSelection): Promise<void> => {
  try {
    if (sel === null) await AsyncStorage.removeItem(STORAGE_KEY);
    else await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sel));
  } catch {
    // Speichern ist nur eine Komfortfunktion
  }
};

export const applyFolderSelection = (items: MediaItem[], sel: FolderSelection): MediaItem[] =>
  sel === null ? items : items.filter((i) => sel.includes(i.folder));

export const collectFolders = (items: MediaItem[]): FolderInfo[] => {
  const map = new Map<string, FolderInfo>();
  for (const i of items) {
    const info = map.get(i.folder) ?? { folder: i.folder, audio: 0, video: 0 };
    if (i.kind === 'video') info.video += 1;
    else info.audio += 1;
    map.set(i.folder, info);
  }
  return Array.from(map.values()).sort((a, b) => a.folder.localeCompare(b.folder));
};
