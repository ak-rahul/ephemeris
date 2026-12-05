'use client';

import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMemo, useState } from 'react';
import { useRealTime } from '@/hooks/use-clock';
import { useInstallPrompt } from '@/hooks/use-install-prompt';
import { pendingAlerts } from '@/lib/alerts';
import { clock } from '@/lib/clock';
import { pictureName } from '@/lib/capture';
import { savePicture } from '@/lib/picture';
import { toast } from 'sonner';
import { countShown } from '@/lib/filters';
import { formatInt, formatLat, formatLon, formatRelative } from '@/lib/format';
import { placeAt } from '@/lib/saved-places';
import { useApp } from '@/lib/store';
import { cn } from '@/lib/utils';
import { AlertsList } from './AlertsList';
import { LayersPanel } from './LayersPanel';
import { ShortcutsHelp } from './ShortcutsHelp';
import { askForOrientation } from './SkyView';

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
  const here = useApp((s) => placeAt(s.savedPlaces, s.observer));
  const setSearchOpen = useApp((s) => s.setSearchOpen);
  const setLocationOpen = useApp((s) => s.setLocationOpen);
  const now = useRealTime();
  const alerts = useApp((s) => s.alerts);
  const alertCount = pendingAlerts(alerts, now).length;
  const install = useInstallPrompt();
  const setSkyViewOpen = useApp((s) => s.setSkyViewOpen);
  const openSkyView = async () => {
    // Asked in the tap itself: iOS allows the question only there.
    await askForOrientation();
    setSkyViewOpen(true);
  };
  const picture = async () => {
    const { selected, satellites } = useApp.getState();
    const name = selected === null ? null : (satellites[selected]?.name ?? null);
    const moment = clock.now();
    const result = await savePicture(moment, name);
    if (result === 'saved') toast.success('Picture saved', { description: pictureName(moment) });
    else if (result === 'failed') toast.error('Could not take a picture of the globe');
  };
  const [moreOpen, setMoreOpen] = useState(false);
  // On a phone, Help is read inside the More menu.
  const [moreHelp, setMoreHelp] = useState(false);
  const extras = [
    { label: 'Sky view', title: 'The sky as seen from here: hold your phone up to it (V)', run: () => void openSkyView() },
    { label: 'Picture', title: 'Save the globe as a picture', run: () => void picture() },
    ...(install ? [{ label: 'Install', title: 'Install Ephemeris as an app', run: () => void install() }] : []),
  ];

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
              {here ? (
                <span className="max-w-32 truncate text-wada-grenadine">{here.name}</span>
              ) : (
                <span className="font-mono text-xs tabular-nums text-wada-grenadine">
                  {formatLat(observer.latDeg, 1)} {formatLon(observer.lonDeg, 1)}
                </span>
              )}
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
        {alertCount > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" className={TOOL} aria-label={`Alerts, ${alertCount} set`}>
                Alerts <span className="font-mono text-xs tabular-nums text-wada-cinnamon">{alertCount}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" collisionPadding={12} className="w-80">
              <AlertsList />
            </PopoverContent>
          </Popover>
        )}
        {extras.map((tool) => (
          <Button
            key={tool.label}
            variant="ghost"
            className={cn(TOOL, 'hidden sm:inline-flex')}
            onClick={tool.run}
            title={tool.title}
          >
            {tool.label}
          </Button>
        ))}
        {/* On a phone the line has room for the main tools only; the rest wait behind one more. */}
        <Popover
          open={moreOpen}
          onOpenChange={(open) => {
            setMoreOpen(open);
            setMoreHelp(false);
          }}
        >
          <PopoverTrigger asChild>
            <Button variant="ghost" className={cn(TOOL, 'sm:hidden')}>
              More
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            collisionPadding={12}
            className={cn('flex flex-col items-start gap-1', moreHelp ? 'w-80' : 'w-56 p-2')}
          >
            {moreHelp ? (
              <ShortcutsHelp />
            ) : (
              [...extras, { label: 'Help', title: 'How to use Ephemeris', run: () => setMoreHelp(true), stays: true }].map(
                (tool) => (
                  <Button
                    key={tool.label}
                    variant="ghost"
                    className={cn(TOOL, 'h-auto w-full flex-col items-start gap-0 py-1.5 text-left')}
                    onClick={() => {
                      if (!('stays' in tool)) setMoreOpen(false);
                      tool.run();
                    }}
                  >
                    {tool.label}
                    <span className="whitespace-normal text-xs text-ink-3">{tool.title}</span>
                  </Button>
                ),
              )
            )}
          </PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" className={cn(TOOL, 'hidden sm:inline-flex')}>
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
