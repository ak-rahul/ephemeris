'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { decodeStars, type StarField as StarData } from '@/lib/stars';

const RADIUS = 500;

const vertex = /* glsl */ `
  attribute float magnitude;
  attribute vec3 color;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    // Apparent brightness relative to a magnitude 1 star.
    float flux = pow(10.0, -0.4 * (magnitude - 1.0));
    gl_PointSize = clamp(2.2 * sqrt(flux) + 1.1, 1.1, 7.0) * uPixelRatio;
    vAlpha = clamp(0.25 + 0.75 * flux, 0.12, 1.0);
    vColor = color;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 4.0) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

/**
 * The real night sky: every naked-eye star of the Bright Star Catalogue at
 * its true position (precessed to today) in the scene's inertial frame, with
 * its colour and brightness. Drawn on a sphere that travels with the camera,
 * so the stars behave as if infinitely far away.
 */
export function StarField() {
  const [stars, setStars] = useState<StarData | null>(null);
  const group = useRef<THREE.Group>(null);
  const dpr = useThree((s) => s.viewport.dpr);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/data/stars.bin', { signal: controller.signal })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((buf) => setStars(decodeStars(buf, Date.now())))
      .catch((err: Error) => err.name !== 'AbortError' && console.warn('Star catalogue unavailable', err.message));
    return () => controller.abort();
  }, []);

  const geometry = useMemo(() => {
    if (!stars) return null;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(stars.count * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = stars.directions[i] * RADIUS;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(stars.colors, 3));
    g.setAttribute('magnitude', new THREE.BufferAttribute(stars.magnitudes, 1));
    return g;
  }, [stars]);

  const uniforms = useMemo(() => ({ uPixelRatio: { value: dpr } }), [dpr]);

  useEffect(() => () => geometry?.dispose(), [geometry]);

  useFrame(({ camera }) => {
    group.current?.position.copy(camera.position);
  });

  if (!geometry) return null;
  return (
    <group ref={group}>
      <points geometry={geometry} frustumCulled={false} renderOrder={-1}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={vertex}
          fragmentShader={fragment}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
