'use client';

import { Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import type { Satellite } from '@/lib/catalog/types';
import { searchSatellites } from '@/lib/search';
import { useApp } from '@/lib/store';

export function SearchCommand() {
  const open = useApp((s) => s.searchOpen);
  const setOpen = useApp((s) => s.setSearchOpen);
  const satellites = useApp((s) => s.satellites);
  const byNorad = useApp((s) => s.byNorad);
  const select = useApp((s) => s.select);
  const favourites = useApp((s) => s.favourites);
  const [query, setQuery] = useState('');

  const starred = useMemo(
    () => favourites.map((id) => byNorad.get(id)).flatMap((i) => (i === undefined ? [] : [satellites[i]])),
    [favourites, byNorad, satellites],
  );
  const results = useMemo(() => {
    const found = searchSatellites(satellites, byNorad, query);
    // Before typing, the starred ones are offered first: the popular list leaves them out.
    return query.trim() ? found : found.filter((s) => !favourites.includes(s.noradId));
  }, [query, satellites, byNorad, favourites]);
  const isStarred = (sat: Satellite) => favourites.includes(sat.noradId);

  const choose = (sat: Satellite) => {
    select(sat.index);
    setOpen(false);
    setQuery('');
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Search satellites"
      description="Search by name, NORAD catalog number or COSPAR ID"
      shouldFilter={false}
    >
      <CommandInput
        placeholder="Name, NORAD or COSPAR ID: ISS, Hubble, 25544, 1998-067A…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>No satellites match “{query}”.</CommandEmpty>
        {!query.trim() && starred.length > 0 && (
          <CommandGroup heading="Starred">
            {starred.map((sat) => (
              <Row key={sat.index} sat={sat} starred onSelect={() => choose(sat)} />
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading={query ? 'Results' : 'Popular'} hidden={results.length === 0}>
          {results.map((sat) => (
            <Row key={sat.index} sat={sat} starred={isStarred(sat)} onSelect={() => choose(sat)} />
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

function Row({ sat, starred, onSelect }: { sat: Satellite; starred: boolean; onSelect: () => void }) {
  const category = CATEGORY_BY_ID.get(sat.category);
  return (
    <CommandItem value={String(sat.index)} onSelect={onSelect} className="gap-3">
      <span className="size-2.5 shrink-0" style={{ background: category?.color }} />
      <span className="flex-1 truncate">{sat.name}</span>
      {starred && <Star className="size-3.5 fill-current text-wada-naples" aria-label="Starred" />}
      <span className="hidden text-xs text-muted-foreground sm:inline">{category?.label}</span>
      <span className="w-14 text-right font-mono text-xs tabular-nums text-muted-foreground">{sat.noradId}</span>
    </CommandItem>
  );
}
