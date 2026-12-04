import React from 'react';
import { StatusBar } from 'react-native';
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
    <I18nProvider>
      <ThemeProvider>
        <AppNavigator />
      </ThemeProvider>
    </I18nProvider>
  );
}
