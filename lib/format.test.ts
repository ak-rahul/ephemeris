import { describe, expect, it } from 'vitest';
import { defaultUnits, formatDistance, formatShortDistance, inUnits, speedParts } from './format';

describe('defaultUnits', () => {
  it('is miles where roads are signed in miles', () => {
    expect(defaultUnits('en-US')).toBe('mi');
    expect(defaultUnits('en-GB')).toBe('mi');
    expect(defaultUnits('en')).toBe('mi'); // English with no region means the United States
  });

  it('is kilometres elsewhere, and for a locale it cannot read', () => {
    expect(defaultUnits('en-IN')).toBe('km');
    expect(defaultUnits('fr')).toBe('km');
    expect(defaultUnits('de-DE')).toBe('km');
    expect(defaultUnits('not a locale!')).toBe('km');
  });
});

describe('distances and speeds', () => {
  it('converts kilometres to statute miles', () => {
    expect(inUnits(1.609344, 'mi')).toBeCloseTo(1, 9);
    expect(inUnits(408, 'km')).toBe(408);
  });

  it('formats a distance in either unit', () => {
    expect(formatDistance(408, 'km')).toBe('408 km');
    expect(formatDistance(408, 'mi')).toBe('254 mi');
    expect(formatDistance(35_786, 'km')).toBe('35,786 km');
    expect(formatDistance(25, 'mi', 1)).toBe('15.5 mi');
  });

  it('gives a short distance in metres or feet', () => {
    expect(formatShortDistance(0.25, 'km')).toBe('250 m');
    expect(formatShortDistance(0.25, 'mi')).toBe('820 ft');
    expect(formatShortDistance(3, 'km')).toBe('3 km');
  });

  it('gives a speed per second and per hour', () => {
    expect(speedParts(7.66, 'km')).toEqual({ value: '7.66', unit: 'km/s', perHour: '27,576 km/h' });
    expect(speedParts(7.66, 'mi')).toEqual({ value: '4.76', unit: 'mi/s', perHour: '17,135 mph' });
  });
});
