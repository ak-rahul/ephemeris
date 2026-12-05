'use client';

import { Billboard, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useTracked, type Tracked } from '@/hooks/use-satrec';
import { clock } from '@/lib/clock';
import { EARTH_RADIUS_KM, MINUTE_MS, RAD } from '@/lib/orbit/constants';
import { eciToGeodetic } from 'satellite.js';
import { eciDirToScene, eciToEcfVec, eciToScene, geoToScene, toEllipsoidScale, type Vec3 } from '@/lib/orbit/frames';
import { gmstAt, stateAt } from '@/lib/orbit/propagate';
import { isInEarthShadow, sunDirectionEci } from '@/lib/orbit/sun';
import { HIGHLIGHT, WADA } from '@/lib/palette';
import { useApp, useSelectedSatellite } from '@/lib/store';
import { SceneLabel } from './Labels';
import { NasaModelOr, nasaModelFor } from './NasaModel';
import { modelKindFor, SatelliteModel } from './SatelliteModel';

const ORBIT_SAMPLES = 360;

/** Exact (SGP4, not extrapolated) scene position of a satellite at time t. */
export function scenePositionAt(tracked: Tracked, t: number, out: Vec3 = [0, 0, 0]): Vec3 | null {
  const s = stateAt(tracked.satrec, t);
  return s ? eciToScene(s.r[0], s.r[1], s.r[2], out) : null;
}

/** Height the ground track and footprint are drawn at, so they clear the globe's triangles. */
const GROUND_LINE_KM = 20;

/**
 * Sample positions over [from, to]. `frame` picks inertial (an orbit ring)
 * or the geodetic sub-satellite point (a ground track, Earth-fixed).
 */
function samplePath(tracked: Tracked, from: number, to: number, frame: 'eci' | 'ground'): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= ORBIT_SAMPLES; i++) {
    const t = from + ((to - from) * i) / ORBIT_SAMPLES;
    const s = stateAt(tracked.satrec, t);
    if (!s) continue;
    if (frame === 'eci') {
      pts.push(eciToScene(s.r[0], s.r[1], s.r[2]));
    } else {
      // The point straight below along the ellipsoid normal, not toward the Earth's centre (up to 21 km apart).
      const geo = eciToGeodetic({ x: s.r[0], y: s.r[1], z: s.r[2] }, gmstAt(t));
      pts.push(geoToScene(geo.latitude * RAD, geo.longitude * RAD, GROUND_LINE_KM));
    }
  }
  return pts;
}

/**
 * Recompute a path when simulated time has moved more than `refreshFraction`
 * of an orbit away from when it was last computed.
 */
function usePath(tracked: Tracked | null, frame: 'eci' | 'ground', before: number, after: number) {
  const [path, setPath] = useState<{ key: Tracked; t0: number; pts: Vec3[] } | null>(null);
  const periodMs = (tracked?.elements.periodMin ?? 90) * MINUTE_MS;

  useFrame(() => {
    if (!tracked) return;
    const t = clock.now();
    const stale = !path || path.key !== tracked || Math.abs(t - path.t0) > periodMs / 24;
    if (stale) setPath({ key: tracked, t0: t, pts: samplePath(tracked, t - before * periodMs, t + after * periodMs, frame) });
  });

  return path?.key === tracked ? path : null;
}

/** Camera distance below which the 3D model replaces the marker. */
export const CLOSE_UP_DISTANCE = 0.3;
/** Model units to scene units: the model is drawn about 300x life size so it can be seen at all. */
const MODEL_SCALE = 0.0006;

export interface LocalFrame {
  /** Satellite position, scene units. */
  p: THREE.Vector3;
  /** Along-track (velocity direction, made perpendicular to nadir). */
  x: THREE.Vector3;
  /** Cross-track. */
  y: THREE.Vector3;
  /** Nadir: toward the centre of the Earth. */
  z: THREE.Vector3;
  sunlit: boolean;
}

