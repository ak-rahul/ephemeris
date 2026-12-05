import { describe, expect, it } from 'vitest';
import { foldLine, icsStamp, passesToIcs, passFileName, passToIcs } from './ics';
import type { Pass } from './orbit/passes';

const T = Date.UTC(2026, 11, 5, 18, 30, 0);

const pass: Pass = {
  rise: { time: T, azimuthDeg: 315, elevationDeg: 0 },
  peak: { time: T + 300_000, azimuthDeg: 45, elevationDeg: 63.4, rangeKm: 470 },
  set: { time: T + 600_000, azimuthDeg: 135, elevationDeg: 0 },
  durationS: 600,
  visibility: 'visible',
  visibleFrom: T + 60_000,
  visibleUntil: T + 420_000,
  inProgressAtStart: false,
  continuesAfterEnd: false,
};
const observer = { latDeg: 51.4779, lonDeg: -0.0015, altKm: 0 };

describe('icsStamp', () => {
  it('writes UTC basic format without milliseconds', () => {
    expect(icsStamp(T + 999)).toBe('20261205T183000Z');
  });
});

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:short')).toBe('SUMMARY:short');
  });

  it('folds at 75 octets, counting multi-byte characters', () => {
    const folded = foldLine('DESCRIPTION:' + '°'.repeat(100));
    const enc = new TextEncoder();
    for (const [i, part] of folded.split('\r\n').entries()) {
      expect(enc.encode(part).length).toBeLessThanOrEqual(75);
      if (i > 0) expect(part.startsWith(' ')).toBe(true);
    }
    expect(folded.replace(/\r\n /g, '')).toBe('DESCRIPTION:' + '°'.repeat(100));
  });
});

describe('passToIcs', () => {
  const ics = passToIcs({ name: 'ISS (ZARYA)', noradId: 25544 }, pass, observer, T - 3_600_000);

  it('is a single CRLF-terminated event', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('covers only the visible part of a visible pass', () => {
    expect(ics).toContain('DTSTART:20261205T183100Z');
    expect(ics).toContain('DTEND:20261205T183700Z');
    expect(ics).toContain('SUMMARY:ISS (ZARYA) visible pass\\, up to 63° NE');
  });

  it('covers rise to set when the pass cannot be seen', () => {
    const daylight = passToIcs({ name: 'X', noradId: 1 }, { ...pass, visibility: 'daylight' }, observer, T);
    expect(daylight).toContain('DTSTART:20261205T183000Z');
    expect(daylight).toContain('DTEND:20261205T184000Z');
  });

  it('places the observer and sets a reminder', () => {
    expect(ics).toContain('GEO:51.4779;-0.0015');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics).toContain('UID:25544-20261205T183000Z@ephemeris');
  });
});

describe('passesToIcs', () => {
  it('writes one calendar with an event for each pass', () => {
    const later = { ...pass, rise: { ...pass.rise, time: T + 5_400_000 }, visibility: 'eclipsed' as const };
    const ics = passesToIcs(
      [
        { sat: { name: 'ISS (ZARYA)', noradId: 25544 }, pass },
        { sat: { name: 'HST', noradId: 20580 }, pass: later },
      ],
      observer,
      T,
    );
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('UID:25544-20261205T183000Z@ephemeris');
    expect(ics).toContain('UID:20580-20261205T200000Z@ephemeris');
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
  });
});

describe('passFileName', () => {
  it('slugs the name and stamps the rise time', () => {
    expect(passFileName('ISS (ZARYA)', pass)).toBe('iss-zarya-pass-20261205-1830.ics');
  });
});
