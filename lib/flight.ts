import * as THREE from 'three';

const fromDir = new THREE.Vector3();
const toDir = new THREE.Vector3();
const full = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const IDENTITY = new THREE.Quaternion();

/**
 * Camera position a fraction `k` (0 to 1) of the way through a flight. The
 * direction swings around the Earth's centre and the distance changes
 * geometrically, so the camera never cuts through the globe (it stays at
 * least as far out as the nearer end) and zooms at an even pace however far
 * it travels. A straight line between two sides of the globe passes through it.
 */
export function flightPosition(from: THREE.Vector3, to: THREE.Vector3, k: number, out: THREE.Vector3): THREE.Vector3 {
  const r0 = from.length();
  const r1 = to.length();
  fromDir.copy(from).divideScalar(r0);
  toDir.copy(to).divideScalar(r1);
  full.setFromUnitVectors(fromDir, toDir);
  // Not in place: slerpQuaternions copies its first argument into the target before reading the second.
  turn.slerpQuaternions(IDENTITY, full, k);
  return out
    .copy(fromDir)
    .applyQuaternion(turn)
    .multiplyScalar(r0 * (r1 / r0) ** k);
}
