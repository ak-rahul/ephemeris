import { BufferAttribute, SphereGeometry } from 'three';
import { geodeticUp, geoToScene, type Vec3 } from './orbit/frames';

/**
 * The WGS-84 ellipsoid as a mesh whose UVs address an equirectangular
 * texture by geodetic latitude and longitude. It starts from three.js's
 * SphereGeometry, whose UVs already run linearly in latitude and longitude,
 * and moves every vertex to the ellipsoid point at the latitude/longitude its
 * UV names, with the ellipsoid's own surface normal. Map features then sit at
 * their true geodetic coordinates, as do ground tracks and the observer pin.
 */
export function earthGeometry(widthSegments = 128, heightSegments = 64, altKm = 0): SphereGeometry {
  const g = new SphereGeometry(1, widthSegments, heightSegments);
  const pos = g.getAttribute('position') as BufferAttribute;
  const normal = g.getAttribute('normal') as BufferAttribute;
  const uv = g.getAttribute('uv') as BufferAttribute;
  const p: Vec3 = [0, 0, 0];
  const n: Vec3 = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const lat = (uv.getY(i) - 0.5) * 180;
    const lon = uv.getX(i) * 360 - 180;
    geoToScene(lat, lon, altKm, p);
    geodeticUp(lat, lon, n);
    pos.setXYZ(i, p[0], p[1], p[2]);
    normal.setXYZ(i, n[0], n[1], n[2]);
  }
  g.computeBoundingSphere();
  return g;
}
