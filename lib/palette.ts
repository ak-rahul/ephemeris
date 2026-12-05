/**
 * Colours from Sanzo Wada's "A Dictionary of Color Combinations"
 * (配色総鑑, 1933), using the values digitised by Matt DesLauriers
 * (github.com/mattdesl/dictionary-of-colour-combinations).
 *
 * The interface chrome follows Wada's combination 139 (Salvia Blue, Neutral
 * Gray, Deep Indigo). Accents come from combinations that share its Deep
 * Indigo: 232 (Pinkish Cinnamon), 6 (Grenadine Pink) and 155 (Jasper Red).
 * The same values are mirrored as CSS variables in app/globals.css.
 */
export const WADA = {
  deepIndigo: '#051230',
  darkTyrianBlue: '#12354e',
  slate: '#34454c',
  salviaBlue: '#97acc8',
  neutralGray: '#b6bfc1',
  sulpherYellow: '#f5ecc2',
  naplesYellow: '#fbe6a0',
  pinkishCinnamon: '#eeb480',
  grenadinePink: '#f48067',
  jasperRed: '#eb5324',
  cobaltGreen: '#96d1aa',
  creamYellow: '#fdbf68',

  // Satellite categories: picked for a minimum CIE76 ΔE of 21 between any
  // two of them (and the two accents above) on the Deep Indigo background.
  lemonYellow: '#f8ed43',
  nightGreen: '#87c540',
  calamineBlue: '#78cdd0',
  seaGreen: '#00b49b',
  lilac: '#b984af',
  yellowOrange: '#f99d1b',
  corinthianPink: '#f8b6ba',
  citronYellow: '#b2b73e',
  olympicBlue: '#5a82b3',
  warmGray: '#a1a39a',
} as const;

/** The scene's background: space, a shade under Deep Indigo. Mirrored as --color-space. */
export const SPACE = '#02060f';
/** Solar cells on the close-up models, a deeper Olympic Blue. */
export const SOLAR_CELL = '#1c4286';
/** The globe before its imagery has streamed in. */
export const EARTH_PLACEHOLDER = '#0a2440';

/** The selected satellite's marker, orbit and ground track. */
export const HIGHLIGHT = WADA.pinkishCinnamon;
/** The observer's pin. */
export const OBSERVER = WADA.grenadinePink;
