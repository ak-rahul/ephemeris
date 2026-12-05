'use client';

import { Check, Copy, ExternalLink, Eye, ScanEye, Star, TriangleAlert, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useRealTime, useSimTime } from '@/hooks/use-clock';
import { usePassZone } from '@/hooks/use-observer-zone';
import { useSatcat } from '@/hooks/use-satcat';
import { useTracked, type Tracked } from '@/hooks/use-satrec';
import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import { LAUNCH_SITES, OBJECT_TYPES, OPS_STATUS, OWNERS, sizeFromRcs } from '@/lib/catalog/satcat';
import {
  compass,
  formatDistance,
  formatDuration,
  formatInt,
  formatLat,
  formatLocalDay,
  formatLocalTime,
  formatLon,
  formatRelative,
  formatShortDistance,
  formatUtc,
  inUnits,
  speedParts,
} from '@/lib/format';
import { DAY_MS, HOUR_MS } from '@/lib/orbit/constants';
import type { OrbitClass } from '@/lib/orbit/elements';
import { nextSighting, predictPasses } from '@/lib/orbit/passes';
import { lookAnglesAt, telemetryAt } from '@/lib/orbit/propagate';
import { ommEpochMs, ommToTle } from '@/lib/orbit/omm';
import { useApp, useSelectedSatellite } from '@/lib/store';
import { cn } from '@/lib/utils';
import { CloseApproaches } from './CloseApproaches';
import { PassList } from './PassList';
import { ShareButton } from './ShareButton';
import { Figure, Stat, StatGrid } from './Stat';

/** Element sets older than this give position errors of tens of km or more. */
const STALE_DAYS = 14;

export function SatellitePanel() {
  const sat = useSelectedSatellite();
  const tracked = useTracked(sat);
  const select = useApp((s) => s.select);
  const follow = useApp((s) => s.follow);
  const setFollow = useApp((s) => s.setFollow);
  const starred = useApp((s) => sat !== null && s.favourites.includes(sat.noradId));
  const toggleFavourite = useApp((s) => s.toggleFavourite);

  if (!sat) return null;
  const category = CATEGORY_BY_ID.get(sat.category);

  return (
    <section className="flex flex-col" aria-labelledby="inspector-name">
      <header className="border-b border-rule px-4 pb-4 pt-3 lg:px-6 lg:pt-5">
        <div className="flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
            {/* A printed chip of the satellite's colour on the globe. */}
            <span className="size-3 shrink-0" style={{ background: category?.color }} aria-hidden />
            <span className="truncate">{category?.label}</span>
          </p>
          <div className="-mr-2 flex shrink-0 gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Toggle
                  size="sm"
                  pressed={starred}
                  onPressedChange={() => toggleFavourite(sat.noradId)}
                  aria-label="Star"
                  className="data-[state=on]:text-wada-naples"
                >
                  <Star className={cn(starred && 'fill-current')} />
                </Toggle>
              </TooltipTrigger>
              <TooltipContent>{starred ? 'Starred: first in Find, its passes in Tonight (S)' : 'Star it (S)'}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Toggle size="sm" pressed={follow} onPressedChange={setFollow} aria-label="Close-up view">
                  <ScanEye />
                </Toggle>
              </TooltipTrigger>
              <TooltipContent>Close-up view (F)</TooltipContent>
            </Tooltip>
            <ShareButton sat={sat} />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => select(null)} aria-label="Close">
                  <X />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Close (Esc)</TooltipContent>
            </Tooltip>
          </div>
        </div>
        <h2
          id="inspector-name"
          className="mt-2 font-display text-display-s tracking-(--tracking-display) [overflow-wrap:anywhere] lg:text-display"
        >
          {sat.name}
        </h2>
        <p className="mt-2 text-sm text-ink-3">
          NORAD <span className="font-mono tabular-nums text-ink-2">{sat.noradId}</span>
          {tracked && <>, {ORBIT_NAMES[tracked.elements.orbitClass]}</>}
        </p>
        {tracked && <NextSighting tracked={tracked} />}
      </header>

      {!tracked ? (
        <p className="px-4 py-4 text-sm text-ink-2 lg:px-6">
          This element set cannot be propagated (the satellite may have decayed).
        </p>
      ) : (
        <>
          <Readout tracked={tracked} />
          <div className="border-b border-rule px-4 pb-4 lg:px-6">
            <Button variant={follow ? 'secondary' : 'default'} className="w-full" onClick={() => setFollow(!follow)}>
              <ScanEye />
              {follow ? 'Back to the globe' : 'Fly to close-up view'}
            </Button>
            {follow && (
              <p className="mt-2 text-center text-xs text-ink-3">
                Model enlarged about 300×. At true size it would be far smaller than a pixel.
              </p>
            )}
          </div>
          <Tabs defaultValue="live" className="gap-0 px-4 pb-6 pt-2 lg:px-6">
            <TabsList variant="line" className="w-full justify-start gap-5 border-b border-rule px-0">
              <TabsTrigger value="live" className="flex-none px-0 font-display text-lg font-normal">
                Now
              </TabsTrigger>
              <TabsTrigger value="passes" className="flex-none px-0 font-display text-lg font-normal">
                Passes
              </TabsTrigger>
              <TabsTrigger value="orbit" className="flex-none px-0 font-display text-lg font-normal">
                Orbit
              </TabsTrigger>
              <TabsTrigger value="data" className="flex-none px-0 font-display text-lg font-normal">
                Data
              </TabsTrigger>
            </TabsList>
            <div className="mt-4">
              <TabsContent value="live">
                <LiveTab tracked={tracked} />
              </TabsContent>
              <TabsContent value="passes">
                <PassList tracked={tracked} />
              </TabsContent>
              <TabsContent value="orbit">
                <OrbitTab tracked={tracked} />
              </TabsContent>
              <TabsContent value="data">
                <DataTab tracked={tracked} />
              </TabsContent>
            </div>
          </Tabs>
        </>
      )}
    </section>
  );
}

