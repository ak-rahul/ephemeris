import { describe, expect, it } from 'vitest';
import type { Satellite } from './catalog/types';
import { decaying, launchId, recentLaunches } from './lately';
import { ISS_2008 } from './orbit/fixtures';
import { sightingCandidates } from './tonight';
import { circularSpan, starlinkTrains } from './trains';

const EPOCH = '2026-12-01T00:00:00.000000';
const NOW = Date.parse('2026-12-01T12:00:00Z');

let next = 0;
function sat(patch: Partial<Satellite['omm']>, category = 'other'): Satellite {
  const index = next++;
  return {
    index,
    noradId: 90000 + index,
    name: `OBJ ${index}`,
    category,
    omm: { ...ISS_2008.omm, EPOCH, NORAD_CAT_ID: 90000 + index, ...patch },
    supplemental: null,
  };
}

describe('launchId', () => {
  it('reads the year and launch number', () => {
    expect(launchId('1998-067A')).toBe('1998-067');
    expect(launchId('2026-245BZ')).toBe('2026-245');
    expect(launchId('')).toBeNull();
    expect(launchId('UNKNOWN')).toBeNull();
  });
});

describe('recentLaunches', () => {
  it('groups by launch, newest first', () => {
    const sats = [
      sat({ OBJECT_ID: '2025-300A' }),
      sat({ OBJECT_ID: '2026-010A' }),
      sat({ OBJECT_ID: '2026-245A' }),
      sat({ OBJECT_ID: '2026-245B' }),
      sat({ OBJECT_ID: '2026-099A' }),
    ];
    const launches = recentLaunches(sats, 3);
    expect(launches.map((l) => l.id)).toEqual(['2026-245', '2026-099', '2026-010']);
    expect(launches[0].members).toEqual([sats[2].index, sats[3].index]);
  });
});

describe('decaying', () => {
  // Mean motion 16.2 rev/day: about 200 km up.
  it('lists low, falling objects, lowest first', () => {
    const low = sat({ MEAN_MOTION: 16.2, ECCENTRICITY: 0.0005, MEAN_MOTION_DOT: 0.005 });
    const lower = sat({ MEAN_MOTION: 16.35, ECCENTRICITY: 0.0005, MEAN_MOTION_DOT: 0.01 });
    const iss = sat({ MEAN_MOTION: 15.5, ECCENTRICITY: 0.0005, MEAN_MOTION_DOT: 0.0001 });
    const list = decaying([low, lower, iss], NOW);
    expect(list.map((d) => d.index)).toEqual([lower.index, low.index]);
    expect(list[0].perigeeKm).toBeLessThan(list[1].perigeeKm);
    // ṅ = 0.02 rev/day² at 16.35 rev/day on a ~6,560 km orbit: a fall of several km a day.
    expect(list[0].dropKmPerDay).toBeGreaterThan(3);
    expect(list[0].dropKmPerDay).toBeLessThan(10);
  });

  it('leaves out orbits not shrinking, and stale elements', () => {
    const rising = sat({ MEAN_MOTION: 16.2, ECCENTRICITY: 0.0005, MEAN_MOTION_DOT: -0.001 });
    const stale = sat({ MEAN_MOTION: 16.2, ECCENTRICITY: 0.0005, MEAN_MOTION_DOT: 0.005, EPOCH: '2026-10-01T00:00:00.000000' });
    expect(decaying([rising, stale], NOW)).toEqual([]);
  });
});

describe('circularSpan', () => {
  it('finds the shortest arc, across north', () => {
    expect(circularSpan([350, 10, 0])).toBe(20);
    expect(circularSpan([0, 90, 180, 270])).toBe(270);
    expect(circularSpan([5])).toBe(0);
  });
});

describe('starlinkTrains', () => {
  const launch = (id: string, count: number, step: number, nodeStep = 0) =>
    Array.from({ length: count }, (_, i) =>
      sat(
        {
          OBJECT_ID: `${id}${String.fromCharCode(65 + i)}`,
          RA_OF_ASC_NODE: 100 + i * nodeStep,
          ARG_OF_PERICENTER: 0,
          MEAN_ANOMALY: 350 + i * step,
          MEAN_MOTION: 15.9,
        },
        'starlink',
      ),
    );

  it('finds a launch still in a line, its lead in the middle', () => {
    const train = launch('2026-250', 20, 1.5);
    const trains = starlinkTrains(train, Date.parse('2026-12-01T00:00:00Z'));
    expect(trains).toHaveLength(1);
    expect(trains[0].launch).toBe('2026-250');
    expect(trains[0].members).toHaveLength(20);
    expect(trains[0].lead).toBe(train[10].index);
    expect(trains[0].spanDeg).toBeCloseTo(28.5, 5);
  });

  it('leaves out launches spread along the orbit, across planes, or too small', () => {
    const t = Date.parse('2026-12-01T00:00:00Z');
    expect(starlinkTrains(launch('2026-200', 20, 18), t)).toEqual([]);
    expect(starlinkTrains(launch('2026-201', 20, 1, 1), t)).toEqual([]);
    expect(starlinkTrains(launch('2026-202', 5, 1), t)).toEqual([]);
  });

  it('puts a train on the sightings list through its lead alone, after the stations', () => {
    const train = launch('2026-260', 12, 2);
    const loose = launch('2026-261', 12, 20);
    const iss = { ...sat({}, 'stations'), noradId: 25544 };
    const bright = sat({}, 'bright');
    const list = sightingCandidates([bright, ...train, ...loose, iss], Date.parse('2026-12-01T00:00:00Z'));
    expect(list.map((s) => s.index)).toEqual([iss.index, bright.index, train[6].index]);
  });

  it('adds the starred satellites, by NORAD number', () => {
    const plain = sat({});
    const other = sat({});
    const list = sightingCandidates([plain, other], Date.parse('2026-12-01T00:00:00Z'), new Set([other.noradId]));
    expect(list.map((s) => s.index)).toEqual([other.index]);
  });

  it('only counts Starlink', () => {
    const others = launch('2026-210', 20, 1).map((s) => ({ ...s, category: 'oneweb' }));
    expect(starlinkTrains(others, Date.parse('2026-12-01T00:00:00Z'))).toEqual([]);
  });
});
