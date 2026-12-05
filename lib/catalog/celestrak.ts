import 'server-only';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ommEpochMs, toOmm, type Omm } from '@/lib/orbit/omm';
import { CATEGORIES } from './groups';
import type { CatalogResponse, Supplemental, WireSatellite } from './types';
import { encodeSatellite } from './wire';

const GP_URL = 'https://celestrak.org/NORAD/elements/gp.php';
const SUP_URL = 'https://celestrak.org/NORAD/elements/supplemental/sup-gp.php';
const USER_AGENT = 'Ephemeris satellite tracker';

/**
 * CelesTrak updates element sets a few times a day and blocks clients that
 * download the same file more than once every two hours.
 */
export const CATALOG_TTL_MS = 2 * 60 * 60 * 1000;

/** Serve a stale copy for up to a week if CelesTrak is unreachable or throttling us. */
const STALE_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;

/** After a refresh fails outright, wait this long before asking CelesTrak again. */
const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1000;

/**
 * A supplemental element set loses its edge over the public one once it is
 * much older: past this, the newer public element set is used instead.
 */
const SUPPLEMENTAL_MAX_LAG_MS = 3 * 24 * 60 * 60 * 1000;

/** Where downloaded files are kept between restarts. EPHEMERIS_CACHE_DIR overrides it (tests use a fresh one). */
const cacheDir = () => process.env.EPHEMERIS_CACHE_DIR || join(tmpdir(), 'ephemeris-celestrak');

/** One file of CelesTrak data: a GP group or a supplemental GP file. */
export interface SourceFile {
  kind: 'gp' | 'sup';
  name: string;
}

export interface SourceData {
  records: Omm[];
  /** Fit details from supplemental files (DATA_SOURCE, RMS), by catalog number. */
  supplemental: Map<number, Supplemental>;
  /** When this copy was downloaded from CelesTrak. */
  at: number;
}

const key = (f: SourceFile) => `${f.kind}:${f.name}`;
const cacheFile = (f: SourceFile) => join(cacheDir(), `${f.kind}-${f.name}.json`);

function sourceUrl(f: SourceFile): string {
  return f.kind === 'gp'
    ? `${GP_URL}?GROUP=${encodeURIComponent(f.name)}&FORMAT=json`
    : `${SUP_URL}?FILE=${encodeURIComponent(f.name)}&FORMAT=json`;
}

/**
 * Parse one CelesTrak JSON file. Throws on anything but a non-empty array:
 * CelesTrak answers throttled or unknown requests with HTTP 200 and a line
 * of plain text, which must not replace good cached data.
 */
export function parseSource(f: SourceFile, text: string, at: number): SourceData {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(text.trim().slice(0, 160) || 'empty response');
  }
  if (!Array.isArray(data)) throw new Error('expected a JSON array of OMM records');
  const records: Omm[] = [];
  const supplemental = new Map<number, Supplemental>();
  for (const raw of data) {
    const omm = toOmm(raw);
    if (!omm) continue;
    records.push(omm);
    if (f.kind === 'sup') supplemental.set(omm.NORAD_CAT_ID, supplementalInfo(raw as Record<string, unknown>, f.name));
  }
  if (records.length === 0) throw new Error('no usable element sets');
  return { records, supplemental, at };
}

async function readCache(f: SourceFile, maxAgeMs: number): Promise<SourceData | null> {
  try {
    const at = (await stat(cacheFile(f))).mtimeMs;
    if (Date.now() - at > maxAgeMs) return null;
    return parseSource(f, await readFile(cacheFile(f), 'utf8'), at);
  } catch {
    return null;
  }
}

