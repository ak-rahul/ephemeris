import { describe, expect, it } from 'vitest';
import { pictureName } from './capture';

describe('pictureName', () => {
  it('names the picture by its UTC minute', () => {
    expect(pictureName(Date.parse('2026-12-05T19:42:31Z'))).toBe('ephemeris-2026-12-05-1942.png');
  });
});
