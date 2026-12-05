'use client';

import { CalendarPlus, ChevronDown, Eye, EyeOff, FastForward, MapPin, Moon, RefreshCw, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { useSimTime } from '@/hooks/use-clock';
import { usePassZone } from '@/hooks/use-observer-zone';
import type { Tracked } from '@/hooks/use-satrec';
import { clock } from '@/lib/clock';
import { DAY_MS, MINUTE_MS } from '@/lib/orbit/constants';
import { downloadPassIcs } from '@/lib/ics';
import { compass, formatDistance, formatDuration, formatLocalDay, formatLocalTime, formatRelative } from '@/lib/format';
import { formatMagnitude, peakMagnitude, standardMagnitude } from '@/lib/orbit/magnitude';
import { passTrack, predictPasses, type Pass, type PassPoint, type TrackPoint } from '@/lib/orbit/passes';
import type { Observer } from '@/lib/orbit/propagate';
import { useApp } from '@/lib/store';
import { cn } from '@/lib/utils';
import { AlertButton } from './AlertButton';
import { SkyPlot } from './SkyPlot';

const VISIBILITY = {
  visible: { label: 'Naked eye', icon: Eye, className: 'text-wada-green' },
  daylight: { label: 'Daylight', icon: Sun, className: 'text-ink-3' },
  eclipsed: { label: 'In shadow', icon: Moon, className: 'text-ink-3' },
} as const;

export function PassList({ tracked }: { tracked: Tracked }) {
  const observer = useApp((s) => s.observer);
  const setLocationOpen = useApp((s) => s.setLocationOpen);
  const { zone, note } = usePassZone();
  // Window start, fixed until the user refreshes, so the list does not jump while open.
  const [start, setStart] = useState(() => Math.floor(clock.now() / MINUTE_MS) * MINUTE_MS);

  const days = tracked.elements.orbitClass === 'LEO' ? 3 : 2;
  const passes = useMemo(
    () => (observer ? predictPasses(tracked.satrec, observer, start, days * DAY_MS, { maxPasses: 30 }) : null),
    [tracked, observer, start, days],
  );

  if (!observer) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-2">Set your location to see when this satellite passes over you.</p>
        <Button size="sm" onClick={() => setLocationOpen(true)}>
          <MapPin /> Set your location
        </Button>
      </div>
    );
  }

  if (!passes) return <Skeleton className="h-40 w-full" />;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between border-b border-rule-2 pb-1 text-xs text-ink-3">
        <span>
          Next {days} days, peaks above 10°{note && `, ${note}`}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Recalculate from current time"
          onClick={() => setStart(Math.floor(clock.now() / MINUTE_MS) * MINUTE_MS)}
        >
          <RefreshCw className="size-3.5" />
        </Button>
      </div>

      {passes.length === 0 ? (
        <p className="flex items-start gap-2 py-4 text-sm text-ink-2">
          <EyeOff className="mt-0.5 size-4 shrink-0" />
          No passes in this window. Its orbit never brings it high enough over your location.
        </p>
      ) : (
        <ol>
          {passes.map((p) => (
            <PassRow key={p.rise.time} pass={p} tracked={tracked} observer={observer} zone={zone} />
          ))}
        </ol>
      )}
    </div>
  );
}

interface RowProps {
  pass: Pass;
  tracked: Tracked;
  observer: Observer;
  /** Time zone for the times; undefined for the browser's own. */
  zone: string | undefined;
}