const ORBIT_NAMES: Record<OrbitClass, string> = {
  LEO: 'low Earth orbit',
  MEO: 'medium Earth orbit',
  GEO: 'geostationary orbit',
  HEO: 'highly elliptical orbit',
};

/** How far ahead the header looks for a sighting, and how often (in simulated time) it looks again. */
const SIGHTING_DAYS = 3;
const SIGHTING_STEP_MS = 6 * HOUR_MS;

/**
 * When the satellite can next be seen by eye from the observer, so the
 * answer most people want needs no tab. Only for low orbits: higher ones are
 * rarely bright enough, and their passes are on the Passes tab.
 */
function NextSighting({ tracked }: { tracked: Tracked }) {
  const observer = useApp((s) => s.observer);
  const now = useSimTime(1000);
  const { zone } = usePassZone();
  const low = tracked.elements.orbitClass === 'LEO';
  // Fixed for six hours at a time, with the window stretched to match, so it always reaches three days ahead.
  const start = Math.floor(now / SIGHTING_STEP_MS) * SIGHTING_STEP_MS;
  const passes = useMemo(
    () =>
      observer && low
        ? predictPasses(tracked.satrec, observer, start, SIGHTING_DAYS * DAY_MS + SIGHTING_STEP_MS, { maxPasses: 80 })
        : null,
    [tracked, observer, low, start],
  );
  if (!passes) return null;

  const next = nextSighting(passes, now);
  if (!next) {
    return <p className="mt-1 text-sm text-ink-3">Not visible from you by eye in the next {SIGHTING_DAYS} days</p>;
  }
  const from = next.visibleFrom ?? next.rise.time;
  const when =
    from <= now ? 'now' : `${formatRelative(from, now)} (${formatLocalDay(from, zone)}, ${formatLocalTime(from, false, zone)})`;
  return (
    <p className="mt-1 flex items-start gap-1.5 text-sm text-wada-green">
      <Eye className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        Visible from you {when}, up to {next.peak.elevationDeg.toFixed(0)}° {compass(next.peak.azimuthDeg)}
      </span>
    </p>
  );
}

