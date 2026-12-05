/** The speeds simulated time can run at, in simulated seconds per real second. */
export const RATES = [1, 10, 60, 600, 3600];

/** "10×", "1 min/s", "1 h/s". */
export function rateLabel(rate: number): string {
  return rate >= 3600 ? `${rate / 3600} h/s` : rate >= 60 ? `${rate / 60} min/s` : `${rate}×`;
}

/** The speed after `rate`, back to the first after the last; from a speed not in the list, the first. */
export function nextRate(rate: number): number {
  return RATES[(RATES.indexOf(rate) + 1) % RATES.length];
}