function PassRow({ pass, tracked, observer, zone }: RowProps) {
  const [open, setOpen] = useState(false);
  const standard = standardMagnitude(tracked.sat.noradId);
  const magnitude = useMemo(
    () => (standard === undefined ? null : peakMagnitude(tracked.satrec, observer, standard, pass)),
    [standard, tracked, observer, pass],
  );
  const v = VISIBILITY[pass.visibility];
  const Icon = v.icon;

  return (
    <li>
      <Collapsible
        open={open}
        onOpenChange={setOpen}
        className={cn('border-b border-rule transition-colors', open && 'bg-paper-2')}
      >
        <CollapsibleTrigger className="w-full rounded-sm px-1 py-2.5 text-left transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-ring">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display text-base italic text-ink-2">{formatLocalDay(pass.rise.time, zone)}</div>
              <div className="whitespace-nowrap font-mono text-sm font-medium tabular-nums">
                {pass.inProgressAtStart ? 'now' : formatLocalTime(pass.rise.time, false, zone)}
                {' – '}
                {pass.continuesAfterEnd ? '…' : formatLocalTime(pass.set.time, false, zone)}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={cn('flex items-center gap-1 text-xs', v.className)}>
                <Icon className="size-3.5" />
                {v.label}
              </span>
              <ChevronDown className={cn('size-4 text-ink-3 transition-transform duration-200', open && 'rotate-180')} />
            </div>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-3">
            <span>
              Max <span className="font-mono text-foreground">{pass.peak.elevationDeg.toFixed(0)}°</span>{' '}
              {compass(pass.peak.azimuthDeg)}
            </span>
            {!pass.continuesAfterEnd && (
              <span>
                {compass(pass.rise.azimuthDeg)} to {compass(pass.set.azimuthDeg)}
              </span>
            )}
            <span>{pass.continuesAfterEnd ? 'always above horizon' : formatDuration(pass.durationS)}</span>
            {magnitude !== null && (
              <span title="Estimated brightest magnitude: lower is brighter; Venus is about −4">
                mag <span className="font-mono text-foreground">{formatMagnitude(magnitude)}</span>
              </span>
            )}
            {pass.visibility === 'visible' && pass.visibleFrom && pass.visibleUntil && !pass.inProgressAtStart && (
              <LookUp from={pass.visibleFrom} until={pass.visibleUntil} />
            )}
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {open && <PassDetails pass={pass} tracked={tracked} observer={observer} zone={zone} />}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * "look up in 12 minutes", kept current: it reads the clock on its own every
 * few seconds and when time is turned, so it does not go stale while the list
 * stays open. Gone once the pass can no longer be seen.
 */
function LookUp({ from, until }: { from: number; until: number }) {
  const now = useSimTime(5000);
  if (now >= until) return null;
  return <span className="text-wada-green">look up {from <= now ? 'now' : formatRelative(from, now)}</span>;
}

function PassDetails({ pass, tracked, observer, zone }: RowProps) {
  const track = useMemo(() => passTrack(tracked.satrec, observer, pass), [tracked, observer, pass]);
  const units = useApp((s) => s.units);
  const setShownPass = useApp((s) => s.setShownPass);

  // While open, the globe draws the ground this pass crosses. The last pass opened is the one drawn.
  useEffect(() => {
    if (pass.continuesAfterEnd) return;
    const shown = {
      index: tracked.sat.index,
      rise: pass.rise.time,
      set: pass.set.time,
      visibleFrom: pass.visibleFrom,
      visibleUntil: pass.visibleUntil,
    };
    setShownPass(shown);
    return () => {
      if (useApp.getState().shownPass === shown) setShownPass(null);
    };
  }, [pass, tracked, setShownPass]);
  const peak = track.reduce<TrackPoint | undefined>((a, p) => (!a || p.elevationDeg > a.elevationDeg ? p : a), undefined);
  const rows: [string, PassPoint][] = [
    ['Rise', pass.rise],
    ['Highest', pass.peak],
    ['Set', pass.set],
  ];

  return (
    <div className="space-y-3 border-t border-rule px-1 pb-3 pt-3">
      {!pass.continuesAfterEnd && <SkyPlot track={track} peak={peak} zone={zone} />}
      <table className="w-full text-xs">
        <thead className="text-ink-3">
          <tr>
            <th className="pb-1 text-left font-normal" scope="col">
              <span className="sr-only">Event</span>
            </th>
            <th className="pb-1 text-right font-normal" scope="col">
              Time
            </th>
            <th className="pb-1 text-right font-normal" scope="col">
              Elevation
            </th>
            <th className="pb-1 text-right font-normal" scope="col">
              Direction
            </th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {rows.map(([label, p]) => (
            <tr key={label}>
              <th scope="row" className="py-0.5 text-left font-sans font-normal text-ink-3">
                {label}
              </th>
              <td className="text-right">{formatLocalTime(p.time, true, zone)}</td>
              <td className="text-right">{Math.max(0, p.elevationDeg).toFixed(0)}°</td>
              <td className="text-right">
                {p.azimuthDeg.toFixed(0)}° {compass(p.azimuthDeg)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-0.5 text-xs text-ink-3">
        <p>Closest approach {formatDistance(pass.peak.rangeKm, units)}</p>
        {pass.visibleFrom && pass.visibleUntil && (
          <p className="text-wada-green">
            Visible from {formatLocalTime(pass.visibleFrom, false, zone)} to {formatLocalTime(pass.visibleUntil, false, zone)}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="sm"
          className={cn(!pass.continuesAfterEnd && 'col-span-2')}
          onClick={() => clock.setTime(pass.rise.time - MINUTE_MS)}
        >
          <FastForward />
          Watch on the globe
        </Button>
        {!pass.continuesAfterEnd && (
          <Button variant="outline" size="sm" onClick={() => downloadPassIcs(tracked.sat, pass, observer)}>
            <CalendarPlus />
            Add to calendar
          </Button>
        )}
        {!pass.continuesAfterEnd && <AlertButton sat={tracked.sat} pass={pass} zone={zone} labelled />}
      </div>
    </div>
  );
}