/** Altitude and speed, set large: the two readings the panel leads with. */
function Readout({ tracked }: { tracked: Tracked }) {
  const t = useSimTime(250);
  const units = useApp((s) => s.units);
  const tel = telemetryAt(tracked.satrec, t);
  if (!tel) return <p className="px-4 py-4 text-sm text-ink-2 lg:px-6">No valid position at this time.</p>;
  const speed = speedParts(tel.speedKmS, units);
  return (
    <dl className="grid grid-cols-2 gap-4 px-4 py-4 lg:px-6">
      <Figure label="Altitude" value={formatInt(inUnits(tel.altKm, units))} unit={units} />
      <Figure label="Speed" value={speed.value} unit={speed.unit} hint={speed.perHour} />
    </dl>
  );
}

function LiveTab({ tracked }: { tracked: Tracked }) {
  const t = useSimTime(250);
  const observer = useApp((s) => s.observer);
  const units = useApp((s) => s.units);
  const setLocationOpen = useApp((s) => s.setLocationOpen);
  const tel = telemetryAt(tracked.satrec, t);
  const look = observer ? lookAnglesAt(tracked.satrec, observer, t) : null;

  if (!tel) return <p className="text-sm text-ink-2">No valid position at this time.</p>;

  return (
    <div className="space-y-5">
      <StatGrid>
        <Stat label="Over latitude" value={formatLat(tel.latDeg)} />
        <Stat label="Over longitude" value={formatLon(tel.lonDeg)} />
        <Stat words label="Light" value={tel.sunlit ? 'Sunlit' : "In Earth's shadow"} />
      </StatGrid>

      <section>
        <h3 className="font-display text-section">From your location</h3>
        {look ? (
          <StatGrid className="mt-2">
            <Stat
              label="Elevation"
              value={`${look.elevationDeg.toFixed(1)}°`}
              hint={look.elevationDeg > 0 ? 'above your horizon' : 'below your horizon'}
            />
            <Stat label="Azimuth" value={`${look.azimuthDeg.toFixed(1)}° ${compass(look.azimuthDeg)}`} />
            <Stat label="Range" value={formatDistance(look.rangeKm, units)} />
          </StatGrid>
        ) : (
          <p className="mt-1 text-sm text-ink-2">
            <Button variant="link" className="h-auto p-0 text-wada-salvia" onClick={() => setLocationOpen(true)}>
              Set your location
            </Button>{' '}
            to see where to look for it.
          </p>
        )}
      </section>
    </div>
  );
}

function OrbitTab({ tracked }: { tracked: Tracked }) {
  const e = tracked.elements;
  const units = useApp((s) => s.units);
  return (
    <>
      <StatGrid>
        <Stat label="Period" value={formatDuration(e.periodMin * 60)} hint={`${e.meanMotionRevPerDay.toFixed(2)} orbits/day`} />
        <Stat
          label="Inclination"
          value={`${e.inclinationDeg.toFixed(2)}°`}
          hint={e.inclinationDeg > 90 ? 'retrograde' : 'prograde'}
        />
        <Stat label="Apogee" value={formatDistance(e.apogeeKm, units)} />
        <Stat label="Perigee" value={formatDistance(e.perigeeKm, units)} />
        <Stat label="Eccentricity" value={e.eccentricity.toFixed(5)} />
        <Stat label="Semi-major axis" value={formatDistance(e.semiMajorAxisKm, units)} />
        <Stat label="RAAN" value={`${e.raanDeg.toFixed(2)}°`} hint="right ascension of node" />
        <Stat label="Arg. of perigee" value={`${e.argPerigeeDeg.toFixed(2)}°`} />
      </StatGrid>
      <CloseApproaches key={tracked.sat.index} sat={tracked.sat} />
    </>
  );
}

