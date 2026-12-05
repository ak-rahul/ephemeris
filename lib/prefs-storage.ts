import type { StateStorage } from 'zustand/middleware';

/**
 * A storage that writes only what changes. Zustand's persist middleware
 * saves after every update to the store, the pointer moving from one
 * satellite to the next included, though the saved settings are the same.
 * Skipping a write that repeats the last value read or written spares the
 * synchronous localStorage call, and means a tab only ever saves settings
 * it has itself changed.
 */
export function dedupedStorage(storage: StateStorage): StateStorage {
  const last = new Map<string, string>();
  return {
    getItem: (name) => {
      const value = storage.getItem(name);
      if (typeof value === 'string') last.set(name, value);
      else if (value === null) last.delete(name);
      return value;
    },
    setItem: (name, value) => {
      if (last.get(name) === value) return;
      last.set(name, value);
      return storage.setItem(name, value);
    },
    removeItem: (name) => {
      last.delete(name);
      return storage.removeItem(name);
    },
  };
}

/** The part of a persisted store this needs: zustand's `store.persist`. */
interface Rehydratable {
  persist: { getOptions: () => { name?: string }; rehydrate: () => Promise<void> | void };
}

/**
 * Reload a persisted store's settings when another tab saves them. Without
 * it, a tab left open keeps its old settings in memory and saves them over
 * the newer ones the next time any of them changes there: a location set in
 * one tab would be lost to a layer switched in another.
 *
 * `target` is the window (a parameter so tests can supply their own).
 */
export function syncAcrossTabs(store: Rehydratable, target: EventTarget = window): () => void {
  const name = store.persist.getOptions().name;
  const onStorage = (event: Event) => {
    if ((event as StorageEvent).key === name) void store.persist.rehydrate();
  };
  target.addEventListener('storage', onStorage);
  return () => target.removeEventListener('storage', onStorage);
}
