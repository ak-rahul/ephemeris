import type { Omm } from '../orbit/omm';
import type { Observer } from '../orbit/propagate';
import type { Sighting } from '../tonight';

export type WorkerRequest = { type: 'init'; elements: Omm[] } | { type: 'propagate'; id: number; time: number };

export type WorkerResponse =
  | { type: 'ready'; invalid: number }
  | {
      type: 'state';
      id: number;
      time: number;
      /** Scene-space ECI positions (Earth radii), xyz per satellite. 0,0,0 when propagation failed. */
      positions: Float32Array;
      /** Scene-space ECI velocities (Earth radii per second). */
      velocities: Float32Array;
    };

export interface SightingsRequest {
  observer: Observer;
  start: number;
  /**
   * Catalog index, elements and search length of each satellite, most
   * important first, with its standard magnitude where one is known.
   */
  candidates: { index: number; omm: Omm; durationMs: number; standardMag?: number }[];
}

export interface SightingsResponse {
  /** The naked-eye passes found since the last message. */
  sightings: Sighting[];
  done: boolean;
}