/** Position and local orbital axes of a satellite, for orienting its model and riding along with it. */
export function localFrameAt(tracked: Tracked, t: number, out?: LocalFrame): LocalFrame | null {
  const s = stateAt(tracked.satrec, t);
  if (!s) return null;
  const f = out ?? {
    p: new THREE.Vector3(),
    x: new THREE.Vector3(),
    y: new THREE.Vector3(),
    z: new THREE.Vector3(),
    sunlit: true,
  };
  f.p.set(...eciToScene(s.r[0], s.r[1], s.r[2]));
  f.z.copy(f.p).normalize().negate();
  // Velocity in scene axes (see lib/orbit/frames.ts), with its radial part removed.
  f.x.set(s.v[0], s.v[2], -s.v[1]);
  f.x.addScaledVector(f.z, -f.x.dot(f.z)).normalize();
  f.y.crossVectors(f.z, f.x);
  f.sunlit = !isInEarthShadow(s.r, sunDirectionEci(t), EARTH_RADIUS_KM);
  return f;
}

const basis = new THREE.Matrix4();
const sunScene = new THREE.Vector3();
const sunLocal = new THREE.Vector3();
const camToSat = new THREE.Vector3();

/** Marker, label, 3D model, orbit ring and nadir line, in the inertial frame. */
export function SelectedInSpace() {
  const sat = useSelectedSatellite();
  const tracked = useTracked(sat);
  const showOrbit = useApp((s) => s.layers.orbit);
  // NASA's model, where there is one, is fetched only on the way into close-up.
  const follow = useApp((s) => s.follow);
  const marker = useRef<THREE.Group>(null);
  const model = useRef<THREE.Group>(null);
  const wings = useRef<THREE.Group>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const position = useRef<Vec3>([0, 0, 0]);
  const frame = useRef<LocalFrame | null>(null);
  const valid = useRef(false);
  const isClose = useRef(false);
  const orbit = usePath(tracked, 'eci', 0.5, 0.5);
  const kind = tracked ? modelKindFor(tracked.sat.noradId, tracked.sat.category, tracked.elements.orbitClass) : 'generic';
  const nasa = tracked ? nasaModelFor(tracked.sat.noradId) : null;

  const nadir = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    return g;
  }, []);

  useFrame(({ camera }) => {
    if (!tracked || !marker.current || !model.current) return;
    const t = clock.now();
    const f = localFrameAt(tracked, t, frame.current ?? undefined);
    frame.current = f;
    valid.current = f !== null;
    if (!f) {
      marker.current.visible = model.current.visible = false;
      return;
    }
    position.current = [f.p.x, f.p.y, f.p.z];

    // Far away: a ring of constant on-screen size. Close up: the model.
    const dist = camToSat.subVectors(f.p, camera.position).length();
    const close = dist < CLOSE_UP_DISTANCE;
    isClose.current = close;
    marker.current.visible = !close;
    marker.current.position.copy(f.p);
    marker.current.scale.setScalar(Math.min(1, dist / 3.2));
    model.current.visible = close;

    if (close) {
      model.current.position.copy(f.p);
      model.current.quaternion.setFromRotationMatrix(basis.makeBasis(f.x, f.y, f.z));
      model.current.scale.setScalar(MODEL_SCALE);
      // Turn the wings about the cross-track axis to face the Sun.
      sunScene.set(...eciDirToScene(sunDirectionEci(t)));
      sunLocal.set(sunScene.dot(f.x), sunScene.dot(f.y), sunScene.dot(f.z));
      if (wings.current) wings.current.rotation.y = Math.atan2(sunLocal.x, sunLocal.z);
      if (sun.current) {
        sun.current.position.copy(sunScene).multiplyScalar(10);
        // In Earth's shadow only faint earthshine lights the model.
        sun.current.intensity = f.sunlit ? 2.6 : 0.04;
      }
    }

    const k = 1 / f.p.length();
    const attr = nadir.getAttribute('position') as THREE.BufferAttribute;
    attr.setXYZ(0, f.p.x, f.p.y, f.p.z);
    attr.setXYZ(1, f.p.x * k, f.p.y * k, f.p.z * k);
    attr.needsUpdate = true;
  });

  if (!tracked) return null;

  return (
    <>
      <group ref={marker}>
        <Billboard>
          <mesh>
            <ringGeometry args={[0.022, 0.03, 40]} />
            <meshBasicMaterial color={HIGHLIGHT} transparent opacity={0.95} depthWrite={false} />
          </mesh>
        </Billboard>
        <mesh>
          <sphereGeometry args={[0.009, 16, 16]} />
          <meshBasicMaterial color={HIGHLIGHT} />
        </mesh>
      </group>
      <group ref={model} visible={false}>
        {nasa && follow ? (
          // The procedural model stands in while the file loads (or if it fails); NASA's has fixed wings.
          <NasaModelOr key={nasa} id={nasa} fallback={<SatelliteModel kind={kind} ref={wings} />} />
        ) : (
          <SatelliteModel key={kind} kind={kind} ref={wings} />
        )}
      </group>
      <directionalLight ref={sun} intensity={2.6} />
      <ambientLight intensity={0.12} />
      <lineSegments geometry={nadir}>
        <lineBasicMaterial color={HIGHLIGHT} transparent opacity={0.45} />
      </lineSegments>
      {showOrbit && orbit && orbit.pts.length > 1 && (
        <Line points={orbit.pts} color={HIGHLIGHT} lineWidth={1.4} transparent opacity={0.55} />
      )}
      <SceneLabel
        key={tracked.sat.index}
        text={tracked.sat.name}
        getPosition={() => (valid.current && !isClose.current ? position.current : null)}
        className="border-wada-cinnamon/50"
      />
    </>
  );
}

