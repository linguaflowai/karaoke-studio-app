import * as SecureStore from 'expo-secure-store';
import { ApiKeyConfig } from '../types/karaoke';
import { resetAiBlocks } from '../services/ai/aiClient';

const GEMINI_KEY_ID = 'karaoke_studio_gemini_api_key';
const REPLICATE_KEY_ID = 'karaoke_studio_replicate_api_key';

export const saveGeminiApiKey = async (key: string): Promise<void> => {
  const trimmed = key.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(GEMINI_KEY_ID);
    resetAiBlocks();
    return;
  }
  await SecureStore.setItemAsync(GEMINI_KEY_ID, trimmed);
  resetAiBlocks();
};

export const getGeminiApiKey = async (): Promise<string | null> => {
  return SecureStore.getItemAsync(GEMINI_KEY_ID);
};

export const deleteGeminiApiKey = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(GEMINI_KEY_ID);
  resetAiBlocks();
};

export const saveReplicateApiKey = async (key: string): Promise<void> => {
  const trimmed = key.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(REPLICATE_KEY_ID);
    return;
  }
  await SecureStore.setItemAsync(REPLICATE_KEY_ID, trimmed);
};

export const getReplicateApiKey = async (): Promise<string | null> => {
  return SecureStore.getItemAsync(REPLICATE_KEY_ID);
};

export const deleteReplicateApiKey = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(REPLICATE_KEY_ID);
};

export const loadAllApiKeys = async (): Promise<ApiKeyConfig> => {
  const [geminiApiKey, replicateApiKey] = await Promise.all([
    getGeminiApiKey(),
    getReplicateApiKey(),
  ]);
  return { geminiApiKey, replicateApiKey };
};
