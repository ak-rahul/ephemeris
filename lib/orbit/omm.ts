import { json2satrec, type SatRec } from 'satellite.js';
import { DAY_MS } from './constants';
import { tleChecksum } from './tle';

/**
 * A CCSDS Orbit Mean-Elements Message (OMM) with SGP4 mean elements, as
 * CelesTrak serves it in JSON. This replaces the two-line element format,
 * which cannot carry catalog numbers above 99999 (CelesTrak stopped adding
 * new objects to its TLE files once the 5-digit numbers ran out in 2026).
 */
export type Omm = {
  OBJECT_NAME: string;
  /** International (COSPAR) designator, e.g. "1998-067A". */
  OBJECT_ID: string;
  /** ISO 8601 UTC, usually with microseconds and no zone suffix. */
  EPOCH: string;
  /** rev/day */
  MEAN_MOTION: number;
  ECCENTRICITY: number;
  /** degrees */
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
  EPHEMERIS_TYPE: 0;
  CLASSIFICATION_TYPE: 'U' | 'C';
  NORAD_CAT_ID: number;
  ELEMENT_SET_NO: number;
  REV_AT_EPOCH: number;
  /** 1/earth radii */
  BSTAR: number;
  /** rev/day², already halved as in the TLE field */
  MEAN_MOTION_DOT: number;
  /** rev/day³, already divided by six as in the TLE field */
  MEAN_MOTION_DDOT: number;
};

const EPOCH_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)Z?$/;

function num(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '') return Number(v);
  return Number.NaN;
}

/**
 * Validate and normalise one OMM record (numbers may arrive as strings).
 * Returns null for anything SGP4 cannot use.
 */
export function toOmm(raw: unknown): Omm | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.EPOCH !== 'string' || !EPOCH_RE.test(r.EPOCH)) return null;
  if (r.EPHEMERIS_TYPE !== undefined && num(r.EPHEMERIS_TYPE) !== 0) return null;

  const omm: Omm = {
    OBJECT_NAME: typeof r.OBJECT_NAME === 'string' ? r.OBJECT_NAME.trim() : '',
    OBJECT_ID: typeof r.OBJECT_ID === 'string' ? r.OBJECT_ID.trim() : '',
    EPOCH: r.EPOCH,
    MEAN_MOTION: num(r.MEAN_MOTION),
    ECCENTRICITY: num(r.ECCENTRICITY),
    INCLINATION: num(r.INCLINATION),
    RA_OF_ASC_NODE: num(r.RA_OF_ASC_NODE),
    ARG_OF_PERICENTER: num(r.ARG_OF_PERICENTER),
    MEAN_ANOMALY: num(r.MEAN_ANOMALY),
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: r.CLASSIFICATION_TYPE === 'C' ? 'C' : 'U',
    NORAD_CAT_ID: num(r.NORAD_CAT_ID),
    ELEMENT_SET_NO: r.ELEMENT_SET_NO === undefined ? 999 : num(r.ELEMENT_SET_NO),
    REV_AT_EPOCH: r.REV_AT_EPOCH === undefined ? 0 : num(r.REV_AT_EPOCH),
    BSTAR: num(r.BSTAR),
    MEAN_MOTION_DOT: num(r.MEAN_MOTION_DOT),
    MEAN_MOTION_DDOT: r.MEAN_MOTION_DDOT === undefined ? 0 : num(r.MEAN_MOTION_DDOT),
  };

  const numbers = [
    omm.MEAN_MOTION,
    omm.ECCENTRICITY,
    omm.INCLINATION,
    omm.RA_OF_ASC_NODE,
    omm.ARG_OF_PERICENTER,
    omm.MEAN_ANOMALY,
    omm.NORAD_CAT_ID,
    omm.ELEMENT_SET_NO,
    omm.REV_AT_EPOCH,
    omm.BSTAR,
    omm.MEAN_MOTION_DOT,
    omm.MEAN_MOTION_DDOT,
  ];
  if (!numbers.every(Number.isFinite)) return null;
  if (!Number.isInteger(omm.NORAD_CAT_ID) || omm.NORAD_CAT_ID <= 0) return null;
  if (omm.MEAN_MOTION <= 0 || omm.ECCENTRICITY < 0 || omm.ECCENTRICITY >= 1) return null;
  if (omm.INCLINATION < 0 || omm.INCLINATION > 180) return null;
  if (!omm.OBJECT_NAME) omm.OBJECT_NAME = `NORAD ${omm.NORAD_CAT_ID}`;
  return omm;
}

/** SGP4 record for an OMM, or null if SGP4 initialisation fails. */
export function ommToSatrec(omm: Omm): SatRec | null {
  try {
    const rec = json2satrec(omm);
    return rec.error ? null : rec;
  } catch {
    return null;
  }
}

