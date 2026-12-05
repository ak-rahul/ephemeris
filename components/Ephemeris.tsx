'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useObserverZoneLookup } from '@/hooks/use-observer-zone';
import { usePassAlerts } from '@/hooks/use-pass-alerts';
import { useServiceWorker } from '@/hooks/use-service-worker';
import { useShortcuts } from '@/hooks/use-shortcuts';
import { useUrlSync } from '@/hooks/use-url-sync';
import { useApp, useSelectedSatellite } from '@/lib/store';
import { setSwarm, Swarm } from '@/lib/swarm';
import { ScrollArea } from './ui/scroll-area';
import { LoadingScreen, type LoadStep } from './hud/LoadingScreen';
import { LocationDialog } from './hud/LocationDialog';
import { OverheadNow } from './hud/OverheadNow';
import { Plate } from './hud/Plate';
import { SatellitePanel } from './hud/SatellitePanel';
import { SearchCommand } from './hud/SearchCommand';
import { SkyView } from './hud/SkyView';

// WebGL only exists in the browser.
const Scene = dynamic(() => import('./globe/Scene'), { ssr: false });

export function Ephemeris() {
  const status = useApp((s) => s.status);
  const error = useApp((s) => s.error);
  const satellites = useApp((s) => s.satellites);
  const failedGroups = useApp((s) => s.failedGroups);
  const loadCatalog = useApp((s) => s.loadCatalog);
  const selected = useSelectedSatellite();
  const [swarm, setLocalSwarm] = useState<Swarm | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);

  useShortcuts();
  useUrlSync();
  useObserverZoneLookup();
  usePassAlerts();
  useServiceWorker();

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (status !== 'ready') return;
    const s = new Swarm(satellites.map((sat) => sat.omm));
    setSwarm(s);
    let cancelled = false;
    s.ready
      .then(({ invalid }) => {
        if (cancelled) return;
        setLocalSwarm(s);
        if (invalid > 0) console.info(`${invalid} element sets could not be initialised and are hidden.`);
      })
      .catch((err: Error) => !cancelled && setWorkerError(err.message));
    return () => {
      cancelled = true;
      setSwarm(null);
      setLocalSwarm(null);
    };
  }, [status, satellites]);

  useEffect(() => {
    if (failedGroups.length) {
      toast.warning('Some categories are incomplete', {
        description: `${failedGroups.join(', ')}: CelesTrak did not answer. Try again later.`,
      });
    }
  }, [failedGroups]);

  const step: LoadStep = status !== 'ready' ? 'catalog' : swarm ? 'done' : 'propagator';
  const loading = step !== 'done';

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-space">
      <Scene swarm={swarm} />

      {loading ? (
        <LoadingScreen
          step={step}
          error={error ?? workerError}
          onRetry={() => {
            setWorkerError(null);
            loadCatalog();
          }}
        />
      ) : (
        <>
          {/* A spread: the globe is the plate, framed, and the page of tables sits beside it. */}
          <Plate />
          <aside className="page z-20" aria-label={selected ? 'Selected satellite' : 'Satellites overhead'}>
            <ScrollArea className="h-full" viewportClassName="[&>div]:!block">
              {selected ? <SatellitePanel /> : <OverheadNow />}
            </ScrollArea>
          </aside>
          <SearchCommand />
          <LocationDialog />
          <SkyView />
        </>
      )}
    </main>
  );
}
