'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { clock } from '@/lib/clock';
import { formatLat, formatLocalDay, formatLocalTime, formatLon } from '@/lib/format';
import { readSharedView, samePlace, withoutSharedMoment } from '@/lib/share-link';
import { useApp } from '@/lib/store';

const REJECTED_NAMES = { sat: 'the satellite', t: 'the time', location: 'the location' } as const;

/**
 * Keeps ?sat=<NORAD id> in the address bar in step with the selection, so a
 * tracked satellite can be shared as a link, and sets the tab title.
 *
 * A shared link may also carry a moment (t) and a place (lat, lon). The
 * moment is applied once and dropped from the address, so a reload later
 * shows the present. The place is offered, never imposed: the reader's own
 * saved location is theirs to replace.
 */
export function useUrlSync() {
  const status = useApp((s) => s.status);
  const selected = useApp((s) => s.selected);
  const satellites = useApp((s) => s.satellites);
  const restored = useRef(false);

  useEffect(() => {
    if (status !== 'ready' || restored.current) return;
    restored.current = true;
    const view = readSharedView(window.location.search, Date.now());
    const { selectByNorad, observer, setObserver } = useApp.getState();

    if (view.sat !== undefined && !selectByNorad(view.sat)) {
      toast.error(`Satellite ${view.sat} is not in the active catalog.`);
    }
    if (view.time !== undefined) {
      clock.setTime(view.time);
      toast(`Showing ${formatLocalDay(view.time)} at ${formatLocalTime(view.time)}`, {
        description: 'The moment in the link. Back to now (L) returns to the present.',
      });
    }
    const place = view.observer;
    if (place && !samePlace(observer, place)) {
      toast(`The link is for ${formatLat(place.latDeg)} ${formatLon(place.lonDeg)}`, {
        description: observer ? 'Passes here are for your own location.' : 'Passes need a location to be predicted.',
        duration: 20_000,
        action: { label: 'Use it', onClick: () => setObserver(place) },
      });
    }
    if (view.rejected.length) {
      toast.error('Part of this link could not be used', {
        description: `${view.rejected.map((r) => REJECTED_NAMES[r]).join(', ')}: malformed, or too far from today.`,
      });
    }
    window.history.replaceState(null, '', withoutSharedMoment(window.location.href));
  }, [status]);

  useEffect(() => {
    if (!restored.current) return;
    const sat = selected === null ? null : satellites[selected];
    const url = new URL(window.location.href);
    if (sat) url.searchParams.set('sat', String(sat.noradId));
    else url.searchParams.delete('sat');
    window.history.replaceState(null, '', url);
    document.title = sat ? `${sat.name} · Ephemeris` : 'Ephemeris · Live satellite tracker';
  }, [selected, satellites]);
}
