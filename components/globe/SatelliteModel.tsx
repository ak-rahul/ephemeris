'use client';

import { forwardRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import { SOLAR_CELL, WADA } from '@/lib/palette';

/*
 * Procedural, stylised satellite models for the close-up view. Local axes:
 * +x along-track (direction of travel), +z toward the Earth (nadir), +y
 * cross-track. Solar wings lie along y and are rotated about it to face the
 * Sun by the parent (the `wings` ref). One unit here is about a metre-scale
 * "module"; the parent scales the whole thing up for visibility.
 */

const foil = { color: WADA.creamYellow, metalness: 0.45, roughness: 0.35 } as const;
const white = { color: WADA.sulpherYellow, metalness: 0.1, roughness: 0.6 } as const;
const cell = { color: SOLAR_CELL, emissive: WADA.deepIndigo, metalness: 0.5, roughness: 0.28 } as const;
const grey = { color: WADA.neutralGray, metalness: 0.3, roughness: 0.5 } as const;

/** A solar wing: a row of cells along +y (or -y when `side` is -1), lying in the x-y plane. */
function Wing({ side, length, width, offset }: { side: 1 | -1; length: number; width: number; offset: number }) {
  const cells = Math.max(2, Math.round(length / 0.9));
  const cellLen = length / cells;
  return (
    <group>
      <mesh position={[0, side * (offset + length / 2), 0]}>
        <boxGeometry args={[0.05, length, 0.05]} />
        <meshStandardMaterial {...grey} />
      </mesh>
      {Array.from({ length: cells }, (_, i) => (
        <mesh key={i} position={[0, side * (offset + cellLen * (i + 0.5)), 0]}>
          <boxGeometry args={[width, cellLen * 0.92, 0.03]} />
          <meshStandardMaterial {...cell} />
        </mesh>
      ))}
    </group>
  );
}

function GenericSatellite({ wings }: { wings: ReactNode }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[1.4, 1, 1]} />
        <meshStandardMaterial {...foil} />
      </mesh>
      {/* Nadir-pointing antenna dish */}
      <mesh position={[0.2, 0, 0.62]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.38, 0.12, 0.18, 24, 1, true]} />
        <meshStandardMaterial {...white} side={2} />
      </mesh>
      <mesh position={[-0.45, 0, 0.58]}>
        <cylinderGeometry args={[0.05, 0.05, 0.3, 8]} />
        <meshStandardMaterial {...grey} />
      </mesh>
      {wings}
    </group>
  );
}

function Station({ wings }: { wings: ReactNode }) {
  return (
    <group>
      {/* Pressurised modules along the direction of travel */}
      {[-2.4, -0.8, 0.8, 2.4].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.42, 0.42, 1.5, 20]} />
          <meshStandardMaterial {...white} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.9]} rotation={[0, 0, 0]}>
        <cylinderGeometry args={[0.35, 0.35, 1.2, 20]} />
        <meshStandardMaterial {...white} />
      </mesh>
      {/* Truss across the direction of travel */}
      <mesh>
        <boxGeometry args={[0.35, 9.5, 0.35]} />
        <meshStandardMaterial {...grey} />
      </mesh>
      {/* Radiators */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, s * 2.2, -0.9]}>
          <boxGeometry args={[1.6, 0.05, 1.4]} />
          <meshStandardMaterial {...white} />
        </mesh>
      ))}
      {wings}
    </group>
  );
}

/** A telescope tube with an aperture door, two wings and a sunshade: Hubble's layout. */
function Telescope({ wings }: { wings: ReactNode }) {
  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.1, 1.1, 5.2, 32]} />
        <meshStandardMaterial color={WADA.neutralGray} metalness={0.75} roughness={0.25} />
      </mesh>
      <mesh position={[-3.05, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.25, 1.25, 1.0, 32]} />
        <meshStandardMaterial {...white} />
      </mesh>
      {/* Aperture door, propped open */}
      <mesh position={[3.15, 0, -1.2]} rotation={[0, -0.9, 0]}>
        <cylinderGeometry args={[1.12, 1.12, 0.06, 32]} />
        <meshStandardMaterial {...grey} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.6, s * 1.25, 0]}>
          <boxGeometry args={[0.6, 0.35, 0.35]} />
          <meshStandardMaterial {...grey} />
        </mesh>
      ))}
      {wings}
    </group>
  );
}

/** Starlink: a flat-packed slab bus with a single long wing (one side only). */
function Starlink({ wings }: { wings: ReactNode }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[2.8, 1.4, 0.25]} />
        <meshStandardMaterial color={WADA.neutralGray} metalness={0.6} roughness={0.35} />
      </mesh>
      {/* Phased-array antennas on the Earth-facing side */}
      {[-0.9, 0, 0.9].map((x) => (
        <mesh key={x} position={[x, 0, 0.14]}>
          <boxGeometry args={[0.7, 1.1, 0.04]} />
          <meshStandardMaterial {...white} />
        </mesh>
      ))}
      {wings}
    </group>
  );
}

