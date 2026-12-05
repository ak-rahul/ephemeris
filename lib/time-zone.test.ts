import { describe, expect, it } from 'vitest';
import { formatLocalDay, formatLocalTime } from './format';
import { browserZone, displayZone, zoneAbbreviation, zoneAt, zoneOffsetMinutes } from './time-zone';

const WINTER = Date.UTC(2026, 0, 15, 12, 0);
const SUMMER = Date.UTC(2026, 6, 15, 12, 0);
// Europe's clocks go forward at 01:00 UTC on the last Sunday of March.
const SPRING_FORWARD = Date.UTC(2026, 2, 29, 1, 0);

describe('zoneAt', () => {
  it('names the zone a place keeps its clocks in', async () => {
    expect(await zoneAt({ latDeg: 51.48, lonDeg: -0.01, altKm: 0 })).toBe('Europe/London');
    expect(await zoneAt({ latDeg: 19.08, lonDeg: 72.88, altKm: 0 })).toBe('Asia/Kolkata');
    expect(await zoneAt({ latDeg: -33.87, lonDeg: 151.21, altKm: 0 })).toBe('Australia/Sydney');
  });

  it('gives a nautical zone out at sea', async () => {
    const zone = await zoneAt({ latDeg: 0, lonDeg: -140, altKm: 0 });
    expect(zone).toMatch(/^Etc\/GMT[+-]\d+$/);
    expect(zoneOffsetMinutes(zone, WINTER)).toBe(-9 * 60);
  });
});

describe('zoneOffsetMinutes', () => {
  it('follows daylight saving time', () => {
    expect(zoneOffsetMinutes('Europe/London', WINTER)).toBe(0);
    expect(zoneOffsetMinutes('Europe/London', SUMMER)).toBe(60);
    expect(zoneOffsetMinutes('Europe/London', SPRING_FORWARD - 60_000)).toBe(0);
    expect(zoneOffsetMinutes('Europe/London', SPRING_FORWARD)).toBe(60);
    // Southern hemisphere: summer time in January.
    expect(zoneOffsetMinutes('Australia/Sydney', WINTER)).toBe(11 * 60);
    expect(zoneOffsetMinutes('Australia/Sydney', SUMMER)).toBe(10 * 60);
  });

  it('handles zones off the whole hour, and west of Greenwich', () => {
    expect(zoneOffsetMinutes('Asia/Kolkata', WINTER)).toBe(330);
    expect(zoneOffsetMinutes('Asia/Kathmandu', WINTER)).toBe(345);
    expect(zoneOffsetMinutes('America/St_Johns', WINTER)).toBe(-210);
    expect(zoneOffsetMinutes('America/New_York', WINTER)).toBe(-300);
  });

  it('is not thrown by seconds within the minute', () => {
    expect(zoneOffsetMinutes('Asia/Kolkata', WINTER + 59_999)).toBe(330);
  });
});

describe('displayZone', () => {
  it('is undefined with no zone, or one whose clock matches the browser', () => {
    expect(displayZone(null, WINTER)).toBeUndefined();
    expect(displayZone(browserZone(), WINTER)).toBeUndefined();
  });

  it('is the zone when its clock differs from the browser', () => {
    // UTC+14 and UTC-12 cannot both match this machine's clock.
    const far = zoneOffsetMinutes(browserZone(), WINTER) > 0 ? 'Etc/GMT+12' : 'Pacific/Kiritimati';
    expect(displayZone(far, WINTER)).toBe(far);
  });
});

describe('zoneAbbreviation', () => {
  it('gives the short name in use at that moment', () => {
    expect(zoneAbbreviation('Europe/London', WINTER)).toBe('GMT');
    expect(zoneAbbreviation('Europe/London', SUMMER)).toBe('BST');
    expect(zoneAbbreviation('Europe/Paris', WINTER)).toBe('CET');
  });

  it('falls back to an offset where there is no common short name', () => {
    expect(zoneAbbreviation('Asia/Kathmandu', WINTER)).toBe('GMT+5:45');
  });
});

describe('formatting in a zone', () => {
  it('shows the clock and the date of that place', () => {
    // 23:30 UTC on 15 January is already 16 January in Kolkata.
    const late = Date.UTC(2026, 0, 15, 23, 30);
    expect(formatLocalTime(late, false, 'Asia/Kolkata')).toMatch(/0?5:00/);
    expect(formatLocalDay(late, 'Asia/Kolkata')).toMatch(/16/);
    expect(formatLocalDay(late, 'America/New_York')).toMatch(/15/);
  });
});
