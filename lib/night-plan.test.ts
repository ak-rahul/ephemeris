import { describe, expect, it } from 'vitest';
import { formatLocalDay } from './format';
import { brightEnough, planText, type PlanPass } from './night-plan';

describe('brightEnough', () => {
  it('lists everything under a dark sky, known brightness or not', () => {
    expect(brightEnough(3.5, 'dark')).toBe(true);
    expect(brightEnough(undefined, 'dark')).toBe(true);
  });

  it('keeps only the brighter passes under a lit sky', () => {
    expect(brightEnough(1.9, 'suburb')).toBe(true);
    expect(brightEnough(2.4, 'suburb')).toBe(false);
    expect(brightEnough(-0.4, 'city')).toBe(true);
    expect(brightEnough(0.6, 'city')).toBe(false);
  });

  it('leaves out a pass of unknown brightness under a lit sky', () => {
    expect(brightEnough(undefined, 'suburb')).toBe(false);
    expect(brightEnough(undefined, 'city')).toBe(false);
  });
});

describe('planText', () => {
  const at = (iso: string) => Date.parse(iso);
  const iss: PlanPass = {
    name: 'ISS (ZARYA)',
    from: at('2026-12-06T18:42:00Z'),
    until: at('2026-12-06T18:46:30Z'),
    riseAzimuthDeg: 270,
    setAzimuthDeg: 45,
    peakElevationDeg: 67.6,
    peakAzimuthDeg: 315,
    magnitude: -3.4,
  };
  const train: PlanPass = {
    name: 'Starlink train (24 in a line)',
    from: at('2026-12-07T04:10:00Z'),
    until: at('2026-12-07T04:13:00Z'),
    riseAzimuthDeg: 200,
    setAzimuthDeg: 30,
    peakElevationDeg: 41,
    peakAzimuthDeg: 110,
  };

  it('heads each day and gives one line per pass', () => {
    const text = planText([iss, train], { place: 'Home', zone: 'UTC' });
    const lines = text.split('\n');
    expect(lines[0]).toBe('Satellites to look for from Home');
    expect(lines).toContain(formatLocalDay(iss.from, 'UTC'));
    expect(lines).toContain(formatLocalDay(train.from, 'UTC'));
    const issLine = lines.find((l) => l.includes('ISS'))!;
    expect(issLine).toMatch(/: 4m 30s, W to NE, up to 68° NW, mag −3\.4$/);
    expect(lines.find((l) => l.includes('Starlink'))).not.toMatch(/mag/);
    expect(text).toMatch(/Times in UTC\./);
  });

  it('names no place unless given one, and never gives coordinates', () => {
    const text = planText([iss], { zone: 'America/New_York' });
    expect(text.split('\n')[0]).toBe('Satellites to look for');
    expect(text).toMatch(/Times in America\/New York\./);
    expect(text).not.toMatch(/°\s?[NS]\b.*°\s?[EW]\b/);
  });

  it('puts the times in the zone given', () => {
    const utc = planText([iss], { zone: 'UTC' });
    const tokyo = planText([iss], { zone: 'Asia/Tokyo' });
    // 18:42 UTC is 03:42 the next morning in Tokyo.
    expect(utc).toMatch(/(18:42|6:42)/);
    expect(tokyo).toMatch(/(03:42|3:42)/);
  });
});
