'use client';

import { Link2, Share } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useClockState } from '@/hooks/use-clock';
import { clock } from '@/lib/clock';
import { formatLat, formatLocalDay, formatLocalTime, formatLon } from '@/lib/format';
import { shareUrl } from '@/lib/share-link';
import { useApp } from '@/lib/store';

/**
 * A link to what is on screen: the satellite, and if wanted the moment shown
 * (when it is not now) and the location passes are reckoned for. The location
 * is off until asked for: a link travels further than its sender means it to.
 */
export function ShareButton({ sat }: { sat: { noradId: number; name: string } }) {
  const observer = useApp((s) => s.observer);
  const { live } = useClockState();
  // The moment the panel was opened: the globe may keep running behind it.
  const [moment, setMoment] = useState(() => clock.now());
  const [withTime, setWithTime] = useState(true);
  const [withPlace, setWithPlace] = useState(false);

  const useTime = !live && withTime;
  const usePlace = !!observer && withPlace;
  const url =
    typeof window === 'undefined'
      ? ''
      : shareUrl(window.location.href, {
          sat: sat.noradId,
          time: useTime ? moment : undefined,
          observer: usePlace ? observer : undefined,
        });
  const what = `${sat.name}${useTime ? ` on ${formatLocalDay(moment)} at ${formatLocalTime(moment)}` : ''}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied', { description: `Opens Ephemeris on ${what}` });
    } catch {
      toast.error('Could not copy the link', { description: 'Select it in the box and copy it by hand.' });
    }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const share = async () => {
    try {
      await navigator.share({ title: `${sat.name} · Ephemeris`, url });
    } catch {
      // Cancelled, or refused: nothing to say.
    }
  };

  return (
    <Popover onOpenChange={(open) => open && setMoment(clock.now())}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8" aria-label="Share a link to this view">
              <Link2 />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Share</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-80 space-y-4">
        <p className="font-display text-lg italic leading-tight">Share {sat.name}</p>

        {!live && (
          <div className="flex items-start justify-between gap-3">
            <Label htmlFor="share-time" className="flex flex-col items-start gap-0.5 font-normal">
              At this moment
              <span className="text-xs text-ink-3">
                {formatLocalDay(moment)}, {formatLocalTime(moment)}
              </span>
            </Label>
            <Switch id="share-time" checked={withTime} onCheckedChange={setWithTime} />
          </div>
        )}
        {observer && (
          <div className="flex items-start justify-between gap-3">
            <Label htmlFor="share-place" className="flex flex-col items-start gap-0.5 font-normal">
              With my location
              <span className="text-xs text-ink-3">
                {formatLat(observer.latDeg)} {formatLon(observer.lonDeg)}, to about a kilometre. Anyone with the link sees it.
              </span>
            </Label>
            <Switch id="share-place" checked={withPlace} onCheckedChange={setWithPlace} />
          </div>
        )}

        <Input readOnly value={url} aria-label="Link" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
        <div className="flex gap-2">
          <Button size="sm" className="flex-1" onClick={copy}>
            <Link2 />
            Copy link
          </Button>
          {canShare && (
            <Button size="sm" variant="outline" onClick={share}>
              <Share />
              Share…
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
