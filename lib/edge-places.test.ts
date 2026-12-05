/**
 * The places where the arithmetic usually breaks: the poles, the date line,
 * the equator, and the edge of the station's reach.
 */
import { describe, expect, it } from 'vitest';
import { ISS_2008 } from './orbit/fixtures';
import { ommEpochMs, ommToSatrec } from './orbit/omm';
import { nextSighting, passTrack, predictPasses } from './orbit/passes';
import { lookAnglesAt, type Observer } from './orbit/propagate';
import { darkSkyFrom, skyObjects } from './sky';
import { basisFromLook, lookOf } from './sky-view';
import { forecastPlace } from './clouds';
import { samePlace } from './saved-places';
import { zoneAt } from './time-zone';

const iss = ommToSatrec(ISS_2008.omm)!;
const t0 = ommEpochMs(ISS_2008.omm);

const EDGES: [string, Observer][] = [
  ['north pole', { latDeg: 90, lonDeg: 0, altKm: 0 }],
  ['south pole', { latDeg: -90, lonDeg: 0, altKm: 2.8 }],
  ['date line east', { latDeg: -17.7, lonDeg: 180, altKm: 0 }],
  ['date line west', { latDeg: 51.9, lonDeg: -180, altKm: 0 }],
  ['equator, prime meridian', { latDeg: 0, lonDeg: 0, altKm: 0 }],
  ['ISS latitude limit', { latDeg: 51.6, lonDeg: 120, altKm: 0 }],
];

describe.each(EDGES)('at the %s', (_, observer) => {
  it('gives finite look angles', () => {
    for (let t = t0; t < t0 + 6 * 3_600_000; t += 600_000) {
      const look = lookAnglesAt(iss, observer, t)!;
      expect(Number.isFinite(look.azimuthDeg) && Number.isFinite(look.elevationDeg) && Number.isFinite(look.rangeKm)).toBe(true);
      expect(look.azimuthDeg).toBeGreaterThanOrEqual(0);
      expect(look.azimuthDeg).toBeLessThan(360);
    }
  });

  it('predicts passes in order, each rising before it sets', () => {
    const passes = predictPasses(iss, observer, t0, 3 * 86_400_000);
    for (const p of passes) {
      expect(p.rise.time).toBeLessThanOrEqual(p.peak.time);
      expect(p.peak.time).toBeLessThanOrEqual(p.set.time);
      expect(Number.isFinite(p.peak.elevationDeg)).toBe(true);
      expect(passTrack(iss, observer, p).every((q) => Number.isFinite(q.azimuthDeg) && Number.isFinite(q.elevationDeg))).toBe(
        true,
      );
    }
    for (let i = 1; i < passes.length; i++) expect(passes[i].rise.time).toBeGreaterThan(passes[i - 1].set.time);
    const next = nextSighting(passes, t0);
    if (next) expect(next.visibility).toBe('visible');
  });

  it('places the Sun, Moon and planets, and finds dark sky or none', () => {
    for (const o of skyObjects(observer, t0)) {
      expect(Number.isFinite(o.azimuthDeg) && Number.isFinite(o.elevationDeg)).toBe(true);
    }
    const dark = darkSkyFrom(observer, t0);
    expect(dark === null || Number.isFinite(dark)).toBe(true);
  });

  it('finds a time zone', async () => {
    const zone = await zoneAt(observer);
    expect(() => new Intl.DateTimeFormat('en', { timeZone: zone })).not.toThrow();
  });

  it('rounds the place for the cloud forecast within range', () => {
    const p = forecastPlace(observer.latDeg, observer.lonDeg);
    expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
    expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
  });
});

describe('the sky view at the extremes of looking', () => {
  it('survives looking straight up and to the horizon', () => {
    for (const el of [-10, 0, 45, 89]) {
      const look = lookOf(basisFromLook(359.9, el));
      expect(Number.isFinite(look.azimuthDeg) && Number.isFinite(look.elevationDeg)).toBe(true);
    }
  });
});

describe('saved places across the date line', () => {
  it('knows 180° E and 180° W are the same meridian, and a pole is one place', () => {
    expect(samePlace({ latDeg: 0, lonDeg: 180, altKm: 0 }, { latDeg: 0, lonDeg: -180, altKm: 0 })).toBe(true);
    expect(samePlace({ latDeg: 10, lonDeg: 179.996, altKm: 0 }, { latDeg: 10, lonDeg: -179.996, altKm: 0 })).toBe(true);
    expect(samePlace({ latDeg: 90, lonDeg: 0, altKm: 0 }, { latDeg: 90, lonDeg: 120, altKm: 0 })).toBe(true);
    expect(samePlace({ latDeg: 0, lonDeg: 179, altKm: 0 }, { latDeg: 0, lonDeg: -179, altKm: 0 })).toBe(false);
  });
});
