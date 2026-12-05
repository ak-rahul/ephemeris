/// <reference lib="webworker" />
/**
 * Predicts naked-eye passes for the brightest objects, off the main thread:
 * a day of passes for ~170 satellites takes a couple of seconds. Results are
 * posted in batches so the list fills in as it goes; a new observer or
 * start time gets a new worker.
 */
import { peakMagnitude } from '../orbit/magnitude';
import { ommToSatrec } from '../orbit/omm';
import { visiblePasses, type Sighting } from '../tonight';
import type { SightingsRequest, SightingsResponse } from './protocol';

const BATCH = 20;

function post(msg: SightingsResponse) {
  (self as DedicatedWorkerGlobalScope).postMessage(msg);
}

self.onmessage = (e: MessageEvent<SightingsRequest>) => {
  const { observer, start, candidates } = e.data;
  let batch: Sighting[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const { index, omm, durationMs, standardMag } = candidates[i];
    const satrec = ommToSatrec(omm);
    if (satrec) {
      for (const pass of visiblePasses(satrec, observer, start, durationMs)) {
        const magnitude = standardMag === undefined ? null : peakMagnitude(satrec, observer, standardMag, pass);
        batch.push(magnitude === null ? { index, pass } : { index, pass, magnitude });
      }
    }
    if ((i + 1) % BATCH === 0) {
      post({ sightings: batch, done: false });
      batch = [];
    }
  }
  post({ sightings: batch, done: true });
};
