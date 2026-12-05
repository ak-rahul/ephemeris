'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CATEGORIES, CATEGORY_BY_ID } from '@/lib/catalog/groups';
import { clock } from '@/lib/clock';
import { compass, formatInt, formatLat, formatLon } from '@/lib/format';
import { satellitesOverhead, type Overhead } from '@/lib/overhead';
import { useApp } from '@/lib/store';
import { getSwarm } from '@/lib/swarm';
import { cn } from '@/lib/utils';
import { Lately } from './Lately';
import { Tonight } from './Tonight';

const LIST_LIMIT = 100;

type PageTab = 'overhead' | 'tonight' | 'lately';
/** The tab last open, kept while a satellite's page is shown in its place. */
let lastTab: PageTab = 'overhead';

/** The page when nothing is selected: what is above you now, or, until you say where you are, the catalogue. */
export function OverheadNow() {
  const observer = useApp((s) => s.observer);
  const satellites = useApp((s) => s.satellites);
  const hidden = useApp((s) => s.hiddenCategories);
  const hiddenOrbits = useApp((s) => s.hiddenOrbits);
  const select = useApp((s) => s.select);
  const setLocationOpen = useApp((s) => s.setLocationOpen);
  const [above, setAbove] = useState<Overhead[] | null>(null);
  const [tab, setTab] = useState<PageTab>(lastTab);

  useEffect(() => {
    if (!observer) return;
    const update = () => {
      const swarm = getSwarm();
      if (!swarm) return;
      try {
        // The globe advances the swarm every frame; without it (no WebGL) keep it current from here.
        const now = clock.now();
        if (Math.abs(now - swarm.time) > 2000) swarm.update(now);
        // Positions are for swarm.time, so the Earth's rotation must be taken at that instant too.
        if (swarm.time) setAbove(satellitesOverhead(swarm, observer, swarm.time));
      } catch (err) {
        // A bad sample skips one refresh; the next one, 1.5 s later, tries again.
        console.warn('Could not update the overhead list', err);
      }
    };
    update();
    const id = setInterval(update, 1500);
    return () => clearInterval(id);
  }, [observer, hidden, hiddenOrbits]);

  if (!observer) {
    return (
      <section className="px-4 pb-6 pt-3 lg:px-6 lg:pt-5" aria-labelledby="overhead-title">
        <h2 id="overhead-title" className="font-display text-display-s tracking-(--tracking-display) lg:text-display">
          Overhead now
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Say where you are and this page lists every satellite above your horizon, and when the next ones pass.
        </p>
        <Button className="mt-4 w-full" onClick={() => setLocationOpen(true)}>
          Set your location
        </Button>
        <Catalogue />
        <div className="mt-8">
          <Lately />
        </div>
      </section>
    );
  }

  return (
    <section className="px-4 pb-6 pt-3 lg:px-6 lg:pt-5" aria-label="Your sky">
      <Tabs value={tab} onValueChange={(v) => setTab((lastTab = v as PageTab))} className="gap-0">
        <TabsList
          variant="line"
          className="w-full flex-wrap justify-start gap-x-6 gap-y-1 border-b border-rule px-0 pb-1.5 group-data-[orientation=horizontal]/tabs:h-auto"
        >
          <TabsTrigger
            value="overhead"
            className="flex-none px-0 font-display text-display-s font-normal tracking-(--tracking-display)"
          >
            Overhead now
          </TabsTrigger>
          <TabsTrigger
            value="tonight"
            className="flex-none px-0 font-display text-display-s font-normal tracking-(--tracking-display)"
          >
            Tonight
          </TabsTrigger>
          <TabsTrigger
            value="lately"
            className="flex-none px-0 font-display text-display-s font-normal tracking-(--tracking-display)"
          >
            Lately
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overhead">
          <p className="mt-2 text-sm text-ink-2" aria-live="polite">
            {above ? (
              <>
                <span className="font-mono tabular-nums text-ink">{formatInt(above.length)}</span> satellites more than 10° above
                the horizon at{' '}
                <span className="font-mono text-xs tabular-nums">
                  {formatLat(observer.latDeg, 1)}, {formatLon(observer.lonDeg, 1)}
                </span>
              </>
            ) : (
              'Calculating…'
            )}
          </p>

          {above &&
            (above.length === 0 ? (
              <p className="mt-6 text-sm text-ink-2">Nothing the globe is showing is above you right now.</p>
            ) : (
              <>
                <table className="mt-4 w-full text-sm">
                  <thead className="text-xs text-ink-3">
                    <tr className="border-b border-rule-2">
                      <th scope="col" className="pb-1.5 text-left font-normal">
                        Satellite
                      </th>
                      <th scope="col" className="w-20 pb-1.5 text-right font-normal">
                        Elevation
                      </th>
                      <th scope="col" className="w-14 pb-1.5 text-right font-normal">
                        Bearing
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {above.slice(0, LIST_LIMIT).map((o) => {
                      const sat = satellites[o.index];
                      if (!sat) return null;
                      const category = CATEGORY_BY_ID.get(sat.category);
                      return (
                        <tr
                          key={o.index}
                          className="cursor-pointer border-b border-rule transition-colors hover:bg-paper-2 focus-within:bg-paper-2"
                          onClick={() => select(o.index)}
                        >
                          <td className="max-w-0 py-0">
                            {/* The button carries the keyboard path; the row is only a larger target for the pointer. */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                select(o.index);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-sm py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              <span className="size-2.5 shrink-0" style={{ background: category?.color }} aria-hidden />
                              <span className="truncate">{sat.name}</span>
                            </button>
                          </td>
                          <td className="text-right font-mono text-xs tabular-nums">{o.elevationDeg.toFixed(0)}°</td>
                          <td className="text-right font-mono text-xs text-ink-2">{compass(o.azimuthDeg)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {above.length > LIST_LIMIT && (
                  <p className="mt-3 text-xs text-ink-3">
                    The {LIST_LIMIT} highest of {formatInt(above.length)}. Narrow it down under Layers.
                  </p>
                )}
              </>
            ))}
        </TabsContent>
        <TabsContent value="tonight" className="mt-3">
          <Tonight />
        </TabsContent>
        <TabsContent value="lately" className="mt-4">
          <Lately />
        </TabsContent>
      </Tabs>
    </section>
  );
}

/** What the colours on the globe mean, and how many of each are in orbit: the page's index until a location is set. */
function Catalogue() {
  const counts = useApp((s) => s.categoryCounts);
  const hidden = useApp((s) => s.hiddenCategories);
  const present = CATEGORIES.filter((c) => counts[c.id]);
  if (!present.length) return null;
  return (
    <section className="mt-8" aria-labelledby="catalogue-title">
      <h3 id="catalogue-title" className="border-b border-rule-2 pb-1.5 font-display text-section">
        The catalogue
      </h3>
      <dl>
        {present.map((c) => (
          <div
            key={c.id}
            className={cn('flex items-baseline border-b border-rule py-1.5 text-sm', hidden.includes(c.id) && 'text-ink-3')}
            title={hidden.includes(c.id) ? `${c.description}. Hidden under Layers.` : c.description}
          >
            <dt className="flex items-center gap-2.5">
              <span
                className={cn('size-2.5 shrink-0 translate-y-px', hidden.includes(c.id) && 'opacity-40')}
                style={{ background: c.color }}
                aria-hidden
              />
              {c.label}
            </dt>
            <dd className="flex flex-1 items-baseline">
              <span aria-hidden className="leader" />
              <span className="font-mono text-xs tabular-nums text-ink-2">{formatInt(counts[c.id])}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
