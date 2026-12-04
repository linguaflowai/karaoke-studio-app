import * as FileSystem from 'expo-file-system/legacy';
import { LrcLine } from '../../types/karaoke';
import { generateContentWithFallback, verifyGeminiConnection } from './aiClient';
import { parseLrcString } from './lrcParser';

export interface GeminiLyricsResult {
  detectedLanguage: string;
  lyrics: LrcLine[];
  rawLrc: string;
  usedModel: string;
}

export const testGeminiApiKey = async (apiKey: string): Promise<boolean> => {
  return verifyGeminiConnection(apiKey);
};

export const generateSyncedLyricsWithGemini = async (
  compressedAudioUri: string,
  apiKey: string
): Promise<GeminiLyricsResult> => {
  const base64Audio = await FileSystem.readAsStringAsync(compressedAudioUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const prompt = [
    'You are a precision karaoke lyric transcription and synchronization engineer.',
    'Listen carefully to the attached audio track.',
    '1. Detect the primary language of the vocals (return ISO 639-1 code like "de", "en", "es", "fr").',
    '2. Transcribe every sung line accurately in its original language.',
    '3. Assign exact start timestamps in standard LRC format [mm:ss.xx] where each line begins.',
    'Return ONLY a valid JSON object with this exact schema and no markdown fences:',
    '{"language": "en", "lrc": "[00:12.40] First line of the song\\n[00:16.80] Second line"}',
  ].join('\n');

  const { text: rawText, usedModel } = await generateContentWithFallback({
    apiKey,
    temperature: 0.1,
    responseMimeType: 'application/json',
    parts: [
      { text: prompt },
      {
        inline_data: {
          mime_type: 'audio/mp3',
          data: base64Audio,
        },
      },
    ],
  });

  const cleanedJson = rawText.replace(/```json|```/g, '').trim();
  const parsedPayload = JSON.parse(cleanedJson) as {
    language?: string;
    lrc?: string;
  };

  const detectedLanguage = (parsedPayload.language || 'en').toLowerCase().slice(0, 5);
  const rawLrc = parsedPayload.lrc || '';
  const lyrics = parseLrcString(rawLrc);

  return {
    detectedLanguage,
    lyrics,
    rawLrc,
    usedModel,
  };
};
