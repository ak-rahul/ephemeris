import { describe, expect, it } from 'vitest';
import { GOES_16, ISS_2008 } from './fixtures';
import { ommEpochMs, ommToSatrec } from './omm';
import { nextSighting, passTrack, predictPasses, type Pass } from './passes';
import { lookAnglesAt, telemetryAt, type Observer } from './propagate';

const iss = ommToSatrec(ISS_2008.omm)!;
const issEpoch = ommEpochMs(ISS_2008.omm);
const london: Observer = { latDeg: 51.5074, lonDeg: -0.1278, altKm: 0.02 };

describe('telemetry', () => {
  it('puts the 2008 ISS at a plausible altitude and speed', () => {
    const t = telemetryAt(iss, issEpoch)!;
    expect(t.altKm).toBeGreaterThan(330);
    expect(t.altKm).toBeLessThan(370);
    expect(t.speedKmS).toBeCloseTo(7.7, 1);
    expect(Math.abs(t.latDeg)).toBeLessThanOrEqual(51.7);
  });

  it('sees a satellite at the zenith from directly underneath it', () => {
    const t = telemetryAt(iss, issEpoch)!;
    const look = lookAnglesAt(iss, { latDeg: t.latDeg, lonDeg: t.lonDeg, altKm: 0 }, issEpoch)!;
    expect(look.elevationDeg).toBeGreaterThan(89);
    expect(look.rangeKm).toBeCloseTo(t.altKm, -1);
  });
});

describe('predictPasses', () => {
  const passes = predictPasses(iss, london, issEpoch, 2 * 86_400_000);

  it('finds several ISS passes over London in two days', () => {
    expect(passes.length).toBeGreaterThanOrEqual(4);
    expect(passes.length).toBeLessThanOrEqual(14);
  });

  it('returns ordered, well-formed passes', () => {
    let last = 0;
    for (const p of passes) {
      expect(p.rise.time).toBeGreaterThan(last);
      expect(p.rise.time).toBeLessThan(p.peak.time);
      expect(p.peak.time).toBeLessThan(p.set.time);
      expect(p.durationS).toBeLessThan(15 * 60);
      expect(p.peak.elevationDeg).toBeGreaterThanOrEqual(10);
      expect(Math.abs(p.rise.elevationDeg)).toBeLessThan(0.5);
      expect(Math.abs(p.set.elevationDeg)).toBeLessThan(0.5);
      last = p.set.time;
    }
  });

  it('finds the true peak, not just the nearest coarse sample', () => {
    for (const p of passes) {
      let sampledMax = -90;
      for (let t = p.rise.time; t <= p.set.time; t += 5000) {
        sampledMax = Math.max(sampledMax, lookAnglesAt(iss, london, t)!.elevationDeg);
      }
      expect(p.peak.elevationDeg).toBeGreaterThanOrEqual(sampledMax - 0.01);
    }
  });

  it('labels every pass with a visibility class', () => {
    for (const p of passes) {
      expect(['visible', 'daylight', 'eclipsed']).toContain(p.visibility);
      if (p.visibility === 'visible') expect(p.visibleFrom).toBeLessThanOrEqual(p.visibleUntil!);
    }
  });

  it('reports a geostationary satellite as one pass spanning the window', () => {
    const goes = ommToSatrec(GOES_16.omm)!;
    const start = ommEpochMs(GOES_16.omm);
    const miami: Observer = { latDeg: 25.76, lonDeg: -80.19, altKm: 0 };
    const geoPasses = predictPasses(goes, miami, start, 86_400_000);
    expect(geoPasses).toHaveLength(1);
    expect(geoPasses[0].inProgressAtStart).toBe(true);
    expect(geoPasses[0].continuesAfterEnd).toBe(true);
    expect(geoPasses[0].peak.elevationDeg).toBeGreaterThan(45);
  });
});

describe('passTrack', () => {
  it('runs from rise to set through the peak and agrees with the visibility class', () => {
    const start = ommEpochMs(ISS_2008.omm);
    const iss = ommToSatrec(ISS_2008.omm)!;
    const observer: Observer = { latDeg: 51.48, lonDeg: -0.0015, altKm: 0.05 };
    const [pass] = predictPasses(iss, observer, start, 2 * 86_400_000).filter((p) => !p.inProgressAtStart);
    const track = passTrack(iss, observer, pass, 60);
    expect(track).toHaveLength(61);
    expect(track[0].time).toBe(pass.rise.time);
    expect(track.at(-1)!.time).toBe(pass.set.time);
    expect(track[0].elevationDeg).toBeLessThan(0.5);
    expect(Math.max(...track.map((p) => p.elevationDeg))).toBeCloseTo(pass.peak.elevationDeg, 0);
    expect(track.some((p) => p.visible)).toBe(pass.visibility === 'visible');
  });
});

describe('nextSighting', () => {
  const at = (rise: number, visibility: Pass['visibility'], visibleUntil?: number): Pass => ({
    rise: { time: rise, azimuthDeg: 0, elevationDeg: 0 },
    peak: { time: rise + 300, azimuthDeg: 90, elevationDeg: 40, rangeKm: 600 },
    set: { time: rise + 600, azimuthDeg: 180, elevationDeg: 0 },
    durationS: 0.6,
    visibility,
    visibleFrom: visibleUntil === undefined ? undefined : rise + 100,
    visibleUntil,
    inProgressAtStart: false,
    continuesAfterEnd: false,
  });
  const passes = [at(1000, 'visible', 1400), at(2000, 'daylight'), at(3000, 'visible', 3500)];

  it('finds the first naked-eye pass not yet over', () => {
    expect(nextSighting(passes, 0)?.rise.time).toBe(1000);
    expect(nextSighting(passes, 1300)?.rise.time).toBe(1000);
    expect(nextSighting(passes, 1500)?.rise.time).toBe(3000);
  });

  it('finds none once the last has been seen', () => {
    expect(nextSighting(passes, 3600)).toBeUndefined();
    expect(nextSighting([], 0)).toBeUndefined();
  });
});
