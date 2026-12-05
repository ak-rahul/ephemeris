/**
 * Simulation clock. Simulated time runs at `rate` x real time from an anchor,
 * so reading it is a pure calculation: nothing ticks per frame, and the 3D
 * scene and the UI always agree on "now".
 */
export interface ClockSnapshot {
  rate: number;
  paused: boolean;
  /** True when following real time (rate 1, not paused, no offset). */
  live: boolean;
}

type Listener = () => void;

class SimClock {
  private anchorReal = performance.now();
  private anchorSim = Date.now();
  private snapshot: ClockSnapshot = { rate: 1, paused: false, live: true };
  private listeners = new Set<Listener>();

  /** Current simulated time, ms since the Unix epoch. */
  now(): number {
    if (this.snapshot.paused) return this.anchorSim;
    return this.anchorSim + (performance.now() - this.anchorReal) * this.snapshot.rate;
  }

  getSnapshot = (): ClockSnapshot => this.snapshot;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  setRate(rate: number) {
    this.reanchor();
    this.update({ rate, paused: false });
  }

  setPaused(paused: boolean) {
    this.reanchor();
    this.update({ paused });
  }

  togglePaused() {
    this.setPaused(!this.snapshot.paused);
  }

  setTime(ms: number) {
    this.anchorReal = performance.now();
    this.anchorSim = ms;
    this.update({});
  }

  goLive() {
    this.anchorReal = performance.now();
    this.anchorSim = Date.now();
    this.update({ rate: 1, paused: false });
  }

  private reanchor() {
    this.anchorSim = this.now();
    this.anchorReal = performance.now();
  }

  private update(patch: Partial<ClockSnapshot>) {
    const next = { ...this.snapshot, ...patch };
    const offset = Math.abs(this.now() - Date.now());
    next.live = next.rate === 1 && !next.paused && offset < 2000;
    this.snapshot = next;
    this.listeners.forEach((l) => l());
  }
}

export const clock = new SimClock();
