import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flightPosition } from './flight';

const at = (from: THREE.Vector3, to: THREE.Vector3, k: number) => flightPosition(from, to, k, new THREE.Vector3());

describe('flightPosition', () => {
  it('starts and ends exactly at the two ends', () => {
    const from = new THREE.Vector3(2.2, 1.4, 3.2);
    const to = new THREE.Vector3(-1, 0.3, 0.5);
    expect(at(from, to, 0).distanceTo(from)).toBeLessThan(1e-9);
    expect(at(from, to, 1).distanceTo(to)).toBeLessThan(1e-9);
  });

  it('goes around the globe, not through it, to the far side', () => {
    const from = new THREE.Vector3(0, 0, 3);
    const to = new THREE.Vector3(0.01, 0, -2);
    for (let k = 0; k <= 1; k += 0.05) expect(at(from, to, k).length()).toBeGreaterThanOrEqual(2 - 1e-9);
  });

  it('zooms at an even pace: halfway in time is the geometric mean of the distances', () => {
    const from = new THREE.Vector3(0, 0, 40);
    const to = new THREE.Vector3(0, 0, 1.1);
    expect(at(from, to, 0.5).length()).toBeCloseTo(Math.sqrt(40 * 1.1), 9);
  });
});
