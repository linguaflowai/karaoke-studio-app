import React from 'react';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { I18nProvider, useI18n } from './src/i18n/I18nContext';
import { PlaybackQueueProvider } from './src/playback/PlaybackQueue';
import { ImportedMediaResult } from './src/services/audio/mediaImporter';
import { MediaKind } from './src/types/karaoke';
import { MediaBrowserScreen } from './src/screens/MediaBrowserScreen';
import { MediaPlayerScreen } from './src/screens/MediaPlayerScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { StudioSetupScreen } from './src/screens/StudioSetupScreen';
import { PlayerScreen } from './src/screens/PlayerScreen';
import { LyricsEditorScreen } from './src/screens/LyricsEditorScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { MediaFoldersScreen } from './src/screens/MediaFoldersScreen';
import { HelpScreen } from './src/screens/HelpScreen';
import { ProProvider } from './src/pro/ProContext';
import { UpgradeModal } from './src/components/UpgradeModal';
import { WelcomeModal } from './src/components/WelcomeModal';

export type RootStackParamList = {
  MediaBrowser: undefined;
  MediaPlayer: { uri: string; title: string; fileName: string; kind: MediaKind };
  Library: undefined;
  StudioSetup: { imported: ImportedMediaResult };
  Player: { projectId: string; autoPlay?: boolean };
  LyricsEditor: { projectId: string };
  Settings: undefined;
  MediaFolders: undefined;
  Help: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorText: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorText: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      errorText: error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ''}` : String(error),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={errorStyles.container}>
          <ScrollView contentContainerStyle={errorStyles.scroll}>
            <Text style={errorStyles.title}>Studio Diagnostic Error</Text>
            <Text style={errorStyles.body}>{this.state.errorText}</Text>
          </ScrollView>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const errorStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D14' },
  scroll: { padding: 20 },
  title: { color: '#EF4444', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  body: { color: '#F8FAFC', fontSize: 12, fontFamily: 'monospace' },
});

const AppNavigator: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { t } = useI18n();

  return (
    <>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="MediaBrowser"
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.textPrimary,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen
            name="MediaBrowser"
            component={MediaBrowserScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="MediaPlayer"
            component={MediaPlayerScreen}
            options={{ title: t.mediaPlayerTitle }}
          />
          <Stack.Screen
            name="Library"
            component={LibraryScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="StudioSetup"
            component={StudioSetupScreen}
            options={{ title: t.setupTitle }}
          />
          <Stack.Screen
            name="Player"
            component={PlayerScreen}
            options={{ title: t.playerTitle }}
          />
          <Stack.Screen
            name="LyricsEditor"
            component={LyricsEditorScreen}
            options={{ title: t.editorTitle }}
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ title: t.settingsTitle }}
          />
          <Stack.Screen
            name="MediaFolders"
            component={MediaFoldersScreen}
            options={{ title: t.mediaFoldersTitle }}
          />
          <Stack.Screen
            name="Help"
            component={HelpScreen}
            options={{ title: t.helpTitle }}
          />
        </Stack.Navigator>
      </NavigationContainer>
      <UpgradeModal />
      <WelcomeModal />
    </>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <I18nProvider>
          <ThemeProvider>
            <ProProvider>
              <PlaybackQueueProvider>
                <AppNavigator />
              </PlaybackQueueProvider>
            </ProProvider>
          </ThemeProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
