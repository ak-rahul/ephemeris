/**
 * Finding a place by name, on the device: the list is GeoNames' cities and
 * towns of 100,000 people or more and every capital (scripts/build-cities.py),
 * largest first. Nothing typed leaves the browser.
 */

/** As stored: name, region (state, province; empty when it is the name), country, latitude, longitude. */
export type PlaceRow = [name: string, region: string, country: string, latDeg: number, lonDeg: number];

export interface Place {
  name: string;
  region: string;
  country: string;
  latDeg: number;
  lonDeg: number;
}

/** Lower case, accents dropped, so "sao paulo" finds São Paulo and "koln" finds Köln. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** "Portland, Oregon, United States": the region only when it differs from the name. */
export function placeLabel(p: Place): string {
  return [p.name, p.region, p.country].filter(Boolean).join(', ');
}

/** Lower is better; -1 means no match. */
function rank(name: string, q: string): number {
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(/[\s'-]+/).some((w) => w.startsWith(q))) return 2;
  return -1;
}

/**
 * Places matching a query, best first. The query is a name, optionally
 * followed by a comma and the start of the region or country to narrow it
 * ("portland, maine", "london, ca"). Among equally good matches the larger
 * place comes first, which is the order of the list.
 */
export function searchPlaces(rows: readonly PlaceRow[], query: string, limit = 8): Place[] {
  const [namePart, ...rest] = query.split(',');
  const q = fold(namePart);
  const within = fold(rest.join(','));
  if (!q) return [];
  const found: { score: number; order: number; row: PlaceRow }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const score = rank(fold(row[0]), q);
    if (score < 0) continue;
    if (within && !fold(row[1]).startsWith(within) && !fold(row[2]).startsWith(within)) continue;
    found.push({ score, order: i, row });
  }
  return found
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, limit)
    .map(({ row: [name, region, country, latDeg, lonDeg] }) => ({ name, region, country, latDeg, lonDeg }));
}
