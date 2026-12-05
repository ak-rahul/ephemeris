'use client';

import { Billboard, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { Line2, LineGeometry, LineSegments2 } from 'three-stdlib';
import { useTracked, type Tracked } from '@/hooks/use-satrec';
import { clock } from '@/lib/clock';
import { EARTH_RADIUS_KM, MINUTE_MS, RAD } from '@/lib/orbit/constants';
import { eciToGeodetic } from 'satellite.js';
import { eciDirToScene, eciToEcfVec, eciToScene, geoToScene, toEllipsoidScale, type Vec3 } from '@/lib/orbit/frames';
import { gmstAt, stateAt } from '@/lib/orbit/propagate';
import { isInEarthShadow, sunDirectionEci } from '@/lib/orbit/sun';
import { placeholderPoints, writeStrip } from '@/lib/line-buffer';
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
 * Sample positions over [from, to] into `out` (x, y, z per point) and return
 * how many there are. `frame` picks inertial (an orbit ring) or the geodetic
 * sub-satellite point (a ground track, Earth-fixed).
 */
function samplePath(tracked: Tracked, from: number, to: number, frame: 'eci' | 'ground', out: Float32Array): number {
  let n = 0;
  for (let i = 0; i <= ORBIT_SAMPLES; i++) {
    const t = from + ((to - from) * i) / ORBIT_SAMPLES;
    const s = stateAt(tracked.satrec, t);
    if (!s) continue;
    if (frame === 'eci') {
      eciToScene(s.r[0], s.r[1], s.r[2], scratch);
    } else {
      // The point straight below along the ellipsoid normal, not toward the Earth's centre (up to 21 km apart).
      const geo = eciToGeodetic({ x: s.r[0], y: s.r[1], z: s.r[2] }, gmstAt(t));
      geoToScene(geo.latitude * RAD, geo.longitude * RAD, GROUND_LINE_KM, scratch);
    }
    out[n * 3] = scratch[0];
    out[n * 3 + 1] = scratch[1];
    out[n * 3 + 2] = scratch[2];
    n++;
  }
  return n;
}

const scratch: Vec3 = [0, 0, 0];

/**
 * Points each path line holds. The orbit ring draws every sample; each half
 * of the ground track draws the samples on its side of now, plus the one
 * they share. Stand-ins of these sizes reserve the lines' buffers, which are
 * then written in place.
 */
const ALL_POINTS = ORBIT_SAMPLES + 1;
const HALF_POINTS = ORBIT_SAMPLES / 2 + 1;
const ALL_PLACEHOLDER = placeholderPoints(ALL_POINTS);
const HALF_PLACEHOLDER = placeholderPoints(HALF_POINTS);

type LineRef = RefObject<Line2 | LineSegments2 | null>;
/** The part of the sampled path a line draws: all of it, or the part before or after now. */
type PathPart = 'all' | 'before' | 'after';

/**
 * Keep path lines up to date without React: the path is resampled when
 * simulated time has moved a 24th of an orbit since the last time (or the
 * satellite or a line changed), and written into the lines' GPU buffers in
 * place. At an hour a second this runs some 16 times a second.
 */
function useLivePath(
  tracked: Tracked | null,
  frame: 'eci' | 'ground',
  before: number,
  after: number,
  parts: readonly [PathPart] | readonly [PathPart, PathPart],
): [LineRef, LineRef] {
  const first: LineRef = useRef(null);
  const second: LineRef = useRef(null);
  const points = useMemo(() => new Float32Array((ORBIT_SAMPLES + 1) * 3), []);
  const last = useRef<{ tracked: Tracked | null; t0: number; geometries: unknown[] }>({ tracked: null, t0: 0, geometries: [] });

  useFrame(() => {
    if (!tracked) return;
    const t = clock.now();
    const periodMs = tracked.elements.periodMin * MINUTE_MS;
    const lines = [first, second];
    const geometries = parts.map((_, i) => lines[i].current?.geometry ?? null);
    const l = last.current;
    const fresh =
      l.tracked === tracked && Math.abs(t - l.t0) <= periodMs / 24 && geometries.every((g, i) => g === l.geometries[i]);
    if (fresh) return;
    last.current = { tracked, t0: t, geometries };

    const n = samplePath(tracked, t - before * periodMs, t + after * periodMs, frame, points);
    // "Now" sits at the sample in proportion to the time before it.
    const split = Math.round((n - 1) * (before / (before + after)));
    for (const [i, part] of parts.entries()) {
      const obj = lines[i].current;
      if (!obj) continue;
      const from = part === 'after' ? split : 0;
      const to = part === 'before' ? split + 1 : n;
      obj.visible = writeStrip(
        obj.geometry as LineGeometry,
        points.subarray(from * 3),
        to - from,
        part === 'all' ? ALL_POINTS : HALF_POINTS,
      );
    }
  });

  return [first, second];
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
  const [orbitLine] = useLivePath(tracked, 'eci', 0.5, 0.5, ['all']);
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
      {showOrbit && (
        <Line ref={orbitLine} points={ALL_PLACEHOLDER} color={HIGHLIGHT} lineWidth={1.4} transparent opacity={0.55} />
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

/** Ground points per minute of a drawn pass: a 10-minute pass gets 61, plenty for a smooth curve. */
const PASS_SAMPLES_PER_MIN = 6;

/** The sub-satellite points over [from, to], as a list for a line, Earth-fixed. */
function groundPoints(tracked: Tracked, from: number, to: number): Vec3[] {
  const n = Math.max(2, Math.ceil(((to - from) / MINUTE_MS) * PASS_SAMPLES_PER_MIN));
  const points: Vec3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n;
    const s = stateAt(tracked.satrec, t);
    if (!s) continue;
    const geo = eciToGeodetic({ x: s.r[0], y: s.r[1], z: s.r[2] }, gmstAt(t));
    points.push(geoToScene(geo.latitude * RAD, geo.longitude * RAD, GROUND_LINE_KM, [0, 0, 0]));
  }
  return points;
}

/**
 * The stretch of ground the satellite crosses during the pass opened on its
 * page, from rise to set: the naked-eye part bright, the rest faint. Shows
 * where it flies relative to the observer's marker.
 */
function PassPath({ tracked }: { tracked: Tracked }) {
  const pass = useApp((s) => (s.shownPass?.index === tracked.sat.index ? s.shownPass : null));
  const whole = useMemo(() => (pass ? groundPoints(tracked, pass.rise, pass.set) : null), [tracked, pass]);
  const seen = useMemo(
    () =>
      pass?.visibleFrom != null && pass.visibleUntil != null && pass.visibleUntil > pass.visibleFrom
        ? groundPoints(tracked, pass.visibleFrom, pass.visibleUntil)
        : null,
    [tracked, pass],
  );
  if (!whole || whole.length < 2) return null;
  return (
    <>
      <Line points={whole} color={WADA.cobaltGreen} lineWidth={2.6} transparent opacity={0.75} />
      {seen && seen.length >= 2 && <Line points={seen} color={WADA.cobaltGreen} lineWidth={4} />}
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
  const [pastLine, nextLine] = useLivePath(tracked, 'ground', 1, 1, ['before', 'after']);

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

  return (
    <>
      {layers.groundTrack && (
        <>
          <Line ref={pastLine} points={HALF_PLACEHOLDER} color={HIGHLIGHT} lineWidth={1} transparent opacity={0.22} />
          <Line ref={nextLine} points={HALF_PLACEHOLDER} color={HIGHLIGHT} lineWidth={1.6} transparent opacity={0.8} />
        </>
      )}
      <lineLoop ref={footprint} geometry={footprintGeometry}>
        <lineBasicMaterial color={WADA.naplesYellow} transparent opacity={0.7} />
      </lineLoop>
      <PassPath tracked={tracked} />
    </>
  );
}
