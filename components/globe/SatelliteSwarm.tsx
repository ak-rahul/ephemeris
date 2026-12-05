'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CATEGORY_BY_ID } from '@/lib/catalog/groups';
import { clock } from '@/lib/clock';
import { shownBy } from '@/lib/filters';
import { eciDirToScene } from '@/lib/orbit/frames';
import { sunDirectionEci } from '@/lib/orbit/sun';
import { WADA } from '@/lib/palette';
import { useApp } from '@/lib/store';
import type { Swarm } from '@/lib/swarm';

const vertexShader = /* glsl */ `
  attribute vec3 color;
  attribute float shown;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3 uSunDir;
  uniform int uHidden;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;

    // Satellites inside Earth's (cylindrical) shadow are drawn dimmer,
    // exactly as they would look from the ground: unlit.
    float s = dot(position, uSunDir);
    vec3 perp = position - s * uSunDir;
    float shadow = (s < 0.0 && dot(perp, perp) < 1.0) ? 1.0 : 0.0;
    // Sunlit satellites are a little brighter than white so the bloom pass gives the brightest a halo.
    vColor = color * mix(1.25, 0.3, shadow);

    // Failed propagations sit at the origin; hide them along with filtered categories.
    vAlpha = shown * step(0.5, dot(position, position));
    // The selected satellite is drawn by its own marker.
    if (gl_VertexID == uHidden) vAlpha = 0.0;
    gl_PointSize = vAlpha * uSize * uPixelRatio * clamp(3.2 / -mv.z, 0.55, 2.2);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5 || vAlpha < 0.5) discard;
    float a = smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(vColor, a);
  }
`;

function updateUniforms(material: THREE.ShaderMaterial, pixelRatio: number, t: number, hidden: number | null) {
  material.uniforms.uHidden.value = hidden ?? -1;
  material.uniforms.uPixelRatio.value = pixelRatio;
  material.uniforms.uSunDir.value.set(...eciDirToScene(sunDirectionEci(t)));
}

/** Every satellite in the catalog as one GPU point cloud (a single draw call). */
export function SatelliteSwarm({ swarm }: { swarm: Swarm }) {
  const satellites = useApp((s) => s.satellites);
  const hiddenCategories = useApp((s) => s.hiddenCategories);
  const hiddenOrbits = useApp((s) => s.hiddenOrbits);
  const orbits = useApp((s) => s.orbits);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(swarm.positions, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', position);

    const colors = new Float32Array(swarm.count * 3);
    const c = new THREE.Color();
    satellites.forEach((sat, i) => {
      c.set(CATEGORY_BY_ID.get(sat.category)?.color ?? WADA.warmGray);
      colors.set([c.r, c.g, c.b], i * 3);
    });
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('shown', new THREE.BufferAttribute(swarm.visible, 1, false));
    // Positions change every frame; never let the cloud be frustum-culled.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    return g;
  }, [swarm, satellites]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSize: { value: 4.5 },
          uPixelRatio: { value: 1 },
          uSunDir: { value: new THREE.Vector3(1, 0, 0) },
          uHidden: { value: -1 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    swarm.setVisibility(shownBy(satellites, orbits, { hiddenCategories, hiddenOrbits }));
    geometry.getAttribute('shown').needsUpdate = true;
  }, [hiddenCategories, hiddenOrbits, orbits, satellites, swarm, geometry]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ gl }) => {
    const t = clock.now();
    updateUniforms(material, gl.getPixelRatio(), t, useApp.getState().selected);
    if (swarm.update(t)) geometry.getAttribute('position').needsUpdate = true;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