async function download(f: SourceFile): Promise<SourceData> {
  const res = await fetch(sourceUrl(f), {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`CelesTrak ${key(f)}: HTTP ${res.status}`);
  const text = await res.text();
  let data: SourceData;
  try {
    data = parseSource(f, text, Date.now());
  } catch (err) {
    throw new Error(`CelesTrak ${key(f)}: ${err instanceof Error ? err.message : String(err)}`);
  }
  // Write then rename, so a concurrent reader never sees half a file.
  const file = cacheFile(f);
  const tmp = `${file}.${process.pid}.tmp`;
  await mkdir(cacheDir(), { recursive: true })
    .then(() => writeFile(tmp, text))
    .then(() => rename(tmp, file))
    .catch(() => {});
  return data;
}

/**
 * One CelesTrak file, through a file cache so that server restarts and
 * several instances on one machine do not re-download within the TTL.
 */
async function fetchSource(f: SourceFile): Promise<SourceData> {
  const fresh = await readCache(f, CATALOG_TTL_MS);
  if (fresh) return fresh;
  try {
    return await download(f);
  } catch (err) {
    const stale = await readCache(f, STALE_LIMIT_MS);
    if (stale) return stale;
    throw err;
  }
}

/** Every CelesTrak file the catalog is built from. */
export function catalogSources(): SourceFile[] {
  const out = new Map<string, SourceFile>();
  for (const c of CATEGORIES) {
    for (const name of c.groups) out.set(`gp:${name}`, { kind: 'gp', name });
    for (const name of c.supplemental ?? []) out.set(`sup:${name}`, { kind: 'sup', name });
  }
  return [...out.values()];
}

function supplementalInfo(raw: Record<string, unknown>, file: string): Supplemental {
  const source = typeof raw.DATA_SOURCE === 'string' && raw.DATA_SOURCE ? raw.DATA_SOURCE : file;
  const rms = typeof raw.RMS === 'number' || typeof raw.RMS === 'string' ? Number(raw.RMS) : Number.NaN;
  return { source, rmsKm: Number.isFinite(rms) ? rms : null };
}

/**
 * Labels of the categories that lost a GP group, for telling the user what is
 * missing. Supplemental files are left out: without one, the category still
 * loads, from the public element sets.
 */
export function failedCategories(failed: SourceFile[]): string[] {
  const groups = new Set(failed.filter((f) => f.kind === 'gp').map((f) => f.name));
  return CATEGORIES.filter((c) => c.groups.some((g) => groups.has(g))).map((c) => c.label);
}

/**
 * Merge downloaded files into the catalog: categories by priority, standard
 * elements replaced by supplemental ones where those are not stale.
 */
export function mergeCatalog(data: Map<string, SourceData>): WireSatellite[] {
  const supplemental = new Map<number, { omm: Omm; info: Supplemental }>();
  for (const c of CATEGORIES) {
    for (const file of c.supplemental ?? []) {
      const d = data.get(`sup:${file}`);
      if (!d) continue;
      for (const omm of d.records) {
        if (supplemental.has(omm.NORAD_CAT_ID)) continue;
        supplemental.set(omm.NORAD_CAT_ID, { omm, info: d.supplemental.get(omm.NORAD_CAT_ID) ?? { source: file, rmsKm: null } });
      }
    }
  }

  const seen = new Set<number>();
  const satellites: WireSatellite[] = [];
  const add = (omm: Omm, categoryIndex: number) => {
    if (seen.has(omm.NORAD_CAT_ID)) return;
    seen.add(omm.NORAD_CAT_ID);
    const sup = supplemental.get(omm.NORAD_CAT_ID);
    const useSup = sup && ommEpochMs(sup.omm) > ommEpochMs(omm) - SUPPLEMENTAL_MAX_LAG_MS;
    // Keep the public catalog's name: supplemental files sometimes use the operator's naming.
    const chosen = useSup ? { ...sup.omm, OBJECT_NAME: omm.OBJECT_NAME } : omm;
    satellites.push(encodeSatellite(chosen, categoryIndex, useSup ? sup.info : null));
  };

  CATEGORIES.forEach((category, categoryIndex) => {
    for (const group of category.groups) for (const omm of data.get(`gp:${group}`)?.records ?? []) add(omm, categoryIndex);
    // Objects only the operator knows about yet (fresh launches) come from the supplemental file alone.
    for (const file of category.supplemental ?? []) {
      for (const omm of data.get(`sup:${file}`)?.records ?? []) add(omm, categoryIndex);
    }
  });
  return satellites;
}

export async function buildCatalog(): Promise<CatalogResponse> {
  const sources = catalogSources();
  const results = await Promise.allSettled(sources.map(fetchSource));

  const data = new Map<string, SourceData>();
  const failed: SourceFile[] = [];
  let oldest = Date.now();
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      data.set(key(sources[i]), r.value);
      oldest = Math.min(oldest, r.value.at);
    } else {
      failed.push(sources[i]);
      console.warn(`[catalog] ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`);
    }
  });

  const satellites = mergeCatalog(data);
  if (satellites.length === 0) throw new Error(`CelesTrak unavailable (${failed.map(key).join(', ')})`);

  return {
    fetchedAt: new Date(oldest).toISOString(),
    source: 'CelesTrak (celestrak.org)',
    categories: CATEGORIES.map((c) => c.id),
    satellites,
    failedGroups: failedCategories(failed),
  };
}

let cached: { at: number; data: CatalogResponse } | null = null;
let inflight: Promise<CatalogResponse> | null = null;

function refresh(): Promise<CatalogResponse> {
  inflight ??= buildCatalog()
    .then((data) => {
      cached = { at: Date.now(), data };
      return data;
    })
    .catch((err) => {
      if (!cached) throw err;
      // Keep the last good catalog, and do not retry on every request while CelesTrak is down.
      cached = { ...cached, at: Date.now() - CATALOG_TTL_MS + RETRY_AFTER_FAILURE_MS };
      return cached.data;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/**
 * Catalog with a per-instance memory cache. Once a catalog has been built,
 * requests never wait on CelesTrak: an expired copy is served at once while
 * a refresh runs in the background (see `catalogRefresh`).
 */
export async function getCatalog(): Promise<CatalogResponse> {
  if (!cached) return refresh();
  if (Date.now() - cached.at >= CATALOG_TTL_MS) void refresh();
  return cached.data;
}

/** The background refresh under way, if any, so the route can keep it alive after responding. */
export function catalogRefresh(): Promise<unknown> | null {
  return inflight;
}
