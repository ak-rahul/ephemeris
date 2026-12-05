import { geodeticToEcf } from 'satellite.js';
import { SphereGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { earthGeometry } from '../earth-geometry';
import { occludedByEarth } from '../picking';
import { EARTH_POLAR_RATIO, EARTH_RADIUS_KM } from './constants';
import { ecfToScene, eciToScene, geodeticUp, geoToScene, toEllipsoidScale } from './frames';

describe('scene frame', () => {
  it('maps ECI to a right-handed Y-up frame without mirroring', () => {
    const x = new Vector3(...eciToScene(EARTH_RADIUS_KM, 0, 0));
    const y = new Vector3(...eciToScene(0, EARTH_RADIUS_KM, 0));
    const z = new Vector3(...eciToScene(0, 0, EARTH_RADIUS_KM));
    expect(z.toArray()).toEqual([0, 1, -0]);
    // x cross y must equal z in a proper rotation
    expect(x.clone().cross(y).distanceTo(z)).toBeLessThan(1e-12);
  });

  it('uses the same longitude convention as three.js SphereGeometry UVs', () => {
    // Regression test for the old east-west mirroring bug: on the plain
    // sphere, every vertex's UV direction must match our lat/lon direction.
    const sphere = new SphereGeometry(1, 72, 36);
    const pos = sphere.getAttribute('position');
    const uv = sphere.getAttribute('uv');
    let checked = 0;
    for (let i = 0; i < pos.count; i++) {
      const lat = (uv.getY(i) - 0.5) * 180;
      const lon = uv.getX(i) * 360 - 180;
      if (Math.abs(lat) > 89) continue;
      const expected = new Vector3(...geodeticUp(lat, lon));
      const actual = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      expect(actual.distanceTo(expected)).toBeLessThan(1e-6);
      checked++;
    }
    expect(checked).toBeGreaterThan(2000);
  });

  it('puts east longitudes on -z', () => {
    const [x, , z] = geoToScene(0, 90);
    expect(x).toBeCloseTo(0, 12);
    expect(z).toBeCloseTo(-1, 12);
  });
});

describe('WGS-84 ellipsoid', () => {
  it('agrees with satellite.js geodetic to ECF conversion', () => {
    for (const [lat, lon, h] of [
      [0, 0, 0],
      [51.48, -0.0015, 0.05],
      [-33.86, 151.21, 0.1],
      [89.9, 45, 0],
      [27.99, 86.93, 8.85],
    ]) {
      const e = geodeticToEcf({ latitude: (lat * Math.PI) / 180, longitude: (lon * Math.PI) / 180, height: h });
      const expected = ecfToScene(e.x, e.y, e.z);
      const actual = geoToScene(lat, lon, h);
      for (let k = 0; k < 3; k++) expect(actual[k] * EARTH_RADIUS_KM).toBeCloseTo(expected[k] * EARTH_RADIUS_KM, 6);
    }
  });

  it('has the polar radius 21.4 km shorter than the equatorial one', () => {
    expect((1 - geoToScene(90, 0)[1]) * EARTH_RADIUS_KM).toBeCloseTo(21.385, 2);
  });

  it('builds a globe mesh whose UVs name each vertex geodetic position', () => {
    const g = earthGeometry(72, 36);
    const pos = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const lat = (uv.getY(i) - 0.5) * 180;
      const lon = uv.getX(i) * 360 - 180;
      const p = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      expect(p.distanceTo(new Vector3(...geoToScene(lat, lon)))).toBeLessThan(1e-6);
      // On the surface, with the ellipsoid normal (the gradient of x² + (y/b)² + z²).
      expect(toEllipsoidScale(p.x, p.y, p.z)).toBeCloseTo(1, 6);
      const grad = new Vector3(p.x, p.y / EARTH_POLAR_RATIO ** 2, p.z).normalize();
      const n = new Vector3(normal.getX(i), normal.getY(i), normal.getZ(i));
      expect(n.distanceTo(grad)).toBeLessThan(1e-6);
    }
  });

  it('occludes points behind the ellipsoid but not beside it', () => {
    // Camera far out on +x: a point well above the north pole is visible, one behind the Earth is not.
    expect(occludedByEarth(5, 0, 0, -2, 0, 0)).toBe(true);
    expect(occludedByEarth(5, 0, 0, 0, 1.5, 0)).toBe(false);
    // Grazing the pole: inside a unit sphere, outside the flattened Earth.
    expect(occludedByEarth(5, 0.998, 0, -5, 0.998, 0)).toBe(false);
    expect(occludedByEarth(5, 0.99, 0, -5, 0.99, 0)).toBe(true);
  });
});
