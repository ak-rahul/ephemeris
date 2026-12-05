'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { geoToScene } from '@/lib/orbit/frames';
import { OBSERVER } from '@/lib/palette';
import { useApp } from '@/lib/store';
import { SceneLabel } from './Labels';

const world = new THREE.Vector3();
const labelAt: [number, number, number] = [0, 0, 0];

/** Pin on the observer's location. Must be a child of the rotating Earth group. */
export function ObserverMarker() {
  const observer = useApp((s) => s.observer);
  const pulse = useRef<THREE.Mesh>(null);
  const pin = useRef<THREE.Group>(null);
  // The pulse is the one moving thing on the pin; it holds still for anyone who asked for less motion.
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  const { position, quaternion } = useMemo(() => {
    if (!observer) return { position: null, quaternion: null };
    const p = new THREE.Vector3(...geoToScene(observer.latDeg, observer.lonDeg, 0));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p.clone().normalize());
    return { position: p.multiplyScalar(1.002), quaternion: q };
  }, [observer]);

  useFrame(({ clock: frameClock }) => {
    if (!pulse.current || !pin.current) return;
    pin.current.getWorldPosition(world).multiplyScalar(1.01);
    labelAt[0] = world.x;
    labelAt[1] = world.y;
    labelAt[2] = world.z;
    const k = still ? 0.35 : (frameClock.elapsedTime % 2) / 2;
    pulse.current.scale.setScalar(1 + k * 2.5);
    (pulse.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
  });

  if (!position || !quaternion) return null;

  return (
    <group ref={pin} position={position} quaternion={quaternion}>
      <SceneLabel
        text="You"
        placement="below"
        getPosition={() => labelAt}
        className="border-transparent bg-wada-grenadine text-wada-indigo"
      />
      <mesh>
        <circleGeometry args={[0.008, 24]} />
        <meshBasicMaterial color={OBSERVER} depthWrite={false} />
      </mesh>
      <mesh ref={pulse}>
        <ringGeometry args={[0.009, 0.012, 32]} />
        <meshBasicMaterial color={OBSERVER} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}
