'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Satellite } from '@/lib/catalog/types';
import { clock } from '@/lib/clock';
import { MINUTE_MS } from '@/lib/orbit/constants';
import { standardMagnitude } from '@/lib/orbit/magnitude';
import type { Observer } from '@/lib/orbit/propagate';
import {
  isLandmark,
  isNakedEyeCandidate,
  LANDMARK_LOOKAHEAD_MS,
  orderSightings,
  SIGHTING_WINDOW_MS,
  type Sighting,
} from '@/lib/tonight';
import { starlinkTrains } from '@/lib/trains';
import type { SightingsRequest, SightingsResponse } from '@/lib/worker/protocol';

export interface SightingsState {
  sightings: Sighting[];
  done: boolean;
  /** Set if the worker could not run. */
  error: string | null;
}

const IDLE: SightingsState = { sightings: [], done: false, error: null };

/** A result kept across remounts (selecting a satellite swaps the page), so coming back does not recalculate. */
let kept: { satellites: Satellite[]; observer: Observer; start: number; state: SightingsState } | null = null;
/** How long a kept result is still offered as current. */
const KEEP_MS = 15 * MINUTE_MS;

/** Where a new sightings list should start: the kept one's start if it is recent and for this observer, else now. */
export function sightingsStart(observer: Observer | null): number {
  const now = clock.now();
  if (kept && kept.observer === observer && kept.state.done && Math.abs(now - kept.start) < KEEP_MS) return kept.start;
  return Math.floor(now / MINUTE_MS) * MINUTE_MS;
}

function keptFor(satellites: Satellite[], observer: Observer | null, start: number): SightingsState | null {
  return kept && kept.satellites === satellites && kept.observer === observer && kept.start === start ? kept.state : null;
}

/**
 * Naked-eye passes of the brightest satellites over the observer, for a day
 * from `start` (five days for the landmarks). Computed in a worker.
 */
export function useSightings(satellites: Satellite[], observer: Observer | null, start: number): SightingsState {
  const candidates = useMemo(() => {
    // A Starlink train is followed through the satellite in its middle; the rest fly the same path minutes either side.
    const leads = new Set(starlinkTrains(satellites, start).map((t) => t.lead));
    return (
      satellites
        .filter((s) => isNakedEyeCandidate(s) || leads.has(s.index))
        // Stations and Hubble first: they are what most people look for, so they arrive in the first batch.
        .sort((a, b) => Number(isLandmark(b)) - Number(isLandmark(a)))
        .map((s) => ({
          index: s.index,
          omm: s.omm,
          durationMs: isLandmark(s) ? LANDMARK_LOOKAHEAD_MS : SIGHTING_WINDOW_MS,
          standardMag: standardMagnitude(s.noradId),
        }))
    );
  }, [satellites, start]);
  // Each result is tagged with the inputs it answers, so a stale one is never shown for new inputs.
  const [result, setResult] = useState<{ for: object; state: SightingsState } | null>(null);
  const inputs = useMemo(() => ({ satellites, observer, start }), [satellites, observer, start]);
  const hit = keptFor(satellites, observer, start);

  useEffect(() => {
    if (!observer || candidates.length === 0 || keptFor(satellites, observer, start)?.done) return;
    const worker = new Worker(new URL('../lib/worker/sightings.worker.ts', import.meta.url), { type: 'module' });
    let found: Sighting[] = [];

    worker.onmessage = (e: MessageEvent<SightingsResponse>) => {
      // Only answers of this worker's own shape; anything else must not reach the list.
      if (!Array.isArray(e.data?.sightings)) return;
      found = found.concat(e.data.sightings);
      const state = { sightings: orderSightings(found), done: e.data.done, error: null };
      setResult({ for: inputs, state });
      if (e.data.done) {
        kept = { satellites, observer, start, state };
        worker.terminate();
      }
    };
    worker.onerror = (e) => {
      const error = e.message || 'The pass calculator failed to start.';
      setResult({ for: inputs, state: { sightings: orderSightings(found), done: true, error } });
      worker.terminate();
    };
    worker.postMessage({ observer, start, candidates } satisfies SightingsRequest);
    return () => worker.terminate();
  }, [candidates, inputs, satellites, observer, start]);

  if (!observer) return IDLE;
  if (hit?.done) return hit;
  return result?.for === inputs ? result.state : IDLE;
}
