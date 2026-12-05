import { describe, expect, it } from 'vitest';
import { cloudCoverAt, cloudWords, forecastPlace, toCloudForecast } from './clouds';

const T0 = Date.parse('2026-12-05T00:00:00Z') / 1000;

describe('clouds', () => {
  it('rounds the place to a tenth of a degree', () => {
    expect(forecastPlace(-34.6037, -58.3816)).toEqual({ lat: -34.6, lon: -58.4 });
  });

  it('reads Open-Meteo hourly cloud cover and finds the hour', () => {
    const f = toCloudForecast({ hourly: { time: [T0, T0 + 3600, T0 + 7200], cloud_cover: [10, 55, 101] } });
    expect(f?.cover).toEqual([10, 55, 100]);
    expect(cloudCoverAt(f, T0 * 1000 + 30 * 60_000)).toBe(10);
    expect(cloudCoverAt(f, T0 * 1000 + 3600_000)).toBe(55);
    expect(cloudCoverAt(f, T0 * 1000 + 4 * 3600_000)).toBeNull();
    expect(cloudCoverAt(null, T0 * 1000)).toBeNull();
  });

  it('refuses answers of another shape', () => {
    expect(toCloudForecast(null)).toBeNull();
    expect(toCloudForecast({ hourly: { time: [T0], cloud_cover: [] } })).toBeNull();
    expect(toCloudForecast({ hourly: { time: ['x'], cloud_cover: [5] } })).toBeNull();
  });

  it('puts cover in words', () => {
    expect(cloudWords(10).level).toBe('clear');
    expect(cloudWords(50)).toEqual({ label: '50% cloud', level: 'some' });
    expect(cloudWords(90).level).toBe('cloudy');
  });
});
