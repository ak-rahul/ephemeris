'use client';

import { BellRing, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRealTime } from '@/hooks/use-clock';
import { usePassZone } from '@/hooks/use-observer-zone';
import { alertKey, pendingAlerts } from '@/lib/alerts';
import { formatLocalDay, formatLocalTime } from '@/lib/format';
import { useApp } from '@/lib/store';

/** The pass alerts still to come, each with a way to see its satellite and to clear it. */
export function AlertsList() {
  const alerts = useApp((s) => s.alerts);
  const removeAlerts = useApp((s) => s.removeAlerts);
  const selectByNorad = useApp((s) => s.selectByNorad);
  const now = useRealTime(60_000);
  const { zone, note } = usePassZone();
  const pending = pendingAlerts(alerts, now);

  return (
    <div className="space-y-3">
      <div>
        <p className="font-display text-lg italic leading-tight">Alerts</p>
        <p className="text-xs text-ink-3">Five minutes before each pass, while Ephemeris is open{note ? `; ${note}` : ''}.</p>
      </div>
      {pending.length === 0 ? (
        <p className="text-sm text-ink-2">None set. Use the bell beside a pass in Tonight or Passes.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {pending.map((a) => (
            <li key={alertKey(a)} className="flex items-center gap-2 py-1.5">
              <BellRing className="size-3.5 shrink-0 text-wada-cinnamon" aria-hidden />
              <button
                type="button"
                onClick={() => selectByNorad(a.noradId)}
                className="min-w-0 flex-1 text-left text-sm hover:underline"
                title={`Show ${a.name}`}
              >
                <span className="block truncate">{a.name}</span>
                <span className="block text-xs text-ink-3">
                  {formatLocalDay(a.at, zone)}, {formatLocalTime(a.at, false, zone)} · from the {a.from}, {a.peakDeg}°
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 text-ink-3 hover:text-ink"
                onClick={() => removeAlerts([alertKey(a)])}
                aria-label={`Clear the alert for ${a.name} at ${formatLocalTime(a.at, false, zone)}`}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
