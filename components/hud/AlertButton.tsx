'use client';

import { Bell, BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useRealTime } from '@/hooks/use-clock';
import { ALERT_LEAD_MS, alertDelay, alertFor, alertKey } from '@/lib/alerts';
import { formatLocalTime } from '@/lib/format';
import { askForNotifications } from '@/lib/notify';
import type { Pass } from '@/lib/orbit/passes';
import { useApp } from '@/lib/store';
import { cn } from '@/lib/utils';

/**
 * Set or clear an alert a few minutes before a pass. As an icon in a list
 * row, or labelled among a pass's other actions. Alerts follow the real
 * clock, so there is none to offer for a pass already over, whatever time the
 * globe is showing.
 */
export function AlertButton({
  sat,
  pass,
  zone,
  labelled = false,
  className,
}: {
  sat: { noradId: number; name: string };
  pass: Pass;
  /** Time zone for the times; undefined for the browser's own. */
  zone: string | undefined;
  labelled?: boolean;
  className?: string;
}) {
  const alert = alertFor(sat, pass);
  const key = alertKey(alert);
  const on = useApp((s) => s.alerts.some((a) => alertKey(a) === key));
  const toggle = useApp((s) => s.toggleAlert);
  const when = formatLocalTime(alert.at - ALERT_LEAD_MS, false, zone);
  const realNow = useRealTime(60_000);
  if (alertDelay(alert, realNow) === null) return null;

  const onClick = async () => {
    toggle(alert);
    if (on) {
      toast('Alert cleared', { description: `${sat.name} at ${formatLocalTime(alert.at, false, zone)}` });
      return;
    }
    const permission = await askForNotifications();
    toast.success(`Alert set for ${when}`, {
      description:
        permission === 'granted'
          ? `A notification comes five minutes before ${sat.name} appears, while Ephemeris is open.`
          : `Notifications are off, so it shows on this page, while Ephemeris is open. For a reminder that always comes, add the pass to your calendar.`,
    });
  };

  const label = on
    ? `Clear the alert for ${sat.name} at ${when}`
    : `Alert me at ${when}, five minutes before ${sat.name} appears`;
  const Icon = on ? BellRing : Bell;

  return labelled ? (
    <Button variant="outline" size="sm" onClick={onClick} aria-pressed={on} title={label} className={className}>
      <Icon className={cn(on && 'text-wada-cinnamon')} />
      {on ? 'Alert set' : 'Alert me'}
    </Button>
  ) : (
    <Button
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      title={on ? 'Alert set: click to clear' : 'Alert me five minutes before'}
      className={cn(
        'my-auto size-8 shrink-0 text-ink-3 hover:text-ink',
        on && 'text-wada-cinnamon hover:text-wada-cinnamon',
        className,
      )}
    >
      <Icon className="size-3.5" />
    </Button>
  );
}
