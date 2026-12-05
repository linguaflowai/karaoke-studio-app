import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { KaraokeProject } from '../types/karaoke';
import { repairLrcLines } from '../services/ai/lrcParser';

const PROJECTS_INDEX_KEY = '@karaoke_studio_projects_v1';
export const STUDIO_BASE_DIR = `${FileSystem.documentDirectory}karaoke_projects/`;

export const ensureStudioDirectory = async (): Promise<void> => {
  const dirInfo = await FileSystem.getInfoAsync(STUDIO_BASE_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(STUDIO_BASE_DIR, { intermediates: true });
  }
};

export const getProjectDirectory = async (projectId: string): Promise<string> => {
  await ensureStudioDirectory();
  const projectDir = `${STUDIO_BASE_DIR}${projectId}/`;
  const info = await FileSystem.getInfoAsync(projectDir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(projectDir, { intermediates: true });
  }
  return projectDir;
};

export const listProjects = async (): Promise<KaraokeProject[]> => {
  const raw = await AsyncStorage.getItem(PROJECTS_INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as KaraokeProject[];
    return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
};

export const getProjectById = async (id: string): Promise<KaraokeProject | null> => {
  const all = await listProjects();
  const found = all.find((p) => p.id === id);
  if (!found) return null;
  return { ...found, lyrics: repairLrcLines(found.lyrics) };
};

export const saveProject = async (project: KaraokeProject): Promise<void> => {
  const all = await listProjects();
  const index = all.findIndex((p) => p.id === project.id);
  const updated: KaraokeProject = { ...project, updatedAt: Date.now() };
  if (index >= 0) {
    all[index] = updated;
  } else {
    all.unshift(updated);
  }
  await AsyncStorage.setItem(PROJECTS_INDEX_KEY, JSON.stringify(all));
};

export const renameProject = async (id: string, newTitle: string): Promise<void> => {
  const cleanTitle = newTitle.trim();
  if (!cleanTitle) return;
  const project = await getProjectById(id);
  if (!project) return;
  await saveProject({ ...project, title: cleanTitle });
};

export const deleteProject = async (id: string): Promise<void> => {
  const all = await listProjects();
  const filtered = all.filter((p) => p.id !== id);
  await AsyncStorage.setItem(PROJECTS_INDEX_KEY, JSON.stringify(filtered));

  const projectDir = `${STUDIO_BASE_DIR}${id}/`;
  const info = await FileSystem.getInfoAsync(projectDir);
  if (info.exists) {
    await FileSystem.deleteAsync(projectDir, { idempotent: true });
  }
};
