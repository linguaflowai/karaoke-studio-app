import * as SecureStore from 'expo-secure-store';

/** Google-Play-Produkt (einmaliger Kauf, nicht verbrauchbar) */
export const PRO_PRODUCT_ID = 'karaoke_studio_pro_unlock';
/** So viele neue Karaoke-Projekte sind in der Testversion kostenlos */
export const FREE_IMPORT_LIMIT = 10;

const COUNT_KEY = 'karaoke_studio_import_count';
const PRO_KEY = 'karaoke_studio_pro_unlocked';

export const loadImportCount = async (): Promise<number> => {
  try {
    const raw = await SecureStore.getItemAsync(COUNT_KEY);
    const n = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
};

export const saveImportCount = async (count: number): Promise<void> => {
  try {
    await SecureStore.setItemAsync(COUNT_KEY, String(Math.max(0, Math.floor(count))));
  } catch {
    // Speichern fehlgeschlagen: der Zaehler gilt dann nur bis zum App-Ende
  }
};

export const loadPro = async (): Promise<boolean> => {
  try {
    return (await SecureStore.getItemAsync(PRO_KEY)) === '1';
  } catch {
    return false;
  }
};

export const savePro = async (pro: boolean): Promise<void> => {
  try {
    if (pro) await SecureStore.setItemAsync(PRO_KEY, '1');
    else await SecureStore.deleteItemAsync(PRO_KEY);
  } catch {
    // ignorieren
  }
};
