'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clock } from '@/lib/clock';
import { EARTH_RADIUS_KM } from '@/lib/orbit/constants';
import { eciDirToScene, eciToScene, type Vec3 } from '@/lib/orbit/frames';
import { MOON_RADIUS_KM, moonPositionEciKm } from '@/lib/orbit/moon';
import { sunDirectionEci } from '@/lib/orbit/sun';
import { SceneLabel } from './Labels';

const vertex = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// No texture: a few broad, darker "maria" from smooth noise and a Lambert
// term with a touch of limb darkening. The phase comes out right because it
// is lit from the Sun's real direction.
const fragment = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  float blob(vec3 p, vec3 c, float r) { return smoothstep(r, r * 0.35, distance(p, c)); }
  void main() {
    vec3 p = normalize(vLocal);
    float maria = blob(p, vec3(0.55, 0.45, 0.7), 0.55) + blob(p, vec3(0.2, 0.75, 0.62), 0.38)
      + blob(p, vec3(0.75, -0.2, 0.62), 0.42) + blob(p, vec3(-0.1, 0.25, 0.96), 0.3);
    float albedo = mix(0.78, 0.48, clamp(maria, 0.0, 1.0));
    float ndl = max(dot(normalize(vNormalW), uSunDir), 0.0);
    vec3 color = vec3(albedo) * pow(ndl, 0.85) * vec3(1.0, 0.98, 0.94) * 1.15;
    gl_FragColor = vec4(color + vec3(0.006, 0.008, 0.012), 1.0);
  }
`;

const position: Vec3 = [0, 0, 0];

/** The Moon at its true distance and direction (to ~0.3°), at true size, with its real phase. */
export function Moon() {
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(() => ({ uSunDir: { value: new THREE.Vector3(1, 0, 0) } }), []);

  useFrame(() => {
    const t = clock.now();
    const [x, y, z] = moonPositionEciKm(t);
    eciToScene(x, y, z, position);
    mesh.current?.position.set(...position);
    uniforms.uSunDir.value.set(...eciDirToScene(sunDirectionEci(t)));
  });

  return (
    <>
      <mesh ref={mesh} scale={MOON_RADIUS_KM / EARTH_RADIUS_KM}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} />
      </mesh>
      <SceneLabel text="Moon" getPosition={() => position} className="text-ink-2" />
    </>
  );
}
