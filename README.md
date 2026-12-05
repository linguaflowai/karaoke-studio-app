# 🎤 Karaoke Studio – AI-Powered Local Karaoke Media Player

**Karaoke Studio** ist eine produktionsreife Android-App (entwickelt mit **React Native**, **Expo Prebuild / Custom Dev Client** und **FFmpeg**), die deine eigenen lokalen Musik- und Musikvideodateien direkt auf dem Smartphone in interaktive Karaoke-Tracks mit synchronisierten Songtexten verwandelt.

---

## 🛡️ Werkzeug-Prinzip & Play-Store-Konformität

- **Reines technisches Bearbeitungswerkzeug:** Die App lädt keinerlei Medien herunter, streamt keine Inhalte und stellt keine urheberrechtlich geschützte Musik oder Texte bereit.
- **100 % lokale Medienverarbeitung:** Nutzer importieren ausschließlich ihre eigenen lokalen Dateien (`MP3`, `WAV`, `M4A`, `AAC`, `MP4`, `MOV`) über den Android-Dateiauswahldialog.
- **Kein eigener Backend-Server:** Alle Mediendateien, Projektdaten und Einstellungen bleiben lokal auf dem Gerät des Nutzers.
- **BYOK (Bring Your Own Key):** Optionale KI-Funktionen nutzen ausschließlich die eigenen API-Keys des Nutzers, die verschlüsselt im Android Keystore (`Expo SecureStore`) gespeichert werden.

---

## ✨ Hauptfunktionen

### 1. Hybride Gesangstrennung
- **Sofort-Modus (100 % Lokal & Offline):** Entfernt mittig gemischten Lead-Gesang über lokale **FFmpeg-Phasenauslöschung** (Center-Channel-Cancellation mit Bass-Erhalt) direkt auf dem Gerät – ganz ohne API-Key.
- **Studio-Modus (Optional via BYOK):** Bindet die **Replicate / Demucs API** mit dem eigenen Key des Nutzers an, um echte getrennte `vocals`- und `instrumental`-Stems zu erzeugen.

### 2. KI-Songtext & Echtzeit-Zeitstempel (Gemini 3.1 / 3.5)
- Extrahiert eine kompakte Mono-Audiospur (`32 kbps`) und sendet sie direkt an die **Google Gemini API** (mit selbstheilender Modell-Fallback-Kette für `gemini-3.5` und `gemini-3.1`).
- Erkennt automatisch die Originalsprache des Songs und erstellt zeitgestempelte Lyrics im Standard-**LRC-Format** (`[mm:ss.xx]`).
- **Manueller LRC-Editor:** Jede Zeile und Zeitmarke kann frei bearbeitet werden; bestehende `.lrc`-Dateien lassen sich direkt importieren.

### 3. Synchronisierter Karaoke-Player & Live-Mixer
- **Bühnenansicht:** Synchronisierte Videowiedergabe bei `MP4`/`MOV` oder dynamischer Echtzeit-Audio-Visualizer bei reinen Musikdateien.
- **Echtzeit-Mixer während der Wiedergabe:**
  1. **Instrumental-Lautstärke** (`0–100 %`)
  2. **Stimmhilfe / Original-Gesang** (`0–100 %`, Standard: `15 %` als sanfte Orientierung)
  3. **Tempo / Playback-Rate** (`0.8x` bis `1.2x` mit Tonhöhenkorrektur zum Üben)
- **Taktgenauer Teleprompter:** Hebt die aktive Zeile hervor, scrollt automatisch mit und springt per Tap auf jede beliebige Zeile zur passenden Zeitmarke.

### 4. Karaoke-Video-Export (MP4)
- Rendert den fertigen Mix (Instrumental + gewählte Stimmhilfe + Video oder Studio-Hintergrund + eingebrannte synchronisierte Untertitel) direkt auf dem Gerät als `.mp4` zum Speichern oder Teilen.

### 5. Individueller Theme-Editor & Mehrsprachigkeit
- **Design-System:** Umschaltbar zwischen *System*, *Dunkel*, *Hell* und **Eigenem Design (Custom)**.
- **Visueller Theme-Editor:** 1-Klick-Studio-Vorlagen (*Neon Stage*, *Warm Vinyl*, *Emerald Lounge*, *Daylight Rose*) sowie freie Farbwahl für Hintergrund, Karten, Akzentfarbe und aktive Karaoke-Zeile inklusive Live-Vorschau.
- **Mehrsprachigkeit (i18n):** Automatische Erkennung der Systemsprache (**Deutsch** / **Englisch**) mit manuellem Umschalter.

