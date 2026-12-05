'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { clock } from '@/lib/clock';
import { eciDirToScene } from '@/lib/orbit/frames';
import { sunDirectionEci } from '@/lib/orbit/sun';

const DISTANCE = 120;

/** A distant glowing disc marking the real direction of the Sun. */
export function Sun() {
  const ref = useRef<THREE.Group>(null);

  useFrame(({ camera }) => {
    if (!ref.current) return;
    const [x, y, z] = eciDirToScene(sunDirectionEci(clock.now()));
    ref.current.position.set(x * DISTANCE, y * DISTANCE, z * DISTANCE);
    ref.current.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={ref}>
      <mesh>
        <circleGeometry args={[1.1, 48]} />
        {/* HDR white: well above 1.0 so the bloom pass turns it into a glare. */}
        <meshBasicMaterial color={[9, 8.6, 7.6]} toneMapped={false} />
      </mesh>
      <mesh>
        <circleGeometry args={[5, 48]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
          fragmentShader={`varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 3.0); gl_FragColor = vec4(vec3(1.0, 0.85, 0.55) * a * 1.6, a); }`}
        />
      </mesh>
    </group>
  );
}
