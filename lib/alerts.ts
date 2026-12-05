import { compass, formatLocalTime } from './format';
import type { Pass } from './orbit/passes';

/** A pass the user asked to be told about. Kept in saved settings, so only plain data. */
export interface PassAlert {
  noradId: number;
  name: string;
  /** When it can first be seen (or rises, for a pass not seen in a dark sky), ms since the epoch. */
  at: number;
  /** When it is gone again. */
  until: number;
  peakDeg: number;
  /** Where to look first, a compass point. */
  from: string;
}

/** How long before a pass the alert comes: time to go out and let your eyes adjust. */
export const ALERT_LEAD_MS = 5 * 60_000;
/** Longest delay setTimeout honours (about 24.8 days); later alerts are scheduled when nearer. */
export const MAX_TIMER_MS = 2 ** 31 - 1;

export function alertFor(sat: { noradId: number; name: string }, pass: Pass): PassAlert {
  const at = pass.visibleFrom ?? pass.rise.time;
  return {
    noradId: sat.noradId,
    name: sat.name,
    at,
    until: pass.visibleUntil ?? pass.set.time,
    peakDeg: Math.round(pass.peak.elevationDeg),
    from: compass(pass.rise.azimuthDeg),
  };
}

/** One alert per satellite and minute: the same pass seen again (the list recalculated) is the same alert. */
export function alertKey(alert: Pick<PassAlert, 'noradId' | 'at'>): string {
  return `${alert.noradId}@${Math.round(alert.at / 60_000)}`;
}

/** Milliseconds until the alert should come (0: now), or null once the pass is over. */
export function alertDelay(alert: PassAlert, now: number): number | null {
  if (now >= alert.until) return null;
  return Math.max(0, alert.at - ALERT_LEAD_MS - now);
}

/** The alerts still to come, oldest first. */
export function pendingAlerts(alerts: readonly PassAlert[], now: number): PassAlert[] {
  return alerts.filter((a) => alertDelay(a, now) !== null).sort((a, b) => a.at - b.at);
}

/** Add the alert, or take it away if it is already set. */
export function toggleAlert(alerts: readonly PassAlert[], alert: PassAlert): PassAlert[] {
  const key = alertKey(alert);
  return alerts.some((a) => alertKey(a) === key) ? alerts.filter((a) => alertKey(a) !== key) : [...alerts, alert];
}

/** The words of a notification, at the moment it is shown. */
export function alertMessage(alert: PassAlert, now: number, zone?: string): { title: string; body: string } {
  const minutes = Math.round((alert.at - now) / 60_000);
  const title = minutes > 0 ? `${alert.name} in ${minutes} min` : `${alert.name} is passing now`;
  const body = `${minutes > 0 ? `From ${formatLocalTime(alert.at, false, zone)}, rising` : 'Rising'} in the ${alert.from}, up to ${alert.peakDeg}° high.`;
  return { title, body };
}
