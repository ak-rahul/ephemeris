export type TickKind = 'hour' | 'six' | 'day';

export interface Tick {
  /** The instant, ms since the epoch. */
  t: number;
  /** Where it falls on the ruler, 0 at `start` to 1 at `end`. */
  at: number;
  /** Local midnight, a six-hour mark or a plain hour. */
  kind: TickKind;
}

/**
 * The local hour boundaries between `start` and `end`, for drawing the time
 * scrubber as a ruler. Boundaries are the reader's own clock hours, so they
 * land on :30 in a half-hour time zone and skip or repeat across a daylight
 * saving change exactly as the wall clock does.
 */
export function rulerTicks(start: number, end: number): Tick[] {
  if (!(end > start)) return [];
  const out: Tick[] = [];
  const d = new Date(start);
  d.setMinutes(0, 0, 0);
  if (d.getTime() < start) d.setHours(d.getHours() + 1);
  // The guard stops a bad span (years wide) from building a huge list.
  for (let n = 0; d.getTime() <= end && n < 1000; n++) {
    const t = d.getTime();
    const h = d.getHours();
    out.push({ t, at: (t - start) / (end - start), kind: h === 0 ? 'day' : h % 6 === 0 ? 'six' : 'hour' });
    d.setHours(h + 1);
  }
  return out;
}

/**
 * Where the shown time stands from now, in words for the scrubber: hours on
 * the ruler, days past it (fast-forward and shared links can go further than
 * the ruler reaches).
 */
export function offsetText(hours: number): string {
  if (Math.abs(hours) < 1 / 120) return 'now';
  const sign = hours > 0 ? '+' : '−';
  const h = Math.abs(hours);
  return h < 48 ? `${sign}${h.toFixed(1)} hours` : `${sign}${(h / 24).toFixed(1)} days`;
}
