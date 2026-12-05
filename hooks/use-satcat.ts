'use client';

import { useEffect, useState } from 'react';
import type { SatcatRecord } from '@/lib/catalog/satcat';

export type SatcatState =
  { status: 'loading' } | { status: 'ready'; record: SatcatRecord } | { status: 'missing' } | { status: 'error' };

/** Answers for this session. Failures are kept apart so that reopening a satellite tries again. */
const answers = new Map<number, SatcatState>();
const failed = new Set<number>();

/** SATCAT details for a catalog number, fetched once per session. */
export function useSatcat(noradId: number): SatcatState {
  const [, rerender] = useState(0);

  useEffect(() => {
    if (answers.has(noradId)) return;
    failed.delete(noradId);
    const controller = new AbortController();
    fetch(`/api/satcat/${noradId}`, { signal: controller.signal })
      .then(async (res): Promise<SatcatState> => {
        if (res.status === 404) return { status: 'missing' };
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return { status: 'ready', record: (await res.json()) as SatcatRecord };
      })
      .then((s) => answers.set(noradId, s))
      .catch((err: Error) => {
        if (err.name !== 'AbortError') failed.add(noradId);
      })
      .finally(() => {
        if (!controller.signal.aborted) rerender((n) => n + 1);
      });
    return () => controller.abort();
  }, [noradId]);

  return answers.get(noradId) ?? (failed.has(noradId) ? { status: 'error' } : { status: 'loading' });
}
