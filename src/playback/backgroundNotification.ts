import { PermissionsAndroid, Platform } from 'react-native';

let asked = false;

/**
 * Ab Android 13 braucht die Benachrichtigung der Hintergrundwiedergabe (Sperrbildschirm-Steuerung)
 * die Berechtigung POST_NOTIFICATIONS. Ohne sie laeuft die Wiedergabe weiter, aber ohne Anzeige.
 * Es wird pro App-Start nur einmal gefragt; das Ergebnis wird bewusst nicht ausgewertet.
 */
export const ensureNotificationPermission = async (): Promise<void> => {
  if (asked || Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  asked = true;
  try {
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
  } catch {
    // ignorieren
  }
};
