import AsyncStorage from '@react-native-async-storage/async-storage';

const GEMINI_API_BASE = 'https://googleapis.com';
const LAST_WORKING_MODEL_KEY = '@karaoke_studio_last_working_gemini_model';

/**
 * Priorisierte Modell-Fallback-Kette (Gemini 3.1 / 3.5 Flash-Lite & Flash)
 */
const DEFAULT_MODEL_CHAIN: string[] = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.1-flash',
];

export interface GeminiPart {
  text?: string;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

export interface GeminiRequestOptions {
  apiKey: string;
  parts: GeminiPart[];
  temperature?: number;
  responseMimeType?: string;
}

interface ModelListItem {
  name: string;
  supportedGenerationMethods?: string[];
}

/**
 * Selbstheilung: Ermittelt live über die Gemini Models-API verfügbare
 * Gemini 3.x+ Flash-Lite / Flash Modelle.
 */
const discoverLiveFallbackModels = async (apiKey: string): Promise<string[]> => {
  try {
    const res = await fetch(
      `${GEMINI_API_BASE}/models?key=${encodeURIComponent(apiKey)}`,
      { method: 'GET' }
    );
    if (!res.ok) return [];

    const payload = (await res.json()) as { models?: ModelListItem[] };
    const models = payload.models ?? [];

    return models
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter(
        (id) =>
          (id.startsWith('gemini-3.5') || id.startsWith('gemini-3.1') || id.startsWith('gemini-3')) &&
          id.includes('flash') &&
          !id.includes('embedding') &&
          !id.includes('imagen') &&
          !id.includes('veo')
      )
      .sort((a, b) => {
        const aLite = a.includes('lite') ? 1 : 0;
        const bLite = b.includes('lite') ? 1 : 0;
        if (aLite !== bLite) return bLite - aLite;
        return b.localeCompare(a);
      });
  } catch {
    return [];
  }
};

const buildCandidateQueue = async (): Promise<string[]> => {
  const cached = await AsyncStorage.getItem(LAST_WORKING_MODEL_KEY);
  const queue: string[] = [];

  if (
    cached &&
    !cached.includes('2.5') &&
    !cached.includes('2.0') &&
    !cached.includes('pro')
  ) {
    queue.push(cached);
  }
  for (const model of DEFAULT_MODEL_CHAIN) {
    if (!queue.includes(model)) {
      queue.push(model);
    }
  }
  return queue;
};

const callSingleModel = async (
  modelId: string,
  options: GeminiRequestOptions
): Promise<{ ok: boolean; status: number; text?: string; errorMsg?: string }> => {
  const endpoint = `${GEMINI_API_BASE}/models/${modelId}:generateContent?key=${encodeURIComponent(
    options.apiKey.trim()
  )}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: options.parts }],
        generationConfig: {
          temperature: options.temperature ?? 0.1,
          ...(options.responseMimeType
            ? { responseMimeType: options.responseMimeType }
            : {}),
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      return { ok: false, status: response.status, errorMsg: errBody };
    }

    const data = await response.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    return { ok: true, status: response.status, text };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      errorMsg: err instanceof Error ? err.message : 'Network error',
    };
  }
};

/**
 * Führt einen Gemini-Request mit automatischem Flash-Lite-Fallback & Live-Selbstheilung aus.
 */
export const generateContentWithFallback = async (
  options: GeminiRequestOptions
): Promise<{ text: string; usedModel: string }> => {
  const cleanKey = options.apiKey.trim();
  if (!cleanKey) {
    throw new Error('Missing Gemini API Key');
  }

  const tried = new Set<string>();
  const initialQueue = await buildCandidateQueue();
  let lastError = 'Unknown Gemini error';

  for (const modelId of initialQueue) {
    tried.add(modelId);
    const result = await callSingleModel(modelId, options);

    if (result.ok && result.text) {
      await AsyncStorage.setItem(LAST_WORKING_MODEL_KEY, modelId);
      return { text: result.text, usedModel: modelId };
    }

    if (result.status === 401 || result.status === 403) {
      throw new Error(`Gemini Auth Error (${result.status}): ${result.errorMsg}`);
    }

    lastError = `[${modelId}] HTTP ${result.status}: ${result.errorMsg}`;
  }

  const discoveredModels = await discoverLiveFallbackModels(cleanKey);
  for (const liveModel of discoveredModels) {
    if (tried.has(liveModel)) continue;
    tried.add(liveModel);

    const result = await callSingleModel(liveModel, options);
    if (result.ok && result.text) {
      await AsyncStorage.setItem(LAST_WORKING_MODEL_KEY, liveModel);
      return { text: result.text, usedModel: liveModel };
    }
    lastError = `[${liveModel}] HTTP ${result.status}: ${result.errorMsg}`;
  }

  throw new Error(`All Gemini 3.x Flash-Lite fallback models failed. Last error: ${lastError}`);
};

/**
 * Testet den API-Key inklusive Selbstheilungs-Check für aktuelle Gemini 3.x Flash-Lite Modelle.
 */
export const verifyGeminiConnection = async (apiKey: string): Promise<boolean> => {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return false;
  try {
    const discovered = await discoverLiveFallbackModels(cleanKey);
    if (discovered.length > 0) return true;

    const res = await fetch(
      `${GEMINI_API_BASE}/models?key=${encodeURIComponent(cleanKey)}`,
      { method: 'GET' }
    );
    return res.ok;
  } catch {
    return false;
  }
};
