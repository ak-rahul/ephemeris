'use client';

import { useEffect, useState } from 'react';
import { forecastPlace, type CloudForecast } from '@/lib/clouds';
import type { Observer } from '@/lib/orbit/propagate';

export type CloudsState = { status: 'off' | 'loading' | 'error' } | { status: 'ready'; forecast: CloudForecast };

/** Forecasts fetched this session, by rounded place, with when they were fetched. */
const kept = new Map<string, { at: number; forecast: CloudForecast }>();
const KEEP_MS = 30 * 60_000;

/** Hourly cloud cover at the observer, when `on`. Fetched through this app's own /api/clouds. */
export function useClouds(observer: Observer | null, on: boolean): CloudsState {
  const place = observer ? forecastPlace(observer.latDeg, observer.lonDeg) : null;
  const key = place ? `${place.lat},${place.lon}` : null;
  const [state, setState] = useState<{ key: string; state: CloudsState } | null>(null);

  useEffect(() => {
    if (!on || !place || !key) return;
    const hit = kept.get(key);
    if (hit && Date.now() - hit.at < KEEP_MS) return;
    const controller = new AbortController();
    fetch(`/api/clouds?lat=${place.lat}&lon=${place.lon}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const forecast = (await res.json()) as CloudForecast;
        kept.set(key, { at: Date.now(), forecast });
        setState({ key, state: { status: 'ready', forecast } });
      })
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setState({ key, state: { status: 'error' } });
      });
    return () => controller.abort();
    // place is derived from key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key]);

  if (!on || !key) return { status: 'off' };
  const hit = kept.get(key);
  if (hit) return { status: 'ready', forecast: hit.forecast };
  return state?.key === key ? state.state : { status: 'loading' };
}
