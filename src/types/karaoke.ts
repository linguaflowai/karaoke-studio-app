export type MediaKind = 'audio' | 'video';

export type SeparationMode = 'local_ffmpeg' | 'cloud_demucs';

export type ProcessingStep =
  | 'idle'
  | 'importing'
  | 'separating_audio'
  | 'extracting_for_ai'
  | 'generating_lyrics'
  | 'exporting_video'
  | 'ready'
  | 'error';

export interface LrcLine {
  id: string;
  /** Startzeit in Millisekunden */
  startTimeMs: number;
  /** Optionale Endzeit in Millisekunden */
  endTimeMs?: number;
  /** Liedtext dieser Zeile */
  text: string;
}

export interface AudioTrackSet {
  /** Pfad zur unveränderten Originaldatei im App-Speicher */
  originalUri: string;
  /** Pfad zur Instrumental-Spur (ohne Gesang) */
  instrumentalUri: string;
  /** Pfad zur isolierten Gesangsspur (vorhanden bei Cloud-Demucs oder als Original-Fallback) */
  vocalsUri: string;
  /** Gibt an, ob eine echte isolierte Gesangsspur existiert (true) oder die Originalspur als Stimmhilfe dient (false) */
  hasIsolatedVocals: boolean;
  /**
   * Wie die Spuren entstanden sind: 'spectral' (Spektral-Maske), 'midside' (Mitte/Seite mit Bass, aeltere Projekte), 'mono' (Mono-Datei),
   * 'phase' (aeltere Projekte, reine Phasenausloeschung) oder 'copy' (unveraenderte Kopien).
   * Fehlt bei aelteren Projekten.
   */
  stemMethod?: 'ai' | 'spectral' | 'midside' | 'mono' | 'phase' | 'copy';
}

export interface MixerSettings {
  /** Lautstärke Instrumental (0.0 bis 1.0) */
  instrumentalVolume: number;
  /** Lautstärke Stimmhilfe / Original-Gesang (0.0 bis 1.0, Standard: 0.15) */
  vocalAssistVolume: number;
  /** Abspielgeschwindigkeit (0.8 bis 1.2, Standard: 1.0) */
  playbackRate: number;
  /** Versatz der Lyrics in ms (positiv = Text frueher anzeigen). Optional fuer aeltere Projekte. */
  lyricsOffsetMs?: number;
}

export interface KaraokeProject {
  id: string;
  title: string;
  mediaKind: MediaKind;
  /** Gesamtdauer in Millisekunden */
  durationMs: number;
  /** Erkannte Sprache des Songs (ISO-Code, z. B. 'de', 'en', 'es') */
  detectedLanguage: string;
  /** Gewählte Trennungsmethode */
  separationMode: SeparationMode;
  /** Dateipfade der Audio- und Videospuren */
  tracks: AudioTrackSet;
  /** Synchronisierte Songtext-Zeilen */
  lyrics: LrcLine[];
  /** Gespeicherte Mixer-Einstellungen für dieses Projekt */
  mixer: MixerSettings;
  createdAt: number;
  updatedAt: number;
}

export interface ApiKeyConfig {
  geminiApiKey: string | null;
  replicateApiKey: string | null;
}

export type ThemePreference = 'system' | 'dark' | 'light' | 'custom';

export interface CustomThemeConfig {
  name: string;
  isDarkBase: boolean;
  background: string;
  surface: string;
  accent: string;
  secondaryAccent: string;
  lyricActive: string;
}

/** 'system' oder ein Sprachcode aus src/i18n/languages.ts (z. B. 'de', 'vi') */
export type LanguagePreference = string;
