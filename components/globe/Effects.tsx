'use client';

import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';

/**
 * Cinematic pass: bloom on HDR light sources only (the Sun, city lights,
 * brightest satellites; everything else, sun glint included, stays below the 1.0
 * threshold), SMAA edge smoothing and a soft vignette.
 */
export function Effects() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.85} radius={0.72} />
      <SMAA />
      <Vignette offset={0.32} darkness={0.55} eskil={false} />
    </EffectComposer>
  );
}
