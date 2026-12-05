import { WADA } from '@/lib/palette';

/**
 * Satellite categories shown in the UI. Each maps to one or more CelesTrak
 * "GP" groups. A satellite listed in several groups gets the first category
 * here that claims it, so the order is a priority order. Anything in the
 * "active" catalog that no category claims becomes "other".
 *
 * Some categories also name CelesTrak "supplemental GP" files. Those are
 * fitted by CelesTrak to the operators' own ephemerides (SpaceX, OneWeb,
 * Planet...) and are usually far more accurate than the public catalog, so
 * they replace the standard element set of any satellite they cover.
 */
export interface Category {
  id: string;
  label: string;
  description: string;
  /** CelesTrak GROUP names. */
  groups: string[];
  /** CelesTrak supplemental GP FILE names. */
  supplemental?: string[];
  /** Dot colour on the globe and in the legend. */
  color: string;
}

export const CATEGORIES: Category[] = [
  {
    id: 'stations',
    label: 'Space stations',
    description: 'ISS, Tiangong and visiting vehicles',
    groups: ['stations'],
    supplemental: ['iss'],
    color: WADA.lemonYellow,
  },
  {
    id: 'navigation',
    label: 'Navigation',
    description: 'GPS, GLONASS, Galileo and BeiDou',
    groups: ['gps-ops', 'glo-ops', 'galileo', 'beidou'],
    supplemental: ['gps', 'glonass'],
    color: WADA.nightGreen,
  },
  {
    id: 'weather',
    label: 'Weather',
    description: 'Meteorological satellites',
    groups: ['weather'],
    color: WADA.calamineBlue,
  },
  {
    id: 'earth-obs',
    label: 'Earth observation',
    description: 'Imaging and Earth-resource satellites',
    groups: ['resource', 'planet'],
    supplemental: ['planet'],
    color: WADA.seaGreen,
  },
  {
    id: 'science',
    label: 'Science',
    description: 'Space telescopes and science missions',
    groups: ['science'],
    color: WADA.lilac,
  },
  {
    id: 'geo',
    label: 'Geostationary',
    description: 'Communications satellites in geostationary orbit',
    groups: ['geo'],
    color: WADA.yellowOrange,
  },
  {
    id: 'amateur',
    label: 'Amateur radio',
    description: 'Ham radio satellites you can listen to',
    groups: ['amateur'],
    color: WADA.corinthianPink,
  },
  {
    id: 'iridium',
    label: 'Iridium',
    description: 'Iridium NEXT phone and data constellation',
    groups: ['iridium-NEXT'],
    supplemental: ['iridium'],
    color: WADA.citronYellow,
  },
  {
    id: 'oneweb',
    label: 'OneWeb',
    description: 'Eutelsat OneWeb broadband constellation',
    groups: ['oneweb'],
    supplemental: ['oneweb'],
    color: WADA.olympicBlue,
  },
  {
    id: 'kuiper',
    label: 'Kuiper',
    description: 'Amazon Project Kuiper broadband constellation',
    groups: ['kuiper'],
    supplemental: ['kuiper'],
    color: WADA.cobaltGreen,
  },
  {
    id: 'starlink',
    label: 'Starlink',
    description: 'SpaceX Starlink broadband constellation',
    groups: ['starlink'],
    supplemental: ['starlink'],
    color: WADA.salviaBlue,
  },
  {
    id: 'bright',
    label: 'Bright objects',
    description: 'The ~150 brightest objects, many of them old rocket bodies',
    groups: ['visual'],
    color: WADA.naplesYellow,
  },
  {
    id: 'other',
    label: 'Other active',
    description: 'Every other active payload',
    groups: ['active'],
    color: WADA.warmGray,
  },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
