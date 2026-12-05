import type { Omm } from '../orbit/omm';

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
