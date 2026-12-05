'use client';

import { CalendarPlus, Cloud, Eye, RefreshCw, Share2, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AlertButton } from './AlertButton';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useClockState, useSimClock } from '@/hooks/use-clock';
import { useClouds } from '@/hooks/use-clouds';
import { usePassZone } from '@/hooks/use-observer-zone';
import { sightingsStart, useSightings } from '@/hooks/use-sightings';
import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import type { Satellite } from '@/lib/catalog/types';
import { clock } from '@/lib/clock';
import { cloudCoverAt, cloudWords } from '@/lib/clouds';
import { compass, formatDuration, formatLocalDay, formatLocalTime } from '@/lib/format';
import { downloadPassesIcs, downloadPassIcs } from '@/lib/ics';
import { formatMagnitude } from '@/lib/orbit/magnitude';
import { darkSkyFrom, skyObjects, visibleSkyObjects } from '@/lib/sky';
import { brightEnough, FAINTEST, planText, type SkyGlow } from '@/lib/night-plan';
import { MINUTE_MS } from '@/lib/orbit/constants';
import { placeAt } from '@/lib/saved-places';
import { useApp } from '@/lib/store';
import { isLandmark, SIGHTING_WINDOW_MS, staleReason, type Sighting } from '@/lib/tonight';
import { starlinkTrains, type Train } from '@/lib/trains';
import { cn } from '@/lib/utils';

type Scope = 'landmarks' | 'all';

const SKIES: readonly [SkyGlow, string][] = [
  ['dark', 'Dark'],
  ['suburb', 'Suburbs'],
  ['city', 'City'],
];
const SKY_NOTE: Record<SkyGlow, string> = {
  dark: 'Every sunlit pass.',
  suburb: `Only passes of magnitude ${FAINTEST.suburb} or brighter.`,
  city: `Only passes of magnitude ${FAINTEST.city} or brighter: the stations at their best.`,
};

/** Below this peak, a rocket body or old satellite is too low and faint to be worth listing. */
const MIN_PEAK_FAINT_DEG = 30;
const LIST_LIMIT = 60;
/** The choice last made, kept while a satellite's page is shown in this one's place. */
let lastScope: Scope = 'landmarks';

/** When a sighting can first be seen. */
const seenFrom = (s: Sighting) => s.pass.visibleFrom ?? s.pass.rise.time;
/** When a sighting stops being visible. */
const seenUntil = (s: Sighting) => s.pass.visibleUntil ?? s.pass.set.time;

const STALE_MESSAGE = {
  before: 'The clock is set before this list starts.',
  after: 'The clock has run past this list.',
  over: 'Every pass in this list is over.',
} as const;

