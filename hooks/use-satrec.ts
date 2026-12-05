'use client';

import { useMemo } from 'react';
import type { Satellite } from '@/lib/catalog/types';
import { orbitalElements, type OrbitalElements } from '@/lib/orbit/elements';
import { ommToSatrec } from '@/lib/orbit/omm';
import type { SatRec } from '@/lib/orbit/propagate';

export interface Tracked {
  sat: Satellite;
  satrec: SatRec;
  elements: OrbitalElements;
}

/** SGP4 record and orbital elements for a satellite, parsed once. */
export function useTracked(sat: Satellite | null): Tracked | null {
  return useMemo(() => {
    if (!sat) return null;
    const satrec = ommToSatrec(sat.omm);
    return satrec ? { sat, satrec, elements: orbitalElements(sat.omm) } : null;
  }, [sat]);
}