/** A geostationary communications satellite: a box bus, deployed reflectors east and west, long wings north-south. */
function Comsat({ wings }: { wings: ReactNode }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[1.8, 1.6, 2.0]} />
        <meshStandardMaterial {...foil} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 1.55, 0, 0.6]} rotation={[0, s * 0.55, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <sphereGeometry args={[1.25, 24, 12, 0, Math.PI * 2, 0, 0.55]} />
            <meshStandardMaterial {...white} side={2} />
          </mesh>
        </group>
      ))}
      {/* Earth-deck feeds and a small dish */}
      <mesh position={[0, 0, 1.15]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.45, 0.15, 0.25, 20, 1, true]} />
        <meshStandardMaterial {...white} side={2} />
      </mesh>
      {wings}
    </group>
  );
}

/** A navigation satellite (GPS, Galileo...): box bus with a nadir antenna array and two square wings. */
function Navsat({ wings }: { wings: ReactNode }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[1.6, 1.4, 1.6]} />
        <meshStandardMaterial {...foil} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.3, 6]} />
            <meshStandardMaterial {...white} />
          </mesh>
        );
      })}
      {wings}
    </group>
  );
}

/** A CubeSat: a 3U box with four short deployed panels. */
function CubeSat() {
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.9, 0.3, 0.3]} />
        <meshStandardMaterial color={WADA.neutralGray} metalness={0.7} roughness={0.3} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[0.15, 0, 0]} rotation={[(i * Math.PI) / 2, 0, 0]}>
          <mesh position={[0, 0.45, 0.15]}>
            <boxGeometry args={[0.85, 0.6, 0.02]} />
            <meshStandardMaterial {...cell} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export type ModelKind = 'station' | 'telescope' | 'starlink' | 'comsat' | 'navsat' | 'cubesat' | 'generic';

const STATIONS = new Set([25544 /* ISS */, 48274 /* Tiangong */]);
const TELESCOPES = new Set([20580 /* Hubble */]);

/** The model that best matches a satellite, from its catalog number, category and orbit. */
export function modelKindFor(noradId: number, category: string, orbitClass: string): ModelKind {
  if (STATIONS.has(noradId)) return 'station';
  if (TELESCOPES.has(noradId)) return 'telescope';
  if (category === 'starlink') return 'starlink';
  if (category === 'navigation') return 'navsat';
  if (category === 'amateur') return 'cubesat';
  if (category === 'geo' || orbitClass === 'GEO') return 'comsat';
  return 'generic';
}

/**
 * Satellite body plus sun-tracking wings. The forwarded ref is the wing
 * assembly, which the parent rotates about y every frame.
 */
export const SatelliteModel = forwardRef<THREE.Group, { kind: ModelKind }>(function SatelliteModel({ kind }, wingsRef) {
  switch (kind) {
    case 'station':
      return (
        <Station
          wings={
            <group ref={wingsRef}>
              {[-1, 1].map((s) =>
                [-1.2, 1.2].map((x) => (
                  <group key={`${s}${x}`} position={[x, 0, 0]}>
                    <Wing side={s as 1 | -1} length={4} width={1.1} offset={4.9} />
                  </group>
                )),
              )}
            </group>
          }
        />
      );
    case 'telescope':
      return (
        <Telescope
          wings={
            <group ref={wingsRef}>
              <Wing side={1} length={4.6} width={1.5} offset={1.4} />
              <Wing side={-1} length={4.6} width={1.5} offset={1.4} />
            </group>
          }
        />
      );
    case 'starlink':
      return (
        <Starlink
          wings={
            <group ref={wingsRef}>
              <Wing side={1} length={8} width={1.4} offset={0.8} />
            </group>
          }
        />
      );
    case 'comsat':
      return (
        <Comsat
          wings={
            <group ref={wingsRef}>
              <Wing side={1} length={7} width={1.6} offset={1.0} />
              <Wing side={-1} length={7} width={1.6} offset={1.0} />
            </group>
          }
        />
      );
    case 'navsat':
      return (
        <Navsat
          wings={
            <group ref={wingsRef}>
              <Wing side={1} length={3.4} width={1.7} offset={0.9} />
              <Wing side={-1} length={3.4} width={1.7} offset={0.9} />
            </group>
          }
        />
      );
    case 'cubesat':
      // Body-mounted panels: no rotating wings, but the parent still needs a group to turn.
      return (
        <group>
          <CubeSat />
          <group ref={wingsRef} />
        </group>
      );
    default:
      return (
        <GenericSatellite
          wings={
            <group ref={wingsRef}>
              <Wing side={1} length={3.2} width={0.9} offset={0.55} />
              <Wing side={-1} length={3.2} width={0.9} offset={0.55} />
            </group>
          }
        />
      );
  }
});