interface EpochParts {
  year: number;
  /** Day of the year, 1-based, with the time of day as a fraction (TLE convention). */
  dayOfYear: number;
  ms: number;
}

/** Epoch split the way the TLE format needs it, keeping sub-millisecond digits. */
export function ommEpoch(omm: Pick<Omm, 'EPOCH'>): EpochParts {
  const m = EPOCH_RE.exec(omm.EPOCH);
  if (!m) throw new Error(`bad OMM epoch ${omm.EPOCH}`);
  const [year, month, day, hour, minute] = m.slice(1, 6).map(Number);
  const seconds = Number(m[6]);
  const midnight = Date.UTC(year, month - 1, day);
  const secondsOfDay = hour * 3600 + minute * 60 + seconds;
  return {
    year,
    dayOfYear: (midnight - Date.UTC(year, 0, 1)) / DAY_MS + 1 + secondsOfDay / 86_400,
    ms: midnight + secondsOfDay * 1000,
  };
}

/** Epoch as Unix milliseconds. */
export function ommEpochMs(omm: Pick<Omm, 'EPOCH'>): number {
  return ommEpoch(omm).ms;
}

const ALPHA5 = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Five-character TLE catalog field, Alpha-5 above 99999 (A0000 = 100000), or null if too large. */
export function catalogField(noradId: number): string | null {
  if (noradId < 100_000) return String(noradId).padStart(5, '0');
  const lead = Math.floor(noradId / 10_000) - 10;
  if (lead >= ALPHA5.length) return null;
  return ALPHA5[lead] + String(noradId % 10_000).padStart(4, '0');
}

/** TLE "assumed decimal point" field, e.g. -0.000011606 -> "-11606-4". */
function expField(x: number): string {
  if (x === 0) return ' 00000+0';
  let exp = Math.floor(Math.log10(Math.abs(x))) + 1;
  let mantissa = Math.round((Math.abs(x) / 10 ** exp) * 1e5);
  if (mantissa >= 100_000) {
    mantissa = 10_000;
    exp += 1;
  }
  if (exp < -9) return ' 00000+0';
  return `${x < 0 ? '-' : ' '}${String(mantissa).padStart(5, '0')}${exp < 0 ? '-' : '+'}${Math.abs(exp)}`;
}

function signedDecimal(x: number, digits: number): string {
  const s = Math.abs(x).toFixed(digits).replace(/^0/, '');
  return (x < 0 ? '-' : ' ') + s;
}

function angle(x: number): string {
  return x.toFixed(4).padStart(8, ' ');
}

function withChecksum(line: string): string {
  return line + tleChecksum(line);
}

/**
 * Two-line element set for an OMM, for people who want to paste it into
 * other tools. Returns null when the catalog number does not fit even the
 * Alpha-5 form.
 */
export function ommToTle(omm: Omm): [line1: string, line2: string] | null {
  const cat = catalogField(omm.NORAD_CAT_ID);
  if (!cat) return null;
  const { year, dayOfYear } = ommEpoch(omm);

  const idMatch = /^(\d{4})-(\d{3})([A-Z]{1,3})$/.exec(omm.OBJECT_ID);
  const intl = idMatch ? `${idMatch[1].slice(2)}${idMatch[2]}${idMatch[3]}` : '';

  const line1 = [
    '1 ',
    cat,
    omm.CLASSIFICATION_TYPE,
    ' ',
    intl.padEnd(8, ' '),
    ' ',
    String(year % 100).padStart(2, '0'),
    dayOfYear.toFixed(8).padStart(12, '0'),
    ' ',
    signedDecimal(omm.MEAN_MOTION_DOT, 8),
    ' ',
    expField(omm.MEAN_MOTION_DDOT),
    ' ',
    expField(omm.BSTAR),
    ' 0 ',
    String(omm.ELEMENT_SET_NO % 10_000).padStart(4, ' '),
  ].join('');

  const line2 = [
    '2 ',
    cat,
    ' ',
    angle(omm.INCLINATION),
    ' ',
    angle(omm.RA_OF_ASC_NODE),
    ' ',
    omm.ECCENTRICITY.toFixed(7).slice(2),
    ' ',
    angle(omm.ARG_OF_PERICENTER),
    ' ',
    angle(omm.MEAN_ANOMALY),
    ' ',
    omm.MEAN_MOTION.toFixed(8).padStart(11, ' '),
    String(omm.REV_AT_EPOCH % 100_000).padStart(5, ' '),
  ].join('');

  return [withChecksum(line1), withChecksum(line2)];
}
