import * as FileSystem from 'expo-file-system';

const REPLICATE_API_BASE = 'https://replicate.com';
// Offizielles cjwbw/demucs Modell-Version-Hash auf Replicate
const DEMUCS_MODEL_VERSION =
  '25a173108cff36ef9f80f854c162d01df9e6528be175794b81158fa03836d953';

export const testReplicateApiKey = async (apiKey: string): Promise<boolean> => {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return false;
  try {
    const res = await fetch(`${REPLICATE_API_BASE}/account`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanKey}`,
      },
    });
    return res.ok;
  } catch {
    return false;
  }
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const separateVocalsWithReplicate = async (
  compressedAudioUri: string,
  projectDir: string,
  apiKey: string
): Promise<{ instrumentalUri: string; vocalsUri: string }> => {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Missing Replicate API Key');
  }

  const base64Audio = await FileSystem.readAsStringAsync(compressedAudioUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const dataUri = `data:audio/mp3;base64,${base64Audio}`;

  // 1. Prediction starten
  const createRes = await fetch(`${REPLICATE_API_BASE}/predictions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cleanKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      version: DEMUCS_MODEL_VERSION,
      input: {
        audio: dataUri,
        stem: 'vocals',
        output_format: 'mp3',
      },
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Replicate Start Error (${createRes.status}): ${errText}`);
  }

  let prediction = await createRes.json();
  const pollUrl: string = prediction?.urls?.get;
  if (!pollUrl) {
    throw new Error('Replicate response missing polling URL');
  }

  // 2. Status abfragen bis 'succeeded' (max. 4 Minuten)
  const maxAttempts = 80;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (prediction.status === 'succeeded') break;
    if (prediction.status === 'failed' || prediction.status === 'canceled') {
      throw new Error(`Demucs processing ${prediction.status}: ${prediction.error ?? ''}`);
    }

    await sleep(3000);
    const pollRes = await fetch(pollUrl, {
      headers: { Authorization: `Bearer ${cleanKey}` },
    });
    prediction = await pollRes.json();
  }

  if (prediction.status !== 'succeeded' || !prediction.output) {
    throw new Error('Demucs stem separation timed out');
  }

  const vocalsRemoteUrl: string | undefined = prediction.output.vocals;
  const noVocalsRemoteUrl: string | undefined =
    prediction.output.no_vocals ?? prediction.output.accompaniment;

  if (!vocalsRemoteUrl || !noVocalsRemoteUrl) {
    throw new Error('Demucs output missing vocals or accompaniment URLs');
  }

  const instrumentalUri = `${projectDir}instrumental_demucs.mp3`;
  const vocalsUri = `${projectDir}vocals_demucs.mp3`;

  await Promise.all([
    FileSystem.downloadAsync(noVocalsRemoteUrl, instrumentalUri),
    FileSystem.downloadAsync(vocalsRemoteUrl, vocalsUri),
  ]);

  return { instrumentalUri, vocalsUri };
};
