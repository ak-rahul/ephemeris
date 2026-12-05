'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { clock } from '@/lib/clock';
import { createPacer } from '@/lib/frame-pacing';
import { useApp } from '@/lib/store';

/** How long after the last input, clock change or selection the scene keeps the full frame rate. */
const ACTIVE_MS = 1800;
/** Frame interval when nothing is happening: satellites drift a pixel or so a second at 1x. */
const IDLE_INTERVAL_MS = 1000 / 30;

/**
 * Drives the canvas (which runs with frameloop="demand"): every display
 * frame while you interact, fly, follow a satellite or run time faster than
 * real time; 30 frames a second otherwise, which halves the GPU's work when
 * the globe is simply left open. Hidden tabs render nothing, since
 * requestAnimationFrame stops.
 *
 * It also watches the pace of busy frames: when they fall well short of the
 * display's rate it calls `onSlow` (drop the pixel ratio), and when they
 * hold the full rate again it calls `onFast`.
 */
export function FrameDriver({ onSlow, onFast }: { onSlow: () => void; onFast: () => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const handlers = useRef({ onSlow, onFast });
  useEffect(() => {
    handlers.current = { onSlow, onFast };
  }, [onSlow, onFast]);

  useEffect(() => {
    let activeUntil = performance.now() + ACTIVE_MS * 2;
    let last = 0;
    let prev = 0;
    let raf = 0;
    const pacer = createPacer();

    const poke = () => {
      activeUntil = performance.now() + ACTIVE_MS;
    };
    const events = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchmove'] as const;
    for (const e of events) window.addEventListener(e, poke, { passive: true });
    const offClock = clock.subscribe(poke);
    const offStore = useApp.subscribe(poke);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const { rate, paused } = clock.getSnapshot();
      const busy = now < activeUntil || useApp.getState().follow || (!paused && rate > 1);
      if (busy && prev) {
        const verdict = pacer.sample(now - prev);
        if (verdict === 'slow') handlers.current.onSlow();
        else if (verdict === 'fast') handlers.current.onFast();
      }
      prev = busy ? now : 0;
      // A little slack so a 60 Hz display reliably lands on every second frame.
      if (busy || now - last >= IDLE_INTERVAL_MS - 4) {
        last = now;
        invalidate();
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      for (const e of events) window.removeEventListener(e, poke);
      offClock();
      offStore();
    };
  }, [invalidate]);

  return null;
}