const footC = new THREE.Vector3();
const footE1 = new THREE.Vector3();
const footE2 = new THREE.Vector3();

/** Ground track and coverage footprint. Must be a child of the rotating Earth group. */
export function SelectedOnGround() {
  const sat = useSelectedSatellite();
  const tracked = useTracked(sat);
  const layers = useApp((s) => s.layers);
  const footprint = useRef<THREE.LineLoop>(null);
  // One orbit behind (dim) and one ahead (bright) of the satellite.
  const track = usePath(tracked, 'ground', 1, 1);

  const footprintGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(97 * 3), 3));
    return g;
  }, []);

  useFrame(() => {
    if (!tracked || !footprint.current) return;
    const t = clock.now();
    const s = stateAt(tracked.satrec, t);
    footprint.current.visible = !!s && layers.footprint;
    if (!s) return;
    const ecf = eciToEcfVec(s.r, gmstAt(t));
    const c = footC.set(...eciToScene(ecf[0], ecf[1], ecf[2]));
    const dist = c.length();
    c.normalize();
    // The horizon circle: everywhere on the ground that sees the satellite above 0 deg.
    const lambda = Math.acos(Math.min(1, 1 / dist));
    const e1 = footE1.set(0, 1, 0).cross(c);
    if (e1.lengthSq() < 1e-9) e1.set(1, 0, 0);
    e1.normalize();
    const e2 = footE2.copy(c).cross(e1);
    const attr = footprintGeometry.getAttribute('position') as THREE.BufferAttribute;
    const cosL = Math.cos(lambda);
    const sinL = Math.sin(lambda);
    const lift = 1 + GROUND_LINE_KM / EARTH_RADIUS_KM;
    for (let i = 0; i < attr.count; i++) {
      const phi = (i / attr.count) * Math.PI * 2;
      const a = Math.cos(phi) * sinL;
      const b = Math.sin(phi) * sinL;
      const x = c.x * cosL + e1.x * a + e2.x * b;
      const y = c.y * cosL + e1.y * a + e2.y * b;
      const z = c.z * cosL + e1.z * a + e2.z * b;
      const k = toEllipsoidScale(x, y, z) * lift;
      attr.setXYZ(i, x * k, y * k, z * k);
    }
    attr.needsUpdate = true;
  });

  if (!tracked) return null;
  const half = track ? Math.floor(track.pts.length / 2) : 0;

  return (
    <>
      {layers.groundTrack && track && track.pts.length > 2 && (
        <>
          <Line points={track.pts.slice(0, half + 1)} color={HIGHLIGHT} lineWidth={1} transparent opacity={0.22} />
          <Line points={track.pts.slice(half)} color={HIGHLIGHT} lineWidth={1.6} transparent opacity={0.8} />
        </>
      )}
      <lineLoop ref={footprint} geometry={footprintGeometry}>
        <lineBasicMaterial color={WADA.naplesYellow} transparent opacity={0.7} />
      </lineLoop>
    </>
  );
}
