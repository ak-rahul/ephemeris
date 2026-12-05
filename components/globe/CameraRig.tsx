'use client';

import { OrbitControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import * as THREE from 'three';
import { useTracked } from '@/hooks/use-satrec';
import { clock } from '@/lib/clock';
import { flightPosition } from '@/lib/flight';
import { useApp, useSelectedSatellite } from '@/lib/store';
import { localFrameAt, type LocalFrame } from './SelectedSatellite';

const FLY_MS = 1600;
/** Camera distance from the satellite when entering close-up. */
const CLOSE_DIST = 0.018;
/**
 * How far out of the orbit's plane the globe view looks from. Straight above
 * the satellite the camera sits in that plane, and the orbit is seen edge-on:
 * a straight line through the globe. Tilted, it reads as a ring around it.
 */
const ORBIT_TILT = (15 * Math.PI) / 180;
/** And a little behind the satellite, so more of the orbit ahead is in view. */
const ORBIT_LAG = (4 * Math.PI) / 180;

type FlightKind = 'globe' | 'close' | 'exit';
interface Flight {
  kind: FlightKind;
  start: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  /** Which side of the orbit's plane the globe view takes: the one the camera is already on. */
  side: 1 | -1;
}

const goalPos = new THREE.Vector3();
const goalTarget = new THREE.Vector3();
const offset = new THREE.Vector3();
const local = new THREE.Vector3();
function ease(x: number) {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/**
 * Orbit controls around the Earth, with three camera moves:
 *  - selecting a satellite flies to a view of it with the Earth behind;
 *  - close-up (follow) flies down to the satellite and rides along in its
 *    orbital frame, so the Earth stays below while you orbit around it;
 *  - leaving close-up flies back out.
 */
export function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const sat = useSelectedSatellite();
  const tracked = useTracked(sat);
  const follow = useApp((s) => s.follow);
  const flight = useRef<Flight | null>(null);
  const pendingKind = useRef<FlightKind | null>(null);
  const prevFollow = useRef(false);
  const prevFrame = useRef<LocalFrame | null>(null);
  const prevStore = useRef<LocalFrame>({
    p: new THREE.Vector3(),
    x: new THREE.Vector3(),
    y: new THREE.Vector3(),
    z: new THREE.Vector3(),
    sunlit: true,
  });
  const frame = useRef<LocalFrame | null>(null);

  // Choose the move; the flight itself starts on the next frame, where the camera is at hand.
  useEffect(() => {
    if (follow && tracked) pendingKind.current = 'close';
    else if (prevFollow.current) pendingKind.current = 'exit';
    else if (tracked) pendingKind.current = 'globe';
    prevFollow.current = follow && !!tracked;
    prevFrame.current = null;
  }, [tracked, follow]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    // A drag cancels a flight in progress but not close-up mode: you orbit the satellite instead.
    const onStart = () => {
      flight.current = null;
    };
    c.addEventListener('start', onStart);
    return () => c.removeEventListener('start', onStart);
  }, []);

  useFrame(({ camera }) => {
    const c = controls.current;
    if (!c) return;
    const t = clock.now();
    const f = tracked ? localFrameAt(tracked, t, frame.current ?? undefined) : null;
    frame.current = f;

    if (pendingKind.current) {
      flight.current = {
        kind: pendingKind.current,
        start: performance.now(),
        // Respect "reduce motion": cut straight to the new view.
        durationMs: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : FLY_MS,
        fromPos: camera.position.clone(),
        fromTarget: c.target.clone(),
        side: f && camera.position.dot(f.y) < 0 ? -1 : 1,
      };
      pendingKind.current = null;
    }

    const fl = flight.current;
    const closeUp = follow && !!f;

    // Limits and clipping depend on whether we are near a satellite or out at the globe.
    const flying = !!fl;
    c.minDistance = flying ? 0.0005 : closeUp ? 0.004 : 1.25;
    c.maxDistance = flying ? 100 : closeUp ? 1.5 : 40;
    const near = closeUp || flying ? 0.0002 : 0.005;
    if (camera instanceof THREE.PerspectiveCamera && camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }

    if (fl) {
      const k = ease(Math.min(1, (performance.now() - fl.start) / fl.durationMs));
      if (fl.kind === 'exit' || !f) {
        goalTarget.set(0, 0, 0);
        goalPos.copy(fl.fromPos).normalize().multiplyScalar(Math.max(3, fl.fromPos.length()));
      } else if (fl.kind === 'globe') {
        const d = f.p.length();
        goalTarget.set(0, 0, 0);
        // Out of the orbit's plane (cross-track) and a little behind (along-track).
        goalPos
          .copy(f.p)
          .normalize()
          .multiplyScalar(Math.cos(ORBIT_TILT) * Math.cos(ORBIT_LAG))
          .addScaledVector(f.y, fl.side * Math.sin(ORBIT_TILT))
          .addScaledVector(f.x, -Math.cos(ORBIT_TILT) * Math.sin(ORBIT_LAG))
          .normalize()
          .multiplyScalar(Math.min(40, Math.max(d * 2.4, d + 1.4)));
      } else {
        // Behind, above and a little to the side of the satellite, looking forward and down.
        goalTarget.copy(f.p);
        offset.set(0, 0, 0).addScaledVector(f.x, -0.75).addScaledVector(f.z, -0.55).addScaledVector(f.y, 0.35).normalize();
        goalPos.copy(f.p).addScaledVector(offset, CLOSE_DIST);
      }
      c.target.lerpVectors(fl.fromTarget, goalTarget, k);
      flightPosition(fl.fromPos, goalPos, k, camera.position);
      if (k >= 1) flight.current = null;
    } else if (closeUp && f) {
      // Ride along: keep the camera's offset fixed in the satellite's orbital frame.
      const prev = prevFrame.current;
      if (prev) {
        offset.subVectors(camera.position, c.target);
        local.set(offset.dot(prev.x), offset.dot(prev.y), offset.dot(prev.z));
        offset.set(0, 0, 0).addScaledVector(f.x, local.x).addScaledVector(f.y, local.y).addScaledVector(f.z, local.z);
        c.target.copy(f.p);
        camera.position.copy(f.p).add(offset);
      } else {
        offset.subVectors(camera.position, c.target);
        c.target.copy(f.p);
        camera.position.copy(f.p).add(offset);
      }
    }

    if (f) {
      const s = prevStore.current;
      s.p.copy(f.p);
      s.x.copy(f.x);
      s.y.copy(f.y);
      s.z.copy(f.z);
      prevFrame.current = s;
    } else prevFrame.current = null;
    c.update();
    // Negative priority: run before everything that sizes or places itself
    // against the camera (marker, labels, stars, Sun), so none of it is a
    // frame behind. At low frame rates a flight moves far in one frame, and a
    // marker scaled for the old, distant camera filled the screen.
  }, -1);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.45}
      zoomSpeed={0.7}
      minDistance={1.25}
      maxDistance={40}
    />
  );
}
