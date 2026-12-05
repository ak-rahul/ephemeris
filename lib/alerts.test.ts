import { describe, expect, it } from 'vitest';
import { ALERT_LEAD_MS, alertDelay, alertFor, alertKey, alertMessage, pendingAlerts, toggleAlert } from './alerts';
import type { Pass } from './orbit/passes';

const T = Date.UTC(2026, 11, 5, 18, 30, 0);

const pass: Pass = {
  rise: { time: T, azimuthDeg: 315, elevationDeg: 0 },
  peak: { time: T + 300_000, azimuthDeg: 45, elevationDeg: 63.4, rangeKm: 470 },
  set: { time: T + 600_000, azimuthDeg: 135, elevationDeg: 0 },
  durationS: 600,
  visibility: 'visible',
  visibleFrom: T + 60_000,
  visibleUntil: T + 420_000,
  inProgressAtStart: false,
  continuesAfterEnd: false,
};
const iss = { noradId: 25544, name: 'ISS (ZARYA)' };

describe('alertFor', () => {
  it('times the alert to when the pass can be seen', () => {
    expect(alertFor(iss, pass)).toEqual({
      noradId: 25544,
      name: 'ISS (ZARYA)',
      at: T + 60_000,
      until: T + 420_000,
      peakDeg: 63,
      from: 'NW',
    });
  });

  it('uses rise and set for a pass not seen in a dark sky', () => {
    const daylight = { ...pass, visibility: 'daylight' as const, visibleFrom: undefined, visibleUntil: undefined };
    const alert = alertFor(iss, daylight);
    expect([alert.at, alert.until]).toEqual([T, T + 600_000]);
  });
});

describe('alertDelay', () => {
  const alert = alertFor(iss, pass);
  it('comes five minutes ahead', () => {
    expect(alertDelay(alert, T - 3_600_000)).toBe(3_600_000 + 60_000 - ALERT_LEAD_MS);
  });
  it('comes at once when already inside the lead time or during the pass', () => {
    expect(alertDelay(alert, T)).toBe(0);
    expect(alertDelay(alert, T + 200_000)).toBe(0);
  });
  it('is over once the pass is', () => {
    expect(alertDelay(alert, T + 420_000)).toBeNull();
  });
});

describe('the list of alerts', () => {
  const a = alertFor(iss, pass);
  const b = alertFor({ noradId: 20580, name: 'HST' }, { ...pass, visibleFrom: T - 7_200_000, visibleUntil: T - 7_000_000 });

  it('adds and takes away the same pass, found again by a recalculation', () => {
    const on = toggleAlert([], a);
    expect(on).toHaveLength(1);
    const again = { ...a, at: a.at + 4_000 }; // the same pass, timed a few seconds differently
    expect(alertKey(again)).toBe(alertKey(a));
    expect(toggleAlert(on, again)).toEqual([]);
  });

  it('keeps only passes not yet over, soonest first', () => {
    const c = { ...a, noradId: 1, at: a.at + 1000, until: a.until + 1000 };
    expect(pendingAlerts([c, b, a], T - 60_000)).toEqual([a, c]);
  });
});

describe('alertMessage', () => {
  const alert = alertFor(iss, pass);
  it('says how long to wait, and where to look', () => {
    const { title, body } = alertMessage(alert, T + 60_000 - ALERT_LEAD_MS, 'UTC');
    expect(title).toBe('ISS (ZARYA) in 5 min');
    // The clock follows the reader's locale: "06:31 PM", "6:31 pm" or "18:31".
    expect(body).toMatch(/^From (0?6:31 [ap]\.?m\.?|18:31), rising in the NW, up to 63° high\.$/i);
  });
  it('says so when the pass has begun', () => {
    expect(alertMessage(alert, T + 120_000).title).toBe('ISS (ZARYA) is passing now');
  });
});
