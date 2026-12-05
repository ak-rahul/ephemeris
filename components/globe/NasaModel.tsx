'use client';

import { useGLTF } from '@react-three/drei';
import { Suspense, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { FallbackBoundary } from './SceneBoundary';

/*
 * NASA's own models (NASA 3D Resources, github.com/nasa/NASA-3D-Resources),
 * re-encoded without Draco (quantized meshes and WebP textures) so they load
 * with no decoder and no third-party request: about 190 KB for the ISS and
 * 330 KB for Hubble. scripts/build-models.sh rebuilds them.
 *
 * `axes` turns the model's own axes into the close-up frame (+x along-track,
 * +y cross-track, +z toward the Earth); each row is that frame axis written
 * in model axes. `span` is the longest side, in the procedural models' units.
 */
const MODELS = {
  // Truss across the direction of travel, modules along it, zenith up.
  25544: { url: '/models/iss.glb', span: 19, axes: [0, 0, -1, 1, 0, 0, 0, -1, 0] },
  // Tube along the direction of travel, wings across it.
  20580: { url: '/models/hubble.glb', span: 12, axes: [0, 1, 0, 1, 0, 0, 0, 0, -1] },
} as const satisfies Record<number, { url: string; span: number; axes: readonly number[] }>;

export type NasaModelId = keyof typeof MODELS;

export function nasaModelFor(noradId: number): NasaModelId | null {
  return noradId in MODELS ? (noradId as NasaModelId) : null;
}

const box = new THREE.Box3();
const centre = new THREE.Vector3();
const size = new THREE.Vector3();

/** One NASA model, centred, oriented into the satellite's orbital frame and scaled to match the procedural ones. */
export function NasaModel({ id }: { id: NasaModelId }) {
  const spec = MODELS[id];
  // No Draco or Meshopt: the files need neither, and both decoders would load code from elsewhere.
  const { scene } = useGLTF(spec.url, false, false);

  const object = useMemo(() => {
    const model = scene.clone(true);
    box.setFromObject(model);
    box.getCenter(centre);
    box.getSize(size);
    model.position.copy(centre).negate();
    const frame = new THREE.Group();
    frame.add(model);
    frame.scale.setScalar(spec.span / Math.max(size.x, size.y, size.z));
    const [a, b, c, d, e, f, g, h, i] = spec.axes;
    frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1));
    return frame;
  }, [scene, spec]);

  return <primitive object={object} />;
}

/**
 * NASA's model where it loads, the procedural stand-in while it loads and
 * for good if it cannot (offline, blocked, a corrupt file): a failed model
 * must never take the globe down with it.
 */
export function NasaModelOr({ id, fallback }: { id: NasaModelId; fallback: ReactNode }) {
  return (
    <FallbackBoundary fallback={fallback} what="The close-up model">
      <Suspense fallback={fallback}>
        <NasaModel id={id} />
      </Suspense>
    </FallbackBoundary>
  );
}
