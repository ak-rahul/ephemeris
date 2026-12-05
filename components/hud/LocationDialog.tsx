'use client';

import { Crosshair, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { formatLat, formatLon } from '@/lib/format';
import { useApp } from '@/lib/store';

export function LocationDialog() {
  const open = useApp((s) => s.locationOpen);
  const setOpen = useApp((s) => s.setLocationOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        {/* Mounted only while open, so the fields start from the saved location each time. */}
        <LocationForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function LocationForm({ onDone }: { onDone: () => void }) {
  const observer = useApp((s) => s.observer);
  const setObserver = useApp((s) => s.setObserver);
  const [lat, setLat] = useState(() => (observer ? observer.latDeg.toFixed(4) : ''));
  const [lon, setLon] = useState(() => (observer ? observer.lonDeg.toFixed(4) : ''));
  const [locating, setLocating] = useState(false);

  const latNum = Number(lat);
  const lonNum = Number(lon);
  const latValid = lat.trim() !== '' && Number.isFinite(latNum) && Math.abs(latNum) <= 90;
  const lonValid = lon.trim() !== '' && Number.isFinite(lonNum) && Math.abs(lonNum) <= 180;

  const done = (latDeg: number, lonDeg: number, altKm = 0) => {
    setObserver({ latDeg, lonDeg, altKm });
    onDone();
    toast.success('Location set', { description: `${formatLat(latDeg)}, ${formatLon(lonDeg)}` });
  };

  const locate = () => {
    if (!('geolocation' in navigator)) {
      toast.error('Your browser cannot share its location. Enter coordinates instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        done(pos.coords.latitude, pos.coords.longitude, (pos.coords.altitude ?? 0) / 1000);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? 'Location permission was denied.' : 'Could not get your location.', {
          description: 'Enter your coordinates instead.',
        });
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 },
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Where are you?</DialogTitle>
        <DialogDescription>
          Your location is used to predict passes and list what is overhead. It stays in this browser and is never sent anywhere.
        </DialogDescription>
      </DialogHeader>

      <Button onClick={locate} disabled={locating} className="w-full">
        {locating ? <Loader2 className="motion-safe:animate-spin" /> : <Crosshair />}
        {locating ? 'Locating…' : 'Use my current location'}
      </Button>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" />
        or enter coordinates
        <Separator className="flex-1" />
      </div>

      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (latValid && lonValid) done(latNum, lonNum);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="lat">Latitude</Label>
          <Input
            id="lat"
            inputMode="decimal"
            placeholder="51.5074"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            aria-invalid={lat !== '' && !latValid}
          />
          <p className="text-xs text-muted-foreground">−90 to 90, north positive</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lon">Longitude</Label>
          <Input
            id="lon"
            inputMode="decimal"
            placeholder="-0.1278"
            value={lon}
            onChange={(e) => setLon(e.target.value)}
            aria-invalid={lon !== '' && !lonValid}
          />
          <p className="text-xs text-muted-foreground">−180 to 180, east positive</p>
        </div>
        <DialogFooter className="col-span-2 gap-2 sm:justify-between">
          {observer ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setObserver(null);
                onDone();
              }}
            >
              Forget location
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" variant="secondary" disabled={!latValid || !lonValid}>
            Save coordinates
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
