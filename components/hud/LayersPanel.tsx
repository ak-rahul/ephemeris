'use client';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { CATEGORIES } from '@/lib/catalog/groups';
import { ORBITS } from '@/lib/filters';
import { formatInt } from '@/lib/format';
import { useApp, type Layers } from '@/lib/store';

const OVERLAYS: { id: keyof Layers; label: string; hint: string }[] = [
  { id: 'orbit', label: 'Orbit', hint: 'One full revolution in space' },
  { id: 'groundTrack', label: 'Ground track', hint: 'Path over the ground, last and next orbit' },
  { id: 'footprint', label: 'Coverage footprint', hint: 'Where the satellite is above the horizon' },
];

export function LayersPanel() {
  const counts = useApp((s) => s.categoryCounts);
  const hidden = useApp((s) => s.hiddenCategories);
  const toggle = useApp((s) => s.toggleCategory);
  const setHidden = useApp((s) => s.setHiddenCategories);
  const orbitCounts = useApp((s) => s.orbitCounts);
  const hiddenOrbits = useApp((s) => s.hiddenOrbits);
  const setHiddenOrbits = useApp((s) => s.setHiddenOrbits);
  const showAll = useApp((s) => s.showAll);
  const layers = useApp((s) => s.layers);
  const cinematic = useApp((s) => s.cinematic);
  const setCinematic = useApp((s) => s.setCinematic);
  const units = useApp((s) => s.units);
  const setUnits = useApp((s) => s.setUnits);
  const setLayer = useApp((s) => s.setLayer);

  const present = CATEGORIES.filter((c) => counts[c.id]);
  const bands = ORBITS.filter((o) => orbitCounts[o.id]);
  /** Hide every category but this one. */
  const only = (id: string) => setHidden(present.filter((c) => c.id !== id).map((c) => c.id));
  const showingOnly = (id: string) => !hidden.includes(id) && present.every((c) => c.id === id || hidden.includes(c.id));
  const showingAll = hidden.length === 0 && hiddenOrbits.length === 0;

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <h2 className="font-display text-lg">Satellites</h2>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs disabled:cursor-not-allowed disabled:opacity-55"
          disabled={showingAll}
          onClick={showAll}
        >
          Show all
        </Button>
      </div>
      <ul className="px-2 pb-2">
        {present.map((c) => (
          <li
            key={c.id}
            className="group flex items-center gap-2 rounded-md pr-2 hover:bg-accent has-[:focus-visible]:bg-accent has-[[role=switch][data-state=unchecked]]:text-ink-3"
            title={c.description}
          >
            <Label
              htmlFor={`layer-${c.id}`}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5 pl-2 font-normal"
            >
              <span className="size-2.5 shrink-0" style={{ background: c.color }} aria-hidden />
              <span className="flex-1 truncate">{c.label}</span>
              <span className="font-mono text-xs tabular-nums text-ink-3">{formatInt(counts[c.id])}</span>
            </Label>
            {/* Shown on hover where there is hover; always there on touch screens. */}
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs text-ink-3 hover:text-ink disabled:invisible [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
              disabled={showingOnly(c.id)}
              onClick={() => only(c.id)}
              aria-label={`Show only ${c.label}`}
            >
              Only
            </Button>
            <Switch id={`layer-${c.id}`} checked={!hidden.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
          </li>
        ))}
      </ul>
      <Separator />
      <div className="px-4 pb-3 pt-3">
        <h2 id="orbits-title" className="font-display text-lg">
          Orbits
        </h2>
        <ToggleGroup
          type="multiple"
          aria-labelledby="orbits-title"
          value={bands.filter((o) => !hiddenOrbits.includes(o.id)).map((o) => o.id)}
          onValueChange={(shown) => setHiddenOrbits(ORBITS.map((o) => o.id).filter((id) => !shown.includes(id)))}
          className="mt-2 grid w-full grid-cols-2 gap-1.5"
        >
          {bands.map((o) => (
            <ToggleGroupItem
              key={o.id}
              value={o.id}
              title={o.hint}
              className="h-auto justify-between rounded-sm border border-rule px-2 py-1.5 text-sm font-normal text-ink-3 hover:bg-transparent hover:text-ink data-[state=on]:border-rule-2 data-[state=on]:bg-transparent data-[state=on]:text-ink"
            >
              {o.label}
              <span className="font-mono text-xs tabular-nums text-ink-3">{formatInt(orbitCounts[o.id] ?? 0)}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <Separator />
      <div className="px-4 pb-1 pt-3">
        <h2 className="font-display text-lg">Selected satellite</h2>
      </div>
      <ul className="px-2 pb-2">
        {OVERLAYS.map((o) => (
          <li key={o.id}>
            <Label
              htmlFor={`overlay-${o.id}`}
              className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent active:bg-secondary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55"
            >
              <span className="flex-1">
                <span className="block font-normal">{o.label}</span>
                <span className="block text-xs font-normal text-ink-3">{o.hint}</span>
              </span>
              <Switch id={`overlay-${o.id}`} checked={layers[o.id]} onCheckedChange={(on) => setLayer(o.id, on)} />
            </Label>
          </li>
        ))}
      </ul>
      <Separator />
      <div className="px-2 py-2">
        <Label
          htmlFor="cinematic"
          className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent active:bg-secondary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55"
        >
          <span className="flex-1">
            <span className="block font-normal">Cinematic effects</span>
            <span className="block text-xs font-normal text-ink-3">Glow, smoothing and vignette. Uses more GPU.</span>
          </span>
          <Switch id="cinematic" checked={cinematic} onCheckedChange={setCinematic} />
        </Label>
        <Label
          htmlFor="miles"
          className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent active:bg-secondary"
        >
          <span className="flex-1">
            <span className="block font-normal">Miles</span>
            <span className="block text-xs font-normal text-ink-3">Distances and speeds in miles, not kilometres.</span>
          </span>
          <Switch id="miles" checked={units === 'mi'} onCheckedChange={(on) => setUnits(on ? 'mi' : 'km')} />
        </Label>
      </div>
    </div>
  );
}
