import { compass, formatDuration, formatLocalDay, formatLocalTime } from './format';
import { formatMagnitude } from './orbit/magnitude';

/**
 * How much light is in the reader's sky, and so the faintest pass worth
 * listing: under a dark sky every sunlit pass, through suburban glow only the
 * brighter ones, in a city only what outshines the brightest stars.
 */
export type SkyGlow = 'dark' | 'suburb' | 'city';

/** The faintest magnitude listed for each sky; null for no limit. */
export const FAINTEST: Record<SkyGlow, number | null> = { dark: null, suburb: 2, city: 0 };

/**
 * Whether a pass is bright enough to list for this sky. Under a lit sky a
 * pass of unknown brightness is left out: only the stations and Hubble have
 * an estimate, and the rest are mostly too faint for it.
 */
export function brightEnough(magnitude: number | undefined, sky: SkyGlow): boolean {
  const limit = FAINTEST[sky];
  return limit === null || (magnitude !== undefined && magnitude <= limit);
}

/** One line of a night's plan. */
export interface PlanPass {
  /** As it should read: "ISS (ZARYA)", "Starlink train (24 in a line)". */
  name: string;
  /** When it can first and last be seen, ms. */
  from: number;
  until: number;
  riseAzimuthDeg: number;
  setAzimuthDeg: number;
  peakElevationDeg: number;
  peakAzimuthDeg: number;
  magnitude?: number;
}

/**
 * The night's passes as plain text, to send to someone going out with you:
 * a heading per day, one line per pass, and the time zone the times are in.
 * The place is named only when given; coordinates never appear.
 */
export function planText(passes: readonly PlanPass[], options: { place?: string; zone: string }): string {
  const { place, zone } = options;
  const lines = [`Satellites to look for${place ? ` from ${place}` : ''}`];
  let day = '';
  for (const p of passes) {
    const thisDay = formatLocalDay(p.from, zone);
    if (thisDay !== day) {
      lines.push('', thisDay);
      day = thisDay;
    }
    const parts = [
      formatDuration((p.until - p.from) / 1000),
      `${compass(p.riseAzimuthDeg)} to ${compass(p.setAzimuthDeg)}`,
      `up to ${p.peakElevationDeg.toFixed(0)}° ${compass(p.peakAzimuthDeg)}`,
    ];
    if (p.magnitude !== undefined) parts.push(`mag ${formatMagnitude(p.magnitude)}`);
    lines.push(`${formatLocalTime(p.from, false, zone)}  ${p.name}: ${parts.join(', ')}`);
  }
  lines.push('', `Times in ${zone.replace(/_/g, ' ')}. Go out a few minutes early and let your eyes adjust.`);
  return lines.join('\n');
}
