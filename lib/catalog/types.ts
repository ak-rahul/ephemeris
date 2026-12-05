import type { Omm } from '@/lib/orbit/omm';

/**
 * Mean elements on the wire, in a fixed order. The catalog holds ~16k
 * satellites, so tuples keep the payload about a third the size of OMM
 * objects with their long keys.
 */
export type WireElements = [
  objectId: string,
  epoch: string,
  meanMotion: number,
  eccentricity: number,
  inclination: number,
  raan: number,
  argPericenter: number,
  meanAnomaly: number,
  bstar: number,
  meanMotionDot: number,
  meanMotionDdot: number,
  elementSetNo: number,
  revAtEpoch: number,
  classification: 'U' | 'C',
];

/** Where a satellite's elements came from when not the standard public catalog. */
export interface Supplemental {
  /** CelesTrak's DATA_SOURCE, e.g. "SpaceX-E" (operator ephemeris). */
  source: string;
  /** RMS of CelesTrak's fit to that ephemeris, km, if given. */
  rmsKm: number | null;
}

export type WireSatellite = [
  noradId: number,
  name: string,
  categoryIndex: number,
  elements: WireElements,
  supplemental: [source: string, rmsKm: number | null] | 0,
];

export interface CatalogResponse {
  /** Oldest download time among the CelesTrak files used (ISO 8601). */
  fetchedAt: string;
  source: string;
  categories: string[];
  satellites: WireSatellite[];
  /** Labels of categories with a CelesTrak group that could not be loaded, if any. */
  failedGroups: string[];
}

export interface Satellite {
  /** Index into the catalog arrays; also the index in the GPU buffers. */
  index: number;
  noradId: number;
  name: string;
  category: string;
  omm: Omm;
  supplemental: Supplemental | null;
}
