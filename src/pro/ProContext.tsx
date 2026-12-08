import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import {
  FREE_IMPORT_LIMIT,
  loadImportCount,
  loadPro,
  saveImportCount,
  savePro,
} from '../services/pro/proStorage';
import {
  fetchProPrice,
  restoreFromStore,
  startPurchase,
  subscribePurchases,
} from '../services/pro/iapService';

interface ProContextValue {
  isPro: boolean;
  used: number;
  remaining: number;
  limit: number;
  price: string | null;
  busy: boolean;
  upgradeVisible: boolean;
  /** true = ein neues Karaoke-Projekt darf angelegt werden; sonst oeffnet sich das Upgrade-Fenster */
  requireImport: () => boolean;
  /** nach erfolgreich angelegtem Projekt aufrufen */
  registerImport: () => Promise<void>;
  openUpgrade: () => void;
  closeUpgrade: () => void;
  buy: () => Promise<void>;
  restore: () => Promise<void>;
}

const ProContext = createContext<ProContextValue | null>(null);

export const ProProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useI18n();
  const [isPro, setIsPro] = useState(false);
  const [used, setUsed] = useState(0);
  const [price, setPrice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [upgradeVisible, setUpgradeVisible] = useState(false);

  const isProRef = useRef(false);
  const usedRef = useRef(0);
  const tRef = useRef(t);
  tRef.current = t;

  const grantPro = useCallback((announce: boolean) => {
    isProRef.current = true;
    setIsPro(true);
    setUpgradeVisible(false);
    setBusy(false);
    savePro(true);
    if (announce) Alert.alert(tRef.current.appName, tRef.current.proThanks);
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: () => void = () => {};
    (async () => {
      const [count, pro] = await Promise.all([loadImportCount(), loadPro()]);
      if (!active) return;
      usedRef.current = count;
      setUsed(count);
      isProRef.current = pro;
      setIsPro(pro);

      const unsub = await subscribePurchases({
        onPro: () => {
          if (active) grantPro(true);
        },
        onError: (code, message) => {
          if (!active) return;
          setBusy(false);
          if (/cancel/i.test(code ?? '') || /cancel/i.test(message)) return;
          Alert.alert(tRef.current.appName, `${tRef.current.proPurchaseFailed}\n${message}`.trim());
        },
      });
      if (!active) {
        unsub();
        return;
      }
      unsubscribe = unsub;

      // Abgleich mit Google Play beim Start (still)
      if ((await restoreFromStore()) === 'pro' && active) grantPro(false);
      const p = await fetchProPrice();
      if (active) setPrice(p);
    })();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [grantPro]);

  const requireImport = useCallback((): boolean => {
    if (isProRef.current || usedRef.current < FREE_IMPORT_LIMIT) return true;
    setUpgradeVisible(true);
    return false;
  }, []);

  const registerImport = useCallback(async (): Promise<void> => {
    if (isProRef.current) return;
    const next = usedRef.current + 1;
    usedRef.current = next;
    setUsed(next);
    await saveImportCount(next);
  }, []);

  const openUpgrade = useCallback(() => {
    setUpgradeVisible(true);
    fetchProPrice().then((p) => {
      if (p) setPrice(p);
    });
  }, []);
  const closeUpgrade = useCallback(() => setUpgradeVisible(false), []);

  const buy = useCallback(async (): Promise<void> => {
    setBusy(true);
    try {
      const res = await startPurchase();
      if (res === 'unavailable') {
        setBusy(false);
        Alert.alert(tRef.current.appName, tRef.current.proStoreUnavailable);
      }
      // Erfolg und Fehler melden die Listener
    } catch {
      setBusy(false);
    }
  }, []);

  const restore = useCallback(async (): Promise<void> => {
    setBusy(true);
    try {
      const res = await restoreFromStore();
      if (res === 'pro') {
        grantPro(false);
        Alert.alert(tRef.current.appName, tRef.current.proRestored);
      } else if (res === 'none') {
        Alert.alert(tRef.current.appName, tRef.current.proRestoreNone);
      } else {
        Alert.alert(tRef.current.appName, tRef.current.proStoreUnavailable);
      }
    } finally {
      setBusy(false);
    }
  }, [grantPro]);

  const value = useMemo<ProContextValue>(
    () => ({
      isPro,
      used,
      remaining: Math.max(0, FREE_IMPORT_LIMIT - used),
      limit: FREE_IMPORT_LIMIT,
      price,
      busy,
      upgradeVisible,
      requireImport,
      registerImport,
      openUpgrade,
      closeUpgrade,
      buy,
      restore,
    }),
    [isPro, used, price, busy, upgradeVisible, requireImport, registerImport, openUpgrade, closeUpgrade, buy, restore]
  );

  return <ProContext.Provider value={value}>{children}</ProContext.Provider>;
};

export const usePro = (): ProContextValue => {
  const ctx = useContext(ProContext);
  if (!ctx) throw new Error('usePro muss innerhalb von ProProvider verwendet werden');
  return ctx;
};
