/// <reference lib="webworker" />
/**
 * Searches a day for objects coming close to one satellite, off the main
 * thread: for an object in a crowded shell that is millions of positions.
 */
import { closeApproaches } from '../orbit/approaches';
import { ommToSatrec } from '../orbit/omm';
import type { ApproachesRequest, ApproachesResponse } from './protocol';

const post = (msg: ApproachesResponse) => (self as DedicatedWorkerGlobalScope).postMessage(msg);

self.onmessage = (e: MessageEvent<ApproachesRequest>) => {
  const { target, others, start, durationMs } = e.data;
  const satrec = ommToSatrec(target);
  if (!satrec) {
    post({ type: 'error', message: 'The elements of this satellite could not be used.' });
    return;
  }
  const records = others.flatMap((o) => {
    const r = ommToSatrec(o.omm);
    return r ? [{ index: o.index, satrec: r }] : [];
  });
  const approaches = closeApproaches(satrec, records, start, durationMs, (done) =>
    post({ type: 'progress', done, total: records.length }),
  );
  post({ type: 'done', approaches });
};
