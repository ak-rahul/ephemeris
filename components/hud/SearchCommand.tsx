'use client';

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
  const [query, setQuery] = useState('');

  const results = useMemo(() => searchSatellites(satellites, byNorad, query), [query, satellites, byNorad]);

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
        <CommandGroup heading={query ? 'Results' : 'Popular'} hidden={results.length === 0}>
          {results.map((sat) => {
            const category = CATEGORY_BY_ID.get(sat.category);
            return (
              <CommandItem key={sat.index} value={String(sat.index)} onSelect={() => choose(sat)} className="gap-3">
                <span className="size-2.5 shrink-0" style={{ background: category?.color }} />
                <span className="flex-1 truncate">{sat.name}</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">{category?.label}</span>
                <span className="w-14 text-right font-mono text-xs tabular-nums text-muted-foreground">{sat.noradId}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
