'use client';

import { useEffect } from 'react';
import { useRealTime } from '@/hooks/use-clock';
import { useApp } from '@/lib/store';
import { displayZone, zoneAbbreviation, zoneAt } from '@/lib/time-zone';

/** Look up the time zone at the observer whenever it is set (or was saved before zones were kept). */
export function useObserverZoneLookup() {
  const observer = useApp((s) => s.observer);
  const zone = useApp((s) => s.observerZone);
  const setZone = useApp((s) => s.setObserverZone);

  useEffect(() => {
    if (!observer || zone) return;
    let cancelled = false;
    zoneAt(observer).then((z) => {
      if (!cancelled && useApp.getState().observer === observer) setZone(z);
    });
    return () => {
      cancelled = true;
    };
  }, [observer, zone, setZone]);
}

export interface PassZone {
  /** The zone to format pass times in; undefined means the browser's own. */
  zone: string | undefined;
  /** "Times in GMT" when that differs from this browser's clock, else null. */
  note: string | null;
}

/**
 * Pass times belong to the place they are seen from: with the location in
 * London and this browser in India, a pass at 21:40 in London is listed as
 * 21:40, marked GMT, not as 03:10 the next morning.
 */
export function usePassZone(): PassZone {
  const observerZone = useApp((s) => s.observerZone);
  // Re-read each hour, so a daylight-saving change on either side is picked up.
  const now = useRealTime(60 * 60_000);
  const zone = displayZone(observerZone, now);
  return { zone, note: zone ? `times in ${zoneAbbreviation(zone, now)}` : null };
}
