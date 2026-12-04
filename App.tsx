import React from 'react';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { I18nProvider, useI18n } from './src/i18n/I18nContext';
import { ImportedMediaResult } from './src/services/audio/mediaImporter';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { StudioSetupScreen } from './src/screens/StudioSetupScreen';
import { PlayerScreen } from './src/screens/PlayerScreen';
import { LyricsEditorScreen } from './src/screens/LyricsEditorScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

export type RootStackParamList = {
  Library: undefined;
  StudioSetup: { imported: ImportedMediaResult };
  Player: { projectId: string };
  LyricsEditor: { projectId: string };
  Settings: undefined;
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
          initialRouteName="Library"
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.textPrimary,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.background },
          }}
        >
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
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <I18nProvider>
          <ThemeProvider>
            <AppNavigator />
          </ThemeProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
