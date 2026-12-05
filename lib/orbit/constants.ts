/** WGS-84 equatorial radius. The 3D scene uses this as its unit length. */
export const EARTH_RADIUS_KM = 6378.137;

/** WGS-84 flattening. */
export const EARTH_FLATTENING = 1 / 298.257223563;

/** Polar over equatorial radius (b/a); the globe is drawn as this ellipsoid. */
export const EARTH_POLAR_RATIO = 1 - EARTH_FLATTENING;

/** First eccentricity squared of the WGS-84 ellipsoid. */
export const EARTH_E2 = EARTH_FLATTENING * (2 - EARTH_FLATTENING);

/** Earth's gravitational parameter, km^3/s^2. */
export const MU_KM3_S2 = 398600.4418;

/** MU expressed in scene units (Earth radii^3 / s^2), for extrapolating positions. */
export const MU_SCENE = MU_KM3_S2 / EARTH_RADIUS_KM ** 3;

export const AU_KM = 149_597_870.7;

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
