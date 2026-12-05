import { describe, expect, it } from 'vitest';
import { KeplerSet } from './kepler';

const MU = 398600.4418; // km^3/s^2

function at(set: KeplerSet, i: number, dt: number) {
  const out = new Float64Array(3);
  set.positionAt(i, dt, out, 0);
  return Array.from(out);
}

/** Reference: integrate two-body motion with small RK4 steps. */
function integrate(r: number[], v: number[], seconds: number, step = 1): number[] {
  let s = [...r, ...v];
  const f = (y: number[]) => {
    const d = Math.hypot(y[0], y[1], y[2]);
    const k = -MU / d ** 3;
    return [y[3], y[4], y[5], k * y[0], k * y[1], k * y[2]];
  };
  for (let t = 0; t < seconds; t += step) {
    const k1 = f(s);
    const k2 = f(s.map((x, j) => x + (step / 2) * k1[j]));
    const k3 = f(s.map((x, j) => x + (step / 2) * k2[j]));
    const k4 = f(s.map((x, j) => x + step * k3[j]));
    s = s.map((x, j) => x + (step / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
  }
  return s.slice(0, 3);
}

describe('KeplerSet', () => {
  const R = 6778; // 400 km up
  const vc = Math.sqrt(MU / R);
  const period = 2 * Math.PI * Math.sqrt(R ** 3 / MU);

  it('carries a circular orbit a quarter of the way round', () => {
    const set = new KeplerSet([R, 0, 0], [0, vc, 0], MU);
    const [x, y, z] = at(set, 0, period / 4);
    expect(x).toBeCloseTo(0, 3);
    expect(y).toBeCloseTo(R, 3);
    expect(z).toBeCloseTo(0, 6);
  });

  it('follows an inclined, eccentric orbit for an hour as closely as a fine integration', () => {
    const r = [7000, -1200, 800];
    const v = [1.1, 6.9, 3.2];
    const set = new KeplerSet(r, v, MU);
    for (const t of [60, 900, 3600]) {
      const got = at(set, 0, t);
      const want = integrate(r, v, t);
      expect(Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2])).toBeLessThan(0.01);
    }
    // And at the epoch it is exactly where it started.
    expect(
      at(set, 0, 0)
        .map((x, j) => x - r[j])
        .every((d) => Math.abs(d) < 1e-6),
    ).toBe(true);
  });

  it('runs backward in time as well', () => {
    const set = new KeplerSet([R, 0, 0], [0, vc, 0], MU);
    const [x, y] = at(set, 0, -period / 4);
    expect(x).toBeCloseTo(0, 3);
    expect(y).toBeCloseTo(-R, 3);
  });

  it('leaves objects that are not on a closed orbit alone', () => {
    const set = new KeplerSet([R, 0, 0, 0, 0, 0], [0, vc * 1.5, 0, 0, 0, 0], MU);
    expect(set.isClosed(0)).toBe(false); // escaping
    expect(set.isClosed(1)).toBe(false); // nothing there
  });
});
