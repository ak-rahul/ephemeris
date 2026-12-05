'use client';

import { Check, Crosshair, Loader2, MapPin, X } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { formatLat, formatLon } from '@/lib/format';
import { placeLabel, searchPlaces, type Place, type PlaceRow } from '@/lib/places';
import { placeAt, samePlace, type SavedPlace } from '@/lib/saved-places';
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

/** The place list, fetched once on first use and kept (the service worker keeps it offline too). */
let placeRows: Promise<PlaceRow[]> | null = null;
function loadPlaces(): Promise<PlaceRow[]> {
  placeRows ??= fetch('/data/cities.json')
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PlaceRow[]>;
    })
    .catch((err) => {
      placeRows = null; // try again next time
      throw err;
    });
  return placeRows;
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

  const done = (latDeg: number, lonDeg: number, altKm = 0, name?: string) => {
    setObserver({ latDeg, lonDeg, altKm });
    onDone();
    toast.success('Location set', { description: `${name ? `${name}: ` : ''}${formatLat(latDeg)}, ${formatLon(lonDeg)}` });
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
          Your location is used to predict passes and list what is overhead. It stays in this browser, and is sent out, rounded to
          about 10 km, only if you turn on the cloud forecast.
        </DialogDescription>
      </DialogHeader>

      <SavedPlaces onChoose={(p) => done(p.latDeg, p.lonDeg, p.altKm, p.name)} />

      <Button onClick={locate} disabled={locating} className="w-full">
        {locating ? <Loader2 className="motion-safe:animate-spin" /> : <Crosshair />}
        {locating ? 'Locating…' : 'Use my current location'}
      </Button>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" />
        or find a place
        <Separator className="flex-1" />
      </div>

      <PlaceSearch onChoose={(p) => done(p.latDeg, p.lonDeg, 0, placeLabel(p))} />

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

/** A city or town by name, from a list kept on the device: what is typed is not sent anywhere. */
function PlaceSearch({ onChoose }: { onChoose: (place: Place) => void }) {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<PlaceRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const listId = useId();
  const wanted = query.trim() !== '';

  useEffect(() => {
    if (!wanted || rows) return;
    let live = true;
    loadPlaces().then(
      (r) => live && setRows(r),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [wanted, rows]);

  const results = useMemo(() => (rows && wanted ? searchPlaces(rows, query) : []), [rows, query, wanted]);

  return (
    <div className="space-y-1.5">
      <Label htmlFor="place">City or town</Label>
      <Input
        id="place"
        placeholder="London, Nairobi, São Paulo…"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results.length > 0) {
            e.preventDefault();
            onChoose(results[0]);
          }
        }}
        aria-controls={listId}
        aria-describedby={`${listId}-hint`}
      />
      <p id={`${listId}-hint`} className="text-xs text-muted-foreground">
        {failed
          ? 'The place list could not be loaded. Enter coordinates instead.'
          : 'Cities of 100,000 or more and every capital. Add a comma and a country to narrow it: “London, Canada”.'}
      </p>
      <ul id={listId} aria-label="Places found" aria-live="polite" className="max-h-56 overflow-y-auto">
        {wanted && rows && results.length === 0 && (
          <li className="px-2 py-1.5 text-sm text-muted-foreground">No place by that name. Try a larger town nearby.</li>
        )}
        {results.map((p) => (
          <li key={`${p.name}-${p.latDeg}-${p.lonDeg}`}>
            <button
              type="button"
              onClick={() => onChoose(p)}
              className="flex w-full items-baseline gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <MapPin className="size-3.5 shrink-0 translate-y-0.5 text-ink-3" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {p.name}
                <span className="text-muted-foreground">, {[p.region, p.country].filter(Boolean).join(', ')}</span>
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                {formatLat(p.latDeg, 1)} {formatLon(p.lonDeg, 1)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Places kept by name, to switch to in one tap, and a field to keep the
 * current location as one. Kept in this browser with the rest of the settings.
 */
function SavedPlaces({ onChoose }: { onChoose: (place: SavedPlace) => void }) {
  const observer = useApp((s) => s.observer);
  const saved = useApp((s) => s.savedPlaces);
  const savePlace = useApp((s) => s.savePlace);
  const forgetPlace = useApp((s) => s.forgetPlace);
  const [name, setName] = useState('');
  const here = placeAt(saved, observer);

  return (
    <div className="space-y-2">
      {saved.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Your places">
          {saved.map((p) => {
            const current = observer !== null && samePlace(p, observer);
            return (
              <li key={p.name} className="flex items-center rounded-sm border border-rule-2">
                <button
                  type="button"
                  onClick={() => onChoose(p)}
                  aria-current={current || undefined}
                  className="flex items-center gap-1 py-1 pl-2 pr-1 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {current ? (
                    <Check className="size-3.5 text-wada-green" aria-hidden />
                  ) : (
                    <MapPin className="size-3.5 text-ink-3" aria-hidden />
                  )}
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => forgetPlace(p.name)}
                  aria-label={`Forget ${p.name}`}
                  className="px-1.5 py-1 text-ink-3 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {observer && !here && (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            savePlace({ ...observer, name });
            toast.success(`Kept as “${name.trim()}”`, { description: 'Switch back to it here any time.' });
            setName('');
          }}
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="keep-place">Keep where you are as</Label>
            <Input
              id="keep-place"
              placeholder="Home, work, the cabin…"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary" disabled={!name.trim()}>
            Keep
          </Button>
        </form>
      )}
    </div>
  );
}
