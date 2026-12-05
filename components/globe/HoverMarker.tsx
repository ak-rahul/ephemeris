'use client';

import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import { useApp } from '@/lib/store';
import type { Swarm } from '@/lib/swarm';
import { SceneLabel } from './Labels';

/** Name tag next to the satellite under the mouse pointer. */
export function HoverMarker({ swarm }: { swarm: Swarm }) {
  const hovered = useApp((s) => s.hovered);
  const selected = useApp((s) => s.selected);
  const sat = useApp((s) => (s.hovered === null ? null : s.satellites[s.hovered]));

  if (hovered === null || hovered === selected || !sat) return null;
  const category = CATEGORY_BY_ID.get(sat.category);

  return (
    <SceneLabel
      key={hovered}
      text={sat.name}
      swatch={category?.color}
      getPosition={() => {
        const o = hovered * 3;
        return [swarm.positions[o], swarm.positions[o + 1], swarm.positions[o + 2]];
      }}
    />
  );
}
