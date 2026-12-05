'use client';

import { useEffect } from 'react';
import { usePassZone } from '@/hooks/use-observer-zone';
import { alertDelay, alertKey, MAX_TIMER_MS } from '@/lib/alerts';
import { announcePass } from '@/lib/notify';
import { useApp } from '@/lib/store';

/**
 * Fire each pass alert a few minutes ahead, by the real clock (not the
 * simulated one), and forget alerts for passes that are over. Timers only run
 * while the page is open; a computer that slept through one wakes to an
 * alert at once if the pass is still on, and to none if it is gone.
 */
export function usePassAlerts() {
  const alerts = useApp((s) => s.alerts);
  const removeAlerts = useApp((s) => s.removeAlerts);
  const { zone } = usePassZone();

  useEffect(() => {
    const now = Date.now();
    const over = alerts.filter((a) => alertDelay(a, now) === null).map(alertKey);
    if (over.length) {
      removeAlerts(over);
      return;
    }
    const timers = alerts.map((alert) => {
      const delay = alertDelay(alert, now);
      if (delay === null || delay > MAX_TIMER_MS) return undefined;
      return setTimeout(() => {
        if (alertDelay(alert, Date.now()) !== null) void announcePass(alert, Date.now(), zone);
        removeAlerts([alertKey(alert)]);
      }, delay);
    });
    return () => timers.forEach((t) => t !== undefined && clearTimeout(t));
  }, [alerts, removeAlerts, zone]);
}
