// Rechtstexte (GitHub Pages, Repository linguaflow-recht, Ordner Karaoke-Studio-App).
// Die deutschen Seiten werden bei deutscher App-Sprache geoeffnet, sonst die englischen.
const LEGAL_BASE = 'https://linguaflowai.github.io/linguaflow-recht/Karaoke-Studio-App/';
const PRIVACY_URL_DE = LEGAL_BASE + 'privacy-de';
const IMPRINT_URL_DE = LEGAL_BASE + 'imprint-de';
const PRIVACY_URL_EN = LEGAL_BASE + 'privacy-en';
const IMPRINT_URL_EN = LEGAL_BASE + 'imprint-en';

export interface TranslationStrings {
  appName: string;
  libraryTitle: string;
  libraryEmptyTitle: string;
  libraryEmptySubtitle: string;
  importMediaBtn: string;
  settingsBtn: string;
  renameTitle: string;
  deleteConfirmTitle: string;
  deleteConfirmMsg: string;
  cancel: string;
  save: string;
  delete: string;
  rename: string;
  setupTitle: string;
  separationModeLabel: string;
  modeLocalTitle: string;
  modeLocalDesc: string;
  modePhaseTitle: string;
  modePhaseDesc: string;
  stemFailedMsg: string;
  queueTitle: string;
  queueEmpty: string;
  queueClear: string;
  queuePlayAll: string;
  queueShuffle: string;
  queueAdd: string;
  mediaTitle: string;
  mediaTabAll: string;
  mediaTabAudio: string;
  mediaTabVideo: string;
  mediaSearch: string;
  mediaEmpty: string;
  mediaPermission: string;
  mediaGrant: string;
  mediaOpenStudio: string;
  mediaPickFile: string;
  mediaViewArtists: string;
  mediaViewAlbums: string;
  mediaViewGenres: string;
  mediaViewTracks: string;
  mediaUnknown: string;
  mediaFoldersTitle: string;
  mediaFoldersSection: string;
  mediaFoldersDesc: string;
  mediaFoldersHint: string;
  mediaFoldersAll: string;
  mediaFoldersNone: string;
  mediaFoldersSelected: string;
  mediaFoldersFiles: string;
  mediaFoldersEmpty: string;
  mediaFoldersNoInfo: string;
  openSourceLicenses: string;
  close: string;
  mediaSortDate: string;
  mediaSortName: string;
  mediaPlayerTitle: string;
  mediaMakeKaraoke: string;
  mediaLandscape: string;
  aiFallbackMsg: string;
  noStemsHint: string;
  recreateStemsBtn: string;
  stemsRecreatedMsg: string;
  modeCloudTitle: string;
  modeCloudDesc: string;
  generateLyricsSwitch: string;
  generateLyricsDesc: string;
  startProcessingBtn: string;
  missingGeminiKeyWarn: string;
  missingReplicateKeyWarn: string;
  stepSeparating: string;
  stepExtracting: string;
  stepGeneratingLyrics: string;
  stepExporting: string;
  playerTitle: string;
  mixerInstrumental: string;
  mixerVocalAssist: string;
  mixerTempo: string;
  editLyricsBtn: string;
  exportVideoBtn: string;
  exportSuccessTitle: string;
  exportSuccessMsg: string;
  noLyricsYet: string;
  editorTitle: string;
  importLrcBtn: string;
  addLineBtn: string;
  settingsTitle: string;
  apiKeysSection: string;
  geminiKeyLabel: string;
  replicateKeyLabel: string;
  testConnectionBtn: string;
  keySavedMsg: string;
  keyDeletedMsg: string;
  testSuccessMsg: string;
  testFailedMsg: string;
  fullscreenLabel: string;
  appearanceSection: string;
  themeSystem: string;
  themeDark: string;
  themeLight: string;
  themeCustom: string;
  openThemeEditorBtn: string;
  themeEditorTitle: string;
  themePresetsLabel: string;
  themeBaseModeLabel: string;
  themeColorBg: string;
  themeColorSurface: string;
  themeColorAccent: string;
  themeColorLyric: string;
  themePreviewLabel: string;
  languageSection: string;
  langSystem: string;
  langDe: string;
  langEn: string;
  legalSection: string;
  privacyPolicy: string;
  imprint: string;
  privacyUrl: string;
  imprintUrl: string;
  toolDisclaimer: string;
}
export const translations: Record<'de' | 'en', TranslationStrings> = {
  de: {
    appName: 'Karaoke Studio',
    libraryTitle: 'Deine Karaoke-Projekte',
    libraryEmptyTitle: 'Noch keine Songs vorhanden',
    libraryEmptySubtitle:
      'Importiere eine eigene lokale Musik- oder Videodatei (MP3, WAV, M4A, MP4, MOV), um ein Karaoke-Projekt zu starten.',
    importMediaBtn: 'Lokale Datei importieren',
    settingsBtn: 'Einstellungen',
    renameTitle: 'Projekt umbenennen',
    deleteConfirmTitle: 'Projekt löschen?',
    deleteConfirmMsg: 'Alle lokal erzeugten Spuren dieses Projekts werden entfernt.',
    cancel: 'Abbrechen',
    save: 'Speichern',
    delete: 'Löschen',
    rename: 'Umbenennen',
    setupTitle: 'Studio-Vorbereitung',
    separationModeLabel: 'Gesangstrennung wählen',
    mediaTitle: 'Medien',
    mediaTabAll: 'Alle',
    mediaTabAudio: 'Audio',
    mediaTabVideo: 'Video',
    mediaSearch: 'Suchen …',
    mediaEmpty: 'Keine Medien gefunden.',
    mediaPermission: 'Der Zugriff auf Audio und Video wird benötigt, um deine Dateien aufzulisten.',
    mediaGrant: 'Zugriff erlauben',
    mediaOpenStudio: 'Karaoke Studio',
    mediaPickFile: 'Datei öffnen',
    mediaViewArtists: 'Künstler',
    mediaViewAlbums: 'Alben',
    mediaViewGenres: 'Genres',
    mediaViewTracks: 'Titel',
    mediaUnknown: 'Unbekannt',
    mediaFoldersTitle: 'Medienordner',
    mediaFoldersSection: 'Medienbibliothek',
    mediaFoldersDesc: 'Wähle, welche Ordner nach Medien durchsucht werden.',
    mediaFoldersHint: 'Nur Medien aus den markierten Ordnern erscheinen in der Medienübersicht. Ein Tipp auf einen Ordner schaltet auch seine Unterordner um.',
    mediaFoldersAll: 'Alle',
    mediaFoldersNone: 'Keine',
    mediaFoldersSelected: 'ausgewählt',
    mediaFoldersFiles: 'Dateien',
    mediaFoldersEmpty: 'Keine Medien gefunden. Bitte den Zugriff auf Audio und Video erlauben.',
    openSourceLicenses: 'Open-Source-Lizenzen',
    close: 'Schließen',
    mediaFoldersNoInfo: 'Für die Dateien liegen keine Ordnerangaben vor. Vermutlich ist die App-Version noch ohne die aktuelle KaraokeExportModule.kt gebaut. Bitte die Datei aktualisieren und die APK neu bauen.',
    mediaSortDate: 'Neueste',
    mediaSortName: 'Name',
    mediaPlayerTitle: 'Wiedergabe',
    mediaMakeKaraoke: 'Karaoke-Projekt erstellen',
    mediaLandscape: 'Querformat',
    queueTitle: 'Wiedergabeliste',
    queueEmpty: 'Die Wiedergabeliste ist leer.',
    queueClear: 'Leeren',
    queuePlayAll: 'Alle abspielen',
    queueShuffle: 'Zufällig',
    queueAdd: 'Zur Liste',
    aiFallbackMsg: 'Die KI-Trennung war nicht möglich, es wurde das einfachere Spektralverfahren verwendet. Grund:',
    stemFailedMsg: 'Die Gesangstrennung war nicht möglich, es wird der Originalton verwendet. Grund:',
    noStemsHint: 'Dieses Projekt hat keine getrennten Spuren, der Gesang bleibt hörbar.',
    recreateStemsBtn: 'Spuren neu erzeugen',
    stemsRecreatedMsg: 'Die Spuren wurden neu erzeugt.',
    modePhaseTitle: 'Karaoke-Modus (Gesang abschwächen)',
    modePhaseDesc: 'Trennt Gesang und Instrumental direkt auf deinem Gerät (Spektralverfahren: Mittiges wird entfernt, Bass und Stereo-Instrumente bleiben). Kostenlos, ohne Account. Das Ergebnis hängt vom Lied ab; Mono-Aufnahmen lassen sich nicht trennen.',
    modeLocalTitle: 'Lokal-Modus (Originalton)',
    modeLocalDesc: 'Nutzt den Originalton unverändert, der Gesang wird nicht entfernt. Kein Account, kein API-Key für diesen Modus und keine Kosten.',
    modeCloudTitle: 'Studio-Modus (KI-Stems via BYOK)',
    modeCloudDesc: 'Trennung über deine hinterlegte Demucs/Replicate-API in echte Stems.',
    generateLyricsSwitch: 'KI-Songtext & Zeitstempel (Gemini)',
    generateLyricsDesc: 'Erkennt die Sprache automatisch und erstellt synchronisierte LRC-Lyrics.',
    startProcessingBtn: 'Karaoke-Projekt erstellen',
    missingGeminiKeyWarn: 'Für KI-Lyrics bitte zuerst deinen Gemini API-Key in den Einstellungen hinterlegen.',
    missingReplicateKeyWarn: 'Für den Studio-Modus bitte deinen Replicate API-Key in den Einstellungen hinterlegen.',
    stepSeparating: 'Trenne Gesang und Instrumental...',
    stepExtracting: 'Bereite Audiospur für KI vor...',
    stepGeneratingLyrics: 'Generiere zeitgestempelte Lyrics via Gemini...',
    stepExporting: 'Rendere Karaoke-Video (MP4)...',
    playerTitle: 'Karaoke-Player',
    mixerInstrumental: 'Instrumental',
    mixerVocalAssist: 'Stimmhilfe',
    mixerTempo: 'Tempo',
    editLyricsBtn: 'Lyrics bearbeiten',
    exportVideoBtn: 'Video exportieren',
    exportSuccessTitle: 'Export abgeschlossen',
    exportSuccessMsg: 'Das Karaoke-Video wurde erstellt und kann jetzt geteilt oder gespeichert werden.',
    noLyricsYet: 'Keine Lyrics vorhanden. Tippe auf „Lyrics bearbeiten“, um Text hinzuzufügen oder eine .lrc-Datei zu laden.',
    editorTitle: 'LRC-Texteditor',
    importLrcBtn: '.lrc Datei importieren',
    addLineBtn: '+ Zeile hinzufügen',
    settingsTitle: 'Einstellungen',
    apiKeysSection: 'Eigene API-Keys (BYOK – Lokal verschlüsselt)',
    geminiKeyLabel: 'Google Gemini API-Key',
    replicateKeyLabel: 'Replicate API-Key (Optional für Demucs)',
    testConnectionBtn: 'Verbindung testen',
    keySavedMsg: 'API-Key sicher im Geräte-Keystore gespeichert.',
    keyDeletedMsg: 'API-Key gelöscht.',
    testSuccessMsg: 'Verbindung erfolgreich bestätigt!',
    testFailedMsg: 'Verbindung fehlgeschlagen. Bitte Key prüfen.',
    fullscreenLabel: 'Vollbild',
    appearanceSection: 'Erscheinungsbild & Design',
    themeSystem: 'System',
    themeDark: 'Dunkel',
    themeLight: 'Hell',
    themeCustom: 'Eigenes Design',
    openThemeEditorBtn: 'Design-Editor öffnen',
    themeEditorTitle: 'Eigenes Studio-Design',
    themePresetsLabel: 'Studio-Vorlagen (1-Klick)',
    themeBaseModeLabel: 'Text-Kontrast Basis',
    themeColorBg: 'App-Hintergrund',
    themeColorSurface: 'Karten & Mixer-Fläche',
    themeColorAccent: 'Hauptfarbe & Buttons',
    themeColorLyric: 'Aktive Karaoke-Zeile',
    themePreviewLabel: 'Live-Vorschau',
    languageSection: 'App-Sprache',
    langSystem: 'Systemsprache',
    langDe: 'Deutsch',
    langEn: 'English',
    legalSection: 'Rechtliches & Datenschutz',
    privacyPolicy: 'Datenschutzerklärung',
    imprint: 'Impressum',
    privacyUrl: PRIVACY_URL_DE,
    imprintUrl: IMPRINT_URL_DE,
    toolDisclaimer:
      'Diese App ist ein reines lokales Bearbeitungswerkzeug. Alle Dateien und API-Keys verbleiben ausschließlich auf deinem Gerät.',
  },
  en: {
    appName: 'Karaoke Studio',
    libraryTitle: 'Your Karaoke Projects',
    libraryEmptyTitle: 'No songs yet',
    libraryEmptySubtitle:
      'Import your own local audio or video file (MP3, WAV, M4A, MP4, MOV) to create a karaoke project.',
    importMediaBtn: 'Import Local File',
    settingsBtn: 'Settings',
    renameTitle: 'Rename Project',
    deleteConfirmTitle: 'Delete project?',
    deleteConfirmMsg: 'All locally generated tracks for this project will be removed.',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    rename: 'Rename',
    setupTitle: 'Studio Preparation',
    separationModeLabel: 'Choose Vocal Separation',
    mediaTitle: 'Media',
    mediaTabAll: 'All',
    mediaTabAudio: 'Audio',
    mediaTabVideo: 'Video',
    mediaSearch: 'Search …',
    mediaEmpty: 'No media found.',
    mediaPermission: 'Access to audio and video is needed to list your files.',
    mediaGrant: 'Allow access',
    mediaOpenStudio: 'Karaoke Studio',
    mediaPickFile: 'Open file',
    mediaViewArtists: 'Artists',
    mediaViewAlbums: 'Albums',
    mediaViewGenres: 'Genres',
    mediaViewTracks: 'Tracks',
    mediaUnknown: 'Unknown',
    mediaFoldersTitle: 'Media folders',
    mediaFoldersSection: 'Media library',
    mediaFoldersDesc: 'Choose which folders are scanned for media.',
    mediaFoldersHint: 'Only media from the checked folders appear in the media overview. Tapping a folder also toggles its subfolders.',
    mediaFoldersAll: 'All',
    mediaFoldersNone: 'None',
    mediaFoldersSelected: 'selected',
    mediaFoldersFiles: 'files',
    mediaFoldersEmpty: 'No media found. Please allow access to audio and video.',
    openSourceLicenses: 'Open-source licenses',
    close: 'Close',
    mediaFoldersNoInfo: 'No folder information is available for the files. The app was probably built without the current KaraokeExportModule.kt. Please update the file and rebuild the APK.',
    mediaSortDate: 'Newest',
    mediaSortName: 'Name',
    mediaPlayerTitle: 'Playback',
    mediaMakeKaraoke: 'Create karaoke project',
    mediaLandscape: 'Landscape',
    queueTitle: 'Playlist',
    queueEmpty: 'The playlist is empty.',
    queueClear: 'Clear',
    queuePlayAll: 'Play all',
    queueShuffle: 'Shuffle',
    queueAdd: 'Add to list',
    aiFallbackMsg: 'The AI separation was not possible, the simpler spectral method was used. Reason:',
    stemFailedMsg: 'Vocal separation was not possible, the original audio is used. Reason:',
    noStemsHint: 'This project has no separated tracks, so the vocals stay audible.',
    recreateStemsBtn: 'Recreate tracks',
    stemsRecreatedMsg: 'The tracks were recreated.',
    modePhaseTitle: 'Karaoke Mode (reduce vocals)',
    modePhaseDesc: 'Separates vocals and instrumental directly on your device (spectral method: center content is removed, bass and stereo instruments stay). Free, no account. Results depend on the song; mono recordings cannot be separated.',
    modeLocalTitle: 'Local Mode (Original Audio)',
    modeLocalDesc: 'Uses the original audio unchanged; vocals are not removed. No account, no API key for this mode and no cost.',
    modeCloudTitle: 'Studio Mode (AI Stems via BYOK)',
    modeCloudDesc: 'Separates true vocals & instrumental stems using your Demucs/Replicate API key.',
    generateLyricsSwitch: 'AI Lyrics & Timestamps (Gemini)',
    generateLyricsDesc: 'Auto-detects song language and creates synced LRC lyrics.',
    startProcessingBtn: 'Create Karaoke Project',
    missingGeminiKeyWarn: 'Please add your Gemini API key in Settings first to generate AI lyrics.',
    missingReplicateKeyWarn: 'Please add your Replicate API key in Settings for Studio Mode.',
    stepSeparating: 'Separating vocals and instrumental...',
    stepExtracting: 'Preparing audio track for AI...',
    stepGeneratingLyrics: 'Generating timestamped lyrics via Gemini...',
    stepExporting: 'Rendering Karaoke Video (MP4)...',
    playerTitle: 'Karaoke Player',
    mixerInstrumental: 'Instrumental',
    mixerVocalAssist: 'Vocal Assist',
    mixerTempo: 'Tempo',
    editLyricsBtn: 'Edit Lyrics',
    exportVideoBtn: 'Export Video',
    exportSuccessTitle: 'Export Complete',
    exportSuccessMsg: 'Your karaoke video has been rendered and is ready to save or share.',
    noLyricsYet: 'No lyrics yet. Tap "Edit Lyrics" to add text or import an .lrc file.',
    editorTitle: 'LRC Lyrics Editor',
    importLrcBtn: 'Import .lrc File',
    addLineBtn: '+ Add Line',
    settingsTitle: 'Settings',
    apiKeysSection: 'Bring Your Own Keys (Locally Encrypted)',
    geminiKeyLabel: 'Google Gemini API Key',
    replicateKeyLabel: 'Replicate API Key (Optional for Demucs)',
    testConnectionBtn: 'Test Connection',
    keySavedMsg: 'API key securely saved in device keystore.',
    keyDeletedMsg: 'API key removed.',
    testSuccessMsg: 'Connection verified successfully!',
    testFailedMsg: 'Connection failed. Please verify your key.',
    fullscreenLabel: 'Fullscreen',
    appearanceSection: 'Appearance & Theme',
    themeSystem: 'System',
    themeDark: 'Dark',
    themeLight: 'Light',
    themeCustom: 'Custom Theme',
    openThemeEditorBtn: 'Open Theme Editor',
    themeEditorTitle: 'Custom Studio Theme',
    themePresetsLabel: 'Studio Presets (1-Tap)',
    themeBaseModeLabel: 'Text Contrast Base',
    themeColorBg: 'App Background',
    themeColorSurface: 'Cards & Mixer Surface',
    themeColorAccent: 'Primary Accent & Buttons',
    themeColorLyric: 'Active Karaoke Line',
    themePreviewLabel: 'Live Preview',
    languageSection: 'App Language',
    langSystem: 'System Default',
    langDe: 'Deutsch',
    langEn: 'English',
    legalSection: 'Legal & Privacy',
    privacyPolicy: 'Privacy Policy',
    imprint: 'Imprint / Legal Notice',
    privacyUrl: PRIVACY_URL_EN,
    imprintUrl: IMPRINT_URL_EN,
    toolDisclaimer:
      'This app is strictly a local media processing tool. All files and API keys remain exclusively on your device.',
  },
};
