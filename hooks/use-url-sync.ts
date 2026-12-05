'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useApp } from '@/lib/store';

/**
 * Keeps ?sat=<NORAD id> in the address bar in step with the selection, so a
 * tracked satellite can be shared as a link, and sets the tab title.
 */
export function useUrlSync() {
  const status = useApp((s) => s.status);
  const selected = useApp((s) => s.selected);
  const satellites = useApp((s) => s.satellites);
  const restored = useRef(false);

  useEffect(() => {
    if (status !== 'ready' || restored.current) return;
    restored.current = true;
    const param = new URLSearchParams(window.location.search).get('sat');
    if (!param) return;
    const id = Number(param);
    if (!Number.isInteger(id) || !useApp.getState().selectByNorad(id)) {
      toast.error(`Satellite ${param} is not in the active catalog.`);
    }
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
