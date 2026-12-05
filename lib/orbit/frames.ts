import { DEG, EARTH_E2, EARTH_POLAR_RATIO, EARTH_RADIUS_KM } from './constants';

export type Vec3 = [number, number, number];

/*
 * Scene convention
 * ----------------
 * The world frame of the 3D scene IS the Earth-centred inertial frame (TEME,
 * what SGP4 outputs), scaled so that 1 unit = 1 Earth radius, with three.js
 * Y-up axes:
 *
 *   scene.x =  eci.x   (vernal equinox)
 *   scene.y =  eci.z   (north pole)
 *   scene.z = -eci.y
 *
 * This is a proper rotation (no mirroring). The Earth mesh spins about
 * scene.y by GMST, so anything expressed in Earth-fixed (ECF) coordinates can
 * be placed in a child of the Earth group with the same axis mapping.
 *
 * With that mapping three.js SphereGeometry's default UVs line up with an
 * equirectangular texture with no offset: longitude 0 lands on +x and
 * longitude +90 (east) on -z. lib/orbit/frames.test.ts checks this.
 */

export function eciToScene(x: number, y: number, z: number, out: Vec3 = [0, 0, 0]): Vec3 {
  out[0] = x / EARTH_RADIUS_KM;
  out[1] = z / EARTH_RADIUS_KM;
  out[2] = -y / EARTH_RADIUS_KM;
  return out;
}

/** Same axis mapping for ECF vectors, used inside the rotating Earth group. */
export const ecfToScene = eciToScene;

/** Unit vector (ECI) to scene direction, without scaling. */
export function eciDirToScene(d: Vec3): Vec3 {
  return [d[0], d[2], -d[1]];
}

/**
 * Geodetic latitude/longitude/height on the WGS-84 ellipsoid to Earth-fixed
 * scene coordinates. The globe is drawn as the same ellipsoid, so a point
 * placed with this lands exactly on the texture's latitude and longitude.
 */
export function geoToScene(latDeg: number, lonDeg: number, altKm = 0, out: Vec3 = [0, 0, 0]): Vec3 {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  // Prime-vertical radius of curvature, in Earth radii.
  const n = 1 / Math.sqrt(1 - EARTH_E2 * sinLat * sinLat);
  const h = altKm / EARTH_RADIUS_KM;
  out[0] = (n + h) * cosLat * Math.cos(lon);
  out[1] = (n * (1 - EARTH_E2) + h) * sinLat;
  out[2] = -(n + h) * cosLat * Math.sin(lon);
  return out;
}

/** Outward surface normal (local "up") at a geodetic latitude/longitude, in Earth-fixed scene axes. */
export function geodeticUp(latDeg: number, lonDeg: number, out: Vec3 = [0, 0, 0]): Vec3 {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  out[0] = Math.cos(lat) * Math.cos(lon);
  out[1] = Math.sin(lat);
  out[2] = -Math.cos(lat) * Math.sin(lon);
  return out;
}

/**
 * Factor k such that k * (x, y, z) lies on the ellipsoid's surface (scene
 * axes, y polar). Used to drop directions onto the globe.
 */
export function toEllipsoidScale(x: number, y: number, z: number): number {
  const yy = y / EARTH_POLAR_RATIO;
  return 1 / Math.sqrt(x * x + yy * yy + z * z);
}

/** Rotate an ECI vector to ECF by GMST (radians). */
export function eciToEcfVec(v: Vec3, gmst: number): Vec3 {
  const c = Math.cos(gmst);
  const s = Math.sin(gmst);
  return [c * v[0] + s * v[1], -s * v[0] + c * v[1], v[2]];
}