---

## 📁 Projektstruktur

```text
karaoke-studio-app/
├── .github/
│   └── workflows/
│       └── android-apk.yml          # Manueller GitHub Actions APK-Build
├── app.json                         # Expo Konfiguration & Android Permissions
├── package.json                     # Abhängigkeiten & Scripts
├── tsconfig.json                    # Strikte TypeScript-Konfiguration
├── App.tsx                          # Navigation, Theme- & i18n-Provider
├── privacy-de.md / privacy-en.md    # Datenschutzerklärung (GitHub Pages)
├── imprint-de.md / imprint-en.md    # Impressum (GitHub Pages)
└── src/
    ├── types/
    │   └── karaoke.ts               # Zentrale TypeScript-Interfaces
    ├── theme/
    │   ├── colors.ts                # Farbpaletten, Studio-Presets & Kontrast-Check
    │   └── ThemeContext.tsx         # Theme-State & Custom-Theme-Speicher
    ├── i18n/
    │   ├── translations.ts          # Deutsche & englische Übersetzungen
    │   └── I18nContext.tsx          # Spracherkennung & Umschalter
    ├── storage/
    │   ├── secureKeys.ts            # Expo SecureStore Wrapper für BYOK API-Keys
    │   └── projectRepository.ts     # Lokale Projektverwaltung & Dateisystem
    ├── services/
    │   ├── audio/
    │   │   ├── mediaImporter.ts     # Lokaler Dateidialog & Dauer-Analyse
    │   │   ├── ffmpegProcessor.ts   # Lokale Gesangstrennung & MP4-Export
    │   │   └── stemApiService.ts    # Replicate / Demucs BYOK Integration
    │   └── ai/
    │       ├── aiClient.ts          # Gemini 3.1/3.5 Client mit Selbstheilung
    │       ├── geminiLyrics.ts      # KI-Transkription & LRC-Generierung
    │       └── lrcParser.ts         # LRC-Parser, Serializer & SRT-Konverter
    ├── components/
    │   ├── StudioButton.tsx         # Taktile Studio-Buttons
    │   ├── LyricsPrompter.tsx       # Echtzeit-Karaoke-Teleprompter
    │   ├── MixerPanel.tsx           # Live-Regler für Instrumental, Stimmhilfe & Tempo
    │   ├── AudioVisualizer.tsx      # Animierter Frequenz-Visualizer
    │   └── ThemeEditorModal.tsx     # Visueller Theme-Editor mit Live-Vorschau
    └── screens/
        ├── LibraryScreen.tsx        # Projektübersicht, Import, Umbenennen, Löschen
        ├── StudioSetupScreen.tsx    # Modus-Auswahl & KI-Verarbeitung
        ├── PlayerScreen.tsx         # Mehrspur-Player, Mixer & MP4-Export
        ├── LyricsEditorScreen.tsx   # Manueller LRC-Editor & Datei-Import
        └── SettingsScreen.tsx       # BYOK API-Keys, Design, Sprache & Rechtliches
```

---

## 🚀 Lokale Entwicklung & Android-APK-Build

### Voraussetzungen
- **Node.js 20+** & **npm**
- **Java 17 (JDK)** & **Android SDK** (für lokale Builds)

### Installation & Prebuild
```bash
npm install --legacy-peer-deps
npx expo prebuild --platform android
npx expo run:android
```

### Manueller APK-Build über GitHub Actions
Der Workflow `.github/workflows/android-apk.yml` ist bewusst auf **manuellen Start (`workflow_dispatch`)** konfiguriert, um Build-Minuten zu sparen:
1. Öffne im GitHub-Repository den Tab **Actions**.
2. Wähle links **Build Android Release APK**.
3. Klicke auf **Run workflow** → **Run workflow**.
4. Lade nach Abschluss das fertige Artefakt `karaoke-studio-android-apk` herunter.

---

## 📄 Rechtliches & Datenschutz

- [Datenschutzerklärung (Deutsch)](https://github.com/linguaflowai/linguaflow-recht/blob/main/Karaoke-Studio-App/privacy-de.md)
- [Privacy Policy (English)](https://github.com/linguaflowai/linguaflow-recht/blob/main/Karaoke-Studio-App/privacy-en.md)
- [Impressum (Deutsch)](https://github.com/linguaflowai/linguaflow-recht/blob/main/Karaoke-Studio-App/imprint-de.md)
- [Imprint / Legal Notice (English)](https://github.com/linguaflowai/linguaflow-recht/blob/main/Karaoke-Studio-App/imprint-en.md)
- die Links sind noch in Arbeit.🤣
