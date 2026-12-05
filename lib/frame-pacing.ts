/** Busy frames averaged before judging whether the device keeps up. */
export const PACING_WINDOW = 90;

export type PacingVerdict = 'slow' | 'fast' | null;

/**
 * Judges frame pacing from the gaps between consecutive busy frames.
 * The shortest gap seen stands for the display's refresh interval. Every
 * `window` frames it compares the average gap with it: 40% longer is "slow"
 * (render fewer pixels); within 10% for four windows running is "fast"
 * (the pixels can come back). Gaps over 250 ms (a hidden tab, a long task,
 * a debugger) say nothing about rendering and are skipped.
 */
export function createPacer(window = PACING_WINDOW) {
  let refresh = 1000 / 60;
  let sum = 0;
  let count = 0;
  let goodWindows = 0;

  return {
    sample(deltaMs: number): PacingVerdict {
      if (!(deltaMs > 0) || deltaMs > 250) return null;
      refresh = Math.min(refresh, Math.max(deltaMs, 1000 / 240));
      sum += deltaMs;
      if (++count < window) return null;
      const ratio = sum / count / refresh;
      sum = count = 0;
      if (ratio > 1.4) {
        goodWindows = 0;
        return 'slow';
      }
      if (ratio < 1.1 && ++goodWindows >= 4) {
        goodWindows = 0;
        return 'fast';
      }
      if (ratio >= 1.1) goodWindows = 0;
      return null;
    },
  };
}