/** The night's naked-eye passes: when to go out, where to look, and what will cross. */
export function Tonight() {
  const observer = useApp((s) => s.observer);
  const satellites = useApp((s) => s.satellites);
  const select = useApp((s) => s.select);
  const favourites = useApp((s) => s.favourites);
  const [scope, setScope] = useState<Scope>(lastScope);
  // Window start, fixed until the user refreshes, so rows do not move while being read.
  const [start, setStart] = useState(() => sightingsStart(observer));
  const { sightings, done, error } = useSightings(satellites, observer, start, favourites);
  const { zone, note } = usePassZone();
  // Rows stay put while the list is read; ones already over are dimmed, not removed.
  // Read more often while time runs fast or is scrubbed, so the list is seen to go stale promptly.
  const { live } = useClockState();
  const { now, refresh } = useSimClock(live ? 15_000 : 1_000);
  const trains = useMemo(() => new Map(starlinkTrains(satellites, start).map((t) => [t.lead, t])), [satellites, start]);
  const cloudForecast = useApp((s) => s.cloudForecast);
  const setCloudForecast = useApp((s) => s.setCloudForecast);
  const clouds = useClouds(observer, cloudForecast);
  const skyGlow = useApp((s) => s.skyGlow);
  const setSkyGlow = useApp((s) => s.setSkyGlow);
  const placeName = useApp((s) => placeAt(s.savedPlaces, s.observer)?.name);

  const shown = useMemo(
    () =>
      sightings.filter((s) => {
        const sat = satellites[s.index];
        if (!sat || seenFrom(s) >= start + SIGHTING_WINDOW_MS || !brightEnough(s.magnitude, skyGlow)) return false;
        if (isLandmark(sat) || trains.has(s.index) || favourites.includes(sat.noradId)) return true;
        return scope === 'all' && s.pass.peak.elevationDeg >= MIN_PEAK_FAINT_DEG;
      }),
    [sightings, satellites, scope, start, trains, favourites, skyGlow],
  );
  // The Moon and planets up when the first pass begins (the bright points a reader may take for a satellite),
  // or once the sky is dark when nothing passes: something to look at all the same.
  const firstPass = shown.length ? seenFrom(shown[0]) : null;
  const darkAt = useMemo(
    () => (observer && done && firstPass === null ? darkSkyFrom(observer, start) : null),
    [observer, done, firstPass, start],
  );
  const skyAt = firstPass ?? darkAt;
  const planets = useMemo(
    () => (observer && skyAt !== null ? visibleSkyObjects(skyObjects(observer, skyAt)) : []),
    [observer, skyAt],
  );
  // Landmarks are searched further ahead, so a night without one can say when the next comes.
  const next = useMemo(
    () =>
      sightings.find(
        (s) => seenFrom(s) >= start + SIGHTING_WINDOW_MS && satellites[s.index] && brightEnough(s.magnitude, skyGlow),
      ),
    [sightings, satellites, start, skyGlow],
  );

  const stale = done ? staleReason(start, now, shown.map(seenUntil)) : null;
  const recalculate = () => {
    setStart(Math.floor(clock.now() / MINUTE_MS) * MINUTE_MS);
    refresh();
  };

  const ahead = shown.slice(0, LIST_LIMIT).filter((s) => seenUntil(s) >= now);
  const addAll = () => {
    if (!observer) return;
    downloadPassesIcs(
      ahead.map((s) => ({
        sat: trains.has(s.index) ? starlinkTrainFor(satellites[s.index]) : satellites[s.index],
        pass: s.pass,
      })),
      observer,
    );
  };

  const shareAll = async () => {
    const text = planText(
      ahead.map((s) => {
        const train = trains.get(s.index);
        return {
          name: train ? `Starlink train (${train.members.length} in a line)` : satellites[s.index].name,
          from: seenFrom(s),
          until: seenUntil(s),
          riseAzimuthDeg: s.pass.rise.azimuthDeg,
          setAzimuthDeg: s.pass.set.azimuthDeg,
          peakElevationDeg: s.pass.peak.elevationDeg,
          peakAzimuthDeg: s.pass.peak.azimuthDeg,
          magnitude: s.magnitude,
        };
      }),
      { place: placeName, zone: zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone },
    );
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Satellites to look for', text });
      } catch {
        // Cancelled, or refused: nothing to say.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied', {
        description: `${ahead.length} ${ahead.length === 1 ? 'pass' : 'passes'}, ready to paste in a message`,
      });
    } catch {
      toast.error('Could not copy the list');
    }
  };

  if (!observer) return null;

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">
        Sunlit satellites against a dark sky over the next 24 hours: go out a few minutes early and let your eyes adjust.
      </p>

      <ToggleGroup
        type="single"
        value={scope}
        onValueChange={(v) => v && setScope((lastScope = v as Scope))}
        aria-label="Which satellites to list"
        className="grid w-full grid-cols-2 gap-1.5"
      >
        {(
          [
            ['landmarks', 'Highlights'],
            ['all', 'All bright objects'],
          ] as const
        ).map(([value, label]) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="h-auto rounded-sm border border-rule px-2 py-1.5 text-sm font-normal text-ink-3 hover:bg-transparent hover:text-ink data-[state=on]:border-rule-2 data-[state=on]:bg-transparent data-[state=on]:text-ink"
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex items-start justify-between gap-3">
        <Label htmlFor="tonight-clouds" className="flex flex-col items-start gap-0.5 font-normal">
          Cloud forecast
          <span className="text-xs text-ink-3">
            {clouds.status === 'error' ? 'Unavailable just now.' : 'From Open-Meteo, for your location to about 10 km.'}
          </span>
        </Label>
        <Switch id="tonight-clouds" checked={cloudForecast} onCheckedChange={setCloudForecast} />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span id="tonight-sky" className="text-sm">
            Your sky
          </span>
          <span className="text-right text-xs text-ink-3">{SKY_NOTE[skyGlow]}</span>
        </div>
        <ToggleGroup
          type="single"
          value={skyGlow}
          onValueChange={(v) => v && setSkyGlow(v as SkyGlow)}
          aria-labelledby="tonight-sky"
          className="grid w-full grid-cols-3 gap-1.5"
        >
          {SKIES.map(([value, label]) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="h-auto rounded-sm border border-rule px-2 py-1 text-xs font-normal text-ink-3 hover:bg-transparent hover:text-ink data-[state=on]:border-rule-2 data-[state=on]:bg-transparent data-[state=on]:text-ink"
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="flex items-center justify-between border-b border-rule-2 pb-1 text-xs text-ink-3">
        <span aria-live="polite">
          {done ? `${shown.length} ${shown.length === 1 ? 'pass' : 'passes'}` : 'Calculating…'}
          {scope === 'all' && skyGlow === 'dark' && `, faint objects above ${MIN_PEAK_FAINT_DEG}°`}
          {skyGlow !== 'dark' && `, magnitude ${FAINTEST[skyGlow]} or brighter`}
          {note && `, ${note}`}
        </span>
        <span className="flex">
          {done && !stale && ahead.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={`Share the ${ahead.length === 1 ? 'pass' : `${ahead.length} passes`} as a message`}
              title="Share as a message"
              onClick={shareAll}
            >
              <Share2 className="size-3.5" />
            </Button>
          )}
          {done && !stale && ahead.length > 1 && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={`Add all ${ahead.length} passes to your calendar`}
              title="Add all to calendar"
              onClick={addAll}
            >
              <CalendarPlus className="size-3.5" />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="size-7" aria-label="Recalculate from current time" onClick={recalculate}>
            <RefreshCw className="size-3.5" />
          </Button>
        </span>
      </div>

      {stale && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-sm border border-wada-cinnamon/60 px-3 py-2 text-sm text-ink-2">
          <span>{STALE_MESSAGE[stale]}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={recalculate}
            className="rounded-sm border-wada-cinnamon bg-transparent text-wada-cinnamon dark:bg-transparent"
          >
            Recalculate from {formatLocalDay(now, zone)}, {formatLocalTime(now, false, zone)}
          </Button>
        </div>
      )}

      {error && <p className="text-sm text-ink-2">Passes could not be calculated: {error}</p>}

      {!stale && skyAt !== null && planets.length > 0 && (
        <p className="text-xs text-ink-3">
          {firstPass !== null ? 'Also up at' : darkAt === start ? 'Up at' : 'Up once it is dark, at'}{' '}
          {formatLocalTime(skyAt, false, zone)}:{' '}
          {planets.map((p, i) => (
            <span key={p.name}>
              {i > 0 && ' · '}
              <span className="text-ink-2">{p.name}</span>
              {p.lit !== undefined && ` ${Math.round(p.lit * 100)}% lit`} {Math.round(p.elevationDeg)}° {compass(p.azimuthDeg)}
            </span>
          ))}
        </p>
      )}

      {shown.length === 0 ? (
        // An empty list for a window the clock has left says nothing about the night: only the banner shows.
        stale ? null : done ? (
          <div className="space-y-2 py-4 text-sm text-ink-2">
            <p className="flex items-start gap-2">
              <Eye className="mt-0.5 size-4 shrink-0" />
              {skyGlow !== 'dark'
                ? `Nothing bright enough to see through ${skyGlow === 'city' ? 'city' : 'suburban'} light passes in a dark sky in the next day.`
                : scope === 'landmarks'
                  ? `No station, Hubble${favourites.length ? ', starred satellite' : ''} or Starlink train passes in a dark sky in the next day.`
                  : 'Nothing bright passes in a dark sky in the next day. Near midsummer at high latitudes, the sky never gets dark enough.'}
            </p>
            {scope === 'landmarks' && next && (
              <p className="pl-6">
                The next is{' '}
                <button
                  type="button"
                  onClick={() => select(next.index)}
                  className="rounded-sm text-ink underline decoration-rule-2 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {satellites[next.index].name}
                </button>{' '}
                on {formatLocalDay(seenFrom(next), zone)} at{' '}
                <span className="font-mono">{formatLocalTime(seenFrom(next), false, zone)}</span>.
              </p>
            )}
          </div>
        ) : (
          <Skeleton className="h-40 w-full" />
        )
      ) : (
        <ol>
          {shown.slice(0, LIST_LIMIT).map((s, i) => (
            <SightingRow
              key={`${s.index}-${s.pass.rise.time}`}
              sighting={s}
              newDay={i === 0 || formatLocalDay(seenFrom(s), zone) !== formatLocalDay(seenFrom(shown[i - 1]), zone)}
              zone={zone}
              over={seenUntil(s) < now}
              train={trains.get(s.index)}
              cloud={clouds.status === 'ready' ? cloudCoverAt(clouds.forecast, seenFrom(s)) : null}
              onSelect={() => select(s.index)}
            />
          ))}
        </ol>
      )}
      {shown.length > LIST_LIMIT && (
        <p className="text-xs text-ink-3">
          The first {LIST_LIMIT} of {shown.length}.
        </p>
      )}
    </div>
  );
}

function SightingRow({
  sighting,
  newDay,
  over,
  zone,
  train,
  cloud,
  onSelect,
}: {
  sighting: Sighting;
  /** The Starlink train this pass stands for, if any. */
  train?: Train;
  /** Forecast cloud cover in the hour of the pass, percent, if asked for. */
  cloud: number | null;
  newDay: boolean;
  /** The pass has already ended. */
  over: boolean;
  /** Time zone for the times; undefined for the browser's own. */
  zone: string | undefined;
  onSelect: () => void;
}) {
  const sat = useApp((s) => s.satellites[sighting.index]);
  const observer = useApp((s) => s.observer);
  const starred = useApp((s) => sat !== undefined && s.favourites.includes(sat.noradId));
  const { pass, magnitude } = sighting;
  const from = seenFrom(sighting);
  const until = seenUntil(sighting);
  const category = sat ? CATEGORY_BY_ID.get(sat.category) : undefined;
  if (!sat) return null;

  return (
    <li>
      {newDay && <div className="pt-3 font-display text-base italic text-ink-2">{formatLocalDay(from, zone)}</div>}
      <div className={cn('flex items-stretch border-b border-rule', over && 'opacity-45')}>
        <button
          type="button"
          onClick={onSelect}
          className="min-w-0 flex-1 rounded-sm px-1 py-2 text-left transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5 text-sm">
              <span className="size-2.5 shrink-0 translate-y-px" style={{ background: category?.color }} aria-hidden />
              <span className={cn('truncate', (isLandmark(sat) || train || starred) && 'font-medium')}>
                {train ? 'Starlink train' : sat.name}
              </span>
              {starred && <Star className="size-3 shrink-0 fill-current text-wada-naples" aria-label="Starred" />}
            </span>
            <span className="shrink-0 font-mono text-sm tabular-nums">{formatLocalTime(from, false, zone)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 pl-5 text-xs text-ink-3">
            <span>
              Max <span className="font-mono text-foreground">{pass.peak.elevationDeg.toFixed(0)}°</span>{' '}
              {compass(pass.peak.azimuthDeg)}
            </span>
            <span>
              {compass(pass.rise.azimuthDeg)} to {compass(pass.set.azimuthDeg)}
            </span>
            {train && (
              <span title={`Launch ${train.launch}: its satellites still fly in a line, before spreading to their places`}>
                {train.members.length} in a line
              </span>
            )}
            {magnitude !== undefined && (
              <span title="Estimated brightest magnitude: lower is brighter; Venus is about −4">
                mag <span className="font-mono text-foreground">{formatMagnitude(magnitude)}</span>
              </span>
            )}
            {cloud !== null && !over && (
              <span
                className={cn(
                  'flex items-center gap-1',
                  cloudWords(cloud).level === 'cloudy' && 'text-wada-cinnamon',
                  cloudWords(cloud).level === 'clear' && 'text-ink-2',
                )}
                title="Forecast cloud cover for that hour"
              >
                <Cloud className="size-3" aria-hidden />
                {cloudWords(cloud).label}
              </span>
            )}
            {over ? (
              <span>over</span>
            ) : (
              <span className="text-wada-green">
                {until - from < 30_000 ? 'briefly visible' : `visible ${formatDuration((until - from) / 1000)}`}
              </span>
            )}
          </div>
        </button>
        {observer && !over && <AlertButton sat={sat} pass={pass} zone={zone} />}
        {observer && !over && (
          <Button
            variant="ghost"
            size="icon"
            className="my-auto size-8 shrink-0 text-ink-3 hover:text-ink"
            aria-label={`Add the ${sat.name} pass at ${formatLocalTime(from, false, zone)} to your calendar`}
            title="Add to calendar"
            onClick={() => downloadPassIcs(train ? starlinkTrainFor(sat) : sat, pass, observer)}
          >
            <CalendarPlus className="size-3.5" />
          </Button>
        )}
      </div>
    </li>
  );
}

/** A Starlink train, named for the calendar by the satellite in its middle that its pass is reckoned from. */
function starlinkTrainFor(lead: Satellite): { name: string; noradId: number } {
  return { name: `Starlink train (${lead.name})`, noradId: lead.noradId };
}
