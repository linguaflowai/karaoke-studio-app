import { requireNativeModule } from 'expo';

export interface KaraokeExportNative {
  exportVideo(
    inputUri: string,
    outputUri: string,
    cuesJson: string,
    optionsJson: string
  ): Promise<string>;
  /** Erzeugt zwei WAV-Spuren. Antwort: JSON-Text {"method": "ai"|"spectral"|"mono", "note": string} */
  separateAudioStems(
    inputUri: string,
    instrumentalOutUri: string,
    vocalsOutUri: string
  ): Promise<string>;
  /** Audio- und Videodateien des Geraets als JSON-Text (Liste) */
  listMedia(): Promise<string>;
  addListener(
    eventName: 'onProgress',
    listener: (event: { progress: number }) => void
  ): { remove: () => void };
}

export const loadKaraokeExportNative = (): KaraokeExportNative => {
  try {
    return requireNativeModule<KaraokeExportNative>('KaraokeExport');
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(
      'Das native Karaoke-Modul ist in dieser App nicht eingebunden. ' +
        'Pruefe, ob der Ordner modules/karaoke-export im Repository liegt, und baue die APK neu. ' +
        `(Details: ${detail.slice(0, 160)})`
    );
  }
};
