/**
 * Catalog details for one object from CelesTrak's SATCAT: what it is, who
 * owns it, when and where it was launched, and its radar cross-section.
 */
export interface SatcatRecord {
  noradId: number;
  name: string;
  objectId: string;
  /** PAY, R/B, DEB or UNK */
  objectType: string;
  /** "+" operational, "-" non-operational, "P" partially, "B" backup, "S" spare, "X" extended, "D" decayed, "?" unknown */
  opsStatus: string;
  owner: string;
  launchDate: string | null;
  launchSite: string;
  decayDate: string | null;
  /** Radar cross-section, m², if published. */
  rcsM2: number | null;
}

export function toSatcatRecord(raw: unknown): SatcatRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const noradId = Number(r.NORAD_CAT_ID);
  if (!Number.isInteger(noradId) || noradId <= 0) return null;
  const rcs = r.RCS === null || r.RCS === undefined || r.RCS === '' ? Number.NaN : Number(r.RCS);
  return {
    noradId,
    name: str(r.OBJECT_NAME),
    objectId: str(r.OBJECT_ID),
    objectType: str(r.OBJECT_TYPE) || 'UNK',
    opsStatus: str(r.OPS_STATUS_CODE) || '?',
    owner: str(r.OWNER),
    launchDate: str(r.LAUNCH_DATE) || null,
    launchSite: str(r.LAUNCH_SITE),
    decayDate: str(r.DECAY_DATE) || null,
    rcsM2: Number.isFinite(rcs) ? rcs : null,
  };
}

export const OBJECT_TYPES: Record<string, string> = {
  PAY: 'Payload',
  'R/B': 'Rocket body',
  DEB: 'Debris',
  UNK: 'Unknown',
};

export const OPS_STATUS: Record<string, string> = {
  '+': 'Operational',
  '-': 'Not operational',
  P: 'Partially operational',
  B: 'Backup',
  S: 'Spare',
  X: 'Extended mission',
  D: 'Decayed',
  '?': 'Unknown',
};

/** The most common SATCAT owner codes; anything else is shown as the code. */
export const OWNERS: Record<string, string> = {
  US: 'United States',
  PRC: 'China',
  CIS: 'Russia / CIS',
  UK: 'United Kingdom',
  FR: 'France',
  GER: 'Germany',
  IT: 'Italy',
  JPN: 'Japan',
  IND: 'India',
  ESA: 'European Space Agency',
  EUME: 'EUMETSAT',
  EUTE: 'Eutelsat',
  ISS: 'International Space Station partners',
  SES: 'SES',
  ITSO: 'Intelsat',
  O3B: 'O3b (SES)',
  GLOB: 'Globalstar',
  ORB: 'Orbcomm',
  IRID: 'Iridium',
  CA: 'Canada',
  SKOR: 'South Korea',
  ISRA: 'Israel',
  UAE: 'United Arab Emirates',
  BRAZ: 'Brazil',
  AUS: 'Australia',
  SPN: 'Spain',
  NOR: 'Norway',
  FIN: 'Finland',
  TURK: 'Türkiye',
  SAUD: 'Saudi Arabia',
  ARGN: 'Argentina',
  LUXE: 'Luxembourg',
};

/** The most common SATCAT launch site codes. */
export const LAUNCH_SITES: Record<string, string> = {
  AFETR: 'Cape Canaveral / Kennedy, USA',
  AFWTR: 'Vandenberg, USA',
  WLPIS: 'Wallops Island, USA',
  KODAK: 'Kodiak, USA',
  RLLB: 'Rocket Lab LC-1, New Zealand',
  TYMSC: 'Baikonur, Kazakhstan',
  PLMSC: 'Plesetsk, Russia',
  VOSTO: 'Vostochny, Russia',
  KYMSC: 'Kapustin Yar, Russia',
  JSC: 'Jiuquan, China',
  TSC: 'Taiyuan, China',
  XSC: 'Xichang, China',
  WSC: 'Wenchang, China',
  YSLA: 'Yellow Sea platform, China',
  FRGUI: 'Kourou, French Guiana',
  SRILR: 'Sriharikota, India',
  TANSC: 'Tanegashima, Japan',
  KSCUT: 'Uchinoura, Japan',
  NSC: 'Naro, South Korea',
  SEMLS: 'Semnan, Iran',
  SMTS: 'Shahrud, Iran',
  YAVNE: 'Palmachim, Israel',
  ERAS: 'Pegasus air launch',
  SEAL: 'Sea Launch',
};

/** Rough size from radar cross-section, as SATCAT users usually bin it. */
export function sizeFromRcs(rcsM2: number | null): string | null {
  if (rcsM2 === null) return null;
  if (rcsM2 < 0.1) return 'Small (RCS < 0.1 m²)';
  if (rcsM2 < 1) return 'Medium (RCS 0.1–1 m²)';
  return `Large (RCS ${rcsM2 >= 10 ? Math.round(rcsM2) : rcsM2.toFixed(1)} m²)`;
}
