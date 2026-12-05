/**
 * A rough read of how much graphics work this device should be asked to do.
 * Phones, tablets and machines with few cores or little memory get the
 * lighter path: 2k textures, a lower pixel ratio and no post-processing.
 */
export function isLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  // Chromium only; others report undefined and are judged on the rest.
  const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return coarse || cores <= 4 || memoryGb <= 4;
}

/** Highest pixel ratio worth rendering at: past about 1.75 the cost grows faster than anyone can see. */
export function maxPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  return Math.min(window.devicePixelRatio || 1, isLowPowerDevice() ? 1.5 : 1.75);
}
