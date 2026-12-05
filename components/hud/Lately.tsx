'use client';

import { useMemo } from 'react';
import { useRealTime } from '@/hooks/use-clock';
import { useSatcat } from '@/hooks/use-satcat';
import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import { LAUNCH_SITES } from '@/lib/catalog/satcat';
import { formatDistance, inUnits } from '@/lib/format';
import { decaying, recentLaunches, type Launch } from '@/lib/lately';
import { HOUR_MS } from '@/lib/orbit/constants';
import { useApp } from '@/lib/store';

const ROW =
  'flex w-full items-baseline gap-2.5 border-b border-rule py-2 text-left text-sm transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-ring';

/** What has just gone up, and what is about to come down: both read from the elements already loaded. */
export function Lately() {
  const satellites = useApp((s) => s.satellites);
  const select = useApp((s) => s.select);
  const units = useApp((s) => s.units);
  const now = useRealTime(HOUR_MS);
  const launches = useMemo(() => recentLaunches(satellites), [satellites]);
  const falling = useMemo(() => decaying(satellites, now), [satellites, now]);

  return (
    <div className="space-y-6">
      <section aria-labelledby="launches-title">
        <h3 id="launches-title" className="border-b border-rule-2 pb-1.5 font-display text-section">
          Newest launches
        </h3>
        <ol>
          {launches.map((l) => (
            <LaunchRow key={l.id} launch={l} onSelect={() => select(l.members[0])} />
          ))}
        </ol>
      </section>

      <section aria-labelledby="falling-title">
        <h3 id="falling-title" className="border-b border-rule-2 pb-1.5 font-display text-section">
          Coming down
        </h3>
        <p className="mt-1.5 text-xs text-ink-3">
          Lowest first: below about {formatDistance(250, units)} the air drags an orbit down within weeks, and the object burns
          up.
        </p>
        {falling.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">Nothing in the catalog is that low just now.</p>
        ) : (
          <ol className="mt-1">
            {falling.map((d) => {
              const sat = satellites[d.index];
              return (
                <li key={d.index}>
                  <button type="button" className={ROW} onClick={() => select(d.index)}>
                    <span
                      className="size-2.5 shrink-0 translate-y-px"
                      style={{ background: CATEGORY_BY_ID.get(sat.category)?.color }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate">{sat.name}</span>
                    <span className="shrink-0 font-mono text-xs tabular-nums" title="Lowest point of the orbit">
                      {formatDistance(d.perigeeKm, units)}
                    </span>
                    <span
                      className="w-24 shrink-0 text-right font-mono text-xs tabular-nums text-wada-cinnamon"
                      title="How fast the orbit is shrinking, from the latest elements"
                    >
                      {inUnits(d.dropKmPerDay, units) < 0.1 ? '<0.1' : inUnits(d.dropKmPerDay, units).toFixed(1)} {units}/day
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

function LaunchRow({ launch, onSelect }: { launch: Launch; onSelect: () => void }) {
  const first = useApp((s) => s.satellites[launch.members[0]]);
  const details = useSatcat(first.noradId);
  const record = details.status === 'ready' ? details.record : null;
  const site = record ? (LAUNCH_SITES[record.launchSite] ?? record.launchSite) : null;
  const count = launch.members.length;

  return (
    <li>
      <button type="button" className={`${ROW} flex-col items-stretch gap-0.5`} onClick={onSelect}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate">{first.name}</span>
          <span className="shrink-0 font-mono text-xs text-ink-2">{record?.launchDate ?? launch.id}</span>
        </span>
        <span className="text-xs text-ink-3">
          {count > 1 ? `${count} objects in orbit` : 'One object in orbit'}
          {site && ` · from ${site}`}
          {record && ` · ${launch.id}`}
        </span>
      </button>
    </li>
  );
}
