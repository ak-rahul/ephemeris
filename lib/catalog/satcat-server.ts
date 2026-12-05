import 'server-only';
import { toSatcatRecord, type SatcatRecord } from './satcat';

const SATCAT_URL = 'https://celestrak.org/satcat/records.php';
/** SATCAT entries rarely change; a day keeps load on CelesTrak negligible. */
export const SATCAT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 2000;

const cache = new Map<number, { at: number; record: SatcatRecord | null }>();
const inflight = new Map<number, Promise<SatcatRecord | null>>();

async function download(noradId: number): Promise<SatcatRecord | null> {
  const res = await fetch(`${SATCAT_URL}?CATNR=${noradId}&FORMAT=json`, {
    headers: { 'User-Agent': 'Ephemeris satellite tracker', Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`CelesTrak SATCAT ${noradId}: HTTP ${res.status}`);
  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // "No SATCAT records found" and throttling messages come back as text.
    if (/no .*records? found/i.test(text)) return null;
    throw new Error(`CelesTrak SATCAT ${noradId}: ${text.trim().slice(0, 120)}`);
  }
  if (!Array.isArray(data)) return null;
  return data.map(toSatcatRecord).find((r) => r?.noradId === noradId) ?? null;
}

/** SATCAT record for one object, memory-cached per server instance. Null if CelesTrak has none. */
export async function getSatcat(noradId: number): Promise<SatcatRecord | null> {
  const hit = cache.get(noradId);
  if (hit && Date.now() - hit.at < SATCAT_TTL_MS) return hit.record;
  let p = inflight.get(noradId);
  if (!p) {
    p = download(noradId)
      .then((record) => {
        if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
        cache.set(noradId, { at: Date.now(), record });
        return record;
      })
      .catch((err) => {
        if (hit) return hit.record;
        throw err;
      })
      .finally(() => inflight.delete(noradId));
    inflight.set(noradId, p);
  }
  return p;
}
