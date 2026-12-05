'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { alertKey, toggleAlert, type PassAlert } from '@/lib/alerts';
import type { CatalogResponse, Satellite } from '@/lib/catalog/types';
import { decodeCatalog } from '@/lib/catalog/wire';
import { isLowPowerDevice } from '@/lib/device';
import { orbitOf } from '@/lib/filters';
import { defaultUnits, type Units } from '@/lib/format';
import type { SkyGlow } from '@/lib/night-plan';
import { dedupedStorage, syncAcrossTabs } from '@/lib/prefs-storage';
import type { OrbitClass } from '@/lib/orbit/elements';
import type { Observer } from '@/lib/orbit/propagate';
import { withPlace, type SavedPlace } from '@/lib/saved-places';

/** A pass opened on a satellite's page, drawn on the globe as the stretch of ground the satellite crosses in it. */
export interface ShownPass {
  /** Index of the satellite, into the catalog. */
  index: number;
  rise: number;
  set: number;
  /** The naked-eye part, if any. */
  visibleFrom?: number;
  visibleUntil?: number;
}

export interface Layers {
  orbit: boolean;
  groundTrack: boolean;
  footprint: boolean;
}

interface AppState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  satellites: Satellite[];
  byNorad: Map<number, number>;
  categoryCounts: Record<string, number>;
  /** Orbit band of each satellite, by index. */
  orbits: OrbitClass[];
  orbitCounts: Partial<Record<OrbitClass, number>>;
  fetchedAt: string | null;
  failedGroups: string[];

  hiddenCategories: string[];
  hiddenOrbits: OrbitClass[];
  selected: number | null;
  hovered: number | null;
  follow: boolean;
  layers: Layers;
  observer: Observer | null;
  /** IANA time zone at the observer, once looked up. Pass times are shown in it. */
  observerZone: string | null;
  /** Bloom, anti-aliasing and vignette. Off by default on phones and low-core machines. */
  cinematic: boolean;
  /** Passes to be alerted to, a few minutes ahead. */
  alerts: PassAlert[];
  /** Ask for the cloud forecast for Tonight's passes. Off until turned on: it sends the (rounded) location out. */
  cloudForecast: boolean;
  /** Starred satellites, by NORAD number (indexes change when the catalog is refreshed). */
  favourites: number[];
  /** Distances and speeds in kilometres or miles. */
  units: Units;
  /** Locations kept by name, newest first. */
  savedPlaces: SavedPlace[];
  /** How lit the reader's sky is: Tonight leaves out passes too faint to see through it. */
  skyGlow: SkyGlow;
  /** The pass opened on the selected satellite's page, if any. */
  shownPass: ShownPass | null;

  searchOpen: boolean;
  locationOpen: boolean;
  /** The phone held up to the sky: satellites and planets where they are. */
  skyViewOpen: boolean;

  loadCatalog: () => Promise<void>;
  select: (index: number | null) => void;
  selectByNorad: (noradId: number) => boolean;
  setHovered: (index: number | null) => void;
  toggleCategory: (id: string) => void;
  setHiddenCategories: (ids: string[]) => void;
  toggleOrbit: (id: OrbitClass) => void;
  setHiddenOrbits: (ids: OrbitClass[]) => void;
  /** Clear every filter: all categories, all orbits. */
  showAll: () => void;
  setFollow: (follow: boolean) => void;
  setLayer: (layer: keyof Layers, on: boolean) => void;
  setObserver: (observer: Observer | null) => void;
  setObserverZone: (zone: string | null) => void;
  savePlace: (place: SavedPlace) => void;
  forgetPlace: (name: string) => void;
  setCinematic: (on: boolean) => void;
  /** Set an alert for a pass, or clear it if set. */
  toggleAlert: (alert: PassAlert) => void;
  /** Clear the alerts with these keys (alertKey). */
  removeAlerts: (keys: string[]) => void;
  setCloudForecast: (on: boolean) => void;
  /** Star a satellite, or unstar it if starred. */
  toggleFavourite: (noradId: number) => void;
  setUnits: (units: Units) => void;
  setSkyGlow: (glow: SkyGlow) => void;
  setShownPass: (pass: ShownPass | null) => void;
  setSearchOpen: (open: boolean) => void;
  setLocationOpen: (open: boolean) => void;
  setSkyViewOpen: (open: boolean) => void;
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      status: 'loading',
      error: null,
      satellites: [],
      byNorad: new Map(),
      categoryCounts: {},
      orbits: [],
      orbitCounts: {},
      fetchedAt: null,
      failedGroups: [],

      hiddenCategories: [],
      hiddenOrbits: [],
      selected: null,
      hovered: null,
      follow: false,
      layers: { orbit: true, groundTrack: true, footprint: true },
      observer: null,
      observerZone: null,
      cinematic: defaultCinematic(),
      alerts: [],
      cloudForecast: false,
      favourites: [],
      savedPlaces: [],
      skyGlow: 'dark',
      units: typeof navigator === 'undefined' ? 'km' : defaultUnits(navigator.language),
      shownPass: null,

      searchOpen: false,
      locationOpen: false,
      skyViewOpen: false,

      loadCatalog: async () => {
        set({ status: 'loading', error: null });
        try {
          const res = await fetch('/api/tle');
          const body = await res.json();
          if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
          const catalog = body as CatalogResponse;

          const satellites = decodeCatalog(catalog);
          const categoryCounts: Record<string, number> = {};
          for (const s of satellites) categoryCounts[s.category] = (categoryCounts[s.category] ?? 0) + 1;
          const orbits = satellites.map(orbitOf);
          const orbitCounts: Partial<Record<OrbitClass, number>> = {};
          for (const o of orbits) orbitCounts[o] = (orbitCounts[o] ?? 0) + 1;

          set({
            status: 'ready',
            satellites,
            byNorad: new Map(satellites.map((s) => [s.noradId, s.index])),
            categoryCounts,
            orbits,
            orbitCounts,
            fetchedAt: catalog.fetchedAt,
            failedGroups: catalog.failedGroups,
          });
        } catch (err) {
          set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
        }
      },

      select: (index) =>
        set({
          selected: index,
          follow: index === null ? false : get().follow,
          shownPass: index === get().shownPass?.index ? get().shownPass : null,
        }),

      selectByNorad: (noradId) => {
        const index = get().byNorad.get(noradId);
        if (index === undefined) return false;
        get().select(index);
        return true;
      },

      setHovered: (index) => {
        if (get().hovered !== index) set({ hovered: index });
      },

      toggleCategory: (id) =>
        set((s) => ({
          hiddenCategories: s.hiddenCategories.includes(id)
            ? s.hiddenCategories.filter((c) => c !== id)
            : [...s.hiddenCategories, id],
        })),

      setHiddenCategories: (ids) => set({ hiddenCategories: ids }),
      toggleOrbit: (id) =>
        set((s) => ({
          hiddenOrbits: s.hiddenOrbits.includes(id) ? s.hiddenOrbits.filter((o) => o !== id) : [...s.hiddenOrbits, id],
        })),
      setHiddenOrbits: (ids) => set({ hiddenOrbits: ids }),
      showAll: () => set({ hiddenCategories: [], hiddenOrbits: [] }),
      setFollow: (follow) => set({ follow }),
      setLayer: (layer, on) => set((s) => ({ layers: { ...s.layers, [layer]: on } })),
      setObserver: (observer) => set({ observer, observerZone: null }),
      setObserverZone: (observerZone) => set({ observerZone }),
      savePlace: (place) => set((s) => ({ savedPlaces: withPlace(s.savedPlaces, place) })),
      forgetPlace: (name) => set((s) => ({ savedPlaces: s.savedPlaces.filter((p) => p.name !== name) })),
      setCinematic: (cinematic) => set({ cinematic }),
      toggleAlert: (alert) => set((s) => ({ alerts: toggleAlert(s.alerts, alert) })),
      removeAlerts: (keys) => set((s) => ({ alerts: s.alerts.filter((a) => !keys.includes(alertKey(a))) })),
      setCloudForecast: (cloudForecast) => set({ cloudForecast }),
      toggleFavourite: (noradId) =>
        set((s) => ({
          favourites: s.favourites.includes(noradId) ? s.favourites.filter((id) => id !== noradId) : [...s.favourites, noradId],
        })),
      setUnits: (units) => set({ units }),
      setSkyGlow: (skyGlow) => set({ skyGlow }),
      setShownPass: (shownPass) => set({ shownPass }),
      setSearchOpen: (searchOpen) => set({ searchOpen }),
      setLocationOpen: (locationOpen) => set({ locationOpen }),
      setSkyViewOpen: (skyViewOpen) => set({ skyViewOpen }),
    }),
    {
      name: 'ephemeris-prefs',
      version: 1,
      storage: createJSONStorage(() => dedupedStorage(localStorage)),
      partialize: (s) => ({
        hiddenCategories: s.hiddenCategories,
        hiddenOrbits: s.hiddenOrbits,
        layers: s.layers,
        observer: s.observer,
        observerZone: s.observerZone,
        cinematic: s.cinematic,
        alerts: s.alerts,
        cloudForecast: s.cloudForecast,
        favourites: s.favourites,
        units: s.units,
        savedPlaces: s.savedPlaces,
        skyGlow: s.skyGlow,
      }),
    },
  ),
);

if (typeof window !== 'undefined') syncAcrossTabs(useApp);

function defaultCinematic(): boolean {
  return typeof window !== 'undefined' && !isLowPowerDevice();
}

/** The selected satellite, or null. */
export function useSelectedSatellite(): Satellite | null {
  return useApp((s) => (s.selected === null ? null : (s.satellites[s.selected] ?? null)));
}
