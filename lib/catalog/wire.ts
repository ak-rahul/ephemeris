import type { Omm } from '@/lib/orbit/omm';
import type { CatalogResponse, Satellite, Supplemental, WireElements, WireSatellite } from './types';

export function encodeElements(o: Omm): WireElements {
  return [
    o.OBJECT_ID,
    o.EPOCH,
    o.MEAN_MOTION,
    o.ECCENTRICITY,
    o.INCLINATION,
    o.RA_OF_ASC_NODE,
    o.ARG_OF_PERICENTER,
    o.MEAN_ANOMALY,
    o.BSTAR,
    o.MEAN_MOTION_DOT,
    o.MEAN_MOTION_DDOT,
    o.ELEMENT_SET_NO,
    o.REV_AT_EPOCH,
    o.CLASSIFICATION_TYPE,
  ];
}

export function encodeSatellite(omm: Omm, categoryIndex: number, supplemental: Supplemental | null): WireSatellite {
  return [
    omm.NORAD_CAT_ID,
    omm.OBJECT_NAME,
    categoryIndex,
    encodeElements(omm),
    supplemental ? [supplemental.source, supplemental.rmsKm] : 0,
  ];
}

export function decodeOmm(noradId: number, name: string, e: WireElements): Omm {
  return {
    OBJECT_NAME: name,
    OBJECT_ID: e[0],
    EPOCH: e[1],
    MEAN_MOTION: e[2],
    ECCENTRICITY: e[3],
    INCLINATION: e[4],
    RA_OF_ASC_NODE: e[5],
    ARG_OF_PERICENTER: e[6],
    MEAN_ANOMALY: e[7],
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: e[13],
    NORAD_CAT_ID: noradId,
    ELEMENT_SET_NO: e[11],
    REV_AT_EPOCH: e[12],
    BSTAR: e[8],
    MEAN_MOTION_DOT: e[9],
    MEAN_MOTION_DDOT: e[10],
  };
}

export function decodeCatalog(catalog: CatalogResponse): Satellite[] {
  return catalog.satellites.map(([noradId, name, cat, elements, sup], index) => ({
    index,
    noradId,
    name,
    category: catalog.categories[cat] ?? 'other',
    omm: decodeOmm(noradId, name, elements),
    supplemental: sup ? { source: sup[0], rmsKm: sup[1] } : null,
  }));
}
