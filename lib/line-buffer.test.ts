import { LineGeometry } from 'three-stdlib';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { placeholderPoints, writeStrip } from './line-buffer';

const buffer = (g: LineGeometry) => (g.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute).data;

function geometry(capacity: number) {
  const g = new LineGeometry();
  g.setPositions(placeholderPoints(capacity).flat());
  return g;
}

describe('writeStrip', () => {
  it('writes a polyline as segments into the buffer it was created with', () => {
    const g = geometry(3);
    const first = buffer(g);
    const version = first.version;
    expect(writeStrip(g, new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]), 3, 3)).toBe(true);
    expect(buffer(g)).toBe(first);
    expect(first.version).toBeGreaterThan(version);
    expect(Array.from(first.array)).toEqual([0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0]);
    expect(g.boundingSphere!.center.x).toBeCloseTo(0.5);
  });

  it('pads a shorter path with its last point, keeping the size', () => {
    const g = geometry(4);
    const first = buffer(g);
    writeStrip(g, new Float32Array([0, 0, 0, 2, 0, 0, 9, 9, 9]), 2, 4);
    expect(buffer(g)).toBe(first);
    expect(Array.from(first.array)).toEqual([0, 0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0]);
  });

  it('rebuilds a geometry of another size, releasing the old one', () => {
    const g = geometry(2);
    let disposed = false;
    g.addEventListener('dispose', () => (disposed = true));
    writeStrip(g, new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]), 3, 3);
    expect(disposed).toBe(true);
    expect(Array.from(buffer(g).array)).toEqual([0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 0]);
  });

  it('reports fewer than two points as nothing to draw', () => {
    expect(writeStrip(geometry(3), new Float32Array(9), 1, 3)).toBe(false);
  });
});
