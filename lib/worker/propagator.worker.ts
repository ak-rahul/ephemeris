/// <reference lib="webworker" />
/**
 * Runs SGP4 for the whole catalog off the main thread. The main thread asks
 * for state vectors at a time and extrapolates between answers, so the
 * worker only has to run every few hundred milliseconds.
 */
import { propagate, type SatRec } from 'satellite.js';
import { EARTH_RADIUS_KM } from '../orbit/constants';
import { ommToSatrec } from '../orbit/omm';
import type { WorkerRequest, WorkerResponse } from './protocol';

let satrecs: (SatRec | null)[] = [];

function post(msg: WorkerResponse, transfer: Transferable[] = []) {
  (self as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;

  if (msg.type === 'init') {
    let invalid = 0;
    satrecs = msg.elements.map((omm) => {
      const rec = ommToSatrec(omm);
      if (!rec) invalid++;
      return rec;
    });
    post({ type: 'ready', invalid });
    return;
  }

  const n = satrecs.length;
  const positions = new Float32Array(n * 3);
  const velocities = new Float32Array(n * 3);
  const date = new Date(msg.time);
  const k = 1 / EARTH_RADIUS_KM;

  for (let i = 0; i < n; i++) {
    const rec = satrecs[i];
    if (!rec) continue;
    // Decayed objects (and the garbage SGP4 gives for them) stay at the origin, which the renderer hides.
    const pv = propagate(rec, date, { communityDecayCheckEnabled: true });
    const p = pv?.position;
    const v = pv?.velocity;
    if (!p || !v || !Number.isFinite(p.x)) continue;
    // ECI -> scene axes (see lib/orbit/frames.ts)
    const o = i * 3;
    positions[o] = p.x * k;
    positions[o + 1] = p.z * k;
    positions[o + 2] = -p.y * k;
    velocities[o] = v.x * k;
    velocities[o + 1] = v.z * k;
    velocities[o + 2] = -v.y * k;
  }

  post({ type: 'state', id: msg.id, time: msg.time, positions, velocities }, [positions.buffer, velocities.buffer]);
};
