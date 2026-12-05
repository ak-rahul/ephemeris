import { DEG, RAD } from './orbit/constants';

export type Vec3 = [number, number, number];

/** A direction in the sky as a unit vector on local axes: x east, y north, z up. */
export function skyVector(azimuthDeg: number, elevationDeg: number): Vec3 {
  const az = azimuthDeg * DEG;
  const el = elevationDeg * DEG;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
}

/** Where a view looks and which way is up on screen, on the same local axes. */
export interface ViewBasis {
  forward: Vec3;
  up: Vec3;
  right: Vec3;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The view through a phone's back camera from its orientation (W3C
 * DeviceOrientation: alpha about the vertical, measured from north, beta
 * front-to-back tilt, gamma left-to-right, degrees). The rotation is
 * Rz(alpha)·Rx(beta)·Ry(gamma); the camera looks down the device's −z.
 * `screenDeg` is the screen's own turn (screen.orientation.angle: 0 upright,
 * 90 turned a quarter anticlockwise into landscape): the top of the picture
 * is the device's +y turned back by it, the device's right edge at 90.
 */
export function basisFromOrientation(alpha: number, beta: number, gamma: number, screenDeg = 0): ViewBasis {
  const [cA, sA] = [Math.cos(alpha * DEG), Math.sin(alpha * DEG)];
  const [cB, sB] = [Math.cos(beta * DEG), Math.sin(beta * DEG)];
  const [cG, sG] = [Math.cos(gamma * DEG), Math.sin(gamma * DEG)];
  const [cS, sS] = [Math.cos(screenDeg * DEG), Math.sin(screenDeg * DEG)];
  // The device's x and y axes on the local axes: the first two columns of the rotation.
  const x: Vec3 = [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG];
  const y: Vec3 = [-sA * cB, cA * cB, sB];
  const z: Vec3 = [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG];
  const up: Vec3 = [sS * x[0] + cS * y[0], sS * x[1] + cS * y[1], sS * x[2] + cS * y[2]];
  const forward: Vec3 = [-z[0], -z[1], -z[2]];
  return { forward, up, right: cross(forward, up) };
}

/**
 * The screen's turn from upright, degrees, anticlockwise. From
 * screen.orientation where the browser has it; older iOS (before 16.4) only
 * has window.orientation, the same angle from −90 to 180; 0 if neither.
 */
export function screenAngle(): number {
  const angle = globalThis.screen?.orientation?.angle;
  if (typeof angle === 'number') return angle;
  const legacy = (globalThis as { orientation?: unknown }).orientation;
  return typeof legacy === 'number' ? (legacy + 360) % 360 : 0;
}

/** The view looking toward a bearing and elevation, level (no roll): for dragging on a screen without sensors. */
export function basisFromLook(azimuthDeg: number, elevationDeg: number): ViewBasis {
  const forward = skyVector(azimuthDeg, elevationDeg);
  const up = skyVector(azimuthDeg, elevationDeg + 90);
  return { forward, up, right: cross(forward, up) };
}

/** Bearing and elevation the view looks toward, degrees. */
export function lookOf(basis: ViewBasis): { azimuthDeg: number; elevationDeg: number } {
  const [x, y, z] = basis.forward;
  return {
    azimuthDeg: (((Math.atan2(x, y) * RAD) % 360) + 360) % 360,
    elevationDeg: Math.asin(Math.max(-1, Math.min(1, z))) * RAD,
  };
}

/**
 * Screen position of a sky direction for a view `width` × `height` pixels
 * with a vertical field of view `fovDeg`, or null when behind the viewer.
 */
export function project(
  v: Vec3,
  basis: ViewBasis,
  width: number,
  height: number,
  fovDeg: number,
): { x: number; y: number } | null {
  const depth = dot(v, basis.forward);
  if (depth <= 0.01) return null;
  const focal = height / 2 / Math.tan((fovDeg * DEG) / 2);
  return {
    x: width / 2 + (dot(v, basis.right) / depth) * focal,
    y: height / 2 - (dot(v, basis.up) / depth) * focal,
  };
}

/** iOS reports a compass heading (clockwise from north) instead of an absolute alpha; alpha runs the other way. */
export function alphaFromHeading(headingDeg: number): number {
  return (360 - headingDeg) % 360;
}
