/**
 * Taking a picture of the globe. The WebGL canvas keeps its pixels only
 * until the frame is shown, so a picture is asked of the scene, which copies
 * them out right after it next draws (components/globe/Capture.tsx).
 */
type Grab = () => Promise<HTMLCanvasElement>;

let grab: Grab | null = null;

export function setGlobeGrab(fn: Grab | null) {
  grab = fn;
}

/** A copy of the globe as last drawn, or null when there is no globe on screen. */
export function grabGlobe(): Promise<HTMLCanvasElement> | null {
  return grab ? grab() : null;
}

/** The file name for a picture taken at `ms`: ephemeris-2026-12-05-1942.png, in UTC. */
export function pictureName(ms: number): string {
  const iso = new Date(ms).toISOString();
  return `ephemeris-${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}.png`;
}
