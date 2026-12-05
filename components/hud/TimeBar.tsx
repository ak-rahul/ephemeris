'use client';

import { Pause, Play } from 'lucide-react';
import { Slider as SliderPrimitive } from 'radix-ui';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useClockState, useSimClock } from '@/hooks/use-clock';
import { usePassZone } from '@/hooks/use-observer-zone';
import { clock } from '@/lib/clock';
import { formatLocalTime, formatLongDay, formatUtc, splitLocalTime } from '@/lib/format';
import { HOUR_MS, MINUTE_MS } from '@/lib/orbit/constants';
import { nextRate, RATES, rateLabel } from '@/lib/rates';
import { offsetText, rulerTicks } from '@/lib/time-ruler';
import { zoneAbbreviation } from '@/lib/time-zone';
import { cn } from '@/lib/utils';

const SCRUB_HOURS = 48;

/** "Fri 4": the weekday first, whatever order the locale gives the two. */
function dayLabel(ms: number) {
  const d = new Date(ms);
  return `${d.toLocaleDateString([], { weekday: 'short' })} ${d.getDate()}`;
}

/**
 * The time instrument along the plate's foot: the simulated time set large,
 * how fast it runs, and a ruler of the 96 hours around now to scrub along.
 */
export function TimeBar() {
  const { now, real } = useSimClock(200);
  const { rate, paused, live } = useClockState();
  const rawH = (now - real) / HOUR_MS;
  const offsetH = Math.max(-SCRUB_HOURS, Math.min(SCRUB_HOURS, rawH));
  const { figures, period } = splitLocalTime(now);
  // The big clock keeps this device's time; pass times keep the location's. When the two differ, show both.
  const { zone } = usePassZone();
  const atLocation = zone ? `${formatLocalTime(now, false, zone)} ${zoneAbbreviation(zone, now)}` : null;

  return (
    <div className="pointer-events-auto">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex items-end gap-3">
          <Button
            size="icon"
            variant="outline"
            onClick={() => clock.togglePaused()}
            aria-label={paused ? 'Resume time' : 'Pause time'}
            className="mb-1 rounded-full border-rule-2 bg-transparent dark:bg-transparent"
          >
            {paused ? <Play /> : <Pause />}
          </Button>
          <div>
            <p className="hidden font-display text-lg italic leading-tight text-ink-2 sm:block">{formatLongDay(now)}</p>
            <p className="flex items-baseline gap-2">
              <time
                dateTime={new Date(now).toISOString()}
                className="font-display text-display-s tabular-nums leading-none sm:text-display"
              >
                {figures}
              </time>
              {period && <span className="font-display text-xl text-ink-2">{period}</span>}
            </p>
            {atLocation && (
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-3 sm:hidden">
                <span className="text-ink-2">{atLocation}</span> at your location
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-3">
            {/* On a phone the speeds do not fit in a row: one button steps through them. */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => clock.setRate(nextRate(rate))}
              aria-label={`Speed ${paused ? 'paused' : rateLabel(rate)}; tap for ${rateLabel(nextRate(rate))}`}
              className="rounded-sm border-rule-2 bg-transparent font-mono text-xs text-ink-2 sm:hidden dark:bg-transparent"
            >
              {rateLabel(rate)}
            </Button>
            <ToggleGroup
              type="single"
              size="sm"
              value={paused ? '' : String(rate)}
              onValueChange={(v) => v && clock.setRate(Number(v))}
              aria-label="Time speed"
              className="hidden sm:flex"
            >
              {RATES.map((r) => (
                <ToggleGroupItem
                  key={r}
                  value={String(r)}
                  aria-label={`Speed ${rateLabel(r)}`}
                  className="h-7 rounded-sm px-2 font-mono text-xs text-ink-3 underline decoration-transparent underline-offset-4 hover:bg-transparent hover:text-ink data-[state=on]:bg-transparent data-[state=on]:text-ink data-[state=on]:decoration-wada-cinnamon"
                >
                  {rateLabel(r)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button
              size="sm"
              variant={live ? 'ghost' : 'outline'}
              onClick={() => clock.goLive()}
              disabled={live}
              className={cn(
                'rounded-sm',
                live
                  ? 'text-wada-grenadine disabled:opacity-100'
                  : 'border-wada-cinnamon bg-transparent text-wada-cinnamon dark:bg-transparent',
              )}
              aria-label={live ? 'Showing live time' : 'Return to live time (L)'}
            >
              {live ? 'Live' : 'Back to now'}
            </Button>
          </div>
          <p className="hidden font-mono text-xs tabular-nums text-ink-3 sm:block">
            {atLocation && (
              <>
                <span className="text-ink-2">{atLocation}</span> at your location ·{' '}
              </>
            )}
            {formatUtc(now)}
          </p>
        </div>
      </div>

      <Ruler real={real} offsetH={offsetH} rawH={rawH} />
    </div>
  );
}

/**
 * The scrubber, drawn as a ruler: a tick for every hour, longer ones every
 * six, and the local midnights named. Radix's slider underneath keeps the
 * arrow keys, Page Up and Down, Home and End.
 */
function Ruler({ real, offsetH, rawH }: { real: number; offsetH: number; rawH: number }) {
  const beyond = Math.abs(rawH) > SCRUB_HOURS;
  // Recomputed once a minute: within a minute the ticks drift by a fifth of a pixel.
  const minute = Math.floor(real / MINUTE_MS) * MINUTE_MS;
  const ticks = useMemo(() => rulerTicks(minute - SCRUB_HOURS * HOUR_MS, minute + SCRUB_HOURS * HOUR_MS), [minute]);

  return (
    <div className="relative mt-1 h-12 select-none sm:mt-3">
      {ticks
        .filter((t) => t.kind === 'day' && t.at < 0.94)
        .map((t) => (
          <span key={t.t} className="absolute top-0 pl-1.5 text-xs text-ink-2" style={{ left: `${t.at * 100}%` }} aria-hidden>
            {dayLabel(t.t)}
          </span>
        ))}

      <svg className="absolute inset-x-0 top-4 h-5 w-full overflow-visible" aria-hidden>
        <line x1="0" x2="100%" y1="100%" y2="100%" className="stroke-rule-2" />
        {ticks.map((t) => {
          const h = t.kind === 'day' ? 20 : t.kind === 'six' ? 9 : 4;
          return (
            <line
              key={t.t}
              x1={`${t.at * 100}%`}
              x2={`${t.at * 100}%`}
              y1={20 - h}
              y2={20}
              className={t.kind === 'hour' ? 'stroke-rule' : 'stroke-rule-2'}
            />
          );
        })}
      </svg>
      <span className="absolute left-1/2 top-9 -translate-x-1/2 text-xs text-ink-3" aria-hidden>
        now
      </span>
      {/* Past the ruler's end (fast-forward, or a shared link), the thumb rests there: say how far it really is. */}
      {beyond && (
        <span className={cn('absolute top-9 text-xs text-wada-cinnamon', rawH > 0 ? 'right-0' : 'left-0')} aria-hidden>
          {offsetText(rawH)}
        </span>
      )}

      <SliderPrimitive.Root
        min={-SCRUB_HOURS}
        max={SCRUB_HOURS}
        step={1 / 60}
        // Whole minutes, as the step is: a float a hair off zero would be read out as 1.1e-7.
        value={[Math.round(offsetH * 60) / 60]}
        onValueChange={([h]) => clock.setTime(Date.now() + h * HOUR_MS)}
        className="absolute inset-x-0 top-2 flex h-8 touch-none items-center"
      >
        <SliderPrimitive.Track className="relative h-full grow" />
        {/* The thumb is the slider itself (role="slider"), so it carries the name. */}
        <SliderPrimitive.Thumb
          aria-label="Scrub time"
          aria-valuetext={offsetText(rawH)}
          className="group block h-8 w-4 cursor-ew-resize rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="mx-auto block h-full w-0.5 bg-wada-cinnamon transition-transform group-hover:scale-x-150" />
        </SliderPrimitive.Thumb>
      </SliderPrimitive.Root>
    </div>
  );
}
