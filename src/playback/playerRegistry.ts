/**
 * Zentrale Liste aller aktiven Player-Bildschirme. Wer eine Wiedergabe startet, ruft zuerst
 * stopAllPlayers(eigeneId) auf. So laufen nie zwei Titel gleichzeitig uebereinander.
 */
type StopFn = () => void;

const registry = new Map<string, StopFn>();

/** Meldet einen Player an. Gibt eine Funktion zum Abmelden zurueck. */
export const registerPlayer = (id: string, stop: StopFn): (() => void) => {
  registry.set(id, stop);
  return () => {
    if (registry.get(id) === stop) registry.delete(id);
  };
};

/** Stoppt und gibt alle angemeldeten Player frei, ausser dem mit der Id `exceptId`. */
export const stopAllPlayers = (exceptId?: string): void => {
  registry.forEach((stop, id) => {
    if (id === exceptId) return;
    try {
      stop();
    } catch {
      // Player war bereits freigegeben
    }
  });
};
