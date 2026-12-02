'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface BagItem {
  id: string;
  ringId: string;
  ringVersion: number;
  design: Record<string, unknown>;
  volumeMm3: number;
  /** Minor units (pence). Display only — the server re-prices every item at checkout. */
  price: number;
  title: string;
  details: string[];
  thumb: string | null;
  addedAt: number;
}

interface Bag {
  items: BagItem[];
  /** True once the saved bag has been read from this browser. */
  ready: boolean;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  add: (item: Omit<BagItem, 'id' | 'addedAt'>) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const KEY = 'ring-studio.bag.v1';
const BagContext = createContext<Bag | null>(null);

function load(): BagItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function BagProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BagItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    setItems(load());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* storage full or unavailable: the bag still works for this visit */
    }
  }, [items, loaded]);

  const add = useCallback((item: Omit<BagItem, 'id' | 'addedAt'>) => {
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
    setItems((list) => [...list, { ...item, id, addedAt: Date.now() }]);
  }, []);
  const remove = useCallback((id: string) => setItems((list) => list.filter((x) => x.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  const value = useMemo(() => ({ items, ready: loaded, isOpen, open, close, add, remove, clear }), [items, loaded, isOpen, open, close, add, remove, clear]);
  return <BagContext.Provider value={value}>{children}</BagContext.Provider>;
}

export function useBag(): Bag {
  const ctx = useContext(BagContext);
  if (!ctx) throw new Error('useBag must be used inside <BagProvider>');
  return ctx;
}
