import { Platform } from 'react-native';
import { PRO_PRODUCT_ID } from './proStorage';

// Bewusst eigene, schmale Typen: unabhaengig von Aenderungen an den Typen der Bibliothek.
interface PurchaseLike {
  productId?: string;
  isAcknowledgedAndroid?: boolean | null;
  purchaseState?: unknown;
  purchaseStateAndroid?: unknown;
  [key: string]: unknown;
}

interface IapLib {
  initConnection(): Promise<boolean | void>;
  fetchProducts(params: unknown): Promise<unknown>;
  requestPurchase(params: unknown): Promise<unknown>;
  finishTransaction(params: unknown): Promise<unknown>;
  getAvailablePurchases(): Promise<PurchaseLike[]>;
  purchaseUpdatedListener(cb: (p: PurchaseLike) => void): { remove(): void };
  purchaseErrorListener(cb: (e: { code?: string; message?: string }) => void): { remove(): void };
}

let libPromise: Promise<IapLib | null> | null = null;
const loadLib = (): Promise<IapLib | null> => {
  if (Platform.OS !== 'android') return Promise.resolve(null);
  if (!libPromise) {
    libPromise = import('react-native-iap')
      .then((m) => m as unknown as IapLib)
      .catch(() => null);
  }
  return libPromise;
};

let connecting: Promise<IapLib | null> | null = null;
/** Verbindung zu Google Play. Liefert null, wenn der Store nicht erreichbar ist (z. B. Test-Build). */
const connect = (): Promise<IapLib | null> => {
  if (!connecting) {
    const attempt = (async () => {
      const lib = await loadLib();
      if (!lib) return null;
      try {
        const ok = await lib.initConnection();
        return ok === false ? null : lib;
      } catch {
        return null;
      }
    })();
    connecting = attempt;
    attempt.then((r) => {
      if (!r) connecting = null; // beim naechsten Mal erneut versuchen
    });
  }
  return connecting;
};

const isPending = (p: PurchaseLike): boolean =>
  p.purchaseState === 'pending' || p.purchaseStateAndroid === 2 || p.purchaseStateAndroid === 'pending';

/** Lokalisierter Preis aus dem Store, oder null (offline / Test-Build / Produkt nicht gefunden). */
export const fetchProPrice = async (): Promise<string | null> => {
  const lib = await connect();
  if (!lib) return null;
  try {
    const result = (await lib.fetchProducts({ skus: [PRO_PRODUCT_ID], type: 'in-app' })) as
      | Array<Record<string, unknown>>
      | null
      | undefined;
    const p =
      result?.find((x) => x.id === PRO_PRODUCT_ID || x.productId === PRO_PRODUCT_ID) ?? result?.[0];
    const raw = p ? (p.displayPrice ?? p.localizedPrice ?? p.price) : undefined;
    return typeof raw === 'string' && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
};

/** Kauf starten. Das Ergebnis kommt ueber subscribePurchases. */
export const startPurchase = async (): Promise<'started' | 'unavailable'> => {
  const lib = await connect();
  if (!lib) return 'unavailable';
  await lib.requestPurchase({
    request: { google: { skus: [PRO_PRODUCT_ID] }, android: { skus: [PRO_PRODUCT_ID] } },
    type: 'in-app',
  });
  return 'started';
};

/** Abgleich mit Google Play (getAvailablePurchases). */
export const restoreFromStore = async (): Promise<'pro' | 'none' | 'error'> => {
  const lib = await connect();
  if (!lib) return 'error';
  try {
    const list = await lib.getAvailablePurchases();
    const hit = (list ?? []).find((p) => p.productId === PRO_PRODUCT_ID && !isPending(p));
    if (!hit) return 'none';
    if (hit.isAcknowledgedAndroid === false) {
      try {
        await lib.finishTransaction({ purchase: hit, isConsumable: false });
      } catch {
        // wird beim naechsten Start erneut versucht
      }
    }
    return 'pro';
  } catch {
    return 'error';
  }
};

export const subscribePurchases = async (handlers: {
  onPro: () => void;
  onError: (code: string | undefined, message: string) => void;
}): Promise<() => void> => {
  const lib = await connect();
  if (!lib) return () => {};
  const updated = lib.purchaseUpdatedListener(async (p) => {
    if (p.productId !== PRO_PRODUCT_ID || isPending(p)) return;
    try {
      await lib.finishTransaction({ purchase: p, isConsumable: false });
    } catch {
      // Bestaetigung wird beim naechsten Start nachgeholt
    }
    handlers.onPro();
  });
  const failed = lib.purchaseErrorListener((e) => handlers.onError(e?.code, e?.message ?? ''));
  return () => {
    try {
      updated.remove();
    } catch {
      // ignorieren
    }
    try {
      failed.remove();
    } catch {
      // ignorieren
    }
  };
};
