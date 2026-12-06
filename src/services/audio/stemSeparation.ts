import { AudioTrackSet } from '../../types/karaoke';
import { separateVocalsLocally } from './ffmpegProcessor';
import { loadKaraokeExportNative } from '../video/nativeModule';

export interface StemResult {
  instrumentalUri: string;
  vocalsUri: string;
  /** true = Stereo-Datei wurde per Spektral-Verfahren getrennt */
  separated: boolean;
  method: NonNullable<AudioTrackSet['stemMethod']>;
  /** Grund, falls die Trennung nicht moeglich war und das Original verwendet wird */
  error?: string;
}

/**
 * Erzeugt Instrumental- und Stimmspur komplett auf dem Geraet (kostenlos, ohne Cloud).
 * Scheitert das native Modul, werden unveraenderte Kopien der Originalspur verwendet.
 */
export const createStems = async (
  originalUri: string,
  projectDir: string
): Promise<StemResult> => {
  let failure = '';
  try {
    const native = loadKaraokeExportNative();
    const instrumentalUri = `${projectDir}instrumental_stem.wav`;
    const vocalsUri = `${projectDir}vocals_stem.wav`;
    const method = await native.separateAudioStems(originalUri, instrumentalUri, vocalsUri);
    return { instrumentalUri, vocalsUri, separated: method === 'spectral', method };
  } catch (e) {
    failure = e instanceof Error ? e.message : String(e);
  }
  const copies = await separateVocalsLocally(originalUri, projectDir);
  return {
    instrumentalUri: copies.instrumentalUri,
    vocalsUri: copies.referenceAudioUri,
    separated: false,
    method: 'copy',
    error: failure || undefined,
  };
};
