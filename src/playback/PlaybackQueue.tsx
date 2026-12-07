import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MediaKind } from '../types/karaoke';

export type QueueItem =
  | { type: 'media'; id: string; title: string; uri: string; fileName: string; kind: MediaKind }
  | { type: 'project'; id: string; title: string; projectId: string; kind: MediaKind };

export type RepeatMode = 'off' | 'all' | 'one';

interface QueueState {
  items: QueueItem[];
  index: number;
  shuffle: boolean;
  repeat: RepeatMode;
}

interface QueueApi extends QueueState {
  current: QueueItem | null;
  setQueue: (items: QueueItem[], startIndex: number) => void;
  addItem: (item: QueueItem) => void;
  removeAt: (index: number) => void;
  clear: () => void;
  jumpTo: (index: number) => QueueItem | null;
  /** Naechster Titel (beachtet Zufall und Wiederholen); null am Ende der Liste */
  advance: () => QueueItem | null;
  previous: () => QueueItem | null;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
}

const STORAGE_KEY = '@karaoke_studio_queue_v1';
const EMPTY: QueueState = { items: [], index: 0, shuffle: false, repeat: 'off' };

const QueueContext = createContext<QueueApi>({
  ...EMPTY,
  current: null,
  setQueue: () => {},
  addItem: () => {},
  removeAt: () => {},
  clear: () => {},
  jumpTo: () => null,
  advance: () => null,
  previous: () => null,
  toggleShuffle: () => {},
  cycleRepeat: () => {},
});

export const PlaybackQueueProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<QueueState>(EMPTY);
  const stateRef = useRef<QueueState>(EMPTY);
  const historyRef = useRef<number[]>([]);
  // Bereits gespielte Eintraege im Zufallsmodus, damit die Liste ohne Wiederholen endet
  const playedRef = useRef<Set<number>>(new Set());

  const commit = useCallback((next: QueueState) => {
    stateRef.current = next;
    setState(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as QueueState;
        if (Array.isArray(parsed.items)) {
          const safe: QueueState = {
            items: parsed.items,
            index: Math.min(Math.max(0, parsed.index || 0), Math.max(0, parsed.items.length - 1)),
            shuffle: !!parsed.shuffle,
            repeat: parsed.repeat === 'all' || parsed.repeat === 'one' ? parsed.repeat : 'off',
          };
          stateRef.current = safe;
          setState(safe);
        }
      })
      .catch(() => {});
  }, []);

  const api = useMemo<QueueApi>(() => {
    const setQueue = (items: QueueItem[], startIndex: number) => {
      historyRef.current = [];
      playedRef.current = new Set();
      const index = Math.min(Math.max(0, startIndex), Math.max(0, items.length - 1));
      commit({ ...stateRef.current, items, index });
    };
    const addItem = (item: QueueItem) => {
      const s = stateRef.current;
      if (s.items.some((i) => i.id === item.id)) return;
      commit({ ...s, items: [...s.items, item] });
    };
    const removeAt = (index: number) => {
      const s = stateRef.current;
      if (index < 0 || index >= s.items.length) return;
      const items = s.items.filter((_, i) => i !== index);
      let nextIndex = s.index;
      if (index < s.index) nextIndex = s.index - 1;
      nextIndex = Math.min(Math.max(0, nextIndex), Math.max(0, items.length - 1));
      historyRef.current = [];
      playedRef.current = new Set();
      commit({ ...s, items, index: nextIndex });
    };
    const clear = () => {
      historyRef.current = [];
      playedRef.current = new Set();
      commit({ ...stateRef.current, items: [], index: 0 });
    };
    const jumpTo = (index: number): QueueItem | null => {
      const s = stateRef.current;
      if (index < 0 || index >= s.items.length) return null;
      historyRef.current.push(s.index);
      playedRef.current.add(s.index);
      commit({ ...s, index });
      return s.items[index];
    };
    const advance = (): QueueItem | null => {
      const s = stateRef.current;
      const len = s.items.length;
      if (len === 0) return null;
      if (s.repeat === 'one') return s.items[s.index];
      let next: number;
      if (s.shuffle && len > 1) {
        playedRef.current.add(s.index);
        const candidates: number[] = [];
        for (let i = 0; i < len; i++) if (!playedRef.current.has(i)) candidates.push(i);
        if (candidates.length === 0) {
          // Alle einmal gespielt: bei Wiederholen "alle" neue Runde, sonst Ende
          if (s.repeat !== 'all') return null;
          playedRef.current = new Set([s.index]);
          for (let i = 0; i < len; i++) if (i !== s.index) candidates.push(i);
        }
        next = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        next = s.index + 1;
        if (next >= len) {
          if (s.repeat === 'all') next = 0;
          else return null;
        }
      }
      historyRef.current.push(s.index);
      commit({ ...s, index: next });
      return s.items[next];
    };
    const previous = (): QueueItem | null => {
      const s = stateRef.current;
      const len = s.items.length;
      if (len === 0) return null;
      let prev: number;
      if (s.shuffle && historyRef.current.length > 0) {
        prev = historyRef.current.pop() as number;
      } else {
        prev = s.index - 1;
        if (prev < 0) prev = s.repeat === 'all' ? len - 1 : 0;
      }
      commit({ ...s, index: prev });
      return s.items[prev];
    };
    const toggleShuffle = () => commit({ ...stateRef.current, shuffle: !stateRef.current.shuffle });
    const cycleRepeat = () => {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const next = order[(order.indexOf(stateRef.current.repeat) + 1) % order.length];
      commit({ ...stateRef.current, repeat: next });
    };
    return {
      ...state,
      current: state.items[state.index] ?? null,
      setQueue,
      addItem,
      removeAt,
      clear,
      jumpTo,
      advance,
      previous,
      toggleShuffle,
      cycleRepeat,
    };
  }, [state, commit]);

  return <QueueContext.Provider value={api}>{children}</QueueContext.Provider>;
};

export const usePlaybackQueue = (): QueueApi => useContext(QueueContext);
