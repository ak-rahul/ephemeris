import { describe, expect, it } from 'vitest';
import { eciToScene } from './orbit/frames';
import { ISS_2008, GOES_16 } from './orbit/fixtures';
import { gmstAt, lookAnglesFromEci, stateAt, telemetryAt, type Observer } from './orbit/propagate';
import { ommEpochMs, ommToSatrec, type Omm } from './orbit/omm';
import { satellitesOverhead } from './overhead';
import type { Swarm } from './swarm';

/** A swarm stand-in holding exact SGP4 positions, without a Web Worker. */
function fakeSwarm(tles: { omm: Omm }[], t: number): Swarm {
  const positions = new Float32Array(tles.length * 3);
  tles.forEach((tle, i) => {
    const s = stateAt(ommToSatrec(tle.omm)!, t)!;
    positions.set(eciToScene(s.r[0], s.r[1], s.r[2]), i * 3);
  });
  return { count: tles.length, positions, visible: new Uint8Array(tles.length).fill(1), time: t } as unknown as Swarm;
}

describe('satellitesOverhead', () => {
  it('agrees with satellite.js look angles (float32 positions aside)', () => {
    const t = ommEpochMs(GOES_16.omm);
    const miami: Observer = { latDeg: 25.76, lonDeg: -80.19, altKm: 0 };
    const [hit] = satellitesOverhead(fakeSwarm([GOES_16], t), miami, t, 0);

    const s = stateAt(ommToSatrec(GOES_16.omm)!, t)!;
    const exact = lookAnglesFromEci(miami, s.r, gmstAt(t));
    expect(Math.abs(hit.elevationDeg - exact.elevationDeg)).toBeLessThan(0.01);
    expect(Math.abs(hit.azimuthDeg - exact.azimuthDeg)).toBeLessThan(0.01);
  });

  it('says whether each is sunlit, as the exact telemetry does', () => {
    const t0 = ommEpochMs(ISS_2008.omm);
    const satrec = ommToSatrec(ISS_2008.omm)!;
    const seen = new Set<boolean>();
    // Over one orbit, from wherever the station is overhead: in sunlight for part of it and in shadow for the rest.
    for (let m = 0; m < 92; m += 4) {
      const t = t0 + m * 60_000;
      const sub = telemetryAt(satrec, t)!;
      const below: Observer = { latDeg: sub.latDeg, lonDeg: sub.lonDeg, altKm: 0 };
      const [hit] = satellitesOverhead(fakeSwarm([ISS_2008], t), below, t, 0);
      expect(hit.sunlit).toBe(sub.sunlit);
      seen.add(hit.sunlit);
    }
    expect([...seen].sort()).toEqual([false, true]);
  });

  it('only lists satellites above the minimum elevation', () => {
    const t = ommEpochMs(GOES_16.omm);
    // GOES-16 is far below the horizon from the other side of the world.
    const perth: Observer = { latDeg: -31.95, lonDeg: 115.86, altKm: 0 };
    expect(satellitesOverhead(fakeSwarm([GOES_16, ISS_2008], t), perth, t, 10).map((o) => o.index)).not.toContain(0);
  });

  it('skips hidden satellites', () => {
    const t = ommEpochMs(GOES_16.omm);
    const swarm = fakeSwarm([GOES_16], t);
    swarm.visible[0] = 0;
    expect(satellitesOverhead(swarm, { latDeg: 25.76, lonDeg: -80.19, altKm: 0 }, t, 0)).toHaveLength(0);
  });
});
