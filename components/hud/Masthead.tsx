'use client';

import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMemo } from 'react';
import { useRealTime } from '@/hooks/use-clock';
import { countShown } from '@/lib/filters';
import { formatInt, formatLat, formatLon, formatRelative } from '@/lib/format';
import { useApp } from '@/lib/store';
import { cn } from '@/lib/utils';
import { LayersPanel } from './LayersPanel';
import { ShortcutsHelp } from './ShortcutsHelp';

/** A tool named in words, set like a line of type rather than a button. */
const TOOL =
  'h-8 rounded-sm px-1.5 text-sm font-normal text-ink-2 underline decoration-transparent underline-offset-4 hover:bg-transparent dark:hover:bg-transparent hover:text-ink hover:decoration-rule-2 aria-expanded:text-ink aria-expanded:decoration-wada-cinnamon';

/** The plate's head: the title, what it shows, the search line and three tools named in words. */
export function Masthead() {
  const satellites = useApp((s) => s.satellites);
  const orbits = useApp((s) => s.orbits);
  const hiddenCategories = useApp((s) => s.hiddenCategories);
  const hiddenOrbits = useApp((s) => s.hiddenOrbits);
  const showAll = useApp((s) => s.showAll);
  const count = satellites.length;
  const shown = useMemo(
    () => countShown(satellites, orbits, { hiddenCategories, hiddenOrbits }),
    [satellites, orbits, hiddenCategories, hiddenOrbits],
  );
  const filtered = shown < count;
  const fetchedAt = useApp((s) => s.fetchedAt);
  const observer = useApp((s) => s.observer);
  const setSearchOpen = useApp((s) => s.setSearchOpen);
  const setLocationOpen = useApp((s) => s.setLocationOpen);
  const now = useRealTime();

  return (
    <header className="pointer-events-auto w-fit max-w-full">
      <h1 className="font-display text-display-s tracking-(--tracking-display) sm:text-display">Ephemeris</h1>
      <p className="mt-1 hidden text-sm text-ink-2 sm:block">
        {filtered ? (
          <>
            Showing {formatInt(shown)} of {formatInt(count)} satellites
          </>
        ) : (
          <>{formatInt(count)} satellites in orbit now</>
        )}
        {fetchedAt && <>, from elements {formatRelative(Date.parse(fetchedAt), now)}</>}
      </p>

      {/* A ruled line to write on, as the field it opens is: finding a satellite is the main action. */}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="mt-4 hidden h-9 w-80 items-center gap-2 border-b border-rule-2 text-left text-sm text-ink-3 transition-colors hover:border-ink hover:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1">Find a satellite</span>
        <Kbd className="border border-rule-2 bg-transparent text-ink-3">/</Kbd>
      </button>

      <nav aria-label="Tools" className="-ml-1.5 mt-2 flex flex-wrap items-center gap-x-3">
        <Button variant="ghost" className={cn(TOOL, 'sm:hidden')} onClick={() => setSearchOpen(true)}>
          Find
        </Button>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" className={TOOL}>
              Layers
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            collisionPadding={12}
            className="max-h-(--radix-popover-content-available-height) w-80 overflow-y-auto overscroll-contain p-0"
          >
            <LayersPanel />
          </PopoverContent>
        </Popover>
        <Button
          variant="ghost"
          className={TOOL}
          onClick={() => setLocationOpen(true)}
          aria-label={observer ? 'Change your location' : 'Set your location'}
        >
          {observer ? (
            <>
              From{' '}
              <span className="font-mono text-xs tabular-nums text-wada-grenadine">
                {formatLat(observer.latDeg, 1)} {formatLon(observer.lonDeg, 1)}
              </span>
            </>
          ) : (
            'Your location'
          )}
        </Button>
        {filtered && (
          <Button variant="ghost" className={cn(TOOL, 'text-wada-cinnamon')} onClick={showAll}>
            Show all
          </Button>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" className={TOOL}>
              Help
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80">
            <ShortcutsHelp />
          </PopoverContent>
        </Popover>
      </nav>
    </header>
  );
}
