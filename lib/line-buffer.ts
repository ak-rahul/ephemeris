import type * as THREE from 'three';
import type { LineGeometry } from 'three-stdlib';

/** `n` points at the origin: a stand-in polyline that reserves a line's buffer at its full size. */
export function placeholderPoints(n: number): [number, number, number][] {
  return Array.from({ length: n }, () => [0, 0, 0]);
}

/**
 * Write a polyline (x, y, z per point; the first `count` points of `points`)
 * into a fat-line geometry holding `capacity` points, overwriting its GPU
 * buffer in place. Points past `count` repeat the last one, as zero-length
 * segments that draw nothing.
 *
 * The size must stay fixed: three.js counts a fat line's segments once, at
 * its first draw, and a larger buffer set later would draw only that many.
 * Should the geometry hold a different size (it was not created with
 * `placeholderPoints(capacity)`), it is released and rebuilt at `capacity`.
 *
 * Returns false when there are too few points to draw.
 */
export function writeStrip(geometry: LineGeometry, points: Float32Array, count: number, capacity: number): boolean {
  const n = Math.min(count, capacity);
  const last = Math.max(0, n - 1) * 3;
  const at = (i: number) => (i < n ? i * 3 : last);
  const data = (geometry.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute | undefined)?.data;

  if (!data || data.array.length !== (capacity - 1) * 6) {
    const strip = new Float32Array(capacity * 3);
    for (let i = 0; i < capacity; i++) strip.set(points.subarray(at(i), at(i) + 3), i * 3);
    // Releasing the old buffers also clears three's cached segment count.
    geometry.dispose();
    geometry.setPositions(strip);
    return n >= 2;
  }

  const seg = data.array as Float32Array;
  for (let i = 0; i < capacity - 1; i++) {
    const a = at(i);
    const b = at(i + 1);
    const s = i * 6;
    seg[s] = points[a];
    seg[s + 1] = points[a + 1];
    seg[s + 2] = points[a + 2];
    seg[s + 3] = points[b];
    seg[s + 4] = points[b + 1];
    seg[s + 5] = points[b + 2];
  }
  data.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return n >= 2;
}
