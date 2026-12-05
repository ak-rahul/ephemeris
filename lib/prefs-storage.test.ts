import { describe, expect, it } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { dedupedStorage, syncAcrossTabs } from './prefs-storage';

/** One browser's localStorage, shared by its tabs, counting the writes. */
function sharedStorage() {
  const data = new Map<string, string>();
  const storage = {
    writes: 0,
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => {
      storage.writes++;
      data.set(name, value);
    },
    removeItem: (name: string) => void data.delete(name),
  };
  return storage;
}

interface State {
  place: string;
  layer: boolean;
  hovered: number | null;
}

/** A tab: its own store and its own window, over the shared storage. */
function openTab(storage: StateStorage) {
  const store = createStore<State>()(
    persist((): State => ({ place: 'nowhere', layer: true, hovered: null }), {
      name: 'prefs',
      storage: createJSONStorage(() => dedupedStorage(storage)),
      partialize: (s) => ({ place: s.place, layer: s.layer }),
    }),
  );
  const window = new EventTarget();
  syncAcrossTabs(store, window);
  /** What the browser does in every other tab after this one saves. */
  const notify = () => window.dispatchEvent(Object.assign(new Event('storage'), { key: 'prefs' }));
  return { store, notify };
}

const saved = (storage: StateStorage) => JSON.parse(storage.getItem('prefs') as string).state;

describe('dedupedStorage', () => {
  it('saves when the settings change, not on every update to the store', () => {
    const storage = sharedStorage();
    const { store } = openTab(storage);
    // On a first visit nothing is stored yet: the first update saves the defaults, once.
    store.setState({ hovered: -1 });
    const before = storage.writes;
    expect(before).toBe(1);
    for (let i = 0; i < 50; i++) store.setState({ hovered: i });
    expect(storage.writes).toBe(before);
    store.setState({ place: 'London' });
    expect(storage.writes).toBe(before + 1);
    expect(saved(storage).place).toBe('London');
  });
});

describe('syncAcrossTabs', () => {
  it('keeps a setting made in one tab when another tab is used afterwards', async () => {
    const storage = sharedStorage();
    const a = openTab(storage);
    const b = openTab(storage);

    a.store.setState({ place: 'London' });
    b.notify();
    await Promise.resolve();
    expect(b.store.getState().place).toBe('London');

    // The other tab hovers and switches a layer: the location stays.
    b.store.setState({ hovered: 7 });
    b.store.setState({ layer: false });
    expect(saved(storage)).toEqual({ place: 'London', layer: false });
  });

  it('ignores other keys', () => {
    const storage = sharedStorage();
    const a = openTab(storage);
    const b = openTab(storage);
    a.store.setState({ place: 'London' });
    // No event for "prefs": b still holds what it had.
    expect(b.store.getState().place).toBe('nowhere');
  });
});
