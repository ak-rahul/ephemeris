import type { Satellite } from './catalog/types';

/** Well-known satellites offered before the user types anything. */
export const FEATURED = [25544, 48274, 20580, 33591, 27386, 49260, 41866, 40697];

/** Popular names that differ from the catalog name, e.g. Hubble is listed as "HST". */
const ALIASES: [string, number][] = [
  ['hubble', 20580],
  ['space station', 25544],
  ['international space station', 25544],
  ['tiangong', 48274],
  ['chinese space station', 48274],
  ['envisat', 27386],
];

/** Lower is better; -1 means no match. */
function rank(sat: Satellite, q: string): number {
  const name = sat.name.toLowerCase();
  const id = String(sat.noradId);
  const cospar = sat.omm.OBJECT_ID.toLowerCase();
  if (id === q || cospar === q) return 0;
  if (name === q) return 1;
  const words = name.split(/[\s()/-]+/);
  if (words.includes(q)) return 2;
  if (name.startsWith(q)) return 3;
  if (words.some((w) => w.startsWith(q))) return 4;
  if (name.includes(q)) return 5;
  if (id.startsWith(q)) return 6;
  // "2024-" lists that year's launches; require the dash so plain numbers stay catalog numbers.
  if (q.includes('-') && cospar.startsWith(q)) return 7;
  return -1;
}

/**
 * Search the catalog by name, alias, NORAD catalog number or COSPAR ID.
 * cmdk's own filtering re-renders every item; with ~16k satellites the
 * ranking and the cap happen here instead.
 */
export function searchSatellites(satellites: Satellite[], byNorad: Map<number, number>, query: string, limit = 60): Satellite[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return FEATURED.map((id) => byNorad.get(id))
      .filter((i) => i !== undefined)
      .map((i) => satellites[i]);
  }
  const scored = new Map<Satellite, number>();
  for (const [alias, id] of ALIASES) {
    const index = byNorad.get(id);
    if (index !== undefined && alias.startsWith(q)) scored.set(satellites[index], -1);
  }
  for (const sat of satellites) {
    if (scored.has(sat)) continue;
    const score = rank(sat, q);
    if (score >= 0) scored.set(sat, score);
  }
  return [...scored]
    .sort(([a, sa], [b, sb]) => sa - sb || a.name.length - b.name.length || a.noradId - b.noradId)
    .slice(0, limit)
    .map(([sat]) => sat);
}
