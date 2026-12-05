'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { clock, type ClockSnapshot } from '@/lib/clock';

const serverSnapshot: ClockSnapshot = { rate: 1, paused: false, live: true };

/** Rate / paused / live state of the simulation clock. */
export function useClockState(): ClockSnapshot {
  return useSyncExternalStore(clock.subscribe, clock.getSnapshot, () => serverSnapshot);
}

/**
 * Simulated and wall-clock time, re-read every `intervalMs` and whenever the
 * clock is changed. The UI does not need 60 fps updates, so panels poll
 * instead of re-rendering every frame.
 */
export function useSimClock(intervalMs = 250): { now: number; real: number } {
  const [time, setTime] = useState(() => ({ now: clock.now(), real: Date.now() }));

  useEffect(() => {
    const tick = () => setTime({ now: clock.now(), real: Date.now() });
    const id = setInterval(tick, intervalMs);
    const unsubscribe = clock.subscribe(tick);
    return () => {
      clearInterval(id);
      unsubscribe();
    };
  }, [intervalMs]);

  return time;
}

/** Simulated time, ms since the Unix epoch. See useSimClock. */
export function useSimTime(intervalMs = 250): number {
  return useSimClock(intervalMs).now;
}

/** Wall-clock time, re-read every `intervalMs`. */
export function useRealTime(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
