'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSimClock } from '@/hooks/use-clock';
import { usePassZone } from '@/hooks/use-observer-zone';
import type { Satellite } from '@/lib/catalog/types';
import { clock } from '@/lib/clock';
import { formatDistance, formatInt, formatLocalDay, formatLocalTime } from '@/lib/format';
import { APPROACH_KM, approachCandidates, type Approach } from '@/lib/orbit/approaches';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/orbit/constants';
import { useApp } from '@/lib/store';
import type { ApproachesRequest, ApproachesResponse } from '@/lib/worker/protocol';

type State =
  | { status: 'idle' }
  | { status: 'running'; done: number; total: number }
  | { status: 'done'; approaches: Approach[]; start: number; searched: number }
  | { status: 'error'; message: string };

const SHOWN = 10;
/** A search this far from the clock's time no longer answers for it. */
const MOVED_MS = HOUR_MS;

/**
 * Other objects passing within APPROACH_KM of this one in the next day, from
 * the public elements. Run on request: for a satellite in a crowded shell it
 * takes a while.
 */
export function CloseApproaches({ sat }: { sat: Satellite }) {
  const units = useApp((s) => s.units);
  const satellites = useApp((s) => s.satellites);
  const select = useApp((s) => s.select);
  const { zone } = usePassZone();
  const { now } = useSimClock(5_000);
  const [state, setState] = useState<State>({ status: 'idle' });
  const worker = useRef<Worker | null>(null);

  // Leaving stops a search under way. (Each satellite gets its own instance: see the key where this is used.)
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );

  const search = () => {
    worker.current?.terminate();
    const others = approachCandidates(sat, satellites).map((s) => ({ index: s.index, omm: s.omm }));
    const start = Math.floor(clock.now() / MINUTE_MS) * MINUTE_MS;
    const w = new Worker(new URL('../../lib/worker/approaches.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    setState({ status: 'running', done: 0, total: others.length });
    w.onmessage = (e: MessageEvent<ApproachesResponse>) => {
      const msg = e.data;
      if (msg?.type === 'progress') setState({ status: 'running', done: msg.done, total: msg.total });
      else if (msg?.type === 'done') {
        setState({ status: 'done', approaches: msg.approaches, start, searched: others.length });
        w.terminate();
      } else if (msg?.type === 'error') {
        setState({ status: 'error', message: msg.message });
        w.terminate();
      }
    };
    w.onerror = (e) => {
      setState({ status: 'error', message: e.message || 'The search could not start.' });
      w.terminate();
    };
    w.postMessage({ target: sat.omm, others, start, durationMs: DAY_MS } satisfies ApproachesRequest);
  };

  return (
    <section className="mt-6" aria-labelledby="approaches-title">
      <h3 id="approaches-title" className="border-b border-rule-2 pb-1.5 font-display text-section">
        Close approaches
      </h3>
      <p className="mt-1.5 text-xs text-ink-3">
        Objects passing within {formatDistance(APPROACH_KM, units)} in the next 24 hours. Public elements are good to a kilometre
        or so at best, and worse days from their epoch: operators screen with far finer data.
      </p>

      {state.status === 'idle' && (
        <Button size="sm" variant="outline" className="mt-3 w-full" onClick={search}>
          Search the next 24 hours
        </Button>
      )}
      {state.status === 'running' && (
        <div className="mt-3 space-y-1.5" aria-live="polite">
          <div
            className="h-1 w-full overflow-hidden rounded-full bg-rule"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={state.total}
            aria-valuenow={state.done}
          >
            <div
              className="h-full bg-wada-cinnamon transition-[width]"
              style={{ width: `${state.total ? (100 * state.done) / state.total : 0}%` }}
            />
          </div>
          <p className="text-xs text-ink-3">
            Checking {formatInt(state.done)} of {formatInt(state.total)} objects at similar heights…
          </p>
        </div>
      )}
      {state.status === 'error' && <p className="mt-3 text-sm text-ink-2">The search failed: {state.message}</p>}
      {state.status === 'done' && (
        <div className="mt-2">
          <p className="text-xs text-ink-3" aria-live="polite">
            {state.approaches.length === 0
              ? `None of the ${formatInt(state.searched)} objects at similar heights comes that close.`
              : `${state.approaches.length} of ${formatInt(state.searched)} objects at similar heights, closest first.`}{' '}
            Searched from {formatLocalDay(state.start, zone)}, {formatLocalTime(state.start, false, zone)}.
          </p>
          {Math.abs(now - state.start) > MOVED_MS && (
            <p className="mt-1 text-xs text-wada-cinnamon">The clock has moved since: search again for the time shown.</p>
          )}
          <ol>
            {state.approaches.slice(0, SHOWN).map((a) => (
              <li key={a.index}>
                <button
                  type="button"
                  onClick={() => select(a.index)}
                  className="flex w-full items-baseline gap-2.5 border-b border-rule py-2 text-left text-sm transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="min-w-0 flex-1 truncate">{satellites[a.index]?.name}</span>
                  <span className="shrink-0 text-xs text-ink-3">
                    {formatLocalDay(a.time, zone)}, {formatLocalTime(a.time, false, zone)}
                  </span>
                  <span className="w-16 shrink-0 text-right font-mono text-xs tabular-nums text-wada-cinnamon">
                    {formatDistance(a.distanceKm, units, 1)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <Button size="sm" variant="ghost" className="mt-2 text-xs text-ink-3" onClick={search}>
            Search again from {Math.abs(now - state.start) > MOVED_MS ? formatLocalTime(now, false, zone) : 'now'}
          </Button>
        </div>
      )}
    </section>
  );
}