function DataTab({ tracked }: { tracked: Tracked }) {
  const { sat } = tracked;
  const now = useRealTime(60_000);
  const units = useApp((s) => s.units);
  const epoch = ommEpochMs(sat.omm);
  const ageDays = (now - epoch) / 86_400_000;
  const tle = ommToTle(sat.omm);

  return (
    <div className="space-y-4">
      <SatcatDetails noradId={sat.noradId} />

      <section className="space-y-2">
        <h3 className="font-display text-section">Element set</h3>
        <StatGrid>
          <Stat label="Epoch" value={formatUtc(epoch).slice(0, 16)} hint={formatRelative(epoch, now)} />
          <Stat
            words
            label="Source"
            value={sat.supplemental ? 'Operator ephemeris' : 'Public catalog'}
            hint={
              sat.supplemental
                ? `${sat.supplemental.source}${sat.supplemental.rmsKm !== null ? `, fit RMS ${formatShortDistance(sat.supplemental.rmsKm, units)}` : ''}`
                : '18th Space Defense Sqn via CelesTrak'
            }
          />
        </StatGrid>
        {ageDays > STALE_DAYS && (
          <p className="flex items-start gap-2 border-l-2 border-wada-cream py-1 pl-3 text-xs text-wada-cream">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            This element set is {Math.floor(ageDays)} days old, so the position shown may be off by tens of kilometres or more.
          </p>
        )}
      </section>

      <Tabs defaultValue={tle ? 'tle' : 'omm'} className="gap-2">
        <TabsList variant="line" className="h-8 gap-4 px-0">
          <TabsTrigger value="tle" className="flex-none px-0 text-xs" disabled={!tle}>
            TLE
          </TabsTrigger>
          <TabsTrigger value="omm" className="flex-none px-0 text-xs">
            OMM (JSON)
          </TabsTrigger>
        </TabsList>
        <TabsContent value="tle">
          {tle && (
            <CodeBlock
              label="TLE"
              text={`${sat.name}
${tle[0]}
${tle[1]}`}
            />
          )}
        </TabsContent>
        <TabsContent value="omm">
          <CodeBlock label="OMM" text={JSON.stringify(sat.omm, null, 2)} />
        </TabsContent>
      </Tabs>
      {!tle && (
        <p className="text-xs text-ink-3">Catalog numbers above 339,999 do not fit the TLE format, so only OMM is available.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild>
          <a href={`https://celestrak.org/satcat/table-satcat.php?CATNR=${sat.noradId}`} target="_blank" rel="noreferrer">
            CelesTrak SATCAT <ExternalLink />
          </a>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <a href={`https://www.n2yo.com/satellite/?s=${sat.noradId}`} target="_blank" rel="noreferrer">
            N2YO <ExternalLink />
          </a>
        </Button>
      </div>
    </div>
  );
}

function CodeBlock({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy to the clipboard');
    }
  };
  return (
    <div className="relative border border-rule bg-space/50">
      <pre className="max-h-56 overflow-auto p-3 pr-10 font-mono text-xs leading-relaxed">{text}</pre>
      <Button variant="ghost" size="icon" className="absolute right-1 top-1 size-7" onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}

function SatcatDetails({ noradId }: { noradId: number }) {
  const state = useSatcat(noradId);
  if (state.status === 'missing') return null;
  if (state.status === 'error') {
    return <p className="text-xs text-ink-3">Catalog details are unavailable right now.</p>;
  }
  if (state.status === 'loading') {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading catalogue details">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-5" />
        ))}
      </div>
    );
  }
  const r = state.record;
  const owner = OWNERS[r.owner] ?? r.owner;
  const site = LAUNCH_SITES[r.launchSite] ?? r.launchSite;
  const size = sizeFromRcs(r.rcsM2);
  return (
    <section className="space-y-2">
      <h3 className="font-display text-section">Catalogue</h3>
      <StatGrid>
        <Stat words label="Type" value={OBJECT_TYPES[r.objectType] ?? r.objectType} hint={OPS_STATUS[r.opsStatus] ?? undefined} />
        <Stat words label="Owner" value={owner || '—'} />
        <Stat label="Launched" value={r.launchDate ?? '—'} hint={site || undefined} />
        <Stat label="COSPAR ID" value={r.objectId || '—'} hint={size ?? undefined} />
      </StatGrid>
    </section>
  );
}
