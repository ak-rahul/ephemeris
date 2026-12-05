'use client';

import { clock } from './clock';
import { MU_SCENE } from './orbit/constants';
import { KeplerSet } from './orbit/kepler';
import type { Omm } from './orbit/omm';
import type { WorkerRequest, WorkerResponse } from './worker/protocol';

interface Base {
  time: number;
  positions: Float32Array;
  velocities: Float32Array;
  /** The same states as ellipses, built the first time they are needed. */
  kepler?: KeplerSet;
}

/**
 * Seconds from an SGP4 answer within which a polynomial is good enough
 * (under half a kilometre in low orbit). Further out, as when time runs at
 * an hour a second, it would bend off the orbit by tens to hundreds of
 * kilometres, and every fresh answer would snap the dots back: positions
 * then follow each object's ellipse instead.
 */
const POLYNOMIAL_LIMIT_S = 60;

/**
 * Positions of every catalogued satellite, kept current every frame.
 *
 * The worker runs full SGP4 a few times per second; between answers each
 * position is extrapolated with p + v*dt + a*dt^2/2 using point-mass gravity,
 * which stays within ~1 km for a minute of simulated time in low orbit, and
 * along its Keplerian ellipse beyond that.
 * `positions` is handed straight to the GPU and read by picking and the
 * "overhead now" list.
 */
export class Swarm {
  readonly count: number;
  readonly positions: Float32Array;
  /** 1 when the satellite's category is shown. Written by the layers UI, read by rendering and picking. */
  readonly visible: Uint8Array;
  /** Simulated time `positions` corresponds to. */
  time = 0;
  /** Bumped whenever a fresh SGP4 answer arrives. */
  generation = 0;

  private worker: Worker;
  private base: Base | null = null;
  private pendingId = 0;
  private pending = false;
  private pendingSince = 0;
  private nextId = 1;

  readonly ready: Promise<{ invalid: number }>;

  constructor(elements: Omm[]) {
    this.count = elements.length;
    this.positions = new Float32Array(this.count * 3);
    this.visible = new Uint8Array(this.count).fill(1);
    this.worker = new Worker(new URL('./worker/propagator.worker.ts', import.meta.url), { type: 'module' });

    this.ready = new Promise((resolve, reject) => {
      this.worker.onerror = (e) => {
        // Before 'ready' this fails the load; afterwards, let the next update ask again.
        reject(new Error(e.message || 'Propagation worker failed to start'));
        console.error('Propagation worker error', e.message);
        this.pending = false;
      };
      this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const msg = e.data;
        if (msg.type === 'ready') {
          resolve({ invalid: msg.invalid });
          this.request(clock.now());
        } else if (msg.id === this.pendingId) {
          this.pending = false;
          this.base = { time: msg.time, positions: msg.positions, velocities: msg.velocities };
          this.generation++;
        }
      };
    });

    this.send({ type: 'init', elements });
  }

  private send(msg: WorkerRequest) {
    this.worker.postMessage(msg);
  }

  private request(time: number) {
    this.pending = true;
    this.pendingSince = performance.now();
    this.pendingId = this.nextId++;
    this.send({ type: 'propagate', id: this.pendingId, time });
  }

  /** Advance to simulated time `t`. Returns false until the first SGP4 answer. */
  update(t: number): boolean {
    const { rate, paused } = clock.getSnapshot();
    const base = this.base;

    // An answer that never comes (a dropped message, a throttled background tab) must not freeze the swarm.
    if (this.pending && performance.now() - this.pendingSince > 5000) this.pending = false;
    if (!this.pending) {
      const stale = !base || Math.abs(t - base.time) > (paused ? 0 : Math.max(1000, Math.abs(rate) * 40));
      // Aim slightly ahead so the answer lands close to when it is needed.
      if (stale) this.request(paused ? t : t + rate * 60);
    }
    if (!base) return false;

    const dt = (t - base.time) / 1000;
    const half = 0.5 * dt * dt;
    const p0 = base.positions;
    const v0 = base.velocities;
    const out = this.positions;
    const kepler = Math.abs(dt) > POLYNOMIAL_LIMIT_S ? (base.kepler ??= new KeplerSet(p0, v0, MU_SCENE)) : null;

    for (let o = 0; o < out.length; o += 3) {
      const x = p0[o];
      const y = p0[o + 1];
      const z = p0[o + 2];
      const r2 = x * x + y * y + z * z;
      if (r2 < 0.25) {
        out[o] = out[o + 1] = out[o + 2] = 0;
        continue;
      }
      if (kepler?.isClosed(o / 3)) {
        kepler.positionAt(o / 3, dt, out, o);
        continue;
      }
      const g = -MU_SCENE / (r2 * Math.sqrt(r2));
      out[o] = x + v0[o] * dt + g * x * half;
      out[o + 1] = y + v0[o + 1] * dt + g * y * half;
      out[o + 2] = z + v0[o + 2] * dt + g * z * half;
    }
    this.time = t;
    return true;
  }

  /** Set which satellites are drawn and pickable. */
  setVisibility(isVisible: (index: number) => boolean) {
    for (let i = 0; i < this.count; i++) this.visible[i] = isVisible(i) ? 1 : 0;
  }

  dispose() {
    this.worker.terminate();
  }
}

/** The one swarm for the loaded catalog, shared by the scene and the panels. */
let current: Swarm | null = null;

export function getSwarm(): Swarm | null {
  return current;
}

export function setSwarm(swarm: Swarm | null) {
  current?.dispose();
  current = swarm;
}
